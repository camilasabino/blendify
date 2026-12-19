import type { Response } from 'express';
import { request, type ClientRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { currentCancellationSignal } from '@/application/services/generation-cancellation';
import { waitUntil } from '@/wait-until.testing';
import { cancelOnClientDisconnect } from './client-disconnect';
import { LoopbackServers } from './loopback.testing';

describe('cancelOnClientDisconnect over a real connection', () => {
  const servers = new LoopbackServers();

  afterEach(() => servers.closeAll());

  function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  async function serve(options: { delayStart?: Promise<void> } = {}) {
    const work = deferred();
    const seen: { signal?: AbortSignal; closed: boolean } = { closed: false };
    const server: Server = await servers.serve((_req, res) => {
      res.once('close', () => {
        seen.closed = true;
      });
      void (async () => {
        await options.delayStart;
        await cancelOnClientDisconnect(res as Response, async () => {
          seen.signal = currentCancellationSignal();
          res.write('progress\n');
          await work.promise;
          res.end('result\n');
        });
      })();
    });
    const { port } = server.address() as AddressInfo;
    return { seen, finish: work.resolve, port };
  }

  function send(port: number): ClientRequest {
    const call = request({ host: '127.0.0.1', port, method: 'POST' });
    call.on('error', () => undefined);
    call.end('{"request":"body"}');
    return call;
  }

  it('cancels when the client leaves before the response is complete', async () => {
    const { seen, finish, port } = await serve();
    const call = send(port);
    await waitUntil(() => seen.signal !== undefined, 'the work to start');
    expect(seen.signal?.aborted).toBe(false);

    call.destroy();
    await waitUntil(() => seen.signal?.aborted === true, 'the cancellation');
    finish();
  });

  it('does not cancel a response that completes normally', async () => {
    const { seen, finish, port } = await serve();
    const call = send(port);
    const body = new Promise<string>((resolve) => {
      call.on('response', (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (text += chunk));
        res.on('end', () => resolve(text));
      });
    });
    await waitUntil(() => seen.signal !== undefined, 'the work to start');

    finish();

    await expect(body).resolves.toBe('progress\nresult\n');
    await waitUntil(() => seen.closed, 'the response to close');
    expect(seen.signal?.aborted).toBe(false);
  });

  it('cancels work whose client had already left when it started', async () => {
    const start = deferred();
    const { seen, finish, port } = await serve({ delayStart: start.promise });
    const call = send(port);
    await new Promise((resolve) => setTimeout(resolve, 50));
    call.destroy();
    await waitUntil(() => seen.closed, 'the connection to close');

    start.resolve();
    await waitUntil(() => seen.signal !== undefined, 'the work to start');

    expect(seen.signal?.aborted).toBe(true);
    finish();
  });
});
