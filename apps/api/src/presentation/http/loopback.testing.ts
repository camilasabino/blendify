import { createServer, type RequestListener, type Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';

const LOOPBACK_HOST = '127.0.0.1';

// supertest connects to 127.0.0.1. Its default wildcard listen(0) can be handed a port that an unrelated
// process already holds on 127.0.0.1 only, and that process then answers the request.
export async function listenOnLoopback(app: INestApplication): Promise<void> {
  await app.listen(0, LOOPBACK_HOST);
}

// supertest listens on the wildcard again whenever address() is still null, so the bind must be awaited.
export class LoopbackServers {
  private readonly servers = new Set<Server>();

  async serve(handler: RequestListener): Promise<Server> {
    const server = createServer(handler);
    this.servers.add(server);
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, LOOPBACK_HOST, () => {
        server.off('error', reject);
        resolve();
      });
    });
    return server;
  }

  async closeAll(): Promise<void> {
    const servers = [...this.servers];
    this.servers.clear();
    await Promise.all(
      servers.map(
        (server) =>
          new Promise<void>((resolve) => {
            if (!server.listening) {
              resolve();
              return;
            }
            server.close(() => resolve());
            server.closeAllConnections();
          }),
      ),
    );
  }
}
