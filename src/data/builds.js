// What the car show is made of: who comes, in which cars, colours that go together, ways to build a car, what they say about it, and a motto for every night.
// src/game/lineup.js puts an evening together from this. The very first evening is not drawn, it is the list in src/data/meet.js.

/** The regulars. seed: what they look like (src/render/people.js), always the same. cars: what they turn up in; old: grey hair. */
export const REGULARS = [
  { own: 'Ingrid', seed: 5002, cars: ['norrsken', 'fjell'] }, { own: 'Vera', seed: 5054, cars: ['raiko', 'kilo'] }, { own: 'Ren', seed: 5110, cars: ['kaido', 'mistral'] }, { own: 'Big Joe', seed: 5159, old: 1, cars: ['rampart70', 'ironback'] },
  { own: 'Pia', seed: 5216, cars: ['kei', 'puce'] }, { own: 'Dario', seed: 5265, cars: ['falena', 'notturno'] }, { own: 'Lou', seed: 5321, cars: ['puce', 'wren'] }, { own: 'Klaus', seed: 5372, cars: ['kontor', 'k5'] },
  { own: 'Nan', seed: 5426, old: 1, cars: ['wren', 'stella'] }, { own: 'Buck', seed: 5478, cars: ['overland', 'sandflea'] }, { own: 'Odile', seed: 5531, cars: ['mistral', 'puce'] }, { own: 'Anders', seed: 5583, cars: ['fjell', 'norrsken'] },
  { own: 'Sam', seed: 5636, cars: ['cab', 'kontor'] }, { own: 'Hanne', seed: 5689, cars: ['vogel', 'raiko'] }, { own: 'Mika', seed: 5743, cars: ['tora', 'sandflea'] }, { own: 'Renate', seed: 5795, cars: ['k5', 'vogel'] },
  { own: 'Bruno', seed: 5848, old: 1, cars: ['stella', 'falena'] }, { own: 'Theo', seed: 5906, cars: ['parcel', 'cab'] }, { own: 'Yuki', seed: 5954, cars: ['kilo', 'kei'] }, { own: 'Gus', seed: 6007, cars: ['ironback', 'overland'] },
  { own: 'Olu', seed: 6301, cars: ['notturno', 'rampart'] }, { own: 'Marta', seed: 6352, cars: ['rampart', 'k5'] }, { own: 'Jonas', seed: 6409, cars: ['sandflea', 'tora'] }, { own: 'Priya', seed: 6458, cars: ['lm1', 'vogel'] },
  { own: 'Cal', seed: 6513, cars: ['arrow', 'lm1'] }, { own: 'Tilda', seed: 6566, cars: ['fjell', 'kaido'] }, { own: 'Enzo', seed: 6618, cars: ['falena', 'arrow'] }, { own: 'Dot', seed: 6671, old: 1, cars: ['wren', 'parcel'] },
  { own: 'Hassan', seed: 6724, cars: ['cab', 'notturno'] }, { own: 'Mei', seed: 6777, cars: ['kei', 'raiko'] }, { own: 'Tomas', seed: 6830, cars: ['rampart70', 'rampart'] }, { own: 'Bea', seed: 6889, cars: ['parcel', 'mistral'] },
  { own: 'Saskia', seed: 6936, cars: ['norrsken', 'kilo'] }, { own: 'Walt', seed: 6990, old: 1, cars: ['overland', 'rampart70'] }, { own: 'Noor', seed: 7043, cars: ['kaido', 'stella'] }, { own: 'Pim', seed: 7096, cars: ['tora', 'ironback'] }
];
/** The ones on two wheels. */
export const RIDERS = [
  { own: 'Aiko', seed: 6062, cars: ['hibari', 'criquet'] }, { own: 'Father Mick', seed: 6116, old: 1, cars: ['deacon', 'magpie'] }, { own: 'Rosie', seed: 6167, cars: ['magpie', 'moucheron'] }, { own: 'Kid Loup', seed: 6227, cars: ['moucheron', 'criquet'] },
  { own: 'Jo', seed: 7150, cars: ['criquet', 'hibari'] }, { own: 'Old Pete', seed: 7203, old: 1, cars: ['deacon', 'moucheron'] }, { own: 'Zed', seed: 7256, cars: ['hibari', 'magpie'] }, { own: 'Bibi', seed: 7311, cars: ['magpie', 'deacon'] }
];
/** What Rubber Bill wears out in the ring, and what he has to say. */
export const BILL = { cars: ['rampart', 'kaido', 'rampart70', 'vogel', 'kontor'], names: [['Tyre Bill', 'SMOKE'], ['Rubber Duck', 'QUACK'], ['Burnt Toast', 'TOAST'], ['Smoke Break', 'BREAK'], ['Merry-go-round', 'DIZZY'], ['Left Turn', 'LEFT']], say: ['The tyre shop sends me birthday cards.', 'I know one corner really well.', 'Dizzy? Only on Sundays.', 'It turns left. That is all I ask.', 'I get a new one every week.', 'My left leg has fallen asleep.'] };

/** Colours that go together. p: paint, f: finishes that suit it, q: accents, l: design, r: rims, c: brakes, g: two lights, n: names for a car like that (eight letters at most: they go on the plate), t: what it counts as. */
export const PALETTES = [
  { p: '#0b3a3a', f: ['pearl', 'metallic'], q: '#0e0f11', l: '#35e0a8', r: '#26282b', c: '#35e0a8', g: ['#38ff6a', '#1ce0ff'], n: ['Polar', 'Fjord', 'Nightsea'], t: 'dark green' },
  { p: '#e2571c', f: ['metallic', 'pearl'], q: '#3a1030', l: '#7a1a4a', r: '#d9dadb', c: '#f7d417', g: ['#ff8a1c', '#ff4bd0'], n: ['Sunset', 'Ember', 'Apricot'], t: 'red' },
  { p: '#f08db0', f: ['gloss', 'pearl'], q: '#f4f2ec', l: '#f4f2ec', r: '#f4f2ec', c: '#2a8fd6', g: ['#ff4bd0', '#1ce0ff'], n: ['Bubble', 'Gumdrop', 'Flamingo'], t: 'candy' },
  { p: '#10183a', f: ['pearl', 'gloss'], q: '#0e0f11', l: '#b9bcc0', r: '#b9bcc0', c: '#3a5bff', g: ['#3a5bff', '#b04bff'], n: ['Midnight', 'Low Tide', 'Ink'], t: 'dark blue' },
  { p: '#0e0f11', f: ['gloss', 'satin'], q: '#b8862b', l: '#b8862b', r: '#b8862b', c: '#b8862b', g: ['#ffd21c', '#ff8a1c'], n: ['Nugget', 'Bullion', 'Treasure'], t: 'dark gold' },
  { p: '#d9dde2', f: ['chrome'], q: '#0e0f11', l: '#0e0f11', r: '#0d0e10', c: '#c4161c', g: ['#ffffff', '#1ce0ff'], n: ['Mirror', 'Mercury', 'Spoon'], t: 'chrome light' },
  { p: '#7fd01c', f: ['metallic', 'gloss'], q: '#0e0f11', l: '#0e0f11', r: '#0d0e10', c: '#f7d417', g: ['#b8ff1c', '#ffd21c'], n: ['Wasabi', 'Sour', 'Gecko'], t: 'green candy' },
  { p: '#4a1a78', f: ['pearl', 'metallic'], q: '#0e0f11', l: '#e0b84a', r: '#e0b84a', c: '#e0b84a', g: ['#b04bff', '#ff4bd0'], n: ['Plum', 'Velvet', 'Royal'], t: 'gold' },
  { p: '#8a0c12', f: ['metallic', 'pearl'], q: '#0e0f11', l: '#0e0f11', r: '#26282b', c: '#f7d417', g: ['#ff2a2a', '#ff8a1c'], n: ['Cherry', 'Paprika', 'Ruby'], t: 'red' },
  { p: '#dfeaf0', f: ['pearl', 'satin'], q: '#2a8fd6', l: '#2a8fd6', r: '#f4f2ec', c: '#2a8fd6', g: ['#1ce0ff', '#ffffff'], n: ['Icicle', 'Frost', 'Penguin'], t: 'light' },
  { p: '#8fd8bc', f: ['gloss', 'satin'], q: '#f4f2ec', l: '#f4f2ec', r: '#f4f2ec', c: '#f08db0', g: ['#1cffc0', '#ffffff'], n: ['Mint', 'Sorbet', 'Aloe'], t: 'candy green light' },
  { p: '#c8a878', f: ['satin', 'matte'], q: '#3c2a1a', l: '#3c2a1a', r: '#3c2a1a', c: '#e2700c', g: ['#ffc890', '#ff5a1c'], n: ['Dune', 'Camel', 'Biscuit'], t: 'earth matte' },
  { p: '#4a5236', f: ['matte', 'satin'], q: '#26282b', l: '#b99a62', r: '#26282b', c: '#e2700c', g: ['#38ff6a', '#ff8a1c'], n: ['Moss', 'Cactus', 'Olive'], t: 'earth green matte' },
  { p: '#1746a2', f: ['metallic', 'gloss'], q: '#f4f2ec', l: '#f4f2ec', r: '#d9dadb', c: '#f2a20c', g: ['#3a5bff', '#1ce0ff'], n: ['Cobalt', 'Bluebell', 'Jay'], t: 'blue' },
  { p: '#0c5566', f: ['metallic', 'satin'], q: '#f2a20c', l: '#f2a20c', r: '#a8702e', c: '#f2a20c', g: ['#1ce0ff', '#ff8a1c'], n: ['Petrol', 'Teal', 'Otter'], t: 'blue gold' },
  { p: '#6d7176', f: ['matte'], q: '#c4161c', l: '#c4161c', r: '#0d0e10', c: '#c4161c', g: ['#ff2a2a', '#ffffff'], n: ['Primer', 'Monday', 'Concrete'], t: 'matte' },
  { p: '#9a5228', f: ['metallic', 'chrome'], q: '#f4e0c0', l: '#f4e0c0', r: '#b8862b', c: '#26282b', g: ['#ff8a1c', '#ff2a2a'], n: ['Penny', 'Copper', 'Kettle'], t: 'gold earth' },
  { p: '#b9a0d8', f: ['pearl', 'gloss'], q: '#f4f2ec', l: '#f4f2ec', r: '#f4f2ec', c: '#6b2391', g: ['#b04bff', '#1ce0ff'], n: ['Lilac', 'Heather', 'Moonmilk'], t: 'candy' },
  { p: '#f7d417', f: ['gloss', 'satin'], q: '#0e0f11', l: '#0e0f11', r: '#0d0e10', c: '#c4161c', g: ['#ffd21c', '#ffffff'], n: ['Lemon', 'Hornet', 'Banana'], t: 'candy' },
  { p: '#f4f2ec', f: ['gloss', 'pearl'], q: '#c4161c', l: '#c4161c', r: '#c4161c', c: '#26282b', g: ['#ff2a2a', '#ffffff'], n: ['Lolly', 'Postbox', 'Domino'], t: 'light' },
  { p: '#121316', f: ['satin', 'matte'], q: '#c4161c', l: '#c4161c', r: '#0d0e10', c: '#c4161c', g: ['#ff2a2a', '#b04bff'], n: ['Coal', 'Vampire', 'Soot'], t: 'dark matte' },
  { p: '#1cc4c4', f: ['gloss', 'metallic'], q: '#ff5aa0', l: '#ff5aa0', r: '#f4f2ec', c: '#ff5aa0', g: ['#ff4bd0', '#1ce0ff'], n: ['Arcade', 'Cassette', 'Hi Score'], t: 'candy blue' },
  { p: '#0c3b24', f: ['gloss', 'metallic'], q: '#e0b84a', l: '#e0b84a', r: '#b8862b', c: '#e0b84a', g: ['#38ff6a', '#ffd21c'], n: ['Pickle', 'Croquet', 'Ivy'], t: 'green gold dark' },
  { p: '#4a0f1c', f: ['metallic', 'gloss'], q: '#ece2c8', l: '#ece2c8', r: '#d9dadb', c: '#26282b', g: ['#ff8a1c', '#ffc890'], n: ['Claret', 'Port', 'Jam'], t: 'red dark' },
  { p: '#7fb8e0', f: ['gloss', 'satin'], q: '#f4f2ec', l: '#f4f2ec', r: '#d9dadb', c: '#c4161c', g: ['#1ce0ff', '#3a9bff'], n: ['Bluetit', 'Puddle', 'Monsoon'], t: 'blue candy' },
  { p: '#2c2e32', f: ['metallic', 'satin'], q: '#b8ff1c', l: '#b8ff1c', r: '#0d0e10', c: '#b8ff1c', g: ['#b8ff1c', '#38ff6a'], n: ['Static', 'Voltage', 'Marker'], t: 'dark' },
  { p: '#c8b890', f: ['pearl', 'metallic'], q: '#5a3a22', l: '#5a3a22', r: '#f4f2ec', c: '#b8862b', g: ['#ffc890', '#ffffff'], n: ['Fizz', 'Pancake', 'Honey'], t: 'gold light' },
  { p: '#c22a7c', f: ['metallic', 'pearl'], q: '#0e0f11', l: '#0e0f11', r: '#0d0e10', c: '#f7d417', g: ['#ff4bd0', '#b04bff'], n: ['Beetroot', 'Fuchsia', 'Peony'], t: 'candy red' },
  { p: '#7a3a1a', f: ['matte', 'satin'], q: '#d8c9a8', l: '#d8c9a8', r: '#5c5f63', c: '#e2700c', g: ['#ff8a1c', '#ff2a2a'], n: ['Rusty', 'Crumble', 'Oxide'], t: 'earth matte' },
  { p: '#b9bcc0', f: ['metallic', 'chrome'], q: '#1746a2', l: '#1746a2', r: '#5c5f63', c: '#1746a2', g: ['#3a9bff', '#ffffff'], n: ['Sixpence', 'Tin Can', 'Heron'], t: 'light chrome' },
  { p: '#14463c', f: ['pearl'], q: '#6b2391', l: '#6b2391', r: '#6b2391', c: '#1cffc0', g: ['#1cffc0', '#b04bff'], n: ['Starling', 'Beetle', 'Peacock'], t: 'green dark' },
  { p: '#d8a83a', f: ['chrome', 'pearl'], q: '#0e0f11', l: '#0e0f11', r: '#0d0e10', c: '#c4161c', g: ['#ffd21c', '#ffffff'], n: ['Trophy', 'Midas', 'Fanfare'], t: 'gold chrome' },
  { p: '#e8a0b0', f: ['chrome', 'pearl'], q: '#f4f2ec', l: '#f4f2ec', r: '#e0b84a', c: '#e0b84a', g: ['#ff2f7a', '#ffc890'], n: ['Rosebud', 'Blush', 'Macaron'], t: 'chrome candy gold' },
  { p: '#5a9ae0', f: ['chrome', 'metallic'], q: '#0e0f11', l: '#f4f2ec', r: '#f4f2ec', c: '#f4f2ec', g: ['#3a9bff', '#1ce0ff'], n: ['Glacier', 'Breezy', 'Bluefin'], t: 'chrome blue' },
  { p: '#8a8d90', f: ['gloss', 'satin'], q: '#f2a20c', l: '#f2a20c', r: '#0d0e10', c: '#f2a20c', g: ['#ff8a1c', '#ffffff'], n: ['Pigeon', 'Pebble', 'Drizzle'], t: '' },
  { p: '#2a1a3a', f: ['matte', 'satin'], q: '#38ff6a', l: '#38ff6a', r: '#26282b', c: '#38ff6a', g: ['#b04bff', '#38ff6a'], n: ['Witch', 'Potion', 'Cauldron'], t: 'dark matte' },
  { p: '#ff6a5a', f: ['gloss', 'satin'], q: '#0f6b6b', l: '#f4f2ec', r: '#f4f2ec', c: '#0f8a9c', g: ['#ff2f7a', '#ff8a1c'], n: ['Coral', 'Salmon', 'Shrimp'], t: 'candy red' },
  { p: '#1c4a33', f: ['satin', 'metallic'], q: '#f08db0', l: '#f08db0', r: '#f08db0', c: '#f08db0', g: ['#38ff6a', '#ff4bd0'], n: ['Orchid', 'Lily Pad', 'Radish'], t: 'green' },
  { p: '#f1eee4', f: ['pearl', 'matte'], q: '#b8862b', l: '#b8862b', r: '#b8862b', c: '#b8862b', g: ['#ffd21c', '#ffffff'], n: ['Swan', 'Wedding', 'Vanilla'], t: 'light gold' }
];

/** Ways to build a car. Of each list the first thing that fits the model is taken, starting anywhere (so there is some choice). low: how far down, up if positive. hop: how often one of them has hydraulics. */
export const BUILDS = {
  show: { low: -1, spoiler: ['gt', 'duck'], kit: ['race'], hood: ['vent', 'scoop'], livery: [6, 7, 3, 2], rim: ['turbine', 'split', 'aero', 'mesh'], tint: [1], tyre: ['slick', 'sport'], f: 0 },
  drift: { low: -.8, spoiler: ['gt', 'duck'], kit: ['race'], hood: ['vent', 'scoop'], livery: [7, 3, 4], rim: ['five', 'split', 'multi'], tint: [.1, .45], tyre: ['sport'] },
  low: { low: -1, hop: .45, spoiler: ['lip', 'none'], kit: ['sport', 'race'], hood: ['stock'], livery: [0, 5, 6], rim: ['dish', 'wire', 'mesh'], tint: [.75, 1], tyre: ['street'], f: 0 },
  track: { low: -.9, spoiler: ['gt'], kit: ['race'], hood: ['vent', 'scoop'], livery: [1, 2, 4], rim: ['multi', 'mesh', 'eight'], tint: [.1], tyre: ['slick', 'sport'] },
  rally: { low: .15, spoiler: ['gt', 'stock'], kit: ['race', 'sport'], hood: ['scoop', 'vent'], livery: [4, 3, 1], rim: ['five', 'eight'], tint: [.45], tyre: ['rally'] },
  dirt: { low: 1, spoiler: ['none', 'stock'], kit: ['race'], hood: ['rack', 'box', 'scoop'], livery: [7, 4, 1, 0], rim: ['beadlock', 'steelie'], tint: [.75, .45], tyre: ['offroad'] },
  clean: { low: -.9, spoiler: ['lip', 'none'], kit: ['sport', 'stock'], hood: ['stock'], livery: [0], rim: ['turbine', 'multi', 'aero', 'mesh'], tint: [.75, 1], tyre: ['sport'], f: 0 },
  retro: { low: -.4, spoiler: ['duck', 'none'], kit: ['sport', 'stock'], hood: ['scoop', 'skis', 'stock'], livery: [1, 2, 5], rim: ['dish', 'wire', 'steelie'], tint: [.1], tyre: ['street'] },
  sleeper: { low: -.3, spoiler: ['none', 'stock'], kit: ['stock'], hood: ['stock'], livery: [0], rim: ['steelie', 'wire'], tint: [.1], tyre: ['street'], plain: 1 }
};
/** Which of them suit which car, the likelier ones more than once. */
export const SUITS = {
  wren: 'retro low clean show sleeper', kei: 'low show clean drift retro', parcel: 'low show retro low sleeper', puce: 'drift track rally show clean', tora: 'dirt dirt rally', kaido: 'drift drift track clean show low', fjell: 'rally clean dirt drift retro sleeper', stella: 'retro clean low show track',
  overland: 'dirt low show clean', rampart70: 'retro low drift show', sandflea: 'dirt', raiko: 'rally drift track show clean', ironback: 'dirt dirt show', kontor: 'clean low track show sleeper', k5: 'clean low drift show', rampart: 'drift track show low', vogel: 'track clean drift show',
  mistral: 'rally retro show track', falena: 'show clean track low', notturno: 'clean show track', kilo: 'clean show low', norrsken: 'show track clean', lm1: 'track show', arrow: 'track show', cab: 'low retro show drift sleeper'
};
/** The cars that may stand on the turntable. */
export const STARS = ['norrsken', 'falena', 'kaido', 'notturno', 'rampart70', 'kilo', 'vogel', 'stella', 'lm1', 'raiko', 'arrow', 'k5', 'wren', 'mistral'];

/** A motto for the night. Most of the guests stick to it (src/game/lineup.js knows how), and who fits gets more points. t: title, say: in a few words, tag: palettes to choose from (never two of those in a row, so that nobody has yesterday's colours). */
export const MOTTOS = [
  { id: 'chrome', t: 'Chrome night', say: 'Bring sunglasses' }, { id: 'candy', t: 'Candy shop', say: 'Pink, mint, lemon, more pink', tag: 'candy' }, { id: 'low', t: 'Low and slow', say: 'Down to the last centimetre' }, { id: 'dark', t: 'Lights out', say: 'Dark paint, dark glass, bright ground', tag: 'dark' },
  { id: 'wings', t: 'Big wings', say: 'Some of them may take off' }, { id: 'gold', t: 'Gold rush', say: 'Gold wheels or it did not happen', tag: 'gold' }, { id: 'mud', t: 'Muddy boots', say: 'Big tyres, high seats' }, { id: 'green', t: 'All green', say: 'From mint to moss', tag: 'green' },
  { id: 'rainbow', t: 'Every colour', say: 'All of them at once, under the car' }, { id: 'matte', t: 'No shine', say: 'Matte paint. Leave the wax at home', tag: 'matte' }, { id: 'race', t: 'Race day', say: 'Everything that makes it look faster' }, { id: 'light', t: 'White night', say: 'White, cream and silver', tag: 'light' },
  { id: 'music', t: 'Dance floor', say: 'Every light goes by the music' }, { id: 'blue', t: 'Into the blue', say: 'Every blue there is', tag: 'blue' }, { id: 'stripes', t: 'Earn your stripes', say: 'Nobody comes in one colour' }, { id: 'old', t: 'Old iron', say: 'The older, the better' }
];

/** What they say about it. Whatever is most striking comes first; nobody says the same thing twice in a night. */
export const LINES = {
  gt: ['The wing is bigger than my kitchen table.', 'I dry my washing on the back.', 'It needs that wing. It told me so.', 'Pilots ask me where I got it.', 'The wing came first. The car came later.', 'In a strong wind it tries to leave.', 'You should see it in the car wash.', 'My neighbours leave parcels on it.'],
  low: ['It takes speed bumps personally.', 'I know every manhole cover in this city.', 'Any lower and it would be a drawing.', 'My shoes are higher than this car.', 'I lost a coin under it. It is gone for good.', 'Down is free. Up costs extra.', 'Getting in is easy. Getting out needs a friend.', 'A leaf got stuck under it. One leaf.'],
  high: ['There is still some field in the wheels.', 'The view is better from up here.', 'It eats kerbs for breakfast.', 'I brought my own mud.', 'The ladder is in the boot.', 'Roads are only a suggestion.', 'It has been further up Mount Orrin than the goats.', 'If you cannot find me, look up.'],
  chrome: ['Use it as a mirror. Everybody does.', 'Birds hate it.', 'I polish it until I can see tomorrow.', 'Sunglasses are in the glove box.', 'One fingerprint and I start again.', 'The moon comes by to check its hair.', 'I have not seen the paint. Only myself.', 'It has two of everybody.'],
  matte: ['No wax, no shine, no small talk.', 'It eats light.', 'I did it with a roller. Kidding. Mostly.', 'Please do not write on it.', 'It looks like a shadow that pays road tax.', 'You cannot polish it. I am free.'],
  pearl: ['Walk round it. It changes its mind.', 'Three colours, depending on who asks.', 'Eleven coats. I counted.', 'Look from the left. Now from the right.', 'The name of the colour is longer than the car.', 'I told the painter to surprise me.'],
  race: ['It is wider than the brochure said.', 'I had to move the letterbox.', 'The bumper arrived before the car did.', 'It does not fit in my garage. Worth it.', 'Half of it is glue. The good half.'],
  livery: ['The stripes make it faster. I think.', 'Masking tape, two nights, no sleep.', 'It was a straight line when I started.', 'Every line took a weekend.', 'My sister did the design. She is nine.'],
  slick: ['Please do not let it rain.', 'No tread, no worries.', 'They are not worn out. They came like that.'],
  tint: ['I cannot see out either.', 'Who is inside? That is the point.', 'I found the light switch. Then I hid it.'],
  rims: ['The wheels cost more than the car.', 'I clean them with a toothbrush.', 'Four of them. I checked twice.', 'They look good even when it is not moving.'],
  roof: ['Do not ask what is in the box.', 'Everything I own is on the roof.', 'You never know when you need that.'],
  old: ['Older than me and in better shape.', 'Nothing on it beeps.', 'It starts every time. Well, every second time.', 'No computer. It runs on good manners.', 'My grandmother learned to drive in it.'],
  small: ['Room for one and a sandwich.', 'It fits in your boot. Go on, try.', 'Small outside. Smaller inside.', 'I park it in the hallway.'],
  van: ['Room for a bed, a band or a bad idea.', 'I used to deliver parcels. Now I deliver looks.', 'Your parcel is in here somewhere.'],
  cab: ['The meter is off tonight.', 'No, I do not know a short cut.', 'Do not ask me for a lift.'],
  super: ['It was this or a house.', 'I eat noodles. It eats everything else.', 'The insurance people cried.', 'It is mine. Mine and the bank’s.', 'I tell my family it is a rental.'],
  ev: ['It is charging. So am I.', 'The loudest thing on it is the paint.', 'No noise. I hum.'],
  bike: ['Two wheels. Half the rent.', 'The wind does my hair.', 'To the baker’s and back. The long way.', 'There is no radio. I sing.', 'Dogs know me.', 'No doors, no arguments.', 'It leans. I pray.', 'I clean every spoke. By name.'],
  hop: ['It dances better than I do.', 'The front end likes this song.', 'It jumps when it is happy.'],
  plain: ['There is nothing to see. Look again.', 'Completely standard. Nearly.', 'I changed the light bulbs.'],
  new: ['Yesterday it looked completely different.', 'The paint is from this morning. Do not lean on it.', 'Every night something new. Ask my bank.', 'You liked it last night? I changed it.', 'I was up all night. The glue is still wet.', 'I took off what you liked. Look what is there now.', 'It had other wheels at breakfast.', 'I swore I would leave it as it was. That was Tuesday.'],
  glow: {
    steady: ['The light does not move. I told it not to.', 'On is on.'], breathe: ['It is asleep. Please whisper.', 'In. Out. Very good.'], heart: ['It has a heart. It needed one.', 'The doctor says it is fine.'], change: ['I could not decide on a colour. So I did not.', 'Give it a minute.'], comet: ['The light does more laps than I do.', 'Watch it go round. That is my whole evening.'],
    dashes: ['It never catches the one in front.', 'I followed it home once.'], wave: ['High tide is at nine.', 'People get seasick. I call that a success.'], band: ['Wait for it to snap.', 'It is only light. I still duck.'], headon: ['They always miss each other. So far.', 'Two lights, no insurance.'], fill: ['When it is full, make a wish.', 'It fills up faster than the tank.'],
    ball: ['It has been bouncing since Tuesday.', 'Do not play with it in the house.'], wheel: ['If it stops at your feet, you buy the drinks.', 'Place your bets.'], sparks: ['It is not a short circuit. I checked.', 'One of them is a real firefly.'], fire: ['Nobody has cold feet around here.', 'The fire brigade came by. They clapped.'], north: ['You would have to go far up north for this.', 'It drifts. Like my plans.'],
    rain: ['It rains under the car. Never on it.', 'Mind the puddles.'], disco: ['Watch your step. It changes.', 'People dance on the wrong floor.'], turns: ['Left, right, left. It marches.', 'The two sides are not talking.'], strobe: ['Three flashes mean hello.', 'It winks at everybody.'], storm: ['Count the seconds. Then jump.', 'I make my own weather.'], wire: ['It is meant to do that.', 'Somebody said they would fix it.'],
    bars: ['It hears the music better than I do.', 'Turn it up and the light grows.'], revs: ['It shows what the engine thinks.', 'When it goes red, so do I.'], all: ['I could not choose, so I took them all.', 'Yes, that colour is in there, too.']
  }
};
