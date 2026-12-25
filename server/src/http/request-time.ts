import type { IncomingMessage, Server } from 'node:http';
import { isFileUpload } from './guard';

const isUpload = (req: IncomingMessage): boolean => isFileUpload(req.method ?? '', (req.url ?? '').split('?')[0]!);

/**
 * How long a request may take to arrive; answering it may take longer. Node has one such limit for the whole
 * server, and a file upload needs far more time than anything else should get. So the server's own limit is the
 * upload's, and every other request gets its shorter one here, which ends it the way Node would.
 */
export function limitRequestTime(server: Server, { requestMs, uploadMs }: { requestMs: number; uploadMs: number }): void {
  server.requestTimeout = uploadMs;
  server.on('request', (req, res) => {
    if (isUpload(req)) return;
    const timer = setTimeout(() => {
      if (req.complete) return;
      if (!res.headersSent) req.socket.write('HTTP/1.1 408 Request Timeout\r\nConnection: close\r\n\r\n');
      req.socket.destroySoon();
    }, requestMs);
    req.on('close', () => clearTimeout(timer));
  });
}

/**
 * Follows the uploads on a server. The function it returns closes the connection of each that is still arriving,
 * and of any that begins afterwards on a connection kept open; one that has arrived whole is left to finish.
 */
export function trackUploads(server: Server): () => void {
  const uploads = new Set<IncomingMessage>();
  let ended = false;
  server.on('request', (req) => {
    if (!isUpload(req)) return;
    if (ended) return void req.destroy();
    uploads.add(req);
    req.on('close', () => uploads.delete(req));
  });
  return () => {
    ended = true;
    for (const req of uploads) if (!req.complete) req.destroy();
  };
}
