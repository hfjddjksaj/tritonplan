import type { Server } from 'node:http';
import { isFileUpload } from './guard';

/**
 * How long a request may take to arrive; answering it may take longer. Node has one such limit for the whole
 * server, and a file upload needs far more time than anything else should get. So the server's own limit is the
 * upload's, and every other request gets its shorter one here, which ends it the way Node would.
 */
export function limitRequestTime(server: Server, { requestMs, uploadMs }: { requestMs: number; uploadMs: number }): void {
  server.requestTimeout = uploadMs;
  server.on('request', (req, res) => {
    if (isFileUpload(req.method ?? '', (req.url ?? '').split('?')[0]!)) return;
    const timer = setTimeout(() => {
      if (req.complete) return;
      if (!res.headersSent) req.socket.write('HTTP/1.1 408 Request Timeout\r\nConnection: close\r\n\r\n');
      req.socket.destroySoon();
    }, requestMs);
    req.on('close', () => clearTimeout(timer));
  });
}
