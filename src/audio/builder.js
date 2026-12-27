// Job queue for sound building. Uses up to two module workers; if workers are missing, blocked or die, the same
// jobs run on the main thread in short slices so the page never hangs.
import { job } from './jobs.js';

const SLICE = 9; // ms of main-thread work before giving the page a turn
const pause = () => new Promise(r => { if (typeof MessageChannel === 'undefined') return setTimeout(r, 0); const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

export class Builder {
  constructor({ workers = 2 } = {}) {
    this.queue = []; this.cache = new Map(); this.done = 0; this.total = 0; this.threads = []; this.local = false; this.serial = 0; this.closed = false;
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    if (typeof Worker === 'undefined' || !workers) this.local = true;
    else for (let i = 0; i < Math.min(workers, Math.max(1, cores - 2)); i++) this._spawn();
    if (!this.threads.length) this.local = true;
  }
  _spawn() {
    let w; try { w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module', name: 'dy-audio' }); } catch { return; }
    const t = { w, job: null, alive: false };
    const fail = () => { if (t.dead) return; t.dead = true; clearTimeout(t.timer); this.threads = this.threads.filter(x => x !== t); try { w.terminate(); } catch { /* already gone */ } if (t.job) this.queue.unshift(t.job); t.job = null; if (!this.threads.length) this.local = true; this._pump(); };
    w.onmessage = e => {
      const m = e.data; if (m.hello) { t.alive = true; clearTimeout(t.timer); this._pump(); return; }
      const j = t.job; t.job = null; if (j && j.n === m.n) { if (m.error) { console.warn('audio job failed', j.spec, m.error); j.fail(new Error(m.error)); } else j.ok(m.out); this.done++; }
      this._pump();
    };
    w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); fail(); }; w.onmessageerror = fail;
    t.timer = setTimeout(fail, 6000); this.threads.push(t);
  }
  /** Ask for a job once; later calls share the promise. Lower priority numbers run first and can jump the queue. */
  get(kind, id, priority = 5, opt) {
    const key = kind + ':' + id; let e = this.cache.get(key);
    if (!e) {
      e = { key, spec: { kind, id, opt }, priority, n: ++this.serial };
      e.promise = new Promise((ok, fail) => { e.ok = ok; e.fail = fail; }); e.promise.catch(() => {});
      this.cache.set(key, e); this.queue.push(e); this.total++; Promise.resolve().then(() => this._pump());
    } else if (priority < e.priority) e.priority = priority;
    return e.promise;
  }
  /** Move a queued job forward. */
  raise(kind, id, priority) { const e = this.cache.get(kind + ':' + id); if (e && priority < e.priority) e.priority = priority; }
  /** Forget a finished job's raw data once it has been copied into an AudioBuffer. */
  drop(kind, id) { this.cache.delete(kind + ':' + id); }
  _next() { let b = -1; for (let i = 0; i < this.queue.length; i++) if (b < 0 || this.queue[i].priority < this.queue[b].priority) b = i; return b < 0 ? null : this.queue.splice(b, 1)[0]; }
  _pump() {
    if (this.closed) return;
    for (const t of this.threads) if (t.alive && !t.job && this.queue.length) { t.job = this._next(); t.w.postMessage({ n: t.job.n, spec: t.job.spec }); }
    if (this.local && !this.running && this.queue.length) this._runLocal();
    if (!this.queue.length && !this.running && this.threads.every(t => !t.job)) for (const f of (this.idle || []).splice(0)) f();
  }
  async _runLocal() {
    this.running = true;
    for (let e; !this.closed && (e = this._next());) {
      try { const g = job(e.spec); let r, t = performance.now(); while (!(r = g.next()).done) if (performance.now() - t > SLICE) { await pause(); t = performance.now(); } e.ok(r.value); }
      catch (err) { console.warn('audio job failed', e.spec, err); e.fail(err); }
      this.done++; await pause();
    }
    this.running = false; this._pump();
  }
  /** Resolves when nothing is queued or running. */
  whenIdle() { return new Promise(r => { (this.idle = this.idle || []).push(r); Promise.resolve().then(() => this._pump()); }); }
  close() { this.closed = true; for (const t of this.threads) { clearTimeout(t.timer); t.w.terminate(); } this.threads = []; }
}
