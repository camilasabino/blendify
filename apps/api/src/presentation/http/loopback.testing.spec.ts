import { readdirSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import request from 'supertest';
import { LoopbackServers } from './loopback.testing';

describe('LoopbackServers', () => {
  const servers = new LoopbackServers();

  afterEach(async () => {
    await servers.closeAll();
  });

  it('hands out a server that is already bound to 127.0.0.1', async () => {
    const server = await servers.serve((_req, res) => {
      res.end('ok');
    });

    expect(server.listening).toBe(true);
    expect(server.address()).toMatchObject({
      address: '127.0.0.1',
      family: 'IPv4',
    });
  });

  it('serves supertest requests on the loopback socket it was given', async () => {
    const seen: Array<{ local: string | undefined; port: number | undefined }> =
      [];
    const server = await servers.serve((req, res) => {
      seen.push({
        local: req.socket.localAddress,
        port: req.socket.localPort,
      });
      res.end('ok');
    });

    await request(server).get('/').expect(200);

    expect(seen).toEqual([
      { local: '127.0.0.1', port: (server.address() as AddressInfo).port },
    ]);
  });

  it('gives each server its own port', async () => {
    const first = await servers.serve((_req, res) => res.end());
    const second = await servers.serve((_req, res) => res.end());

    expect((first.address() as AddressInfo).port).not.toBe(
      (second.address() as AddressInfo).port,
    );
  });

  it('closes every server, including ones with an open keep-alive connection', async () => {
    const server = await servers.serve((_req, res) => res.end('ok'));
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { connection: 'keep-alive' },
    });
    await response.text();

    await servers.closeAll();

    expect(server.listening).toBe(false);
    await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow();
  });

  it('closing twice is harmless', async () => {
    await servers.serve((_req, res) => res.end());

    await servers.closeAll();
    await expect(servers.closeAll()).resolves.toBeUndefined();
  });
});

describe('supertest specs', () => {
  const sourceRoot = join(__dirname, '..', '..');

  function specFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return specFiles(path);
      }
      return entry.name.endsWith('.spec.ts') ? [path] : [];
    });
  }

  it('only talk to servers bound to 127.0.0.1', () => {
    const offenders = specFiles(sourceRoot).filter((path) => {
      const source = readFileSync(path, 'utf8');
      return (
        /from 'supertest'/.test(source) &&
        !/LoopbackServers|listenOnLoopback/.test(source)
      );
    });

    expect(offenders.map((path) => path.slice(sourceRoot.length + 1))).toEqual(
      [],
    );
  });
});
