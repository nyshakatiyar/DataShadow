// Talks to the Web Worker. All exact-value maths happens off the main thread, on the device.
let worker;
let nextId = 1;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./workers/compute.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, ...result } = e.data;
      pending.get(id)?.(result);
      pending.delete(id);
    };
  }
  return worker;
}

export function runLocalCompute(values, decisions) {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    getWorker().postMessage({ id, values, decisions });
  });
}