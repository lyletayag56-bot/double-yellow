// The list of things that have to be synthesised, and one function that does any of them a step at a time.
import { buildEngineBank, LAYOUT_IDS, BANK_IDS } from './engines.js';
import { buildShot, buildLoop, buildBody, SHOT_IDS, LOOP_IDS } from './sounds.js';

/** Generator for a job: { kind:'shot'|'loop'|'bank'|'body', id }. Returns plain data, ready to post between threads. */
export function* job({ kind, id, opt }) {
  if (kind === 'shot') return yield* buildShot(id);
  if (kind === 'loop') return yield* buildLoop(id);
  if (kind === 'body') return buildBody(id, opt);
  return yield* buildEngineBank(id);
}
/** Buffers to hand over instead of copying. */
export const transferList = r => (r.loops ? r.loops.map(l => l.data.buffer) : r.channels.map(c => c.buffer));
export { LAYOUT_IDS, BANK_IDS, SHOT_IDS, LOOP_IDS };
