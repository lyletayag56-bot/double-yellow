// Everything one can eat, drink or use from the restaurants and the stores. The names and prices of the dishes are on the menus in src/data/shops.js; here is, in the same
// order, what each one is made of, what it does and a line about it. What the stores sell to people who walk in comes at the end. Every product name is made up.
import { BRANDS } from './shops.js';

/** What food does for somebody, for a few minutes. Nobody ever has to eat: there is no hunger, only something extra. */
export const EFFECTS = {
  legs: { name: 'Quick feet', say: 'Run faster', short: 'faster', c: '#2f86c9', k: 1.30 },
  full: { name: 'Well fed', say: '10% more for every job', short: '+10% pay', c: '#e2700c', k: 1.10 },
  joy: { name: 'In a good mood', say: '25% more for your flow', short: '+25% flow', c: '#d8417f', k: 1.25 },
};
export const LONGEST = 30; // minutes: nobody can eat for the whole week

/**
 * How each kind of thing is eaten.
 * how: bite (from the hand), pick (small pieces, with the fingers), fork, spoon, sticks, sip, straw, lick.
 * n: how many pieces there are; b: bites for each of them. Things in a cup, a bowl or a heap have n spoonfuls or sips of one.
 * grip: how the piece is held: both (one hand on each side), pinch, tube (round and upright, like a wrap), ends (at both ends, like corn), cup. Nothing for what goes on a fork.
 * keep: the plate, box or bag goes in the other hand when there is no table. snd: what it sounds like.
 */
export const KINDS = {
  burger: { how: 'bite', n: 1, b: 8, grip: 'both', snd: 'soft' }, roll: { how: 'bite', n: 1, b: 7, grip: 'tube', snd: 'soft' }, fries: { how: 'pick', n: 10, b: 1, keep: 1, snd: 'crisp' }, rings: { how: 'pick', n: 7, b: 1, keep: 1, snd: 'crisp' },
  pizza: { how: 'bite', n: 6, b: 2, grip: 'pinch', keep: 1, snd: 'soft' }, calzone: { how: 'bite', n: 1, b: 8, grip: 'both', snd: 'soft' }, garlic: { how: 'bite', n: 4, b: 2, grip: 'pinch', keep: 1, snd: 'crisp' }, naan: { how: 'bite', n: 1, b: 6, grip: 'pinch', snd: 'soft' }, samosa: { how: 'bite', n: 3, b: 2, grip: 'pinch', keep: 1, snd: 'crisp' },
  curry: { how: 'spoon', n: 10, b: 1, keep: 1, snd: 'soft' }, salad: { how: 'fork', n: 9, b: 1, keep: 1, snd: 'crunch' }, poke: { how: 'sticks', n: 9, b: 1, keep: 1, snd: 'soft' }, soup: { how: 'spoon', n: 8, b: 1, keep: 1, snd: 'slurp' }, miso: { how: 'sip', n: 5, b: 1, grip: 'bowl', snd: 'slurp' }, ramen: { how: 'sticks', n: 9, b: 1, keep: 1, snd: 'slurp' },
  nigiri: { how: 'sticks', n: 5, b: 1, keep: 1, snd: 'soft' }, sushi: { how: 'sticks', n: 8, b: 1, keep: 1, snd: 'soft' }, gyoza: { how: 'sticks', n: 6, b: 1, keep: 1, snd: 'soft' }, edamame: { how: 'pick', n: 9, b: 1, keep: 1, snd: 'soft' }, wrap: { how: 'bite', n: 1, b: 8, grip: 'tube', snd: 'soft' }, skewer: { how: 'bite', n: 1, b: 6, grip: 'tube', snd: 'soft' }, box: { how: 'fork', n: 8, b: 1, keep: 1, snd: 'soft' },
  toast: { how: 'bite', n: 2, b: 4, grip: 'pinch', keep: 1, snd: 'crisp' }, donut: { how: 'bite', n: 1, b: 5, grip: 'pinch', snd: 'soft' }, six: { how: 'bite', n: 6, b: 4, grip: 'pinch', keep: 1, snd: 'soft' }, jam: { how: 'bite', n: 1, b: 5, grip: 'pinch', snd: 'soft' }, loaf: { how: 'bite', n: 1, b: 10, grip: 'both', snd: 'crisp' }, croissant: { how: 'bite', n: 1, b: 6, grip: 'pinch', snd: 'crisp' }, scone: { how: 'bite', n: 1, b: 4, grip: 'pinch', snd: 'soft' },
  cake: { how: 'fork', n: 6, b: 1, keep: 1, snd: 'soft' }, creamtea: { how: 'bite', n: 2, b: 4, grip: 'pinch', keep: 1, snd: 'soft' }, taco: { how: 'bite', n: 3, b: 3, grip: 'pinch', keep: 1, snd: 'crisp' }, nachos: { how: 'pick', n: 11, b: 1, keep: 1, snd: 'crunch' }, churros: { how: 'bite', n: 4, b: 3, grip: 'tube', keep: 1, snd: 'crisp' }, plate: { how: 'fork', n: 11, b: 1, keep: 1, snd: 'soft' }, ribs: { how: 'bite', n: 4, b: 2, grip: 'ends', keep: 1, snd: 'soft' }, corn: { how: 'bite', n: 1, b: 8, grip: 'ends', snd: 'crunch' },
  pancakes: { how: 'fork', n: 8, b: 1, keep: 1, snd: 'soft' }, toastie: { how: 'bite', n: 2, b: 4, grip: 'pinch', keep: 1, snd: 'crisp' }, pie: { how: 'fork', n: 9, b: 1, keep: 1, snd: 'crisp' }, sandwich: { how: 'bite', n: 2, b: 4, grip: 'pinch', keep: 1, snd: 'soft' }, cocktail: { how: 'spoon', n: 7, b: 1, keep: 1, snd: 'soft' }, peas: { how: 'spoon', n: 6, b: 1, keep: 1, snd: 'soft' }, egg: { how: 'bite', n: 1, b: 3, grip: 'pinch', snd: 'soft' },
  cone: { how: 'lick', n: 1, b: 10, grip: 'tube', snd: 'lick' }, sundae: { how: 'spoon', n: 8, b: 1, keep: 1, snd: 'soft' }, tub: { how: 'spoon', n: 9, b: 1, keep: 1, snd: 'soft' }, waffle: { how: 'fork', n: 8, b: 1, keep: 1, snd: 'soft' }, affogato: { how: 'spoon', n: 5, b: 1, keep: 1, snd: 'soft' }, lolly: { how: 'lick', n: 1, b: 7, grip: 'tube', snd: 'lick' }, choc: { how: 'bite', n: 1, b: 6, grip: 'tube', snd: 'crisp' },
  mug: { how: 'sip', n: 6, b: 1, grip: 'cup', snd: 'sip' }, pot: { how: 'sip', n: 8, b: 1, grip: 'cup', snd: 'sip' }, paper: { how: 'sip', n: 6, b: 1, grip: 'cup', snd: 'sip' }, glass: { how: 'sip', n: 6, b: 1, grip: 'cup', snd: 'gulp' }, iced: { how: 'straw', n: 6, b: 1, grip: 'cup', snd: 'straw' }, can: { how: 'sip', n: 6, b: 1, grip: 'cup', snd: 'gulp', open: 'can_open' }, bottle: { how: 'sip', n: 6, b: 1, grip: 'cup', snd: 'gulp', open: 'bottle_open' }, carton: { how: 'straw', n: 5, b: 1, grip: 'cup', snd: 'straw' },
  bag: { how: 'pick', n: 10, b: 1, keep: 1, snd: 'crunch', open: 'bag_open' }, bar: { how: 'bite', n: 1, b: 5, grip: 'tube', snd: 'crisp', open: 'bag_open' }, banana: { how: 'bite', n: 1, b: 5, grip: 'tube', snd: 'soft' }, apple: { how: 'bite', n: 1, b: 7, grip: 'pinch', snd: 'crunch' }, rice: { how: 'bite', n: 1, b: 5, grip: 'pinch', snd: 'soft' }, yoghurt: { how: 'spoon', n: 6, b: 1, keep: 1, snd: 'soft' }, muffin: { how: 'bite', n: 1, b: 5, grip: 'pinch', snd: 'soft' }, cookie: { how: 'bite', n: 3, b: 3, grip: 'pinch', keep: 1, snd: 'crisp' }, pastry: { how: 'bite', n: 1, b: 5, grip: 'pinch', snd: 'crisp' },
};

/** One line for each dish on a menu, in its order: [kind, what it is made of, what it does, for how many minutes, what is said about it]. */
const DISHES = {
  smash: [
    ['burger', { p: 2, ch: 2 }, 'full', 10, 'Two patties, two cheeses, one direction.'], ['burger', { p: 1, ch: 1 }, 'full', 8, 'One patty. Give way to oncoming pickles.'], ['burger', { p: 2, ch: 1, bacon: 1, ring: 1, hot: 1 }, 'full', 12, 'Bacon, onion rings and hot sauce. Expect delays.'], ['burger', { veg: 1, ch: 1 }, 'full', 9, 'The long way round the cow.'],
    ['fries', { c: '#c8261c' }, 'full', 4, 'Crunchy, loose, and all over the car by tonight.'], ['rings', { c: '#c8261c' }, 'full', 4, 'Go round as often as you like.'], ['iced', { c: '#f1e4c6', cream: 1, cherry: 1, thick: 1 }, 'joy', 5, 'So thick that the straw gives up.'],
  ],
  crust: [
    ['pizza', { top: 'basil' }, 'full', 10, 'Tomato, mozzarella, basil. Nothing to hide.'], ['pizza', { top: 'pepperoni' }, 'full', 11, 'Every slice comes with warning lights.'], ['pizza', { top: 'cheese' }, 'full', 11, 'The fourth one is a secret.'], ['calzone', {}, 'full', 12, 'Folded, so you cannot see how deep it is.'],
    ['garlic', {}, 'full', 4, 'Safe distance: two metres.'], ['cake', { as: 'tiramisu' }, 'joy', 5, 'Coffee you can eat with a fork.'],
  ],
  slow: [
    ['curry', { c: '#8f2f12', bit: '#6a3018', bits: 7 }, 'full', 12, 'Nine hours in the pot. That is the slow lane.'], ['curry', { c: '#c9501a', bit: '#e0883a', bits: 8 }, 'full', 11, 'Straight from the tandoor, still smoking.'], ['curry', { c: '#a8551c', bit: '#d9a95c', bits: 26, round: 1 }, 'full', 9, 'Chickpeas with opinions.'], ['curry', { c: '#c4381a', bit: '#f3e3c0', bits: 9, cube: 1 }, 'full', 10, 'Cheese that has seen fire.'],
    ['naan', {}, 'full', 4, 'As wide as a steering wheel.'], ['samosa', {}, 'full', 4, 'Hot inside. You were warned.'], ['glass', { c: '#f2a93a', milky: 1, dust: '#8f9a3a' }, 'joy', 4, 'Puts out most fires.'],
  ],
  wasabi: [
    ['nigiri', {}, 'full', 9, 'Five of them, parked in a neat row.'], ['sushi', { as: 'dragon' }, 'full', 10, 'No dragons. We asked.'], ['sushi', { as: 'maki' }, 'full', 5, 'Small, green, polite.'], ['poke', {}, 'full', 10, 'A fish market in one bowl.'], ['miso', {}, 'legs', 3, 'Warm, salty, gone in five sips.'], ['edamame', {}, 'legs', 3, 'Squeeze, pop, repeat.'],
  ],
  noodle: [
    ['ramen', { c: '#d8b98a', pork: 1, egg: 1, nori: 1 }, 'full', 12, 'Slurping is not rude here. It is required.'], ['ramen', { c: '#b9752f', corn: 1, egg: 1 }, 'full', 11, 'Soup for people who came by motorcycle.'], ['ramen', { c: '#a8300f', mince: 1, dry: 1 }, 'full', 10, 'Three chillies on the sign. Believe them.'], ['soup', { c: '#d9b566', clear: 1, wonton: 1 }, 'full', 8, 'Little parcels, delivered.'],
    ['gyoza', {}, 'full', 6, 'Crisp on one side, soft on the other.'], ['iced', { c: '#a9b84a', clear: 1, ice: 1 }, 'legs', 4, 'Cold, green, calm.'],
  ],
  turning: [
    ['wrap', { as: 'doner' }, 'full', 10, 'It has been turning since this morning.'], ['skewer', {}, 'full', 9, 'Grilled on a skewer. Do not fence with it.'], ['wrap', { as: 'falafel' }, 'full', 9, 'Crunch, herbs, lemon, napkin.'], ['box', { as: 'halloumi' }, 'full', 9, 'It squeaks. That is how you know.'], ['fries', { c: '#e08a12', sauce: '#b3200f' }, 'full', 5, 'The sauce is in charge.'], ['glass', { c: '#f4f1e6', milky: 1, foam: 1 }, 'legs', 3, 'Salty yoghurt. Give it a chance.'],
  ],
  green: [
    ['salad', { as: 'harvest' }, 'full', 9, 'Everything that grew this week.'], ['salad', { as: 'caesar' }, 'full', 9, 'Lettuce with ambitions.'], ['salad', { as: 'falafel' }, 'full', 9, 'Your doctor says hello.'], ['toast', { as: 'avocado' }, 'full', 6, 'You could have bought a tyre.'], ['iced', { c: '#6f9a35', thick: 1 }, 'legs', 5, 'Drink it before you look at it.'], ['glass', { c: '#ee7a12', milky: 1 }, 'legs', 4, 'Helps you see at night. Lights on all the same.'],
  ],
  spare: [
    ['six', {}, 'joy', 12, 'Five and a spare.'], ['donut', { ice: '#f6ead6', clear: 1 }, 'joy', 4, 'Fits no car we know.'], ['donut', { cin: 1 }, 'joy', 4, 'Good grip on the fingers.'], ['jam', {}, 'joy', 4, 'Do not squeeze.'], ['donut', { ice: '#4a2413', spr: 1 }, 'joy', 4, 'They will find sprinkles in this car for years.'], ['paper', { c: '#2a1409' }, 'legs', 4, 'Black as new asphalt.'],
  ],
  crumb: [
    ['loaf', {}, 'full', 8, 'A whole loaf. Nobody is stopping you.'], ['croissant', {}, 'joy', 4, 'Mostly butter. The rest is air.'], ['croissant', { alm: 1 }, 'joy', 5, 'It has snowed on this one.'], ['scone', { cheese: 1 }, 'full', 4, 'Say it how you like. It is gone in four bites.'], ['cake', { as: 'lemon' }, 'joy', 5, 'The only drizzle people look forward to.'], ['mug', { c: '#8a5a33', art: 1 }, 'legs', 5, 'Small, strong, well drawn.'],
  ],
  bache: [
    ['taco', { as: 'pork' }, 'full', 9, 'Tilt your head, not the taco.'], ['taco', { as: 'fish' }, 'full', 9, 'Out of the sea this morning.'], ['wrap', { as: 'burrito' }, 'full', 11, 'Weighs as much as a spare wheel.'], ['nachos', {}, 'full', 7, 'Somebody has to reach the bottom.'], ['churros', {}, 'joy', 5, 'Four sticks and something to dip them in.'], ['iced', { c: '#efe2cb', ice: 1, dust: '#8a5128' }, 'joy', 4, 'Rice, cinnamon, ice. It works.'],
  ],
  smoke: [
    ['plate', { as: 'brisket' }, 'full', 13, 'Fourteen hours of smoke, four minutes of you.'], ['ribs', {}, 'full', 13, 'You will need a wash. So will the door handle.'], ['burger', { pork: 1, slaw: 1 }, 'full', 10, 'It pulled over by itself.'], ['corn', {}, 'full', 4, 'Left to right, like a typewriter.'], ['salad', { as: 'slaw' }, 'legs', 3, 'The healthy part, technically.'], ['iced', { c: '#a5521a', clear: 1, ice: 1, lemon: 1 }, 'legs', 4, 'Sweet enough to hold the straw up.'],
  ],
  diner: [
    ['plate', { as: 'breakfast' }, 'full', 13, 'It is always morning somewhere in here.'], ['pancakes', {}, 'joy', 7, 'Four storeys, butter on the roof.'], ['toastie', {}, 'full', 7, 'Two slices of bread with a common interest.'], ['pie', { as: 'chicken' }, 'full', 11, 'Break the roof and let the steam out.'], ['cake', { as: 'apple' }, 'joy', 5, 'Made the long way.'], ['mug', { c: '#2a1409', tall: 1 }, 'legs', 6, 'It does have a bottom. We keep moving it.'],
  ],
  kettle: [
    ['pot', {}, 'legs', 5, 'Two cups and no hurry.'], ['creamtea', {}, 'joy', 7, 'Jam first or cream first. We do not talk about it.'], ['sandwich', { as: 'trout' }, 'full', 8, 'From the lake behind you.'], ['soup', { c: '#d9772a', thick: 1, swirl: 1 }, 'full', 8, 'It was the soup of yesterday, too.'], ['cake', { as: 'victoria' }, 'joy', 5, 'Two floors of cake with a jam landing.'], ['cake', { as: 'ginger' }, 'joy', 5, 'Warms you up from the inside.'],
  ],
  cold: [
    ['cone', { c1: '#f3a3b5', c2: '#f5e6bd' }, 'joy', 6, 'Eat it faster than the sun does.'], ['sundae', {}, 'joy', 7, 'There is one cherry. Fight for it.'], ['tub', { c: '#a9dcc0', chips: 1, big: 1 }, 'joy', 9, 'For sharing, it says. It cannot see you.'], ['waffle', {}, 'joy', 8, 'Hot and cold, like the heater in an old van.'], ['affogato', {}, 'legs', 5, 'Ice cream that fell into a coffee.'], ['lolly', { c1: '#e0304a', c2: '#f2902a', c3: '#f6d23a' }, 'joy', 4, 'Colours your tongue for an hour.'],
  ],
  idle: [
    ['paper', { c: '#9a6a40', foam: 1 }, 'legs', 5, 'Two shots and a leaf on top.'], ['mug', { c: '#2a1409', crema: 1, small: 1, n: 3 }, 'legs', 6, 'Three sips. You will hear colours.'], ['iced', { c: '#b88a5c', ice: 1, fade: '#e9dcc4' }, 'legs', 5, 'Coffee with air conditioning.'], ['iced', { c: '#2b140a', ice: 1, clear: 1 }, 'legs', 6, 'It took eighteen hours. You will not.'], ['mug', { c: '#5a2f18', marsh: 1, tall: 1 }, 'joy', 5, 'With marshmallows, because we are adults.'], ['cake', { as: 'banana' }, 'joy', 5, 'Cake with a good excuse.'],
  ],
  gull: [
    ['box', { as: 'fish', n: 10 }, 'full', 11, 'Guard it. They are watching from the roof.'], ['roll', { as: 'finger' }, 'full', 8, 'Five fingers, one hand.'], ['sandwich', { as: 'crab' }, 'full', 9, 'Fresh, sweet, and slightly sideways.'], ['cocktail', {}, 'full', 7, '1974 called. It was delicious.'], ['peas', {}, 'legs', 3, 'They know what they look like.'], ['egg', {}, 'legs', 3, 'Somebody has to.'],
  ],
  ox: [
    ['pie', { as: 'ale' }, 'full', 13, 'The ale is in the pie. That is where it stays.'], ['plate', { as: 'roast', n: 12 }, 'full', 14, 'Sunday, every day of the week.'], ['plate', { as: 'plough', n: 9 }, 'full', 10, 'Ploughing is optional.'], ['egg', { scotch: 1, b: 5 }, 'full', 5, 'An egg with its coat on.'], ['cake', { as: 'toffee' }, 'joy', 6, 'You will stick to the seat.'], ['glass', { c: '#c98a2c', clear: 1, foam: 1, pint: 1 }, 'joy', 4, 'No beer in it. Plenty of ginger.'],
  ],
};

/**
 * What the stores sell to people who walk in. Each part of the shop has its own list: the fridge, the shelves, the hot corner and the hook by the till.
 * id: how it is saved. use: for things that are not eaten: what one does with them.
 */
export const PARTS = { cold: 'From the fridge', dry: 'From the shelves', hot: 'Hot corner', odd: 'By the till' };
const G = (id, part, name, price, kind, o, gives, min, say, more) => ({ id: 'store/' + id, part, name, price, kind, o, gives, min, say, ...more });
export const GOODS = [
  G('cola', 'cold', 'Kerb Cola', 20, 'can', { label: 'cola' }, 'legs', 4, 'The red one. There is always a red one.'), G('orange', 'cold', 'Orange Cone', 20, 'can', { label: 'cone' }, 'joy', 4, 'Tastes of orange. The colour, not the fruit.'), G('redline', 'cold', 'Redline energy drink', 30, 'can', { label: 'redline', slim: 1 }, 'legs', 8, 'Do not stay on the limiter.'), G('water', 'cold', 'Still water', 12, 'bottle', { c: '#dfeef2', clear: 1, label: 'water' }, 'legs', 3, 'Water. It is very good at being water.'),
  G('juice', 'cold', 'Orange juice', 22, 'bottle', { c: '#f29a1c', label: 'juice' }, 'legs', 4, 'Six oranges, one straw-free bottle.'), G('peach', 'cold', 'Peach iced tea', 22, 'bottle', { c: '#c9702a', clear: 1, label: 'peach' }, 'legs', 4, 'A holiday with a screw cap.'), G('choco', 'cold', 'Chocolate milk', 20, 'carton', { label: 'choco' }, 'joy', 4, 'Nobody is too old for this.'), G('eggcress', 'cold', 'Egg and cress sandwich', 35, 'sandwich', { as: 'egg' }, 'full', 6, 'Best eaten in a car park.'),
  G('onigiri', 'cold', 'Salmon rice ball', 25, 'rice', {}, 'full', 5, 'A triangle with a warm heart.'), G('yoghurt', 'cold', 'Strawberry yoghurt', 18, 'yoghurt', { c: '#f2b3c0', label: 'berry' }, 'legs', 3, 'The spoon is under the lid.'), G('chocice', 'cold', 'Choc ice', 25, 'choc', {}, 'joy', 5, 'It cracks. Then it drips.'),
  G('crisps', 'dry', 'Sea salt crisps', 18, 'bag', { label: 'salt', bit: 'crisp', c: '#eac66a' }, 'full', 3, 'Half crisps, half sea air.'), G('paprika', 'dry', 'Paprika crisps', 18, 'bag', { label: 'paprika', bit: 'crisp', c: '#dd8a3a' }, 'full', 3, 'Your steering wheel will be orange.'), G('bar', 'dry', 'Double Yellow bar', 15, 'bar', { label: 'bar' }, 'joy', 4, 'Two lines of caramel. No stopping.'), G('gums', 'dry', 'Traffic light gums', 14, 'bag', { label: 'gums', bit: 'gum', c: '#d8291f' }, 'joy', 4, 'Eat the red ones, go on the green ones.'),
  G('nuts', 'dry', 'Salted peanuts', 16, 'bag', { label: 'nuts', bit: 'nut', c: '#c98f45' }, 'full', 3, 'May contain nuts. Hopefully.'), G('cookies', 'dry', 'Gravel cookies', 18, 'cookie', {}, 'joy', 4, 'With chocolate stones.'), G('popcorn', 'dry', 'Sweet popcorn', 18, 'bag', { label: 'pop', bit: 'corn', c: '#f3e2b4' }, 'joy', 4, 'Film not included.'), G('banana', 'dry', 'Banana', 8, 'banana', {}, 'legs', 3, 'Comes in its own wrapper.'), G('apple', 'dry', 'Apple', 8, 'apple', {}, 'legs', 3, 'The original snack.'), G('muffin', 'dry', 'Blueberry muffin', 22, 'muffin', {}, 'joy', 4, 'Cake that dresses for breakfast.'),
  G('coffee', 'hot', 'Filter coffee', 18, 'paper', { c: '#2a1409' }, 'legs', 5, 'Hot, black, and open all night. Like the shop.'), G('cappuccino', 'hot', 'Cappuccino', 24, 'paper', { c: '#a9774a', foam: 1, band: '#e9e2cf' }, 'legs', 5, 'The machine is very proud of the foam.'), G('cocoa', 'hot', 'Hot chocolate', 22, 'paper', { c: '#5a2f18', foam: 1, band: '#d8417f' }, 'joy', 4, 'For drivers who have seen enough coffee.'), G('hotdog', 'hot', 'Hot dog', 30, 'roll', { as: 'dog' }, 'full', 7, 'It has been round that roller more often than you.'), G('sausage', 'hot', 'Sausage roll', 24, 'pastry', {}, 'full', 5, 'Two hundred layers. Most of them in your lap.'), G('toastie', 'hot', 'Cheese toastie', 32, 'toastie', {}, 'full', 7, 'Wait a minute. Nobody ever waits a minute.'), G('noodles', 'hot', 'Instant noodles', 25, 'ramen', { c: '#c98a2f', cup: 1, n: 7 }, 'full', 7, 'Three minutes, or two if nobody is looking.'),
  G('umbrella', 'odd', 'Umbrella', 60, '', {}, '', 0, 'It opens by itself when it rains.', { use: 'rain' }), G('wash', 'odd', 'Screen wash and sponge', 45, '', {}, '', 0, 'Cleans the whole car, once.', { use: 'wash' }), G('oil', 'odd', 'Motor oil and tape', 80, '', {}, '', 0, 'Repairs the damage on your car, once.', { use: 'fix' }), G('sparkler', 'odd', 'Sparklers', 25, '', {}, 'joy', 3, 'Best after dark. Do not hold them in the car.', { use: 'spark' }),
];

/** What is said across the counter. hello: by brand, or to anybody; go: when the order is taken; done: when it is ready. */
export const TALK = {
  hello: { smash: ['One lane or two?', 'Burgers go left, people go right.'], crust: ['Oven is hot. So is everything that comes out of it.'], slow: ['Sit down. Nothing here is quick, and that is the point.'], wasabi: ['Welcome. The green stuff is stronger than it looks.'], noodle: ['Sit anywhere. Slurp everywhere.'], turning: ['It turns, I cut, you eat. Simple.'], green: ['Hello! Something that grew?'], spare: ['Round ones or round ones?'], crumb: ['Everything was flour this morning.'], bache: ['Hola! How deep do you want it?'], smoke: ['Follow the smoke, they said. And here you are.'], diner: ['Coffee first, or coffee first?'], kettle: ['Come in, come in. The water has just boiled.'], cold: ['Hurry up and choose, it is melting.'], idle: ['Engine off, coffee on.'], gull: ['Do not feed the gulls. They have a system.'], ox: ['Evening. The pie is good. The pie is always good.'], dusk: ['We never close. I do, at six.', 'Take your time. The fridge hums anyway.'], tank: ['No petrol today? Smart. Have a sandwich.'] },
  go: ['Coming up.', 'Right away.', 'Good choice.', 'I would have taken the same.', 'Give me a moment.'], done: ['There you go. Enjoy.', 'That is yours. Careful, hot.', 'Order up!', 'Here it is. Eat it while it is good.'], cold: ['There you go. Enjoy.', 'That is yours.', 'Here it is. Cheers.'],
};
/** The name of something in the middle of a sentence. */
export const said = f => /^(Kerb|Redline|Caesar|Victoria|Scotch)\b|\s[A-Z]/.test(f.name) ? f.name : f.name.charAt(0).toLowerCase() + f.name.slice(1);
/** What comes after the last bite. */
export const AFTER = { bite: ['Not a crumb left', 'That did not last long', 'Gone'], fork: ['The plate is clean', 'Every last bit'], spoon: ['The spoon is happy', 'Scraped out to the bottom'], sticks: ['Nothing got away', 'The sticks can rest now'], pick: ['Only salt and memories left', 'The box is empty'], sip: ['Empty', 'The last drop is always the best'], straw: ['That noise means it is empty', 'Empty'], lick: ['It did not stand a chance', 'Faster than the sun'] };

/** Every dish and every article by its key: { key, name, price, kind, o, gives, min, say, n, b, how, … }. n and b are its own, or those of its kind. */
export const FOOD = {};
const put = (key, f) => { const K = KINDS[f.kind] || {}; return FOOD[key] = { key, ...K, ...f, n: f.o.n || K.n || 1, b: f.o.b || K.b || 1 }; };
for (const [brand, L] of Object.entries(DISHES)) L.forEach(([kind, o, gives, min, say], i) => { const [name, price] = BRANDS[brand].menu[i]; put(`${brand}/${name}`, { brand, name, price, kind, o, gives, min, say }); });
for (const g of GOODS) put(g.id, { ...g, brand: 'store' });
/** The menu of a brand as keys. */
export const menuOf = brand => BRANDS[brand].store ? GOODS.map(g => g.id) : BRANDS[brand].menu.map(([name]) => `${brand}/${name}`);
/** Everything that can be tasted: one list for each restaurant, and one for both kinds of store. */
export const BOOK = [...Object.keys(DISHES).map(k => ({ id: k, name: BRANDS[k].name, keys: menuOf(k) })), { id: 'store', name: 'Dusk to Dusk and Half Tank', keys: GOODS.filter(g => g.kind).map(g => g.id) }];
/** The pictures of all of it, assets/food.webp, drawn by tools/food/sheet.mjs: ten in a row, in the order of FOOD. */
export const PIC = { s: 160, row: 12 }, ORDER = Object.keys(FOOD), picCell = key => { const i = ORDER.indexOf(key); return [i % PIC.row * PIC.s, (i / PIC.row | 0) * PIC.s, PIC.s, PIC.s]; };
