// The airport on The Pan and the grass strip on Gull Key: pavement, buildings, where planes stand, and everything a car or a walker bumps into.
// Pure data and maths: the physics, the people, the flights and the renderer all read the same plan. All of it lies square to the compass:
// the runway runs east along +x, the terminal stands south of it with its front to the road.
import { clamp, lerp, hypot2, smooth, hash2 } from '../core/math.js';

/** The ground: height, paved rectangles [x0, x1, z0, z1] and how far their edge runs out onto the salt. tools/world/under.py levels it and holds the same numbers. */
export const Y = 7, PAVED = [[-1620, -892, 1107, 1158], [-1580, -950, 1158, 1214], [-1376, -1164, 1214, 1254], [-1386, -1154, 1270, 1312]], EDGE = 3.4, FLAT = .9; // EDGE: how far the concrete goes on beyond them; from FLAT on it slopes down to the salt
export const RUNWAY = { x0: -1625, x1: -885, z: 1090, hw: 17 }, TAXI = { z: 1150, hw: 7.5, links: [-1604, -1400, -1250, -906] };
/** The grass strip on Gull Key. */
export const STRIP = { x0: 1794, x1: 2084, z: 1950, y: 22.5, hw: 13, hut: { x: 1880, z: 1976.4, w: 15, d: 7.6, h: 3.1 }, stand: { x: 1926, z: 1973, yaw: -Math.PI / 2 } };
/** The terminal: one hall, open to walk through from the road to the apron. doors: ways in from the road; gates: ways out to the planes. w: how wide they are. */
export const HALL = { x0: -1370, x1: -1170, z0: 1213, z1: 1243, doors: [-1345, -1270, -1195], w: 5.4, gates: [-1361, -1334, -1284, -1234, -1184], gw: 3.4 };
/** Where airliners stand, nose to the terminal. gate: the number over the door. */
export const STANDS = [{ gate: 2, x: -1345, jet: 1 }, { gate: 3, x: -1295 }, { gate: 4, x: -1245, jet: 1 }, { gate: 5, x: -1195 }].map((s, k) => ({ ...s, k, z: 1206, yaw: 0 }));
/** Gate 1: the island hopper. It turns round on its stand and waits with its nose to the runway. */
export const HOPPER = { gate: 1, x: -1384, z: 1184.5, yaw: Math.PI };
export const PAD = { x: -1432, z: 1183, r: 10 };
export const TOWER = { x: -1112, z: 1234, h: 27.5, r: 3.5, cab: 5.4 };
/** Hangars: x and z of the middle, width, depth, height of the eaves and of the ridge, how far the doors are open. */
export const HANGARS = [{ x: -1532, w: 48, open: 0, name: 'Sorrel Air Engineering' }, { x: -1478, w: 48, open: 30, name: 'Pan Flying Club' }, { x: -1048, w: 46, open: 30, name: 'Harbour Freight' }, { x: -996, w: 46, open: 0, name: 'Harbour Freight' }].map(h => ({ ...h, z: 1194, d: 36, eave: 9.4, ridge: 13.2 }));
export const FIRE = { x: -1143, z: 1201, w: 26, d: 20, h: 7.4 };
/** Light over the sea in front of the runway: posts, and piles where the water starts. */
export const APPROACH = [-1641, -1692, -1722, -1752, -1782, -1812, -1842, -1872, -1902];
/** The roof of the terminal: a wave across the hall and another along it. */
export const roof = (x, z) => { const P = [[1204, 8.3], [1213, 9.7], [1228, 13.2], [1243, 9.6], [1254.6, 6.5]]; let i = 0; while (i < P.length - 2 && z > P[i + 1][0]) i++; const [z0, y0] = P[i], [z1, y1] = P[i + 1], m = i ? (y1 - P[i - 1][1]) / (z1 - P[i - 1][0]) : (y1 - y0) / (z1 - z0), n = i < P.length - 2 ? (P[i + 2][1] - y0) / (P[i + 2][0] - z0) : (y1 - y0) / (z1 - z0), h = z1 - z0, t = clamp((z - z0) / h, 0, 1), t2 = t * t, t3 = t2 * t; return Y + (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m * h + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * n * h + .75 * Math.cos((x + 1345) / 50 * Math.PI * 2); };
const inside = (x, z, [x0, x1, z0, z1], m = 0) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m;

export class Airport {
  constructor(world) { this.w = world; this.solids = []; this.rooms = []; }
  near(x, z, m = 0) { return x > -1640 - m && x < -870 + m && z > 1100 - m && z < 1330 + m; }
  /** On the airport's own ground? */
  on(x, z, m = 0) { if (!this.near(x, z, m)) return false; for (const r of PAVED) if (inside(x, z, r, m)) return true; return false; }
  /** Height of the pavement at this place, NaN beside it. Its edge ends level with the salt. */
  floor(x, z) { if (!this.near(x, z)) return NaN; let d = EDGE; for (const r of PAVED) d = Math.min(d, Math.max(r[0] - x, x - r[1], r[2] - z, z - r[3], 0)); return d >= EDGE ? NaN : d <= FLAT ? Y : lerp(Y, this.under(x, z), smooth(FLAT, EDGE, d)); }
  /** Where its edge ends. */
  under(x, z) { return Math.min(Y, this.w.terrain(x, z)) - .01; }
  /** In the terminal or a hangar: the room, or null. */
  room(x, y, z, m = 0) { if (y > Y + 14 || y < Y - 2 || !this.near(x, z, 10)) return null; for (const R of this.rooms) if (x > R.x0 - m && x < R.x1 + m && z > R.z0 - m && z < R.z1 + m) return R; return null; }
  /** What keeps the rain off here, see roofs.js. */
  get roofs() { return this.rooms.map(R => R.hall ? [(R.x0 + R.x1) / 2, 1229.3, 0, 25.3, (R.x1 - R.x0) / 2 + 1.5, Y - 1, Y + 15, true] /* with the canopies on both sides */ : [(R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2, 0, (R.z1 - R.z0) / 2, (R.x1 - R.x0) / 2, Y - 1, Y + R.h + 4, true]); }
  /** Keep a camera in the room of what it looks at. */
  hold(c, p, m = .5) { const R = this.room(p.x, p.y, p.z); if (!R) return false; c.x = clamp(c.x, R.x0 + m, R.x1 - m); c.z = clamp(c.z, R.z0 + (R.open ? -40 : m), R.z1 - m); if (c.z > R.z0) c.y = Math.min(c.y, Y + R.h - m); return true; }
  /** Is somebody at the airport, or at the strip on Gull Key? */
  at(x, z) { return x > -1650 && x < -880 && z > 1060 && z < 1315 ? 'pan' : x > STRIP.x0 - 12 && x < STRIP.x1 + 12 && Math.abs(z - 1962) < 32 ? 'gull' : ''; }

  /** Everything that stands here. Colliders go to the world, furniture and people to out; the renderer reads what is left in this. */
  build(out, { smash, put }) {
    const W = this.w, life = out.life, S = this.solids, wall = (x0, z0, x1, z1, h, kind = 'glass', y = Y) => W.addWall(x0, z0, x1, z1, y, h, kind);
    const box = (x0, x1, z0, z1, h, kind = 'stone', y = Y) => W.addBox({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw: 0, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, y: y === Y ? y - 1 : y, h: y === Y ? h + 1 : h, kind });
    /** Something with a look of its own: the renderer draws it by its type t. */
    const add = (t, x, z, yaw, hx, hz, h, o = {}) => { S.push({ t, x, z, yaw, y: Y, hx, hz, h, ...o }); if (hx) W.addBox({ x, z, yaw, hx, hz, y: (o.y ?? Y) - 1, h: h + 1, kind: o.kind || 'metal' }); };
    // nothing grows where planes roll, through a roof or in front of the lights
    { const P = W.plants, h = TOWER; for (let i = 0; i < (P?.n || 0); i++) { const x = P.x[i], z = P.z[i]; if (x < -1920 || x > -866 || z < 1062 || z > 1318) continue; if (x < -1640 ? Math.abs(z - RUNWAY.z) < 11 : z < 1217 || PAVED.some(r => inside(x, z, r, 3)) || inside(x, z, [h.x - 14, h.x + 12, h.z - 6, h.z + 16])) P.scale[i] = 0; } }
    const lamp = (x, y, z, r = 0, k = 1, c = 1, dim = false) => out.lamps.push({ x, y, z, r, c, k, dim }), thing = (t, x, z, v = 0, s = 1, k = 0) => smash(t, x, W.ground(x, z).y, z, v, s, k), H = HALL;

    // ---- the terminal: glass fronts with doors in them, solid ends
    const front = (z, holes, w, x0 = H.x0, x1 = H.x1) => { let x = x0; for (const h of [...holes].sort((a, b) => a - b)) { wall(x, z, h - w / 2, z, 8.5); x = h + w / 2; } wall(x, z, x1, z, 8.5); };
    front(H.z1, H.doors, H.w); front(H.z0, H.gates, H.gw); for (const x of [H.x0, H.x1]) box(x - .25, x + .25, H.z0, H.z1, 9, 'stone'); this.rooms.push({ x0: H.x0, x1: H.x1, z0: H.z0, z1: H.z1, h: 8.6, hall: 1 });
    for (const x of H.doors) for (const s of [-1.35, 0, 1.35]) add('bollard', x + s, 1245.6, 0, .11, .11, .95, { kind: 'stone' }); for (const x of H.gates) for (const s of [-.75, .75]) add('bollard', x + s, 1211.4, 0, .11, .11, .95, { kind: 'stone' });
    this.columns = []; for (let x = H.x0 + 12.5; x < H.x1 - 5; x += 25) for (const z of [1217.6, 1238.4]) { this.columns.push([x, z]); box(x - .3, x + .3, z - .3, z + .3, 9); } for (let x = H.x0 + 12.5; x < H.x1; x += 25) { this.columns.push([x, 1252.4]); box(x - .18, x + .18, 1252.22, 1252.58, 7); }
    // check-in, the desk of the island hopper, the café in the middle, the luggage belt
    this.desks = []; const desk = (x, z, w, t, o = {}) => { this.desks.push({ x, z, w, t, ...o }); box(x - w / 2, x + w / 2, z - .4, z + .4, 1.1, 'wood'); };
    for (let k = 0; k < 6; k++) desk(-1351 + k * 8, 1230.6, 3.4, 'check', { air: k >> 1 }); box(-1356, -1306, 1228.0, 1228.4, 3.4); desk(-1231, 1230.6, 5.2, 'hop'); box(-1235, -1221, 1228.0, 1228.4, 3.4); desk(-1224.6, 1230.6, 3.4, 'hire');
    desk(-1270, 1230.9, 15, 'cafe'); box(-1278, -1262, 1227.9, 1228.4, 3.2); this.belt = { x: -1200, z: 1231.2, a: 12.4, r: 1.75 }; box(-1214.2, -1185.8, 1229.2, 1233.2, .5, 'metal');
    const seller = (x, z, n, role, o = {}) => life.sell.push({ x, z, yaw: 0, role, o: null, kind: 'kiosk', q: Array.from({ length: n }, (_, i) => ({ x: x + [0, .12, -.1, .06][i % 4], z: z + 1.75 + i * 1.02, yaw: Math.PI })), ...o });
    seller(-1351, 1229.7, 3, 'office'); seller(-1335, 1229.7, 3, 'office'); seller(-1319, 1229.7, 2, 'office'); seller(-1231, 1229.7, 2, 'office'); seller(-1274, 1229.95, 3, 'chef'); seller(-1267, 1229.95, 2, 'vendor');
    const cafe = (x, z, g) => { add('table', x, z, 0, .3, .3, .74, { kind: 'wood' }); for (let q = 0; q < 3; q++) { const t = g + q * 2.1, cx = x + Math.sin(t) * .98, cz = z + Math.cos(t) * .98, o = thing('chair', cx, cz, t + Math.PI); life.seats.push({ x: cx, z: cz, yaw: t + Math.PI, h: .46, cafe: 1, o, t: [x, z, .74, .40] }); } };
    for (const [x, z, g] of [[-1293.4, 1230.4, .4], [-1292.8, 1233.4, 1.6], [-1289, 1231.6, 2.6], [-1251.2, 1230.3, .9], [-1247.4, 1231.8, 2.0], [-1250.6, 1233.5, .2]]) cafe(x, z, g);
    // waiting for the plane: rows of seats back to back, half of them looking out at the apron
    this.rows = []; const row = (x, z, yaw) => { this.rows.push([x, z, yaw]); const c = Math.cos(yaw), s = Math.sin(yaw), o = { t: 'bench', x, z }; W.addBox({ x: x - s * .13, z: z - c * .13, yaw, hx: 1.2, hz: .17, y: Y - 1, h: 1.86, kind: 'metal' }); /* room for the feet of whoever gets up */ for (const u of [-.87, -.29, .29, .87]) life.seats.push({ x: x + c * u, z: z - s * u, yaw, h: .45, o }); };
    for (const [a, b] of [[-1357, -1316], [-1305, -1266], [-1254, -1216], [-1204, -1184]]) for (let x = a + 1.6; x < b - 1; x += 3.1) { row(x, 1220.6, Math.PI); row(x, 1221.9, 0); }
    const bench = (x, z, v, y) => { const o = y === undefined ? thing('bench', x, z, v) : smash('bench', x, y, z, v), c = Math.cos(v), s = Math.sin(v); for (const u of [-.55, .1, .65]) life.seats.push({ x: x + c * u, z: z - s * u, yaw: v, h: .45, o }); };
    for (const x of [-1352, -1312, -1292, -1248, -1226, -1188]) bench(x, 1241.9, Math.PI); for (const x of [-1356, -1318, -1296, -1218, -1186]) bench(x, 1244.6, 0); for (const x of [-1333.6, -1306, -1284, -1258, -1206]) thing('planter', x, 1245.0, 0); for (const x of [-1362, -1300, -1244, -1178]) thing('bin', x, 1241.6, 0); for (const x of [-1328, -1264, -1201]) thing('bin', x, 1245.0, 0);
    const case_ = (x, z, v, k) => thing('luggage', x, z, v, 1, k); for (let k = 0; k < 26; k++) { const a = hash2(k, 5), b = hash2(k, 9), c = hash2(k, 13); case_(lerp(-1358, -1182, (k + a * .6) / 26), b < .5 ? 1219.75 : 1222.8, c * 3, k); } for (const [x, z] of [[-1350.2, 1232.4], [-1334.3, 1232.5], [-1334.2, 1233.6], [-1318.2, 1232.4], [-1257, 1246.6], [-1254.6, 1247.4], [-1336, 1246.4]]) case_(x, z, x * 7 % 3, (x * 13 | 0) & 3);

    for (const z of [1220, 1236]) for (let k = 0; k < 8; k++) lamp(H.x0 + 12.5 + k * 25, Y + 5.4, z, 14, .8, 1, true);
    // people: along the front, through the doors, between the desks and along the windows
    const way = (P, r, w = 1) => life.ways.push({ P, r, w }), X0 = -1361, X1 = -1179; way([[X0, 1248.2], [X1, 1248.2]], 1.3, 1.0); for (const x of H.doors) way([[x, 1248.2], [x, 1236.6]], 1.3, .8); way([[X0, 1236.6], [X1, 1236.6]], 1.4, 1.1); for (const x of [X0, -1301.5, -1239.6, X1]) way([[x, 1236.6], [x, 1225.6]], 1.0, .5);
    way([[X0, 1225.6], [X1, 1225.6]], 1.2, .8); for (const x of [X0, -1310.5, -1260, -1210, X1]) way([[x, 1225.6], [x, 1215.6]], 1.0, .4); way([[X0, 1215.6], [X1, 1215.6]], .9, 1.0);
    for (const [x, z, n] of [[-1322, 1239.8, 3], [-1281, 1240.4, 2], [-1258, 1240, 3], [-1216, 1240.2, 2], [-1307.6, 1223, 2], [-1257, 1218.4, 2], [-1207.4, 1219, 3], [-1323, 1246.2, 2], [-1240, 1246, 3]]) life.talk.push({ x, z, yaw: 0, n }); life.view ||= []; for (let x = -1366; x < -1174; x += 4.3) if (!H.gates.some(g => Math.abs(g - x) < 3.2) && hash2(x | 0, 3) < .62) life.view.push({ x, z: 1213.75, yaw: Math.PI + (hash2(x | 0, 8) - .5) * .7 });

    // ---- kerbside: taxis in a row, facing the way the lane beside them runs
    this.rank = []; for (let k = 0; k < 6; k++) { const x = -1256 + k * 6.6; this.rank.push(x); if (hash2(k, 21) < .85) out.parked.push({ x, y: Y, z: 1251.6, yaw: -Math.PI / 2, seed: 9100 + k * 31, id: 'cab', kerb: false, flat: 1 }); }
    // ---- the car park: two double rows
    this.kerb = { x: -1270, z: 1276, yaw: 0 }; this.bays = []; for (const [z, v] of [[1276, 0], [1288.2, Math.PI], [1293.6, 0], [1305.8, Math.PI]]) for (let k = 0; k < 72; k++) { const x = -1367.2 + k * 2.7; if (k % 24 === 23) continue; this.bays.push([x, z, v]); const q = hash2(k + z, 31); if (z < 1277 && Math.abs(x + 1270) < 4.2) continue; /* three places by the crossing stay free: this.kerb */ if (q < .34 + (Math.abs(x + 1270) < 34 ? .3 : 0) && z < 1300 || q < .14) out.parked.push({ x, y: Y, z, yaw: v + (hash2(k, z | 0) < .3 ? Math.PI : 0), seed: 9300 + this.bays.length * 17, kerb: false, flat: 1 }); }
    for (let k = 0; k < 3; k++) for (const z of [1276, 1288.2, 1293.6, 1305.8]) { const x = -1367.2 + (k * 24 + 23) * 2.7; (out.inst.cityTree ||= []).push([x, Y - .1, z, k * 2.1 + z, .8, 9]); } for (let k = 0; k < 6; k++) { const x = -1351 + k * 32.4; put('lamp', x, Y, 1290.9, 0, 1, 1); lamp(x, Y + 7, 1290.9, 18); } for (let k = 0; k < 7; k++) { const x = -1352 + k * 27.3; lamp(x, Y + 6.2, 1249.5, 13, .75); }

    // ---- hangars: three walls, and two doors that slide apart
    for (const h of HANGARS) { const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, z0 = h.z - h.d / 2, z1 = h.z + h.d / 2; for (const x of [x0, x1]) box(x - .35, x + .35, z0, z1, h.eave, 'metal'); box(x0, x1, z1 - .35, z1 + .35, h.eave, 'metal'); if (h.open) { box(x0, h.x - h.open / 2, z0 - .5, z0 + .2, h.eave, 'metal'); box(h.x + h.open / 2, x1, z0 - .5, z0 + .2, h.eave, 'metal'); this.rooms.push({ x0, x1, z0, z1, h: h.eave, open: 1 }); } else box(x0, x1, z0 - .5, z0 + .2, h.eave, 'metal'); lamp(h.x, Y + h.eave + .6, z0 - 2, 20, .9); if (h.open) lamp(h.x, Y + 6, h.z, 22, .9); }
    box(FIRE.x - FIRE.w / 2, FIRE.x + FIRE.w / 2, FIRE.z - FIRE.d / 2, FIRE.z + FIRE.d / 2, FIRE.h); add('engine', FIRE.x - 6.5, 1184.6, Math.PI, 1.45, 4.6, 3.4); lamp(FIRE.x, Y + 7, 1188, 18, .8);
    { const t = TOWER; box(t.x - t.r, t.x + t.r, t.z - t.r, t.z + t.r, 34); box(t.x - 11, t.x + 9, t.z + 4, t.z + 13, 4.4); lamp(t.x, Y + 5, t.z - 6, 14, .7); }
    // ---- the apron: floodlights, tanks, bridges to the jets, and what the ground crew left standing
    this.masts = [-1562, -1446, -1412, -1320, -1270, -1220, -1166, -1076, -958].map(x => { const z = x < -1370 && x > -1450 ? 1211 : x === -1166 ? 1209 : 1210.8; box(x - .3, x + .3, z - .3, z + .3, 18, 'pole'); lamp(x, Y + 18, z - 1.2, 42, 1.15, 2); return [x, z]; });
    for (const z of [1194, 1200.6, 1207.2]) add('tank', -1452 + 6 + 8.4, z, Math.PI / 2, 1.7, 4.6, 3.8, { kind: 'metal' }); this.bridges = STANDS.filter(s => s.jet).map(s => { const x = s.x + 14, c = { x: s.x + 2.9, z: s.z - 5.2, X: x, Z: 1211.2 }; box(x - .4, x + .4, 1208.2, 1209, 3.2, 'metal'); box(s.x + 6.2, s.x + 7, 1202.6, 1203.4, 3.0, 'metal'); return c; });
    add('train', -1320, 1206, Math.PI / 2, .85, 1.6, 1.7, { n: 0 }); for (let k = 0; k < 3; k++) add('cart', -1323.8 - k * 3.3, 1206, Math.PI / 2, .85, 1.35, 1.7, { n: k }); for (let k = 0; k < 2; k++) add('cart', -1221.4 - k * 3.4, 1206.8, Math.PI / 2, .85, 1.35, 1.7, { n: k + 5 }); add('stairs', -1266, 1205, .5, 1.1, 3.2, 3.6); add('belt', -1272.6, 1204, -.3, 1.0, 3.4, 1.5); add('stairs', -1172.6, 1190, 0, 1.1, 3.2, 3.6);
    add('bowser', -1424, 1205.5, Math.PI / 2, 1.3, 4.4, 3.1); for (const [x, z, v, n] of [[-971, 1168, 0, 0], [-968.2, 1168, 0, 1], [-965.4, 1168.3, .1, 2], [-971, 1171.6, 0, 3], [-960, 1178, 1.2, 4], [-956.4, 1185, .05, 5]]) add('unit', x, z, v, 1.2, 1.2, 1.65, { n });
    for (const s of STANDS) for (const [u, f] of [[-3, 2.6], [3, 2.6]]) thing('cone', s.x + u, s.z + f, 0, .8); for (const [x, z] of [[-1411.5, 1172], [-1370.6, 1196], [-1441, 1196], [-1423, 1196], [-1160, 1180], [-1130, 1180]]) thing('cone', x, z, 0, .8); for (const [x, z] of [[-1508.6, 1181], [-1450, 1182.4], [-1077, 1181.6], [-1076, 1184], [-1019.4, 1182.2]]) thing('barrel', x, z); for (const [x, z, k] of [[-1068, 1206, 0], [-1066.4, 1205, 1], [-1067, 1203, 0], [-1030, 1207, 1], [-1031.6, 1207.4, 0], [-1498, 1208, 0], [-1496.6, 1208, 1]]) thing('crate', x, z, k * .3);
    // ---- the fence between the buildings, with a gap on either side of the terminal to drive through
    for (const [a, b] of [[-1583, -1557], [-1453, -1412], [-1394, -1376], [-1163.4, -1157], [-1129, -1119], [-1104, -1098], [-1080, -1072], [-972, -948]]) { const n = Math.max(1, Math.round((b - a) / 3)), d = (b - a) / n; for (let k = 0; k < n; k++) thing('mesh', a + d * (k + .5), 1214.6, Math.PI / 2, d / 3); } this.gates = [[-1412, -1394], [-1098, -1080]];
    // ---- lights in front of the runway, on posts in the sea; a sock that shows the wind
    this.posts = APPROACH.map(x => { const g = W.terrain(x, RUNWAY.z); box(x - .35, x + .35, RUNWAY.z - .35, RUNWAY.z + .35, 1.2 + Y - Math.min(g, Y), 'pole', Math.min(g, Y) - 1); return { x, g }; }); this.socks = [[-1590, 1118, Y], [1800, 1930, STRIP.y]]; for (const [x, z, y] of this.socks) W.addBox({ x, z, yaw: 0, hx: .12, hz: .12, y: y - 1, h: 7, kind: 'pole' });

    this.boards = TAXI.links.flatMap(x => [[x - 11.4, 1117.6], [x + 11.4, 1117.6]]); for (const [x, z] of this.boards) W.addBox({ x, z, yaw: 0, hx: 2.1, hz: .12, y: Y - 1, h: 2.25, kind: 'metal' });

    // ---- Gull Key: a hut with a terrace, a pump, markers along the grass, a place to leave the car
    { const s = STRIP, h = s.hut, y = s.y; box(h.x - h.w / 2, h.x + h.w / 2, h.z - h.d / 2, h.z + h.d / 2, h.h + 1.4, 'wood', y - .6); const g = (x, z) => W.terrain(x, z); for (const x of [h.x - 4.6, h.x + 1.2, h.x + 5.4]) bench(x, h.z - h.d / 2 - .95, Math.PI, y + .02); thing('planter', h.x - 7.4, h.z - 5.2); thing('bin', h.x + 7.8, h.z - 4.6); this.pump = [1897, 1975.6]; W.addBox({ x: 1897, z: 1975.6, yaw: 0, hx: .5, hz: .4, y: y - 1, h: 2.8, kind: 'metal' });
      this.marks = []; for (let x = s.x0; x <= s.x1; x += 29) for (const q of [-1, 1]) this.marks.push([x, g(x, s.z + q * (s.hw + .8)), s.z + q * (s.hw + .8)]); for (const [x, y_, z] of this.marks) lamp(x, y_ + .3, z, 4, .5, 1); lamp(h.x, y + 3.4, h.z - 5, 15, .8); lamp(1984, y + 5, 1975, 13, .6); this.park = { x: 1987.9, z: 1976.5, yaw: 0 };
      for (let k = 0; k < 7; k++) { const x = 1974 + k * 3.1; if (k !== 4 && k !== 5 && hash2(k, 44) < .5) out.parked.push({ x, y: W.ground(x, 1976.5).y, z: 1976.5, yaw: 0, seed: 9900 + k * 7, kerb: false, flat: 1 }); } for (let k = 0; k < 10; k++) thing('picket', h.x - 8 - k * 2.1, 1980.6, Math.PI / 2); way([[h.x - 9, h.z - 6.2], [h.x + 40, h.z - 7]], 1.0, .35); life.talk.push({ x: h.x + 3, z: h.z - 6.8, yaw: 0, n: 2 }); }
    /** Aeroplanes that stay where they are. */
    this.still = [{ t: 'light', x: -1488, z: 1196, yaw: Math.PI + .3, k: 0, y: Y }, { t: 'light', x: -1470, z: 1199, yaw: Math.PI - .4, k: 1, y: Y }, { t: 'light', x: -1090, z: 1194, yaw: Math.PI - .5, k: 2, y: Y }, { t: 'light', x: -1090, z: 1176, yaw: Math.PI - .5, k: 3, y: Y }, { t: 'light', x: 1850, z: 1974, yaw: Math.PI + .25, k: 1, y: STRIP.y }, { t: 'light', x: 1836, z: 1974.6, yaw: Math.PI + .1, k: 0, y: STRIP.y }, { t: 'prop', x: -1048, z: 1203, yaw: Math.PI, k: 3, y: Y }]; this.still.forEach(p => { p.y = p.y === Y ? Y : W.terrain(p.x, p.z); });
    this.hung = { t: 'light', x: -1270, z: 1221.4, y: Y + 7.4, yaw: .7, pitch: .12, roll: -.22, k: 4 }; return this;
  }
}
