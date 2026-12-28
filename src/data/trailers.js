// Written by tools/cars/trailers.mjs. pin: [z, y] of the kingpin, axle: z of the middle axle, in metres from the middle of the trailer.
export const TRAILERS = [
 {
  id: "t_box",
  name: "Box",
  kind: "trailer",
  dims: { length: 12.4, width: 2.5, height: 3.95, wheelbase: 2.62, trackF: 1.86, trackR: 1.86, wheelRF: 0.5, wheelRR: 0.5, rimRF: 0.29, rimRR: 0.29, tyreWF: 0.27, tyreWR: 0.27, cgH: 0
  },
  pin: [ 4.75, 1.2
  ],
  axle: -3.35,
  mass: 9500,
  axles: [ { a: 1, dz: 1.31, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: 0, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: -1.31, dual: 0.31, rimStyle: "truckR" }
  ],
  tyre: "street",
  headlights: [],
  taillights: [ [ 1.06, 1.12, -6.25 ], [ -1.06, 1.12, -6.25 ]
  ],
  defaults: { paint: "#e9e6dc", paint2: "#c4161c", finish: "gloss", rimColor: "#b9bcc0"
  }
 },
 {
  id: "t_tanker",
  name: "Tanker",
  kind: "trailer",
  dims: { length: 11.4, width: 2.5, height: 3.55, wheelbase: 2.62, trackF: 1.86, trackR: 1.86, wheelRF: 0.5, wheelRR: 0.5, rimRF: 0.29, rimRR: 0.29, tyreWF: 0.27, tyreWR: 0.27, cgH: 0
  },
  pin: [ 4.45, 1.2
  ],
  axle: -3.15,
  mass: 10500,
  axles: [ { a: 1, dz: 1.31, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: 0, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: -1.31, dual: 0.31, rimStyle: "truckR" }
  ],
  tyre: "street",
  headlights: [],
  taillights: [ [ 1.06, 1.12, -5.75 ], [ -1.06, 1.12, -5.75 ]
  ],
  defaults: { paint: "#c9ced2", paint2: "#e08a12", finish: "metallic", rimColor: "#b9bcc0"
  }
 },
 {
  id: "t_logs",
  name: "Logs",
  kind: "trailer",
  dims: { length: 11.6, width: 2.5, height: 3.45, wheelbase: 2.62, trackF: 1.86, trackR: 1.86, wheelRF: 0.5, wheelRR: 0.5, rimRF: 0.29, rimRR: 0.29, tyreWF: 0.27, tyreWR: 0.27, cgH: 0
  },
  pin: [ 4.5, 1.2
  ],
  axle: -3.2,
  mass: 11000,
  axles: [ { a: 1, dz: 1.31, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: 0, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: -1.31, dual: 0.31, rimStyle: "truckR" }
  ],
  tyre: "street",
  headlights: [],
  taillights: [ [ 1.06, 1.12, -5.85 ], [ -1.06, 1.12, -5.85 ]
  ],
  defaults: { paint: "#2f6b3a", paint2: "#d8c9a8", finish: "gloss", rimColor: "#b9bcc0"
  },
  rider: [ "#4a3324", "#cfa56b", "#8a6a45"
  ]
 },
 {
  id: "t_boat",
  name: "Boat",
  kind: "trailer",
  dims: { length: 11.8, width: 2.5, height: 3.9, wheelbase: 2.62, trackF: 1.86, trackR: 1.86, wheelRF: 0.5, wheelRR: 0.5, rimRF: 0.29, rimRR: 0.29, tyreWF: 0.27, tyreWR: 0.27, cgH: 0
  },
  pin: [ 4.55, 1.2
  ],
  axle: -3.25,
  mass: 8800,
  axles: [ { a: 1, dz: 1.31, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: 0, dual: 0.31, rimStyle: "truckR" }, { a: 1, dz: -1.31, dual: 0.31, rimStyle: "truckR" }
  ],
  tyre: "street",
  headlights: [],
  taillights: [ [ 1.06, 1.12, -5.95 ], [ -1.06, 1.12, -5.95 ]
  ],
  defaults: { paint: "#f3f2ee", paint2: "#1746a2", finish: "gloss", rimColor: "#b9bcc0"
  },
  rider: [ "#8a5a32", "#e8e2d2", "#23364a"
  ]
 }
];
