import { resolve } from 'node:path';
import { convertQueue } from './loop';
import { createRun } from './run';

const queueDir = process.env.TP_GALLERY_QUEUE;
if (!queueDir) throw new Error('TP_GALLERY_QUEUE is not set');
const stop = new AbortController();
process.on('SIGTERM', () => stop.abort());
await convertQueue(resolve(queueDir), createRun(stop.signal), stop.signal);
