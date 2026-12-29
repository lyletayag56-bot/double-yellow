// Where one can eat, drink and shop on Sorrel Island. Every name is made up for this game.
// look: how the place is fitted out, see src/world/shops.js (plan, colliders, seats) and src/render/shops.js (what it looks like).
// menu: [what it is called, its price in cr]. The food app orders from it, and it is written on the boards over the counter.
export const BRANDS = {
  smash: { name: 'Smash Lane', what: 'Burgers', c: '#c8261c', d: '#5e100c', l: '#fff3d6', floor: 'check', wall: 'tile', menu: [['Double Lane burger', 95], ['Single Lane burger', 70], ['Roadworks burger', 120], ['Veggie Detour', 80], ['Gravel fries', 40], ['Onion roundabouts', 45], ['Vanilla shake', 50]] },
  crust: { name: 'Crust and Found', what: 'Pizza', c: '#1f5a3c', d: '#0f2f20', l: '#ffe9c2', floor: 'quarry', wall: 'brick', menu: [['Margherita', 85], ['Pepperoni', 95], ['Four cheeses', 100], ['Pothole calzone', 110], ['Garlic bread', 40], ['Tiramisu', 55]] },
  slow: { name: 'Slow Lane Curry House', what: 'Curry', c: '#7a1f52', d: '#3a0d28', l: '#ffd27a', floor: 'wood', wall: 'plaster', menu: [['Lamb rogan josh', 115], ['Chicken tikka', 105], ['Chana masala', 85], ['Paneer tikka', 95], ['Garlic naan', 35], ['Three samosas', 45], ['Mango lassi', 40]] },
  wasabi: { name: 'Wasabi Junction', what: 'Sushi', c: '#15181b', d: '#07090a', l: '#a9d75a', floor: 'wood', wall: 'slat', menu: [['Salmon nigiri', 110], ['Dragon roll', 130], ['Cucumber maki', 60], ['Tuna poke bowl', 120], ['Miso soup', 35], ['Edamame', 40]] },
  noodle: { name: 'Noodle Harbour', what: 'Noodles', c: '#b5321f', d: '#4b120b', l: '#fff0cf', floor: 'wood', wall: 'slat', menu: [['Tonkotsu ramen', 115], ['Miso ramen', 105], ['Dan dan noodles', 100], ['Prawn wonton soup', 95], ['Six gyoza', 60], ['Iced green tea', 35]] },
  turning: { name: 'Turning Point', what: 'Kebabs', c: '#e08a12', d: '#6e3d05', l: '#20140a', floor: 'quarry', wall: 'tile', menu: [['Lamb doner', 85], ['Chicken shish', 90], ['Falafel wrap', 75], ['Halloumi box', 80], ['Chips and chilli sauce', 45], ['Ayran', 25]] },
  green: { name: 'Green Light', what: 'Salads and juice', c: '#3f8f45', d: '#1c4a22', l: '#f4fbe6', floor: 'pale', wall: 'plaster', menu: [['Harvest bowl', 90], ['Caesar salad', 85], ['Falafel and greens', 85], ['Avocado toast', 75], ['Green smoothie', 55], ['Carrot juice', 45]] },
  spare: { name: 'Spare Tyre', what: 'Doughnuts', c: '#e2628a', d: '#7a2746', l: '#fff6ee', floor: 'check', wall: 'tile', cafe: 1, menu: [['Box of six', 110], ['Glazed ring', 25], ['Cinnamon tyre', 30], ['Jam-filled', 30], ['Chocolate sprinkles', 30], ['Filter coffee', 35]] },
  crumb: { name: 'Crumb Theory', what: 'Bakery', c: '#2b3a4a', d: '#141d27', l: '#f3e3c3', floor: 'wood', wall: 'plaster', cafe: 1, menu: [['Sourdough loaf', 60], ['Butter croissant', 30], ['Almond croissant', 40], ['Cheese scone', 35], ['Lemon drizzle cake', 45], ['Flat white', 40]] },
  bache: { name: 'El Bache', what: 'Tacos', c: '#1f8f97', d: '#0b464b', l: '#ffe15a', floor: 'quarry', wall: 'plaster', menu: [['Three carnitas tacos', 95], ['Three fish tacos', 105], ['Chicken burrito', 90], ['Deep-hole nachos', 80], ['Churros', 50], ['Horchata', 35]] },
  smoke: { name: 'Smoke Signal', what: 'Barbecue', c: '#3b2417', d: '#1b100a', l: '#f0b04a', floor: 'wood', wall: 'board', menu: [['Brisket plate', 135], ['Half rack of ribs', 145], ['Pulled pork roll', 90], ['Smoked corn', 40], ['Slaw', 30], ['Iced tea', 30]] },
  diner: { name: 'The Long Way Diner', what: 'Breakfast all day', c: '#1b5d8c', d: '#0c2c45', l: '#fdf6e6', floor: 'check', wall: 'tile', menu: [['All-day breakfast', 110], ['Pancake stack', 85], ['Grilled cheese', 70], ['Chicken pot pie', 100], ['Apple pie', 50], ['Bottomless coffee', 40]] },
  kettle: { name: 'The Kettle', what: 'Tea room', c: '#4a6f63', d: '#22362f', l: '#f6ecd2', floor: 'wood', wall: 'plaster', cafe: 1, menu: [['Pot of tea', 35], ['Cream tea', 70], ['Smoked trout sandwich', 80], ['Soup of the day', 65], ['Victoria sponge', 45], ['Ginger cake', 40]] },
  cold: { name: 'Cold Start', what: 'Ice cream', c: '#f2efe6', d: '#8fb9c7', l: '#d0467a', floor: 'pale', wall: 'plaster', cafe: 1, menu: [['Two scoops', 45], ['Salted caramel sundae', 70], ['Tub of mint choc chip', 85], ['Waffle with ice cream', 75], ['Affogato', 55], ['Fruit lolly', 25]] },
  idle: { name: 'High Idle', what: 'Coffee', c: '#f0a31c', d: '#7a4c05', l: '#1b1410', floor: 'pale', wall: 'board', cafe: 1, menu: [['Flat white', 40], ['Double espresso', 35], ['Iced latte', 45], ['Cold brew', 45], ['Hot chocolate', 45], ['Banana bread', 40]] },
  gull: { name: 'The Salty Gull', what: 'Fish and chips', c: '#23415f', d: '#101f2f', l: '#f4f1e4', floor: 'wood', wall: 'board', menu: [['Fish and chips', 110], ['Fish finger roll', 75], ['Crab sandwich', 95], ['Prawn cocktail', 80], ['Mushy peas', 25], ['Pickled egg', 20]] },
  ox: { name: 'The Stalled Ox', what: 'Country pub', c: '#1d2b1f', d: '#0d150f', l: '#e2bd6a', floor: 'wood', wall: 'board', menu: [['Steak and ale pie', 125], ['Sunday roast', 150], ['Ploughman’s lunch', 95], ['Scotch egg', 45], ['Sticky toffee pudding', 60], ['Ginger beer', 30]] },
  dusk: { name: 'Dusk to Dusk', what: 'Convenience store', c: '#2a2350', d: '#130f2a', l: '#ffc94a', floor: 'pale', wall: 'plaster', store: 1, menu: [['Milk and bread', 55], ['Family bag of crisps', 40], ['Instant noodles', 25], ['Six cold drinks', 70], ['Frozen pizza', 65], ['Cat food', 45], ['Batteries', 50], ['Toothpaste', 30], ['Umbrella', 60], ['Birthday candles', 20]] },
  tank: { name: 'Half Tank', what: 'Filling station', c: '#d8471f', d: '#1c2a36', l: '#ffffff', floor: 'pale', wall: 'plaster', store: 1, fuel: 1, menu: [['Sandwich and crisps', 60], ['Six cold drinks', 70], ['Screen wash', 45], ['Motor oil', 80], ['Road atlas', 65], ['Air freshener', 20], ['Bag of ice', 30]] },
};

/**
 * The branches. In Port Lantern: at [x of its middle, z of the building line, 1 when it looks south or -1 north], bays: how many bays of the
 * ground floor it takes. In the country: road, metres along it, side (1 left, -1 right) and the kind of building:
 * hall (flat roof, all glass), gable (a house with a pitched roof), diner, hut (sells through a hatch, nobody goes in).
 */
export const BRANCHES = [
  { id: 'smash', brand: 'smash', at: [10, 1655.8, 1], bays: 3, where: 'Quay Street' },
  { id: 'dusk-quay', brand: 'dusk', at: [53, 1655.8, 1], bays: 3, where: 'Quay Street' },
  { id: 'crust', brand: 'crust', at: [152, 1542.9, 1], bays: 2, where: 'the boulevard' },
  { id: 'slow', brand: 'slow', at: [187, 1577.1, -1], bays: 2, where: 'the boulevard' },
  { id: 'wasabi', brand: 'wasabi', at: [420, 1542.9, 1], bays: 2, where: 'the boulevard' },
  { id: 'spare', brand: 'spare', at: [522, 1577.1, -1], bays: 2, where: 'the boulevard' },
  { id: 'green', brand: 'green', at: [498, 1655.8, 1], bays: 2, where: 'Clock Square' },
  { id: 'turning', brand: 'turning', at: [256, 1684.2, -1], bays: 2, where: 'Quay Street' },
  { id: 'noodle', brand: 'noodle', at: [256, 1775.8, 1], bays: 2, where: 'Harbour Walk' },
  { id: 'dusk-harbour', brand: 'dusk', at: [656, 1775.8, 1], bays: 3, where: 'Harbour Walk' },
  { id: 'crumb', brand: 'crumb', at: [186, 1354.2, -1], bays: 2, where: 'Weaver Street' },
  { id: 'dusk-hill', brand: 'dusk', at: [308, 1244.2, -1], bays: 2, where: 'Orchard Street' },
  { id: 'ox', brand: 'ox', road: 'Wood Road', s: 268, side: -1, kind: 'gable', where: 'Fennimore' },
  { id: 'dusk-fen', brand: 'dusk', road: 'Orrin Pass', s: 232, side: -1, kind: 'hall', where: 'Fennimore' },
  { id: 'diner', brand: 'diner', road: 'Orrin Pass', s: 748, side: 1, kind: 'diner', where: 'the foot of Mount Orrin' },
  { id: 'kettle', brand: 'kettle', road: 'Orrin Pass', s: 2824, side: -1, kind: 'gable', where: 'Kettle Lake' },
  { id: 'smash-north', brand: 'smash', road: 'Orrin Pass', s: 4180, side: -1, kind: 'hall', where: 'the north road' },
  { id: 'cold', brand: 'cold', road: 'coast', s: 1744, side: 1, kind: 'hut', where: 'the east coast' },
  { id: 'smoke', brand: 'smoke', road: 'coast', s: 10324, side: -1, kind: 'gable', where: 'the west coast' },
  { id: 'bache', brand: 'bache', road: 'Pan Road', s: 1048, side: -1, kind: 'hut', where: 'Pan Road' },
  { id: 'gull', brand: 'gull', road: 'Gull Key Loop', s: 184, side: 1, kind: 'gable', where: 'Gull Key' },
  { id: 'idle', brand: 'idle', road: 'Whisper Way', s: 1096, side: -1, kind: 'hut', where: 'Whisper Way' },
  { id: 'dusk-air', brand: 'dusk', road: 'Pan Road', s: 1756, side: 1, kind: 'hall', where: 'the airport' },
  { id: 'tank-south', brand: 'tank', road: 'coast', s: 13456, side: -1, kind: 'hall', where: 'the south coast' },
  { id: 'tank-mesa', brand: 'tank', road: 'Mesa Road', s: 544, side: 1, kind: 'hall', where: 'Mesa Road' },
  { id: 'tank-north', brand: 'tank', road: 'coast', s: 4312, side: 1, kind: 'hall', where: 'the north-east coast' },
  { id: 'tank-lake', brand: 'tank', road: 'Lakeshore Drive', s: 1084, side: 1, kind: 'hall', where: 'Lakeshore Drive' },
];

/** The sheet with every sign, badge, board and shelf (assets/shops.webp, drawn by tools/shops/sheet.mjs): cells in its own pixels, [x, y, width, height]. */
export const SHEET = { w: 2048, h: 4096 }, KEYS = Object.keys(BRANDS);
const nth = k => KEYS.indexOf(k);
export const signCell = k => [nth(k) % 3 * 640, (nth(k) / 3 | 0) * 160, 640, 160];
export const badgeCell = k => [nth(k) % 10 * 192, 1120 + (nth(k) / 10 | 0) * 192, 192, 192];
export const boardCell = k => [nth(k) % 4 * 512, 1504 + (nth(k) / 4 | 0) * 256, 512, 256];
/** One shelf full of goods: 0 to 11 groceries, 12 to 17 snacks, 18 to 21 household, 22 to 27 cold drinks and fresh food. */
export const shelfCell = i => [i % 4 * 512, 2784 + (i >> 2) * 96, 512, 96];
export const WORDS = ['open', 'collect', 'order', 'till', 'hours', 'fuel', 'push', 'wash'], wordCell = w => [WORDS.indexOf(w) % 4 * 512, 3456 + (WORDS.indexOf(w) >> 2) * 128, 512, 128];
export const POSTERS = 8, posterCell = i => [i * 256, 3712, 256, 384];
/** Figures for the house numbers, and what is on the phones of people in the street, in the gaps between the rest. */
export const digitCell = d => [1536 + d % 5 * 102, 2528 + (d / 5 | 0) * 128, 102, 128], screenCell = i => [1730 + i * 95, 1312, 92, 190];
