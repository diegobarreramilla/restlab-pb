import { createReadStream } from 'fs';
import { createServer, type RequestListener } from 'http';
import type { AddressInfo } from 'net';
import { once } from 'events';

export const startLocalServer = async (handler?: RequestListener) => {
  const server = createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');

  return {
    server,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    }
  };
};

/** Serves one file at `urlPath` (every other path is a 404); `url` is the full address of that file. */
export const serveFile = async (urlPath: string, filePath: string, contentType: string) => {
  const local = await startLocalServer((req, res) => {
    if (req.url !== urlPath) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    createReadStream(filePath).pipe(res);
  });

  return { url: `${local.url}${urlPath}`, close: local.close };
};
