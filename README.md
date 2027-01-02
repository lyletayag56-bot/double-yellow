# Double Yellow

An original open-road racing game for one or two players on one screen. It runs in the browser with WebGL 2 and needs no install.

**Play it:** https://lyletayag56-bot.github.io/double-yellow/

Every push to `main` updates the live game (GitHub Pages, served from the root of `main`).

## Play locally

    node tools/serve.mjs 8080

Then open http://localhost:8080. Any static web server works.

## What is where

| Path | What |
|---|---|
| `index.html`, `css/`, `src/`, `assets/`, `lib/` | The game. These five are all that ships. |
| `src/main.js` | Boot, main loop, game modes |
| `src/world/` | Island data, road graph, ground queries, roadside props |
| `src/vehicles/` | Physics for cars, motorbikes, trucks and trailers, and geometry loading |
| `src/render/` | Sky, terrain, roads, water, plants, city, cars, effects, post-processing |
| `src/game/` | Simulation, racing lines, computer drivers, races, scoring, save data, cameras |
| `src/data/` | Cars, events, challenges, story missions |
| `src/ui/`, `src/audio/` | Interface and sound |
| `tools/world`, `tools/cars`, `tools/tex` | Generators that made the island, cars and textures |
| `tools/audio` | Prepares the songs for the radio, and tests the sound |
| `tools/shops` | Draws the sheet with all signs, badges, menus and goods of the shops |
| `tools/test/` | Automated tests |

## Driver's seat

Press the camera key once for the view from inside. Player 1 looks out of the side windows with Q and E, player 2 with `[` and `]` (or 4 and 6 on the number pad), and a gamepad uses the right stick. Manual gears are on Z and X.

The driver's hands act out what you do: the left presses the horn or flicks the light stalk, the right pulls the handbrake, changes gear and works the radio. Each move is a job in `_hands()` in `src/render/cockpit.js`.

Interiors are built by `node tools/cars/cabin.mjs [car ...]` from each car's own body shape, and drawn by `src/render/cockpit.js`. Trim colours are the `TRIMS` table there. Rerun the builder after changing a car's body.

## Characters

Every player has a character of their own: gender, height, body type, skin, face, hair, beard, clothes in any colour, hats, helmet, bags. "Your character" on the title screen, "Character" in the pause menu and "Driver" in the garage open the wardrobe. They wear it on foot, at the wheel, on a motorcycle, as a passenger, and one sees one's own sleeves, skin or gloves on the steering wheel.

| File | What it does |
| --- | --- |
| `src/game/look.js` | Everything that can be chosen, the ready-made outfits, a character out of a hat, and tidying up what was saved |
| `src/ui/wardrobe.js` | The screen: tabs, colours, sliders, and the camera that moves to whatever is being changed |
| `src/ui/crew.js` | Who wears what just now (helmet, hat, coat), and the figure that sits at the wheel in place of the driver built into every car |
| `src/render/people.js` | `wear()` turns the choices into parts, colours and proportions. `Star` draws one player's figure from its own, finer model |
| `tools/people/more.mjs` | The shapes only players wear: hairstyles, beards, hats, jacket, vest top |

To add a piece of clothing or a hairstyle: a shape in `more.mjs`, a line in `parts.mjs` (at the end, part numbers are counted), `node tools/people/build.mjs NAME`, an entry in `LISTS` in `look.js`, and what it consists of in `wear()`. If it needs a cloth of its own, give it a number in `KIND` and paint it in the shader under `#ifdef STAR`.

The way into every vehicle is planned for somebody of 1.78 m. `fitted()` in `people.js` puts other bodies into the same plan: hands and feet stay where they are, everything between them adapts. In the seat tall people make themselves small, whoever cannot reach the wheel leans forward, and hair and hats stay below the roof (`headroom()` in `src/game/board.js`).

## On foot

Stop anywhere, get out, walk or run where you like, and come back: the car, truck or motorbike stays exactly where you left it. A blue parking sign points to it from anywhere on the island and says how far away it is, the map shows it, and the pause menu takes you back to it or brings it to the nearest road.

| | Player 1 | Player 2 | Gamepad | Touch |
|---|---|---|---|---|
| Get out, get in | G | `\` or + on the number pad | Hold X | Out, In |
| Walk | W A S D | Arrow keys | Left stick | Round stick |
| Run | Shift | Right Shift | RT | Push the stick all the way |
| Jump | Space | Comma | A | Jump |
| Sit down, stand up | X | `;` or 9 on the number pad | B | Sit, Stand |
| Look around | Mouse after a click, or Q and E | `[` and `]` | Right stick | Drag |
| Beep and flash the car | H | `/` | Press the left stick | Beep |

A quick tap on Run keeps you running. Keep walking into a guard rail or a low fence to climb over it. The camera key switches to your own eyes.

Every vehicle with doors has real ones: the driver takes the handle, opens the door, ducks under the edge of the roof into the seat, and pulls the door shut. Lorries are climbed by their steps, vans slide open, the bus folds its doors, and a motorbike takes a leg over the back. Walk off without shutting the door and it falls shut by itself.

The sit key works on benches, café chairs and bus shelters, next to other people if there is room, and anywhere on the ground that is not too steep. Seated people change their posture now and then, look around, and get up with the same key, with the walking keys, or with the get-in key, which also walks them to their car.

| File | What it does |
|---|---|
| `src/game/walk.js` | The rules without any drawing: walking, slopes, water, walls, climbing, getting in and out of every vehicle, the camera, and what an empty vehicle does |
| `src/game/board.js` | Plans how somebody gets into a vehicle, from the measurements of its door, seat, roof and steering wheel: where the hands and feet go, and how the body bends so that legs reach the ground and the head stays below the roof. Getting out is the same film backwards |
| `src/game/sit.js` | The same for sitting down on a seat or on the ground, the postures, and getting up again |
| `src/game/door.js`, `src/render/doors.js` | How each kind of door moves, and drawing the opening, the cabin behind it and the door |
| `tools/cars/doors.mjs` | Cuts the front doors out of the finished car models (`assets/cars/<id>_door.png`) and measures them (`src/data/doors.js`). Run it for a car after changing that car, then once with `--table` |
| `src/ui/afoot.js` | Keys, prompts, the blue sign, the key beep, saving, fingers and mouse |

Nobody on foot gets hurt: they jump clear of cars like everybody else on the island. Other drivers stop for them, and find a way round a car that was left in the road (`round()` in `src/game/traffic.js`). In races and challenges everybody stays in the car.

## Two players

Player 1 pauses with Esc, player 2 with Backspace (or minus on the number pad), and a gamepad with its Menu button. The pause menu has a car button for each player: both share one garage, and `game.bench` is the car being worked on. If both pick the same car, player 2 gets a copy in another colour (`carFor()` in `src/main.js`).

### Riding along

In free driving one of you can get in with the other. Walk up to their car and press the use key, or take "Ride with Player 1" or "Pick up Player 2" in the pause menu, which works from anywhere. Your own vehicle waits where you left it.

| | Player 1 | Player 2 | Gamepad |
|---|---|---|---|
| Get in with the other player | F or G beside their car | Enter or `\` | X |
| Look around in there | Q and E, or the mouse | `[` and `]` | Right stick |
| From your seat, from outside, from further away | C | Full stop | Y |
| Get out | G | `\` | Hold X |

Every car, van and lorry has a door and a seat on the right for the passenger. On a motorbike they climb on behind the rider, and in the city bus they sit among the seats at the back. Only the Arrow and the LM-1 are built for one. The driver sees who sits beside them, and the car stands still while a door is open. Asking to get out on the move tells the driver, and it happens at the next stop.

| File | What it does |
|---|---|
| `src/game/board.js` | Works out the second seat of each vehicle and the way into it, together with the driver's |
| `src/game/lift.js` | How a passenger sits, sways with the car and looks around, without any drawing |
| `src/ui/guest.js` | Who rides with whom: keys, prompts, getting in and out, the two views |

`node tools/test/lift.test.mjs` throws every vehicle about with somebody in the second seat, and `node tools/test/foot.mjs along` and `both` play it with real keys.

## Motorbikes and trailers

**Motorbikes** are `tools/cars/moto/*.mjs`, built with `node tools/cars/bikes.mjs [bike ...]`, which also writes `src/data/bikes.js`. They run on the same physics as the cars, on four hidden contact points, so they cannot fall over; the lean, the wheelies and the rider's arms are worked out from what the bike is doing. The view from the saddle shows the machine itself and adds clocks, hands and sleeves.

**Trailers** come from `node tools/cars/trailers.mjs` (`src/data/trailers.js`). `src/vehicles/trailer.js` pulls them: the nose rides on the truck's hitch and the wheels can only roll, so a trailer cuts corners, folds when pushed back and passes knocks on to the truck. Trailers come along in free driving and are left behind for races. Run `node tools/test/trailer.test.mjs` after changing them.

## Life in the city

| File | What it does |
|---|---|
| `src/game/lanes.js`, `traffic.js` | Lanes, lights, signs and right of way; drivers who follow them |
| `src/game/streets.js` | How many vehicles are about, and which |
| `src/game/buses.js` | Bus lines, worked out from the stops in `src/world/city.js` |
| `src/game/people.js`, `src/render/people.js` | Everybody on foot: pavements, crossings, queues, benches, stallholders, spectators. Nobody can be run over: they jump clear. |
| `src/game/parked.js`, `src/render/parked.js` | Parked cars. They are cheap until something touches them, then they turn into real ones and go home later. |

The people come from `node tools/people/build.mjs all`: `assets/people.png` for everybody, `assets/figure.png` with the same parts in two and a half times the detail for the players. Settings > Graphics > People sets how many there are.

## The phone, rides and deliveries

Everybody has a phone. On foot it is pulled out and held in the hand, in a vehicle it sits in a holder beside the wheel (on a motorbike, on the handlebars), and in both places its screen is live. It shows the way, turn by turn, and has apps for work, maps, messages, money, the car, the radio, the weather and photos.

| | Player 1 | Player 2 | Gamepad |
|---|---|---|---|
| Take it out, go back | V | `=` | D-pad up, B |
| Move around on it | Q and E | `[` and `]` | D-pad |
| Choose | F | Enter | A |

Alone, the arrow keys, Enter, Backspace, Esc and the mouse work as well; on a touch screen, tap it. On foot, "Put it away" on the first page puts it into the pocket until it is taken out again.

**Hop In** is for driving people. Go on duty, accept somebody, stop beside them, and take them where they want to go. They get in by themselves, talk, and have moods: gentle ones, ones in a hurry, ones who want to go sideways. **Hot Bag** is for food and groceries. The bag stands on the yellow shelf in the shop; carry it to the car and to the customer's front door before it gets cold. Both pay more at night, in bad weather, for good ratings and for several good jobs in a row. In two-player games both can work at the same time, and either can carry a bag for the other.

There are 27 restaurants, cafés, stores and filling stations one can walk into, and 296 front doors that open.

| File | What it does |
|---|---|
| `src/data/shops.js`, `src/world/shops.js`, `src/render/shops.js` | The shops: brands and branches, their rooms, how they are drawn. The signs come from one sheet, `node tools/shops/sheet.mjs`. |
| `src/world/homes.js`, `src/render/homes.js` | Front doors, halls and garden paths of all houses |
| `src/game/addresses.js` | Where people live, work and meet, the kerb in front of it and the way to the door |
| `src/data/jobs.js`, `src/game/jobs.js` | What passengers and customers are like and say; what is offered, moods, warm food, pay, ratings, ranks. Nothing is drawn here. |
| `src/ui/jobs.js` | The people and bags out on the island, and what a player can do with them |
| `src/ui/phone.js`, `phonekit.js`, `phoneapps.js`, `nav.js` | The phone: keys, selection and notes; what pages are drawn with; the apps; directions and maps |
| `src/render/handy.js` | The phone in a hand or a holder, and the paper bags. `place()` finds the spot for the holder in each cabin, `beside()` on each motorcycle; `over()` draws its screen once more on the finished picture, as sharp as the monitor can show it. |

`node tools/test/jobs.test.mjs` checks the rules and walks to every front door, `node tools/test/shops.test.mjs` walks through every shop, and `node tools/test/phone.mjs` plays all of it with real keys, a gamepad and fingers. Its part `sharp` steps the game at exactly 60 pictures a second: movement blurs the world outside (`src/render/post.js`), and must leave alone whatever comes along. Materials say so by writing 0 into alpha, as cars, cabins, phones and everybody in a vehicle do.

## Eating and drinking

Every restaurant, café, store and filling station serves whoever walks in. At the counter the action key (F, Enter, X on a gamepad) opens the menu, and the dish one is looking at stands on the counter. Up and down choose, the action key adds, Space (the right Shift key, Y) pays with the phone. The staff turn to the kitchen and bring it: one thing goes into the hand, more comes on a tray.

- **At a table.** Sit down with the tray (X, `;`, B) and it stands on the table. They eat by themselves; the action key takes the next bite, Q and E choose something else. Whoever gets up early takes the tray along, and outside the rest goes into a bag. The other guests have lunch, too.
- **On the way.** One thing can be in the hand while walking, running, sitting on a bench or riding along. If one hand is enough for it, the other one can hold the phone. Everything else is in the bag: "My bag" on the first page of the phone.
- **At the wheel.** A cup or a burger stands between the seats, and the right hand fetches it for every bite. Soup needs a table, and a motorcycle needs both hands.
- **In the stores** there are things in the fridges, on the shelves, in the coffee corner and at the till, and a few one does not eat: an umbrella that opens by itself when it rains, a sponge and screen wash for the car, oil and tape for its dents, and sparklers.

Food does somebody good for some minutes: "+10% pay" for jobs, "+25% flow", or faster legs. The food book on the phone has all 132 dishes, and a stripe for everybody who has had everything at one place.

| File | What it does |
|---|---|
| `src/data/food.js` | Every dish and article: price, what it looks like, how it is eaten, what it does, what it says about itself; what the staff say. A new dish needs a line here and in the menu of its brand in `src/data/shops.js`; afterwards draw the pictures again with `node tools/food/sheet.mjs`. |
| `src/game/eating.js`, `bites.js` | How somebody eats: picking up, biting, chewing, putting down, and where the hands hold each thing; where the next bite goes, so that all are about as big. Nothing is drawn here. |
| `src/game/diners.js` | The guests who eat, and the staff who bring an order |
| `src/render/food.js`, `foodkit.js`, `labels.js` | The models, made from code for every stage between whole and gone, and the labels of bottles and bags |
| `src/render/snack.js` | Eating at the wheel, seen from the driver's seat. `slot()` finds a flat place between the seats of each cabin. |
| `src/ui/meals.js`, `foodpages.js` | The menu card, paying, trays, the bag, what food does; the pages on the phone |

Hands get their places from `p.feed`, see `feeding()` in `src/render/people.js`. Counters, fridges, shelves and tables are marked in `src/world/shops.js` (`_desk`, and `t` of a seat). `node tools/test/food.test.mjs` lets somebody of every size eat every dish and walks to every counter, `node tools/test/food.mjs` plays it with real keys, a gamepad and fingers.

## Time and weather

Press T while driving (hold the D-pad up on a gamepad), or use the weather app on the phone. Drag the sun along the day, pick one of eight kinds of weather or let it change by itself, and set how fast the clock runs. Races follow what you chose, unless the event's page asks for something else. What you change during a race lasts until that race is over.

| File | What it does |
|---|---|
| `src/game/weather.js` | The clock and the weather as plain numbers. `KINDS` says what each kind of weather is made of, `CLOCK` how fast time can run. Nothing is drawn here. |
| `src/render/weather.js`, `src/render/sky.js` | Show it: sky, light, rain, snow on the ground, fog and lightning. The sky is painted a strip at a time, so it can change while you drive. |
| `src/world/roofs.js` | Everything with a roof. Below it no rain and no snow falls, the ground stays dry, umbrellas are folded and the rain is quieter. |
| `src/ui/sky.js` | The panel |

Rain and snow take grip by type of tyre (`weatherGrip()` in `src/vehicles/physics.js`). Rivals brake earlier, everyday drivers slow down and switch their lights on, and people put up umbrellas. An event's `hour`, `cover` and `wet`, or `sky: 'storm'`, are its planned conditions.

It does not rain indoors: a new building one can enter, or a new roof to stand under, belongs in `roofs.js` (a place with a `roofs` list of its own is asked by it). `node tools/test/roofs.test.mjs` goes through all of them.

## Dust, stones, leaves and spray

Something comes off the wheels on every road, and it is what lies there: dust and small stones on tarmac, more of both at the edge and on tracks, red dust in the canyons, sand by the sea, salt on the pan, leaves of the trees that really stand beside the road, petals below the blossom, blades of grass and lumps of earth on a meadow, stalks in the corn, powder and crumbs in the snow, mud, spray, and a splash in every deep puddle. Spinning, sliding, braking and landing throw more of it. Every vehicle near a player does it, trailers too. Settings, Graphics, "Dust and spray from the wheels" goes from off to a lot.

| File | What it does |
|---|---|
| `src/game/grit.js` | The rules: `look()` says what lies at a place, `_wheel()` what one wheel throws up there. `DUST`, `LITTER` and the other tables have the colours and the leaves of every kind of tree. Nothing is drawn here. |
| `src/render/grit.js` | Draws it. Each particle is written down once, when it comes off the wheel; where it is after that is worked out on the graphics card. `MANY` is how many there can be at every level of graphics. |

When many cars are about, everybody gets a little less, so the limit holds. Sun, shadows, street lamps, headlights, underglow and the red lights behind a car all shine on the dust.

## Radio

Press J while driving (D-pad left on a gamepad, the FM button on a phone) to open the radio, N for the next station and K for the next song. Four stations belong to the island. Live FM finds real stations by country, kind or name and plays them as they are on air; the ones you keep join the island's. While a live station is on, N goes along the list it was picked from and passes over stations that do not answer.

The radio belongs to the car. It goes off when the last player gets out, and the same station comes on again with whoever gets in next, at the place in the song where it stopped.

| File | What it does |
|---|---|
| `src/audio/music.js` | The radio: songs that run into each other, stations that play on while another one is tuned in, the silence while nobody sits in a car, live streams, music for the menus |
| `src/audio/stations.js`, `songs.js` | The island's stations. The second one is written by `tools/audio/songs.py`. |
| `src/audio/live.js` | Asks the open [Radio Browser](https://www.radio-browser.info/) directory for real stations and tidies up what comes back. Nothing is asked before somebody picks Live FM. |
| `src/ui/radio.js` | The panel with the tuner dial, the list of countries, the song credits |

Add a song: check that its licence allows games, put it into `tools/audio/songs.json` and run `python3 tools/audio/songs.py`. That evens out the loudness, writes `songs.js`, and adds the artist to `assets/music/CREDITS.md`, which the licences ask for.

Live streams play outside the game's own mixer, because most stations do not let a web page touch their sound. A page on https can only play stations on https, so the others are left out, and so are broadcasters who refuse web pages (`CLOSED` in `live.js`).

## The lookout on Mount Orrin

Summit Road climbs to a terrace 603 m up. `tools/world/summit.py` shapes the road and the ground (it runs as part of `carve.py`), and the rest is built from one plan:

| File | What it does |
|---|---|
| `src/world/summit.js` | The plan: terrace, parapets, deck, hut, observatory, parking, solid parts |
| `src/render/summit.js`, `src/render/vista.js` | Draws it, and what there is to see from up there: the mainland, balloons, paragliders, sails, the ferry, mist at dawn |
| `src/game/view.js`, `src/ui/lookout.js` | The slow flight round either summit with place names, the greeting and its reward, the bell and the picture frame on the other one |
| `src/game/scope.js`, `src/ui/scope.js` | The telescopes: where they point, how far away that is, the picture through the eyepieces, keys and names |
| `src/game/sights.js`, `src/game/afar.js` | What there is to spot with them, and where sails, balloons and the ferry are at any moment |

Walk up to a telescope and press the action key. Aim with the walking keys, the mouse or a stick, zoom with Q and E (`[` and `]` for player 2, LT and RT on a gamepad, + and − on a touch screen) or the mouse wheel. Whatever is held in the middle for a moment counts as spotted. People and traffic follow the lens (`_eyes()` in `main.js`), and so do detail and shadows: a view with a `lens` is sharp around the place it looks at (`uEye`, `uZoom` in `src/render/shared.js`).

Brown signs on the quickest way up are placed by `src/world/props.js` from the road graph, so they follow when roads change.

## Mount Maeve and the Sky Ride

The mountain next to Mount Orrin has a road, too: Maeve Road leaves Orrin Pass, winds round the mountain two and a half times at a steady eleven percent, and ends on a square 458 m up that points at Mount Orrin. `tools/world/maeve.py` gives the mountain its crest, lays the road and paints the slopes. It runs last, after `under.py`, so nothing else on the island moves.

A cable car runs between the two summits all day: twenty glass cabins on one rope, 104 seconds a ride. Walk onto the platform and press the action key to get in; look around, down through the window in the floor, change seats, see it from outside, skip the rest, and get out on the other side or stay in for the way back. Two players may share a cabin: while one sits in it, the rope slows down for the other, who can join from anywhere on the platform.

| File | What |
|---|---|
| `src/world/top.js` | What both summits share: frame, outline, gate, parapets, parking, the way round for traffic |
| `src/world/maeve.js` | The second square: bell, picture frame, kiosk, people |
| `src/world/cable.js` | The stations, the way of the rope, and where every cabin is at any moment of the rope's clock |
| `src/game/skyride.js`, `src/ui/skyride.js` | Seats, getting in and out, the passenger's view; keys, words, two players. The rest is shared with the flights (`src/ui/ride.js`) |
| `src/render/stone.js`, `src/render/hall.js` | The building kit of both squares, and the stations |
| `src/render/maeve.js`, `src/render/cable.js` | The square; cabins, rope and wheels |

Where a cabin is depends on nothing but `cable.clock`, so the physics, the people, the picture and the passengers always agree. To move the rope, change `AT` in `cable.js` and `ROPE` in `maeve.py` together. `node tools/test/cable.test.mjs` checks the room around the rope, the doors, the platforms and the road, `node tools/test/skyride.mjs` plays it with keys, gamepad and fingers.

## The Night Shift

Every night from eight to five there is a car show on the big car park on Weaver Street: two rows of cars somebody has worked on, a stage with a DJ, a car of the night on a turntable, a ring of tyres for doughnuts, and two bays for the players. By day the stage is dark and one can wait for the evening there.

| File | What |
|---|---|
| `src/data/meet.js` | The guest list of the very first evening; the DJ's songs with their beats a minute |
| `src/data/builds.js` | What all other evenings are drawn from: regulars and their cars, 39 sets of colours, nine ways to build a car, sixteen mottos, what people say |
| `src/game/lineup.js` | Draws an evening from its number: the same number always gives the same cars, and no car comes as it was the night before |
| `src/world/meet.js` | The plan: gates, stage, turntable, portal, bays, ring, places to park and solid parts; `plan()` says who stands where on a certain night |
| `src/game/meet.js` | What a look is worth, tonight's order, a vote, the beat, the car in the ring, and an evening from start to end |
| `src/render/meet.js` | The structures, the picture wall, neon, beams, glow under the cars, five real spotlights (`uGigP` in `shared.js`) |
| `src/ui/meet.js`, `src/audio/party.js` | Cards, bays, the vote with its camera, copying a look, two players, the phone message; the music from the stage |

Walk up to a car to see its card, and press the action key to give your own car of that model the same look, or its old one back. Drive into a bay and press it to have your car looked at: paint, wheels, body, lights and stance bring up to twenty points each, a look nobody has seen yet a few more, dents and dirt cost some. Three nights out of four have a motto (chrome, big wings, everything green …): whoever fits gets six points more, and the phone says by day what the next one will be. First place goes on the turntable until the next evening. To add somebody, write a line into `REGULARS`; new colours go into `PALETTES`, a new motto into `MOTTOS` with its rule in `fits()`. The test draws two hundred evenings and says what does not fit.

## Underglow

Under the sills and bumpers of a car runs a strip of 96 lights. There are 23 patterns, one colour, two or all of them, four paths, both directions or there and back, speed, length, number and brightness; the lights can go by the road (then they stand still on it while the car drives over them), by the music or by the engine, turn red when the driver brakes, and carry on in the wheels and the footwells. Choose in the garage under Paint and style, or on the phone under My car.

| File | What |
|---|---|
| `src/game/glow.js` | The patterns and what every single light shows at any moment. Everything else asks this file |
| `src/ui/glow.js` | The page in the garage with its small moving cars; the page on the phone is in `phoneapps.js` |
| `src/audio/pulse.js` | Finds the beat in what the radio plays; without music it counts for itself |
| `src/render/cars.js`, `src/render/shared.js` | One small texture holds all strips, four rows for each car, every row more blurred than the last (`_strips()`, `strip()`, `neon()`): the nearest six cars really light up the ground |

A pattern is one entry in `PATTERNS`: a function that says how much of the first and of the second colour there is at a place along the path. Whatever flashes stays at three flashes a second or fewer, because faster ones can bring on a fit in some people, and the setting for flashes turns them into a slow swell; the test measures it.

## Tall Pines

The north-east of the map is a land of its own: 3.6 square kilometres of deep woods between a hanging bridge and the open sea, with a waterfall, a river, a lake and eight roads of its own. The Strait Road leads there over the bridge, the Pine Road along the north coast.

- **Lost Hat Falls** drop 58 metres into a round pool. A path runs behind the water, and there is a platform at the edge above and one below. A hat went over in 1903.
- **Loon Lake Cabin** is always open. Sleep until the evening or the morning, change clothes at the wardrobe, put a log on the fire, sit on the porch or at the end of the jetty.
- **Camp Marshmallow** has tents, picnic tables, an office and two camp fires. Sit down on a log and press the action key: forward and back move the stick, and the action key takes the marshmallow out. Golden brown pays best, three in a row pay three times as much.
- **The Lookout Tower** stands on the ridge, **the Old Giant** has a road through its trunk, **Lost Hat Bridge** has a roof.
- Deer graze at the edge of the woods, here and elsewhere on the island. They run from a car at fifty metres and from somebody who walks slowly at ten. Loons swim on the lake, and at night there are fireflies, frogs and an owl.
- Four races, a speed trap, a zone and a drift, six places to find.

| File | What |
|---|---|
| `src/world/size.js` | How large the map is. Everything that turns metres into cells or texture coordinates takes it from here |
| `tools/world/north.py` | Makes the land: hills, cliff, river, lake, roads, plants, colours. It writes one tile, `assets/world/north*`, and runs last; without `look` as an argument it overwrites them |
| `src/world/north.js` | Lays that tile over the older data, so that nothing on the old island moves |
| `src/world/woods.js` | The plan of everything that was built: floors and stairs, solid parts, roofs, seats, lamps, people, signs |
| `src/render/falls.js`, `woods.js`, `fires.js` | The rock and the falling water; the buildings and what is in them; flames, sparks, smoke and their light |
| `src/game/wild.js`, `src/render/wild.js` | Deer and loons: where, when they run, and how they move; fireflies |
| `src/ui/woods.js` | What one can do there, marshmallows, and which water, fire and voices one hears |

`node tools/test/woods.test.mjs` checks that the old island is where it was, that water stays between its banks, that every place can be walked to, and that no deer ends up in the lake. `node tools/test/woods.mjs` plays it with real keys.

## Tunnels

Three roads run underground: Orrin Tunnel through the mountain, with a cave and a lake halfway, Gull Key Tunnel under the sea, with a stretch of glass, and the Copper Mine. `tools/world/under.py` lays them and cuts the ground open at their mouths (it runs as part of `paint.py`); the rest is built from one plan:

| File | What it does |
|---|---|
| `src/world/tunnels.js` | The plan: cross-sections, caves, walls, benches, and the question whether something is inside, on the hill above or in front |
| `src/render/tunnels.js`, `tubes.js` | Lining, lamps, signs and portals, and the light in there: cars, people and smoke are lit by the lamps they stand under |
| `src/render/caves.js`, `mine.js`, `reef.js` | Glowworm Cavern, Copper Hall, and the sea around the glass |

Two things can now lie above each other. Whoever asks the world what is at a place says how high they are: `world.ground(x, z, y)`, `world.nearest(x, z, out, y)`, `world.tunnels.in(x, y, z)`.

## The airport

The Pan has a runway, four stands, hangars, a control tower and a hall to walk through. Airliners land, taxi to their gates, are pushed back and take off all day. They wait for whoever stands in their way, and go round again when somebody is on the runway. The island hopper flies between gate 1 and the grass strip on Gull Key, and a helicopter goes once round the island.

Both take passengers. Walk up to the steps while the aircraft waits, or to the island hopper's desk in the hall, and press the action key:

| In the seat | Player 1 | Player 2 | Gamepad | Touch |
|---|---|---|---|---|
| Look around | Mouse, Q and E, W A S D | `[` and `]`, arrow keys | Sticks | Drag |
| From outside and back | C | `.` | Y | Cam |
| Take the other window | X | `;` | B | Side |
| Skip the rest of the flight | F | Enter | X | Use |
| Get out while it is still at the gate | G | `\` | Hold X | Off |

Your vehicle comes along and waits in the car park. Nell, who flies the hopper, stands at the kerb and has four jobs, one of them a race against a jet.

| File | What it does |
|---|---|
| `src/world/airport.js` | The plan: pavement, hall, stands, tower, the strip on Gull Key, and everything solid |
| `src/game/flights.js`, `src/data/planes.js` | Who flies when and where, keeping clear of cars and of each other, and `stage()`, which makes the airfield ready for a job |
| `src/game/aboard.js`, `src/ui/ride.js` | Riding along: the steps, the seats, what the captain points out, the keys and the two cameras |
| `src/render/airport.js`, `planes.js`, `cabin.js` | Draws the buildings, the aircraft, and their cabins from inside |

The ground is levelled by `tools/world/under.py`, which holds the same numbers as the plan.

## Leaving out what nobody can see

A street hides most of a city. Before each picture `src/render/occlude.js` walks outwards from the camera in 512 directions and notes, for every distance, how steep a line of sight may be and still end in the ground or in a house. Whatever stays below that line is not drawn: blocks of houses, stretches of road, land, woods, grass, traffic lights, parked cars, traffic, people, and their shadows if those are out of sight too. Each player has a line of their own, it is worked out anew for every picture (under a millisecond), so nothing shows up late, and wherever it is not sure the thing is drawn.

Press **F3** for the frame rate and the number of things left out. Press it again to have them drawn after all and compare, and a third time to put it away.

What is solid and stands on the ground hides things by itself if it is built with `_box` in `structures.js`. Anything a system adds to the scene is left out when it is hidden; set `below` on a system whose things lie under the ground, and give a mesh its true `boundingBox` if its shader moves the corners. Do not put two things that stand far apart into one mesh: its box would reach across everything between them.

Everything in the scene is put in its place once a frame, right after the systems' `update`. Whoever writes into a `.matrix` by hand there sets `matrixWorldNeedsUpdate`; whoever moves something later, in `view`, calls `updateMatrixWorld` on it.

## Common changes

- Add a race: one entry in `src/data/events.js`, then run `node tools/test/events.test.mjs 0/1`.
- Change a car's numbers: edit `tools/cars/data.mjs` and rerun it. Colours and prices live there too.
- Change the island: edit `tools/world/*.py`, run `terrain.py`, `roads.py`, `carve.py`, `paint.py`, `north.py` in that order, then the tests. `grade.py` (used by `carve.py`) solves all road heights together so junctions are level and no crest launches a car; its limits are in `KMAX`.

## Tests

    node tools/test/physics.test.mjs      # acceleration, braking, grip, a lap of the coast road
    node tools/test/events.test.mjs 0/1   # a full field of computer drivers on every course
    node tools/test/steps.test.mjs        # no sudden steps in any road surface
    node tools/test/bumps.test.mjs        # the speed at which each road's crests would lift a car
    node tools/test/air.test.mjs 0/1      # drives every road and counts time in the air
    node tools/test/blocked.test.mjs      # nothing solid standing in any road
    node tools/test/traffic.test.mjs 1 3 30 city   # seed, minutes, cars: do the drivers keep to the rules?
    node tools/test/rude.test.mjs 1 2     # and do they cope with a reckless player?
    node tools/test/left.test.mjs 1 24    # seed, places: does everybody get past a car that was left in the road?
    node tools/test/people.test.mjs 1 3 life       # or "menace", "top", "maeve": pavements, crossings, getting clear of cars, the crowd on either summit
    node tools/test/bus.test.mjs 1 3      # lines, stops, pulling out
    node tools/test/weather.test.mjs      # the clock, and how one kind of weather turns into another
    node tools/test/roofs.test.mjs       # it must not rain indoors: every shop, hall, station, petrol station, bus shelter and stall
    node tools/test/rain.mjs              # the same in the real picture: drops, wet ground, cars, two players, sound
    node tools/test/grip.test.mjs         # braking and cornering on dry, wet and snowy roads
    node tools/test/events.test.mjs 0/1 snow       # or "rain": every course again on slippery roads
    node tools/test/sky.mjs               # real keys, mouse and gamepad on the time and weather panel
    node tools/test/radio.mjs             # the radio with keys, mouse, gamepad and touch; good and broken live stations
    node tools/audio/test.mjs             # everything that makes a sound, and every song
    node tools/test/input.mjs             # real key presses through the menus and two-player driving
    node tools/test/lookout.mjs           # real key presses at the lookout, alone and with two players
    node tools/test/cable.test.mjs        # "rope", "door", "walk", "square" or "road": the cable car and the second summit
    node tools/test/skyride.mjs           # the same in the real game: keys, two players, gamepad, fingers
    node tools/test/meet.test.mjs         # the car show: two hundred evenings, the room, points and prizes, every wheel on the ground, the crowd
    node tools/test/grit.test.mjs         # "roads", "land", "weather", "wheels" or "many": what comes off the wheels on every road, and how much of it
    node tools/test/grit.mjs              # "road", "wet", "two" or "setting": the same in the real game with real keys, and whether every shader compiles
    node tools/test/glow.test.mjs         # the light under the cars: every pattern with every setting, speed, flashes, colours, the texture
    node tools/test/glow.mjs              # "garage", "phone", "show" or "traffic": the same in the real game with real keys
    node tools/test/meet.mjs              # "vote", "foot", "two" or "day": the same in the real game with real keys
    node tools/test/woods.test.mjs        # Tall Pines: the land, the ways, marshmallows, deer
    node tools/test/woods.mjs             # "cabin", "camp", "two", "wild" or the id of a race there: the same in the real game with real keys
    node tools/test/scope.test.mjs        # every telescope, every sight, and life in the street that is looked at
    node tools/test/scope.mjs             # the same with real key presses, mouse and wheel, alone and with two players
    node tools/test/tunnels.test.mjs      # "shape" or "drive": room, light, walls and benches below; every kind of vehicle through every tunnel
    node tools/test/tunnel.mjs            # the same in the real game with real keys, alone and with two players
    node tools/test/airport.test.mjs      # "ground", "fly", "cars", "ride" or "jobs": the buildings, the planes, cars in their way, passengers, and the airfield's part in Nell's jobs
    node tools/test/ride.mjs              # riding along and Nell's jobs in the real game: keys, two players, fingers
    node tools/test/figure.test.mjs       # characters: every choice, old and broken saves, all body sizes in every seat and on the way into it
    node tools/test/wardrobe.mjs          # the wardrobe in the real game: keys, mouse, gamepad, fingers, two players
    node tools/test/foot.test.mjs         # the player on foot everywhere on the island, in and out of every vehicle, on every seat
    node tools/test/foot.mjs              # the same in the real game: keys, gamepad, fingers, two players, saving
    node tools/test/shops.test.mjs        # every shop: in by the door, to the shelf and back, seats, staff, the camera inside
    node tools/test/jobs.test.mjs         # "offers", "ride", "food", "pay" or "homes": what the apps offer, moods, warm food, pay, and the way to every front door
    node tools/test/phone.mjs             # the phone, rides and deliveries in the real game: keys, two players, gamepad, fingers
    node tools/test/food.test.mjs         # "list", "bites", "eat", "hands", "models", "shops" or "serve": dishes, bites, hands and lips, models, the way to every counter, the staff
    node tools/test/food.mjs              # ordering, shopping, eating and drinking in the real game: keys, two players, gamepad, fingers, at the wheel
    node tools/test/occlude.test.mjs 260 7         # cameras, seed: is everything that is left out really hidden?
    node tools/test/hidden.mjs            # the same in the real game: every picture drawn with and without the hidden things must be the same

Append `?q=low`, `medium`, `high` or `ultra` to the address to force a graphics level.

## Credits

The island, cars, characters, textures and sounds were made for the game.

The songs are by independent artists who let everybody use their work, under CC BY or CC0: see [`assets/music/CREDITS.md`](assets/music/CREDITS.md), or Settings > Sound > Songs and credits in the game.

Third-party pieces: three.js (MIT), Overpass and Barlow Condensed (SIL Open Font License). Live stations are listed by [Radio Browser](https://www.radio-browser.info/) and belong to their broadcasters.
