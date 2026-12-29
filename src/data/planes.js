// Aeroplanes and a helicopter, none of them after a real one, and the airlines that fly them. All sizes in metres.
// Places on a plane are counted from the point on the ground between its main wheels: u to the left, h up, f forward.

/** wb: main wheels to nose wheel. nose, tail: main wheels to either end. solid: what a car runs into, as boxes [u0, u1, h0, h1, f0, f1].
 *  taxi, app, touch, lift, climb: speeds in m/s. go, brake: how hard it gathers and loses speed on the runway. gs, up: steepness of the approach and of the climb. bank: tightest turn in the air. hw: room it needs on either side on the ground. */
export const PLANES = {
  jet: { name: 'Airliner', len: 33.6, span: 33, wb: 12.6, nose: 17.2, tail: 16.4, axis: 3.55, taxi: 13, app: 60, touch: 57, lift: 57, climb: 82, go: 3.4, brake: 3.4, gs: .062, up: .17, bank: 850, hw: 8.5, solid: [[-2, 2, 1.2, 5.4, -13, 16.6], [4.5, 6.7, .6, 2.9, 1.6, 5.8], [-6.7, -4.5, .6, 2.9, 1.6, 5.8], [2.2, 3.5, 0, 1.8, -.8, .8], [-3.5, -2.2, 0, 1.8, -.8, .8]] },
  prop: { name: 'Turboprop', len: 26, span: 26.6, wb: 9.8, nose: 12.6, tail: 13.4, axis: 2.3, taxi: 12, app: 50, touch: 47, lift: 46, climb: 64, go: 3.0, brake: 3.0, gs: .066, up: .15, bank: 620, hw: 6.5, solid: [[-1.7, 1.7, .5, 3.6, -10.5, 12.2], [3.2, 4.9, 1.0, 3.9, 1.4, 3.3], [-4.9, -3.2, 1.0, 3.9, 1.4, 3.3]] },
  hop: { name: 'Island hopper', len: 15.6, span: 18, wb: 4.5, nose: 6.9, tail: 8.7, axis: 1.72, taxi: 9, app: 36, touch: 32, lift: 31, climb: 60, go: 2.8, brake: 3.0, gs: .125, up: .135, bank: 370, hw: 5, solid: [[-.95, .95, .4, 2.7, -7, 6.7], [1.5, 2.1, 0, 1, -.45, .45], [-2.1, -1.5, 0, 1, -.45, .45]] },
  light: { name: 'Flying club', len: 8.2, span: 11, wb: 1.7, nose: 2.35, tail: 5.85, axis: 1.3, taxi: 6, app: 28, touch: 26, lift: 26, climb: 34, go: 2.2, brake: 2.2, gs: .09, up: .1, bank: 260, hw: 5.5, solid: [[-.62, .62, .4, 2.1, -4.8, 2.3], [.9, 1.3, 0, .6, -.3, .3], [-1.3, -.9, 0, .6, -.3, .3]] },
  heli: { name: 'Helicopter', len: 11.4, span: 10.8, wb: 1, nose: 2.7, tail: 7.6, axis: 1.5, app: 40, climb: 52, hw: 6.5, solid: [[-1, 1, .2, 2.7, -1.9, 2.7], [-.25, .25, 1.1, 2.2, -7.6, -1.9]] }
};

/** Airlines: letters in front of the flight number, body, lower body, tail, and the pattern of the livery. */
export const LINES = [
  { id: 'SO', name: 'Sorrel Air', a: '#f4f1e8', b: '#8e2f1c', c: '#f2b10e', kind: 0 },
  { id: 'NL', name: 'Northlight', a: '#14233f', b: '#0c1730', c: '#3fd0b0', kind: 1 },
  { id: 'GA', name: 'Gannet Airways', a: '#f6f5f0', b: '#1d2126', c: '#e9a63a', kind: 2 },
  { id: 'HF', name: 'Harbour Freight', a: '#e9e6de', b: '#2f6472', c: '#e2571e', kind: 3 },
  { id: 'IM', name: 'Island Mail', a: '#b52a1e', b: '#f1ead8', c: '#f1ead8', kind: 4 }
];
/** Colours of the flying club's machines: body, stripe. */
export const CLUB = [['#f4f2ea', '#c9361f'], ['#f1c21c', '#1c2026'], ['#e8ecef', '#1f5c8f'], ['#f3efe2', '#2f6b48'], ['#b52a1e', '#f1ead8']];
/** Where the flights go to and come from. */
export const TOWNS = ['Norhaven', 'St Calder', 'Ostmouth', 'Vellery', 'Harrow Sound', 'Linden Bay', 'Cape Merrow', 'Tarn City', 'Ferrant', 'Isle of Dray', 'Quillport', 'Sundry'];

/** The boxes of a plane at x, y, z with this heading, for World.addBox or as moving things. */
export function solids(t, x, y, z, yaw, kind = 'plane') { const s = Math.sin(yaw), c = Math.cos(yaw); return PLANES[t].solid.map(([u0, u1, h0, h1, f0, f1]) => { const u = (u0 + u1) / 2, f = (f0 + f1) / 2; return { x: x + c * u + s * f, z: z - s * u + c * f, yaw, hx: (u1 - u0) / 2, hz: (f1 - f0) / 2, y: y + h0, h: h1 - h0, kind, u, f, h0 }; }); }
