import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUNNING = '✓ Blendify is running';
const RESERVED_PORTS = new Set([3000, 5173, 5432, 6379, 8000]);

function shQuote(value) {
  return `'${String(value).replaceAll("'", `'\\''`)}'`;
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

async function reservePort() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const port = await freePort();
    if (!RESERVED_PORTS.has(port)) {
      return port;
    }
  }
  throw new Error('could not reserve a port outside the shared Blendify defaults');
}

function curlOk(url) {
  return spawnSync('curl', ['-sf', '--max-time', '2', url], { encoding: 'utf8' }).status === 0;
}

async function waitUntil(check) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('condition was not met');
}

function spawnSleep(cwd) {
  const child = spawn('sleep', ['300'], { cwd, stdio: 'ignore' });
  return child.pid;
}

function listen(serverJs, port, cwd) {
  const child = spawn(process.execPath, [serverJs, String(port)], { cwd, stdio: 'ignore' });
  return child.pid;
}

describe('local lifecycle scripts', { concurrency: 1 }, () => {
  const open = [];

  afterEach(() => {
    for (const harness of open.splice(0)) {
      harness.cleanup();
    }
  });

  async function createHarness(overrides = {}) {
    const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'blendify-lifecycle-')));
    const bin = path.join(temp, 'bin');
    const serverJs = path.join(temp, 'server.js');
    fs.mkdirSync(bin);
    fs.writeFileSync(
      serverJs,
      [
        "const http = require('http');",
        'const port = Number(process.argv[2]);',
        'http.createServer((req, res) => {',
        '  res.writeHead(200);',
        "  res.end('ok');",
        "}).listen(port, '127.0.0.1');",
        '',
      ].join('\n'),
    );

    const invocations = path.join(temp, '.npm-invocations');
    const dockerLog = path.join(temp, '.docker-invocations');
    const failContracts = path.join(temp, 'fail-contracts');
    const failPostgres = path.join(temp, 'fail-postgres');
    fs.writeFileSync(
      path.join(bin, 'npm'),
      `#!/bin/sh
printf '%s\\n' "$*" >> ${shQuote(invocations)}
if printf '%s' "$*" | grep -q 'build:contracts'; then
  if [ -f ${shQuote(failContracts)} ]; then
    echo 'simulated contracts build failure' >&2
    exit 1
  fi
  exit 0
fi
mode=ok
port=
case "$*" in
  *dev:api*) mode="\${API_MODE:-ok}"; port="$API_PORT" ;;
  *dev:web*) mode="\${WEB_MODE:-ok}"; port="$WEB_PORT" ;;
  *dev:ai*) mode="\${AI_MODE:-ok}"; port="$AI_PORT" ;;
  *) exit 0 ;;
esac
if [ "$mode" = exit ]; then
  echo 'simulated service failure' >&2
  exit 1
fi
if [ "$mode" = hang ]; then
  exec sleep 300
fi
exec "$NODE_BIN" ${shQuote(serverJs)} "$port"
`,
      { mode: 0o755 },
    );
    fs.writeFileSync(
      path.join(bin, 'docker'),
      `#!/bin/sh
printf '%s\\n' "$*" >> ${shQuote(dockerLog)}
case "$1" in
  info)
    exit 0
    ;;
  inspect)
    # Attribute host Postgres/Redis listeners to the shared project when tests
    # run against a machine that already has real Blendify infra bound.
    if [ "$2" = "-f" ] && [ "$4" = "blendify-infra-stub" ]; then
      echo blendify
      exit 0
    fi
    if [ "$2" = "blendify-infra-stub" ]; then
      exit 0
    fi
    # No legacy containers unless a fixture file names them.
    if [ -f ${shQuote(path.join(temp, 'legacy-containers'))} ]; then
      for name in $(cat ${shQuote(path.join(temp, 'legacy-containers'))}); do
        if [ "$2" = "-f" ] && [ "$4" = "$name" ]; then
          if printf '%s' "$3" | grep -q 'State.Status'; then
            echo running
            exit 0
          fi
          echo foreign-worktree
          exit 0
        fi
        if [ "$2" = "$name" ]; then
          exit 0
        fi
      done
    fi
    exit 1
    ;;
  ps)
    case "$*" in
      *publish=5432*|*publish=6379*)
        echo blendify-infra-stub
        exit 0
        ;;
    esac
    exit 0
    ;;
  volume)
    exit 0
    ;;
  compose)
    verb=
    for arg in "$@"; do
      case "$arg" in
        up|down|exec|ps) verb=$arg ;;
      esac
    done
    if [ "$verb" = exec ] && [ -f ${shQuote(failPostgres)} ]; then
      case "$*" in
        *postgres*) exit 1 ;;
      esac
    fi
    if [ "$verb" = exec ]; then
      case "$*" in
        *redis-cli*)
          echo PONG
          exit 0
          ;;
      esac
    fi
    exit 0
    ;;
esac
exit 0
`,
      { mode: 0o755 },
    );
    fs.writeFileSync(path.join(bin, 'uv'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    fs.writeFileSync(
      path.join(bin, 'npx'),
      `#!/bin/sh
printf '%s\\n' "$*" >> ${shQuote(path.join(temp, '.npx-invocations'))}
exit 0
`,
      { mode: 0o755 },
    );
    fs.mkdirSync(path.join(temp, 'apps', 'api'), { recursive: true });
    fs.writeFileSync(path.join(temp, 'apps', 'api', '.env'), '');

    const scripts = path.join(temp, 'scripts');
    fs.mkdirSync(scripts);
    for (const name of ['_common.sh', 'start.sh', 'stop.sh', 'restart.sh', 'reset.sh', 'infra.sh']) {
      fs.copyFileSync(path.join(REPO, 'scripts', name), path.join(scripts, name));
      fs.chmodSync(path.join(scripts, name), 0o755);
    }

    const ports = {
      api: await reservePort(),
      web: await reservePort(),
      ai: await reservePort(),
    };
    const extras = [];
    const harness = {
      temp,
      ports,
      serverJs,
      extras,
      invocations,
      dockerLog,
      failContracts,
      failPostgres,
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        NODE_BIN: process.execPath,
        API_PORT: String(ports.api),
        WEB_PORT: String(ports.web),
        AI_PORT: String(ports.ai),
        STARTUP_TIMEOUT_SECONDS: '5',
        POSTGRES_TIMEOUT_SECONDS: '5',
        ...overrides,
      },
      track(pid) {
        extras.push(pid);
        return pid;
      },
      cleanup() {
        spawnSync('bash', [path.join(scripts, 'stop.sh')], {
          env: harness.env,
          cwd: temp,
          encoding: 'utf8',
        });
        for (const pid of extras) {
          try {
            process.kill(pid, 'SIGKILL');
          } catch {
            // already gone
          }
        }
        for (const port of [ports.api, ports.web, ports.ai]) {
          const result = spawnSync('lsof', ['-nP', '-ti', `tcp:${port}`, '-sTCP:LISTEN'], {
            encoding: 'utf8',
          });
          for (const pid of (result.stdout || '').split(/\s+/).filter(Boolean)) {
            try {
              process.kill(Number(pid), 'SIGKILL');
            } catch {
              // already gone
            }
          }
        }
        fs.rmSync(temp, { recursive: true, force: true });
      },
    };
    open.push(harness);
    return harness;
  }

  function run(harness, script, args = [], input = undefined) {
    return new Promise((resolve) => {
      const child = spawn('bash', [path.join(harness.temp, 'scripts', script), ...args], {
        env: harness.env,
        cwd: harness.temp,
      });
      if (input !== undefined) {
        child.stdin.end(input);
      }
      let output = '';
      child.stdout.on('data', (chunk) => {
        output += chunk;
      });
      child.stderr.on('data', (chunk) => {
        output += chunk;
      });
      child.on('close', (code) => resolve({ code, output }));
    });
  }

  function bash(harness, command) {
    return spawnSync('bash', ['-c', command], {
      env: harness.env,
      cwd: harness.temp,
      encoding: 'utf8',
    });
  }

  function writePid(harness, name, pid) {
    const file = path.join(harness.temp, '.blendify', 'pids', `${name}.pid`);
    const written = spawnSync(
      'bash',
      ['-c', 'source "$1"; write_pid_file "$2" "$3"', 'bash', path.join(harness.temp, 'scripts', '_common.sh'), file, String(pid)],
      { encoding: 'utf8' },
    );
    assert.equal(written.status, 0, written.stderr);
    return file;
  }

  test('scripts parse and bind ROOT to their own worktree', async () => {
    for (const name of ['_common.sh', 'start.sh', 'stop.sh', 'restart.sh', 'reset.sh', 'infra.sh']) {
      const parsed = spawnSync('bash', ['-n', path.join(REPO, 'scripts', name)], { encoding: 'utf8' });
      assert.equal(parsed.status, 0, parsed.stderr);
    }

    const harness = await createHarness();
    const result = bash(
      harness,
      `source ${shQuote(path.join(harness.temp, 'scripts', '_common.sh'))}; printf '%s' "$ROOT"`,
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, harness.temp);

    const help = await run(harness, 'start.sh', ['--help']);
    assert.equal(help.code, 0);
    assert.match(help.output, /STARTUP_TIMEOUT_SECONDS/);
    assert.match(help.output, /do not retarget Vite/);
    assert.doesNotMatch(help.output, new RegExp(RUNNING));
  });

  test('start becomes ready and clears stale pid files and vite locks', async () => {
    const harness = await createHarness();
    const unused = unusedPid();
    fs.mkdirSync(path.join(harness.temp, '.blendify', 'pids'), { recursive: true });
    fs.writeFileSync(path.join(harness.temp, '.blendify', 'pids', 'api.pid'), `${unused}\n`);
    fs.writeFileSync(path.join(harness.temp, '.blendify', 'pids', 'web.pid'), 'not-a-pid\n');
    const lock = writeLock(harness, unused, 'stale.json');

    const result = await run(harness, 'start.sh');

    assert.equal(result.code, 0, result.output);
    assert.match(result.output, new RegExp(RUNNING));
    assert.match(result.output, /Removed stale API pid file/);
    assert.match(result.output, /Removed invalid Web pid file/);
    assert.match(result.output, /Removed stale Vite lock for missing pid/);
    assert.match(result.output, /AI service skipped/);
    assert.match(result.output, new RegExp(path.join(harness.temp, '.blendify', 'logs', 'api.log')));
    assert.equal(fs.existsSync(lock), false);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`), true);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.web}`), true);
    const npm = readText(harness.invocations);
    assert.match(npm, /build:contracts/);
    assert.match(npm, /db:generate/);
    assert.match(npm, /prisma:deploy/);
    assert.match(npm, /dev:api/);
    assert.match(npm, /dev:web/);
    assert.doesNotMatch(npm, /dev:ai/);
  });

  test('start --no-migrate skips prisma deploy', async () => {
    const harness = await createHarness();
    const result = await run(harness, 'start.sh', ['--no-migrate']);
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, new RegExp(RUNNING));
    const npm = readText(harness.invocations);
    assert.match(npm, /build:contracts/);
    assert.doesNotMatch(npm, /prisma:deploy/);
    assert.doesNotMatch(npm, /db:generate/);
  });

  test('restart replaces this worktree and reports ready only after the new processes respond', async () => {
    const harness = await createHarness();
    const started = await run(harness, 'start.sh', ['--no-migrate']);
    assert.equal(started.code, 0, started.output);
    const first = Number(readText(path.join(harness.temp, '.blendify', 'pids', 'api.pid')).split('\n')[0]);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`), true);

    const restarted = await run(harness, 'restart.sh', ['--no-migrate']);

    assert.equal(restarted.code, 0, restarted.output);
    assert.match(restarted.output, new RegExp(RUNNING));
    assert.match(restarted.output, /✓ Restart complete/);
    const second = Number(readText(path.join(harness.temp, '.blendify', 'pids', 'api.pid')).split('\n')[0]);
    assert.notEqual(first, second);
    assert.equal(isAlive(first), false);
    assert.equal(isAlive(second), true);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`), true);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.web}`), true);
  });

  test('a contracts build failure aborts before stopping or starting services', async () => {
    const harness = await createHarness();
    const started = await run(harness, 'start.sh', ['--no-migrate']);
    assert.equal(started.code, 0, started.output);
    const pid = Number(readText(path.join(harness.temp, '.blendify', 'pids', 'api.pid')).split('\n')[0]);
    const dockerBefore = readText(harness.dockerLog);
    fs.writeFileSync(harness.failContracts, 'fail');

    const restarted = await run(harness, 'restart.sh', ['--no-migrate']);

    assert.equal(restarted.code, 1, restarted.output);
    assert.match(restarted.output, /Failed to build @blendify\/contracts/);
    assert.doesNotMatch(restarted.output, new RegExp(RUNNING));
    assert.doesNotMatch(restarted.output, /✓ Restart complete/);
    assert.equal(readText(harness.dockerLog), dockerBefore);
    assert.equal(isAlive(pid), true);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`), true);
  });

  test('a live vite lock is left in place and blocks startup', async () => {
    const harness = await createHarness();
    const pid = harness.track(spawnSleep(harness.temp));
    const lock = writeLock(harness, pid, 'live.json');

    const result = await run(harness, 'start.sh', ['--no-migrate']);

    assert.equal(result.code, 1, result.output);
    assert.match(result.output, new RegExp(`Web dev lock is held by live process ${pid}`));
    assert.doesNotMatch(result.output, new RegExp(RUNNING));
    assert.equal(fs.existsSync(lock), true);
    assert.equal(isAlive(pid), true);
    assert.match(readText(harness.invocations), /build:contracts/);
    assert.doesNotMatch(readText(harness.invocations), /dev:web/);
    assert.equal(readText(harness.dockerLog), '');
  });

  test('vite locks are removed only when the recorded process is missing or a zombie', async () => {
    const harness = await createHarness();
    const missing = unusedPid();
    const stopped = harness.track(spawnSleep(harness.temp));
    process.kill(stopped, 'SIGSTOP');
    const missingLock = writeLock(harness, missing, 'missing.json');
    const stoppedLock = writeLock(harness, stopped, 'stopped.json');
    const parent = spawn(
      'python3',
      ['-c', 'import os, time\npid = os.fork()\nif pid == 0:\n    os._exit(0)\nprint(pid, flush=True)\ntime.sleep(60)\n'],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    harness.track(parent.pid);
    const zombie = await new Promise((resolve, reject) => {
      let data = '';
      const timer = setTimeout(() => reject(new Error(`zombie was not reported: ${data}`)), 2000);
      parent.stdout.on('data', (chunk) => {
        data += chunk;
        if (data.includes('\n')) {
          clearTimeout(timer);
          resolve(Number(data));
        }
      });
      parent.on('error', reject);
    });
    const zombieLock = writeLock(harness, zombie, 'zombie.json');

    const result = bash(
      harness,
      `source ${shQuote(path.join(harness.temp, 'scripts', '_common.sh'))}
set +e
release_stale_vite_locks
printf 'STATUS:%s\\n' $?`,
    );

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /STATUS:1/);
    assert.match(result.stdout, new RegExp(`missing pid ${missing}`));
    assert.match(result.stdout, new RegExp(`zombie pid ${zombie}`));
    assert.match(result.stdout, new RegExp(`live process ${stopped}`));
    assert.equal(fs.existsSync(missingLock), false);
    assert.equal(fs.existsSync(zombieLock), false);
    assert.equal(fs.existsSync(stoppedLock), true);
    assert.equal(isAlive(stopped), true);
  });

  test('a foreign listener keeps the port and startup fails', async () => {
    const harness = await createHarness();
    const pid = harness.track(listen(harness.serverJs, harness.ports.api, '/'));
    await waitUntil(() => curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`));

    const result = await run(harness, 'start.sh', ['--no-migrate']);

    assert.equal(result.code, 1, result.output);
    assert.match(result.output, new RegExp(`API port ${harness.ports.api} is already in use`));
    assert.match(result.output, /will not stop that process/);
    assert.match(result.output, new RegExp(`pid ${pid}`));
    assert.doesNotMatch(result.output, new RegExp(RUNNING));
    assert.equal(isAlive(pid), true);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`), true);
    assert.doesNotMatch(readText(harness.invocations), /dev:api/);
  });

  test('another worktree listening on the same port is left running', async () => {
    const first = await createHarness();
    const started = await run(first, 'start.sh', ['--no-migrate']);
    assert.equal(started.code, 0, started.output);
    const pid = Number(readText(path.join(first.temp, '.blendify', 'pids', 'api.pid')).split('\n')[0]);

    const second = await createHarness({ API_PORT: String(first.ports.api) });
    const blocked = await run(second, 'start.sh', ['--no-migrate']);

    assert.equal(blocked.code, 1, blocked.output);
    assert.match(blocked.output, new RegExp(`API port ${first.ports.api} is already in use`));
    assert.match(blocked.output, new RegExp(first.temp));
    assert.match(blocked.output, /will not stop that process/);
    assert.doesNotMatch(blocked.output, new RegExp(RUNNING));
    assert.equal(isAlive(pid), true);
    assert.equal(curlOk(`http://127.0.0.1:${first.ports.api}/api/health`), true);
    assert.equal(curlOk(`http://127.0.0.1:${first.ports.web}`), true);
  });

  test('restart leaves this worktree running when another process owns a required port', async () => {
    const harness = await createHarness();
    const started = await run(harness, 'start.sh', ['--no-migrate']);
    assert.equal(started.code, 0, started.output);
    const apiPid = Number(readText(path.join(harness.temp, '.blendify', 'pids', 'api.pid')).split('\n')[0]);
    const webPid = Number(readText(path.join(harness.temp, '.blendify', 'pids', 'web.pid')).split('\n')[0]);
    process.kill(webPid, 'SIGKILL');
    await waitUntil(() => !curlOk(`http://127.0.0.1:${harness.ports.web}`));
    const foreign = harness.track(listen(harness.serverJs, harness.ports.web, '/'));
    await waitUntil(() => curlOk(`http://127.0.0.1:${harness.ports.web}`));

    const restarted = await run(harness, 'restart.sh', ['--no-migrate']);

    assert.equal(restarted.code, 1, restarted.output);
    assert.match(restarted.output, new RegExp(`Web port ${harness.ports.web} is already in use`));
    assert.match(restarted.output, /will not stop that process/);
    assert.doesNotMatch(restarted.output, new RegExp(RUNNING));
    assert.doesNotMatch(restarted.output, /✓ Restart complete/);
    assert.equal(isAlive(apiPid), true);
    assert.equal(isAlive(foreign), true);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`), true);
  });

  test('a service that exits is reported with its log and is not described as running', async () => {
    const harness = await createHarness({ WEB_MODE: 'exit' });
    const result = await run(harness, 'start.sh', ['--no-migrate']);

    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /Web exited before it became ready/);
    assert.match(result.output, new RegExp(path.join(harness.temp, '.blendify', 'logs', 'web.log')));
    assert.doesNotMatch(result.output, /Timed out waiting for Web/);
    assert.doesNotMatch(result.output, new RegExp(RUNNING));
  });

  test('readiness waits only until the timeout, then names the service and its log', async () => {
    const harness = await createHarness({
      WEB_MODE: 'hang',
      STARTUP_TIMEOUT_SECONDS: '2',
    });
    const startedAt = Date.now();
    const result = await run(harness, 'start.sh', ['--no-migrate']);
    const elapsed = Date.now() - startedAt;

    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /Timed out waiting for Web/);
    assert.match(result.output, /after 2s/);
    assert.match(result.output, new RegExp(path.join(harness.temp, '.blendify', 'logs', 'web.log')));
    assert.doesNotMatch(result.output, /exited before it became ready/);
    assert.doesNotMatch(result.output, new RegExp(RUNNING));
    assert.ok(elapsed < 10000, `timeout was not bounded (${elapsed}ms)`);
    const webPid = Number(readText(path.join(harness.temp, '.blendify', 'pids', 'web.pid')).split('\n')[0]);
    assert.equal(isAlive(webPid), true);
  });

  test('postgres readiness timeout stops startup before app processes launch', async () => {
    const harness = await createHarness({ POSTGRES_TIMEOUT_SECONDS: '1' });
    fs.writeFileSync(harness.failPostgres, 'fail');
    const startedAt = Date.now();

    const result = await run(harness, 'start.sh');
    const elapsed = Date.now() - startedAt;

    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /Timed out waiting for Postgres after 1s/);
    assert.doesNotMatch(result.output, new RegExp(RUNNING));
    assert.doesNotMatch(readText(harness.invocations), /dev:api/);
    assert.ok(elapsed < 8000, `postgres wait was not bounded (${elapsed}ms)`);
  });

  test('stop kills this worktree even if a process is stopped, and leaves every other process', async () => {
    const harness = await createHarness();
    const own = harness.track(spawnSleep(harness.temp));
    const foreign = harness.track(spawnSleep('/'));
    const reused = harness.track(spawnSleep(harness.temp));
    writePid(harness, 'api', own);
    writePid(harness, 'web', foreign);
    const reusedFile = writePid(harness, 'ai', reused);
    const lines = fs.readFileSync(reusedFile, 'utf8').split('\n');
    lines[1] = 'not-the-original-start-time';
    fs.writeFileSync(reusedFile, `${lines[0]}\n${lines[1]}\n`);
    process.kill(own, 'SIGSTOP');

    const stopped = await run(harness, 'stop.sh');

    assert.equal(stopped.code, 1, stopped.output);
    assert.match(stopped.output, /Stopping API/);
    assert.match(stopped.output, /working directory is not this worktree/);
    assert.match(stopped.output, /different process than the one Blendify started/);
    assert.equal(isAlive(own), false);
    assert.equal(isAlive(foreign), true);
    assert.equal(isAlive(reused), true);
    assert.equal(fs.existsSync(reusedFile), false);
    assert.equal(fs.existsSync(path.join(harness.temp, '.blendify', 'pids', 'web.pid')), true);
  });

  test('AI is required only when this start mode launches it', async () => {
    const ready = await createHarness();
    fs.mkdirSync(path.join(ready.temp, 'apps', 'ai'), { recursive: true });
    fs.writeFileSync(path.join(ready.temp, 'apps', 'ai', '.env'), '');
    const started = await run(ready, 'start.sh', ['--no-migrate']);
    assert.equal(started.code, 0, started.output);
    assert.match(started.output, new RegExp(RUNNING));
    assert.match(started.output, /AI service is up/);
    assert.equal(curlOk(`http://127.0.0.1:${ready.ports.ai}/health`), true);

    const failed = await createHarness({ AI_MODE: 'exit' });
    fs.mkdirSync(path.join(failed.temp, 'apps', 'ai'), { recursive: true });
    fs.writeFileSync(path.join(failed.temp, 'apps', 'ai', '.env'), '');
    const result = await run(failed, 'start.sh', ['--no-migrate']);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /AI service exited before it became ready/);
    assert.match(result.output, new RegExp(path.join(failed.temp, '.blendify', 'logs', 'ai.log')));
    assert.doesNotMatch(result.output, new RegExp(RUNNING));
  });

  test('reset compiles contracts once, and only then deletes volumes', async () => {
    const harness = await createHarness();
    const result = await run(harness, 'reset.sh', ['--yes']);

    assert.equal(result.code, 0, result.output);
    assert.match(result.output, /✓ Reset complete/);
    assert.match(result.output, new RegExp(RUNNING));
    assert.equal(readText(harness.invocations).split('build:contracts').length - 1, 1);
    assert.match(readText(harness.dockerLog), /compose -p blendify .* down -v/);
    assert.match(readText(path.join(harness.temp, '.npx-invocations')), /migrate reset/);
    assert.equal(curlOk(`http://127.0.0.1:${harness.ports.api}/api/health`), true);
  });

  test('reset keeps volumes when contracts fail or a port belongs to someone else', async () => {
    const failedBuild = await createHarness();
    const started = await run(failedBuild, 'start.sh', ['--no-migrate']);
    assert.equal(started.code, 0, started.output);
    const apiPid = Number(readText(path.join(failedBuild.temp, '.blendify', 'pids', 'api.pid')).split('\n')[0]);
    const dockerBefore = readText(failedBuild.dockerLog);
    fs.writeFileSync(failedBuild.failContracts, 'fail');
    const reset = await run(failedBuild, 'reset.sh', ['--yes']);
    assert.equal(reset.code, 1, reset.output);
    assert.match(reset.output, /Failed to build @blendify\/contracts/);
    assert.doesNotMatch(reset.output, /Reset complete/);
    assert.equal(readText(failedBuild.dockerLog), dockerBefore);
    assert.equal(isAlive(apiPid), true);

    const blocked = await createHarness();
    const up = await run(blocked, 'start.sh', ['--no-migrate']);
    assert.equal(up.code, 0, up.output);
    const keptPid = Number(readText(path.join(blocked.temp, '.blendify', 'pids', 'api.pid')).split('\n')[0]);
    const webPid = Number(readText(path.join(blocked.temp, '.blendify', 'pids', 'web.pid')).split('\n')[0]);
    process.kill(webPid, 'SIGKILL');
    await waitUntil(() => !curlOk(`http://127.0.0.1:${blocked.ports.web}`));
    const foreign = blocked.track(listen(blocked.serverJs, blocked.ports.web, '/'));
    await waitUntil(() => curlOk(`http://127.0.0.1:${blocked.ports.web}`));
    const dockerHeld = readText(blocked.dockerLog);
    const refused = await run(blocked, 'reset.sh', ['--yes']);
    assert.equal(refused.code, 1, refused.output);
    assert.match(refused.output, new RegExp(`Web port ${blocked.ports.web} is already in use`));
    assert.equal(readText(blocked.dockerLog), dockerHeld);
    assert.equal(isAlive(keptPid), true);
    assert.equal(isAlive(foreign), true);
  });

  test('reset without --yes aborts in non-interactive shells before docker', async () => {
    const declined = await createHarness();
    const cancelled = await run(declined, 'reset.sh', [], 'y\n');
    assert.equal(cancelled.code, 1, cancelled.output);
    assert.match(cancelled.output, /requires explicit confirmation/);
    assert.match(cancelled.output, /npm run reset -- --yes/);
    assert.doesNotMatch(cancelled.output, /Resetting Blendify/);
    assert.equal(readText(declined.dockerLog), '');
    assert.equal(readText(declined.invocations), '');

    const missing = await createHarness();
    fs.rmSync(path.join(missing.temp, 'apps', 'api', '.env'));
    const result = await run(missing, 'start.sh', ['--no-migrate']);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /Missing apps\/api\/\.env or \.env/);
    assert.equal(readText(missing.dockerLog), '');
    assert.doesNotMatch(readText(missing.invocations), /build:contracts/);
    assert.doesNotMatch(result.output, new RegExp(RUNNING));
  });

  test('published dev commands and compose do not follow the lifecycle port variables', () => {
    const rootPkg = JSON.parse(readText(path.join(REPO, 'package.json')));
    const webPkg = JSON.parse(readText(path.join(REPO, 'apps/web/package.json')));
    assert.match(webPkg.scripts.dev, /--port 5173/);
    assert.doesNotMatch(webPkg.scripts.dev, /WEB_PORT/);
    assert.match(rootPkg.scripts['dev:ai'], /--port 8000/);
    assert.doesNotMatch(rootPkg.scripts['dev:api'], /API_PORT/);
    assert.doesNotMatch(rootPkg.scripts['dev:web'], /WEB_PORT/);

    const apiEnv = readText(path.join(REPO, '.env.example'));
    assert.match(apiEnv, /^PORT=3000$/m);
    assert.match(apiEnv, /^FRONTEND_URL=http:\/\/127\.0\.0\.1:5173$/m);
    assert.match(apiEnv, /^SPOTIFY_REDIRECT_URI=http:\/\/127\.0\.0\.1:3000\/api\/auth\/spotify\/callback$/m);
    assert.match(readText(path.join(REPO, 'apps/web/.env.example')), /^VITE_API_URL=http:\/\/127\.0\.0\.1:3000$/m);

    const compose = readText(path.join(REPO, 'docker-compose.yml'));
    assert.match(compose, /^name:\s*blendify\s*$/m);
    assert.doesNotMatch(compose, /container_name:/);
    assert.match(compose, /name:\s*blendify_blendify_pg18_data/);
    assert.match(compose, /name:\s*blendify_blendify_redis_data/);
    assert.equal(/127\.0\.0\.1:5432:5432/.test(compose), true);
    assert.equal(/127\.0\.0\.1:6379:6379/.test(compose), true);

    assert.equal(rootPkg.scripts['infra:start'], './scripts/infra.sh start');
    assert.equal(rootPkg.scripts['infra:stop'], './scripts/infra.sh stop');
    assert.equal(rootPkg.scripts['infra:status'], './scripts/infra.sh status');
    assert.equal(rootPkg.scripts['docker:up'], './scripts/infra.sh start');
    assert.equal(rootPkg.scripts['docker:down'], './scripts/infra.sh stop');
    assert.equal(rootPkg.scripts.reset, './scripts/reset.sh');
    assert.doesNotMatch(rootPkg.scripts.reset, /--yes/);
  });

  test('start pins Compose to project blendify and stop leaves infra running', async () => {
    const harness = await createHarness();
    const started = await run(harness, 'start.sh', ['--no-migrate']);
    assert.equal(started.code, 0, started.output);
    const dockerLog = readText(harness.dockerLog);
    assert.match(dockerLog, /compose -p blendify /);
    assert.match(dockerLog, /compose -p blendify .* up -d/);
    assert.match(dockerLog, /exec -T postgres/);
    assert.match(dockerLog, /exec -T redis/);

    const beforeStop = readText(harness.dockerLog);
    const stopped = await run(harness, 'stop.sh');
    assert.equal(stopped.code, 0, stopped.output);
    assert.equal(readText(harness.dockerLog), beforeStop);
  });

  test('infra stop downs shared compose without -v; status and legacy conflicts fail fast', async () => {
    const harness = await createHarness();
    const up = await run(harness, 'infra.sh', ['start']);
    assert.equal(up.code, 0, up.output);
    assert.match(readText(harness.dockerLog), /compose -p blendify .* up -d/);

    const stopped = await run(harness, 'infra.sh', ['stop']);
    assert.equal(stopped.code, 0, stopped.output);
    assert.match(readText(harness.dockerLog), /compose -p blendify .* down/);
    assert.doesNotMatch(readText(harness.dockerLog), /down -v/);

    const status = await run(harness, 'infra.sh', ['status']);
    assert.equal(status.code, 0, status.output);
    assert.match(status.output, /Compose project: blendify/);
    assert.match(status.output, /blendify_blendify_pg18_data/);

    const blocked = await createHarness();
    fs.writeFileSync(path.join(blocked.temp, 'legacy-containers'), 'blendify-postgres\nblendify-redis\n');
    const refused = await run(blocked, 'infra.sh', ['start']);
    assert.equal(refused.code, 1, refused.output);
    assert.match(refused.output, /Legacy container 'blendify-postgres'/);
    assert.doesNotMatch(readText(blocked.dockerLog), / up -d/);
  });
});

function unusedPid() {
  for (let pid = 400000; pid < 420000; pid += 1) {
    try {
      process.kill(pid, 0);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ESRCH') {
        return pid;
      }
    }
  }
  throw new Error('could not find an unused pid');
}

function writeLock(harness, pid, name) {
  const dir = path.join(harness.temp, 'apps', 'web', 'node_modules', '.vite', 'lock');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.writeFileSync(file, `{\n  "command": "dev",\n  "pid": ${pid}\n}\n`);
  return file;
}
