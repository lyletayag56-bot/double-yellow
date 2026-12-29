# DOUBLE YELLOW: shared design contract

An original open-road racing game for one or two players (split screen), running in the browser.
Everything in it is original: name, island, car makes, characters, HUD, music. No real makes, models,
logos, circuits, songs, or another game's branding, map, HUD layout or characters. Ever.

## Setting
Sorrel Island closes its roads for six weeks every summer for the Double Yellow, an open-road championship.
Places: Port Lantern (harbour city, south), Whisper Wood (forest, east), Kettle Lake, Mount Orrin (snow peak, north),
Amber Mesa (dry canyon, west), The Pan (salt flat and airfield), Fennimore (farm village, centre),
Gull Key (islet reached by the Longspan Bridge).
Underground: Orrin Tunnel with Glowworm Cavern, Gull Key Tunnel with the Reef Window, the Copper Mine with Copper Hall.
People: Mags (garage owner), Dez (radio host, stunt coordinator), Ines (rally co-driver),
Tobias (collector hunting lost cars), Juno (night-race organiser).

## Identity
Road paint and road signs. Asphalt near-black, double-yellow stripe, white paint. Sign shapes carry meaning.
The split-screen divider is a double yellow line. Event ratings are 1 to 3 "stripes".

## Hard constraints
- Plain ES modules, no bundler, no TypeScript. `three` r186 via import map from ./lib/three.module.min.js.
- Ships as a static page. Only relative URLs. No CDN, no eval, no alert/confirm/prompt, no <a download>.
- WebGL2. Must run with two viewports. Total download target under 40 MB, single files under 20 MB.
- Binary data is wrapped in PNG by tools/lib/pack.mjs (writePack) and read by src/core/pack.js (loadPack).
- Audio files are .mp3 only. Images .png/.jpg/.webp.
- Physics, AI, event logic must not touch DOM or three.js, so Node can run them headless.

## Coordinates and units
Metres, kilograms, seconds, radians. World: +X east, +Y up, +Z south (north is -Z). World spans +-2560 m on X and Z.
Car local space: +Z forward, +Y up, +X left. Yaw 0 faces +Z; forward = (sin yaw, 0, cos yaw).
Wheel order FL, FR, RL, RR (FL has x>0, z>0).
Car mesh origin: x=0 centreline, y=0 ground at stock ride height, z=0 midway between the axles.

## Car list (id, name, class, character)
D: wren   Penhallow Wren        1964 two-seat open roadster, small, round, chrome bumpers
D: kei    Asahina Kei-2         tiny tall boxy city hatch
D: parcel Dray Parcel           delivery step van, comic relief
C: puce   Marceau Puce GTi      hot hatch
C: tora   Asahina Tora          boxy ladder-frame 4x4, spare wheel on tailgate, roof rack
C: kaido  Asahina Kaido         1990s rear-drive drift coupe
B: rampart70 Harlan Rampart '70 classic American fastback muscle
B: sandflea Dray Sandflea       tube-frame desert buggy, exposed wheels
B: raiko  Asahina Raiko RS      rally sedan, bonnet scoop, tall rear wing
B: ironback Dray Ironback       wide-body desert race pickup
A: k5     Brandt K5 Sport       four-door super sedan
A: rampart Harlan Rampart GT    modern muscle coupe
A: vogel  Brandt Vogel RS       compact rear-engined coupe
S: falena Orsini Falena         mid-engine V10 wedge supercar
S: notturno Orsini Notturno     long-nose front-engine V12 GT
S: kilo   Kilo One              electric hyper coupe, smooth, full-width light bars
X: norrsken Lindqvist Norrsken  hypercar, teardrop cabin, active wing
X: lm1    Penhallow LM-1        closed-cockpit endurance prototype, big rear fin/wing
Shapes must be original designs that read as their archetype, never a replica of a real model.
Added later: kontor Brandt (saloon, B), fjell Lindqvist (turbo estate, C), overland Dray (SUV, C), stella Orsini (1966 coupe, C), mistral Marceau (rally hatch, A), arrow Penhallow (single seater, X)
Motorbikes: moucheron Marceau (scooter, D), magpie Penhallow (cafe racer, D), criquet Marceau (enduro, D), deacon Harlan (cruiser, C), hibari Asahina (sports, A)
Trucks: longhaul Dray (long nose, D), timmer Lindqvist (cab over, C), bulwark Harlan (circuit racer, B). Trailers: box, tanker, logs, boat

## Material slots (vertex attribute aMat, Uint8)
0 paint  1 paint2 (accent)  2 glass  3 trim (matte black)  4 carbon/gloss black  5 chrome
6 headlight lens  7 tail/brake light  8 indicator  9 reverse light  10 grille mesh  11 plate (uv 0..1)
12 interior  13 underbody/wheel well  14 rim  15 tyre  16 brake disc  17 caliper  18 exhaust metal  19 driver
20 rider's jacket  21 rider's accent  22 rider's trousers (colours from `rider` in the vehicle's data; trailers use them for logs and canvas)
Glass (2) is a separate draw; every other slot is drawn in one call by an uber shader keyed on aMat.

## Skills / progression words
Flow = combo score (drift, near miss, air, draft, speed, smash). Credits = "cr". Reputation = "stripes".
Collectibles: Golden Cones, Lost Cars.
