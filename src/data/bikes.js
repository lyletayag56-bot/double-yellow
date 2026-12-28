// Written by tools/cars/bikes.mjs from tools/cars/moto/*.mjs: edit those, then run it again.
export const BIKES = [
 {
  id: "moucheron",
  kind: "bike",
  make: "Marceau",
  name: "Moucheron",
  year: 1978,
  cls: "D",
  rating: 101,
  price: 3200,
  blurb: "Slow enough to wave at everyone. They wave back.",
  drive: "RWD",
  engine: { layout: "s1", hp: 15, torque: 13, redline: 8400, idle: 1500, turbo: 0, supercharger: 0
  },
  gears: [ 2.4, 1.7, 1.28, 1
  ],
  mass: 182,
  frontWeight: 0.42,
  aero: { cd: 0.72, area: 0.72, liftF: 0, liftR: 0
  },
  grip: 0.92,
  tyre: "street",
  topSpeed: 108,
  zeroTo100: 34,
  offroad: 0.15,
  defaults: { paint: "#7fb5b0", finish: "gloss", paint2: "#ece6d6", rimColor: "#e6e2d8", caliper: "#8a8c8e"
  },
  colors: [ { name: "Menthe", hex: "#7fb5b0", finish: "gloss" }, { name: "Crème", hex: "#eadfc6", finish: "gloss" }, { name: "Cerise", hex: "#b01f2e", finish: "gloss" }, { name: "Lavande", hex: "#8f86b8", finish: "gloss" }, { name: "Moutarde", hex: "#cf9a1c", finish: "gloss" }, { name: "Ardoise", hex: "#3b454c", finish: "gloss" }
  ],
  dash: "#1b1815",
  final: 6.45,
  dims: { length: 1.8, width: 0.74, height: 1.16, wheelbase: 1.3, trackF: 0.86, trackR: 0.86, wheelRF: 0.23, wheelRR: 0.23, rimRF: 0.152, rimRR: 0.152, tyreWF: 0.105, tyreWR: 0.118, cgH: 0.32
  },
  axles: [ { a: 0, one: 1 }, { a: 1, one: 1 }
  ],
  parts: {},
  rider: [ "#51606b", "#51606b", "#2c3a55"
  ],
  exhausts: [ [ -0.145, 0.285, -0.86 ]
  ],
  headlights: [ [ 0, 0.958, 0.5 ]
  ],
  taillights: [ [ 0, 0.62, -0.88 ]
  ],
  cams: { driver: [ 0, 1.47, -0.235 ], hood: [ 0, 1.18, 0.36 ], bumper: [ 0, 0.73, 0.84 ]
  }
 },
 {
  id: "magpie",
  kind: "bike",
  make: "Penhallow",
  name: "Magpie 650",
  year: 1969,
  cls: "D",
  rating: 208,
  price: 13000,
  blurb: "Leaks a little, sings a lot, collects admirers.",
  drive: "RWD",
  engine: { layout: "p2", hp: 54, torque: 56, redline: 7200, idle: 950, turbo: 0, supercharger: 0
  },
  gears: [ 2.55, 1.7, 1.22, 1
  ],
  mass: 274,
  frontWeight: 0.48,
  aero: { cd: 0.66, area: 0.64, liftF: 0.02, liftR: 0.02
  },
  grip: 0.94,
  tyre: "street",
  topSpeed: 178,
  zeroTo100: 6.8,
  offroad: 0.15,
  defaults: { paint: "#12141a", finish: "gloss", paint2: "#e8e6de", rimColor: "#d4d7da", caliper: "#7a7c7e"
  },
  colors: [ { name: "Magpie", hex: "#12141a", finish: "gloss" }, { name: "Post Red", hex: "#a31619", finish: "gloss" }, { name: "Racing Green", hex: "#123f2c", finish: "gloss" }, { name: "Harbour Blue", hex: "#2a5d86", finish: "gloss" }, { name: "Marigold", hex: "#d98a12", finish: "gloss" }, { name: "Polished", hex: "#c3c7ca", finish: "metallic" }
  ],
  dash: "#17130f",
  final: 4.74,
  dims: { length: 2.08, width: 0.78, height: 1.18, wheelbase: 1.42, trackF: 0.9, trackR: 0.9, wheelRF: 0.325, wheelRR: 0.325, rimRF: 0.24, rimRR: 0.236, tyreWF: 0.098, tyreWR: 0.122, cgH: 0.33
  },
  axles: [ { a: 0, one: 1 }, { a: 1, one: 1 }
  ],
  parts: {},
  rider: [ "#17181b", "#17181b", "#27364c"
  ],
  exhausts: [ [ 0.161, 0.3, -0.86 ], [ -0.161, 0.3, -0.86 ]
  ],
  headlights: [ [ 0, 0.83, 0.56 ]
  ],
  taillights: [ [ 0, 0.842, -0.83 ]
  ],
  cams: { driver: [ 0, 1.43, -0.19 ], hood: [ 0, 1.16, 0.4 ], bumper: [ 0, 0.76, 0.9 ]
  }
 },
 {
  id: "criquet",
  kind: "bike",
  make: "Marceau",
  name: "Criquet 450",
  year: 2022,
  cls: "D",
  rating: 236,
  price: 9500,
  blurb: "Jumps first, asks where the road went later.",
  drive: "RWD",
  engine: { layout: "s1", hp: 58, torque: 49, redline: 10800, idle: 1700, turbo: 0, supercharger: 0
  },
  gears: [ 2.75, 2.06, 1.62, 1.33, 1.13, 1
  ],
  mass: 198,
  frontWeight: 0.48,
  aero: { cd: 0.74, area: 0.72, liftF: 0.01, liftR: 0.01
  },
  grip: 0.98,
  tyre: "offroad",
  topSpeed: 158,
  zeroTo100: 4.9,
  offroad: 1,
  defaults: { paint: "#e4581a", finish: "gloss", paint2: "#f1f0ec", rimColor: "#c0c3c6", caliper: "#c9962a"
  },
  colors: [ { name: "Terre Brûlée", hex: "#e4581a", finish: "gloss" }, { name: "Criquet Vert", hex: "#4fae2b", finish: "gloss" }, { name: "Bleu Mistral", hex: "#1f5fc0", finish: "gloss" }, { name: "Soleil", hex: "#f3c313", finish: "gloss" }, { name: "Craie", hex: "#eceae4", finish: "gloss" }, { name: "Nuit", hex: "#17181b", finish: "satin" }
  ],
  dash: "#17181a",
  final: 8.26,
  dims: { length: 2.18, width: 0.86, height: 1.3, wheelbase: 1.48, trackF: 0.92, trackR: 0.92, wheelRF: 0.35, wheelRR: 0.335, rimRF: 0.268, rimRR: 0.232, tyreWF: 0.092, tyreWR: 0.132, cgH: 0.38
  },
  axles: [ { a: 0, one: 1 }, { a: 1, one: 1 }
  ],
  parts: {},
  rider: [ "#e8e8e4", "#d2541b", "#22252b"
  ],
  exhausts: [ [ -0.15, 0.876, -0.84 ]
  ],
  headlights: [ [ 0, 0.925, 0.54 ]
  ],
  taillights: [ [ 0, 0.985, -0.99 ]
  ],
  cams: { driver: [ 0, 1.64, -0.225 ], hood: [ 0, 1.32, 0.34 ], bumper: [ 0, 0.98, 1.1 ]
  }
 },
 {
  id: "deacon",
  kind: "bike",
  make: "Harlan",
  name: "Deacon",
  year: 2016,
  cls: "C",
  rating: 338,
  price: 21000,
  blurb: "Three hundred kilos of patience, set to a slow drum.",
  drive: "RWD",
  engine: { layout: "v2", hp: 94, torque: 158, redline: 5600, idle: 780, turbo: 0, supercharger: 0
  },
  gears: [ 3.34, 2.3, 1.72, 1.38, 1.18, 1
  ],
  mass: 395,
  frontWeight: 0.47,
  aero: { cd: 0.7, area: 0.8, liftF: 0.02, liftR: 0.02
  },
  grip: 0.98,
  tyre: "street",
  topSpeed: 188,
  zeroTo100: 5.6,
  offroad: 0.12,
  defaults: { paint: "#4a0d12", finish: "metallic", paint2: "#d8b36a", rimColor: "#c9ccd0", caliper: "#6b6d70"
  },
  colors: [ { name: "Altar Wine", hex: "#4a0d12", finish: "metallic" }, { name: "Midnight", hex: "#0f1013", finish: "gloss" }, { name: "River Pearl", hex: "#dfe3e2", finish: "pearl" }, { name: "Two-lane Blue", hex: "#1c3a5e", finish: "metallic" }, { name: "Burnt Honey", hex: "#a9611a", finish: "metallic" }, { name: "Flat Olive", hex: "#4d5340", finish: "matte" }
  ],
  dash: "#1a1614",
  final: 3.55,
  dims: { length: 2.42, width: 0.92, height: 1.22, wheelbase: 1.68, trackF: 0.94, trackR: 0.94, wheelRF: 0.335, wheelRR: 0.33, rimRF: 0.228, rimRR: 0.203, tyreWF: 0.135, tyreWR: 0.2, cgH: 0.32
  },
  axles: [ { a: 0, one: 1 }, { a: 1, one: 1 }
  ],
  parts: {},
  rider: [ "#2a1d15", "#2a1d15", "#1d2836"
  ],
  exhausts: [ [ -0.19, 0.25, -1.04 ], [ -0.19, 0.35, -1 ]
  ],
  headlights: [ [ 0, 0.8, 0.66 ]
  ],
  taillights: [ [ 0, 0.52, -1.26 ]
  ],
  cams: { driver: [ 0, 1.5, -0.25 ], hood: [ 0, 1.22, 0.36 ], bumper: [ 0, 0.73, 1.02 ]
  }
 },
 {
  id: "hibari",
  kind: "bike",
  make: "Asahina",
  name: "Hibari R",
  year: 2024,
  cls: "A",
  rating: 744,
  price: 24000,
  blurb: "Two hundred horsepower, two wheels, one very alert rider.",
  drive: "RWD",
  engine: { layout: "i4", hp: 206, torque: 112, redline: 14200, idle: 1250, turbo: 0, supercharger: 0
  },
  gears: [ 2.6, 2.02, 1.68, 1.47, 1.32, 1.21
  ],
  mass: 279,
  frontWeight: 0.5,
  aero: { cd: 0.52, area: 0.62, liftF: 0.02, liftR: 0.02
  },
  grip: 1.24,
  tyre: "sport",
  topSpeed: 299,
  zeroTo100: 3,
  offroad: 0.12,
  defaults: { paint: "#c8102e", finish: "gloss", paint2: "#f1f1ee", rimColor: "#1a1b1e", caliper: "#c9a24a"
  },
  colors: [ { name: "First Light", hex: "#c8102e", finish: "gloss" }, { name: "Cold Morning", hex: "#e9ebec", finish: "pearl" }, { name: "Harbour Blue", hex: "#1846a3", finish: "metallic" }, { name: "Raw Carbon", hex: "#17181b", finish: "satin" }, { name: "Lime Zest", hex: "#6fc21a", finish: "gloss" }, { name: "Amber", hex: "#f0a50a", finish: "gloss" }
  ],
  dash: "#17181a",
  final: 4.5,
  dims: { length: 2.08, width: 0.8, height: 1.24, wheelbase: 1.41, trackF: 0.92, trackR: 0.92, wheelRF: 0.302, wheelRR: 0.318, rimRF: 0.216, rimRR: 0.216, tyreWF: 0.122, tyreWR: 0.192, cgH: 0.33
  },
  axles: [ { a: 0, one: 1 }, { a: 1, one: 1 }
  ],
  parts: {},
  rider: [ "#1a1b1f", "#e9e9e6", "#1a1b1f"
  ],
  exhausts: [ [ -0.191, 0.465, -0.66 ]
  ],
  headlights: [ [ 0.09, 0.84, 0.8 ], [ -0.09, 0.84, 0.8 ]
  ],
  taillights: [ [ 0, 0.978, -0.9 ]
  ],
  cams: { driver: [ 0, 1.415, -0.125 ], hood: [ 0, 1.17, 0.5 ], bumper: [ 0, 0.73, 0.9 ]
  }
 }
];
