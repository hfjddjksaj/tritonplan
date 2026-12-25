import { resolve } from 'node:path';
import { freeBytesAt } from '../gallery/files';
import { convertQueue } from './loop';
import { createRun } from './run';

const queueDir = process.env.TP_GALLERY_QUEUE;
if (!queueDir) throw new Error('TP_GALLERY_QUEUE is not set');
const stop = new AbortController();
process.on('SIGTERM', () => stop.abort());
const dir = resolve(queueDir);
await convertQueue(dir, createRun(stop.signal), stop.signal, () => freeBytesAt(dir));
