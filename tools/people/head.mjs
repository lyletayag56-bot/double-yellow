// The head: skull, face, ears and neck as one soft solid. Metres, bind pose, x to the person's left, z forward.
import { cap, ell, uni, cut } from '../cars/lib/soft.mjs'; import { smin, smax } from '../cars/lib/math.mjs';
export const EY = 1.662; // height of the eyes of the 1.78 m base body
const h = (x, y, z) => [x, y + EY, z], H = Math.hypot;
export const skull = uni(.030, ell(h(0, .033, -.010), [.0765, .0835, .0985]), ell(h(0, -.004, .024), [.0655, .076, .0700]));
const jaw = uni(.026, cap(h(.052, -.030, .004), h(.0485, -.066, .012), .0150, .0155), cap(h(.0485, -.066, .012), h(.017, -.1015, .064), .0155, .0150), ell(h(.006, -.1005, .0700), [.0190, .0170, .0190]), ell(h(0, -.066, .040), [.047, .036, .046]));
const cheek = uni(.02, ell(h(.041, -.024, .055), [.027, .026, .026]), ell(h(.030, -.056, .062), [.026, .030, .024]), ell(h(.058, -.012, .030), [.014, .015, .030]), ell(h(.0440, -.0480, .0340), [.0215, .0330, .0330])); // the last one fills the hollow between cheekbone and jaw
const brow = uni(.012, cap(h(.010, .0195, .0835), h(.036, .0220, .0735), .0100, .0088), ell(h(0, .040, .074), [.045, .034, .020]));
const nose = uni(.0085, cap(h(0, .008, .0835), h(0, -.030, .1060), .0070, .0078), ell(h(0, -.0385, .1100), [.0098, .0092, .0112]), ell(h(.0098, -.0425, .0990), [.0070, .0072, .0098]), cap(h(0, -.046, .1045), h(0, -.054, .0900), .0042, .0050));
const mouth = uni(.010, ell(h(0, -.0660, .0790), [.0290, .0220, .0190]), ell(h(0, -.0690, .0925), [.0215, .0052, .0068]), ell(h(.0060, -.0672, .0935), [.0110, .0042, .0062]));
const lower = ell(h(0, -.0790, .0905), [.0185, .0060, .0072]);
const ear = cut(uni(.006, ell(h(.0800, -.006, -.010), [.0080, .0300, .0185], .16), ell(h(.0770, -.028, -.003), [.0065, .0110, .0100])), uni(.004, ell(h(.0885, -.002, -.009), [.0070, .0200, .0110], .16)), .006);
const neck = uni(.03, cap(h(0, -.235, -.045), h(0, -.040, -.022), .0570, .0530), cap(h(.050, -.215, .012), h(.050, -.060, -.020), .016, .013), cap(h(0, -.120, .010), h(0, -.200, -.002), .030, .036));
/** bib: the bit of chest seen in an open collar, ending inside the clothes. */
const bib = uni(.05, ell(h(0, -.300, -.030), [.150, .095, .085]), cap(h(.026, -.212, -.046), h(.088, -.250, -.036), .036, .032));
export const face = (x, y, z) => {
  x = Math.abs(x); let v = smin(skull(x, y, z), jaw(x, y, z), .030); v = smin(v, cheek(x, y, z), .022); v = smin(v, brow(x, y, z), .016);
  v = smax(v, -ell(h(.0325, -.001, .0965), [.0230, .0135, .0185])(x, y, z), .016); // eye sockets
  v = smin(v, ell(h(.0320, -.0025, .0655), [.0160, .0145, .0150])(x, y, z), .004); // eyeballs behind their lids
  v = smin(v, nose(x, y, z), .010); v = smin(v, mouth(x, y, z), .012); v = smin(v, lower(x, y, z), .0055);
  v = smax(v, -(cap(h(0, -.0738, .1010), h(.0215, -.0742, .0905), .0026, .0016)(x, y, z)), .0035); v = smax(v, -ell(h(.0055, -.0500, .1050), [.0034, .0040, .0055])(x, y, z), .003); // lips part, nostrils
  v = smax(v, -ell(h(0, -.0885, .0935), [.0150, .0042, .0060])(x, y, z), .010); return v;
};
export const headShape = (x, y, z) => { const a = Math.abs(x); let v = face(x, y, z); v = smin(v, ear(a, y, z), .006); v = smin(v, neck(a, y, z), .026); return smin(v, bib(a, y, z), .045); };
/** Painted features, only for previews: the game paints them in its shader. */
export function paint(p) { const x = Math.abs(p[0]), y = p[1] - EY, z = p[2]; if (z < .04) return [.62, .40, .29]; const e = H((x - .0320) / .0150, (y + .0015) / .0062); if (e < 1) { const i = H(x - .0320, y + .0008); return i < .0026 ? [.01, .01, .01] : i < .0060 ? [.10, .06, .03] : [.75, .74, .72]; } if (e < 1.22 && y > -.002) return [.05, .03, .02]; if (Math.abs(y - (.0205 + .10 * Math.min(x - .02, .018) * (x < .045 ? 1 : 0))) < .0036 && x > .013 && x < .050) return [.10, .06, .04]; if (H(x / .0245, (y + .0735) / .0098) < 1) return [.50, .20, .17]; return [.62, .40, .29]; }
