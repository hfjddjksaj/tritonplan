// The server in a process of its own, for the memory test in upload-routes.test.ts. Told to watch, it follows its
// own memory; told to report, it says how far that rose above where it began.
import type { AddressInfo } from 'node:net';
import { start } from '../start';

const { server } = start((deps) => {
  // The test is about memory: whether this machine has 8 GB of disk free must not decide it.
  deps.freeBytes = () => 40e9;
  return undefined;
});
server.on('listening', () => process.send!({ port: (server.address() as AddressInfo).port }));

let began = 0;
let peak = 0;
process.on('message', (what) => {
  if (what === 'watch') {
    began = peak = process.memoryUsage.rss();
    setInterval(() => (peak = Math.max(peak, process.memoryUsage.rss())), 5);
  } else {
    process.send!({ grownBy: Math.max(peak, process.memoryUsage.rss()) - began });
  }
});
