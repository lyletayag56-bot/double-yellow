// Runs sound-building jobs off the main thread. See builder.js for the other end.
import { job, transferList } from './jobs.js';
self.onmessage = e => {
  const { n, spec } = e.data;
  try {
    const g = job(spec); let r; do r = g.next(); while (!r.done);
    self.postMessage({ n, out: r.value }, transferList(r.value));
  } catch (err) { self.postMessage({ n, error: String((err && err.stack) || err) }); }
};
self.postMessage({ hello: true });
