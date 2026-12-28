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
| `src/vehicles/` | Car physics and car geometry loading |
| `src/render/` | Sky, terrain, roads, water, plants, city, cars, effects, post-processing |
| `src/game/` | Simulation, racing lines, computer drivers, races, scoring, save data, cameras |
| `src/data/` | Cars, events, challenges, story missions |
| `src/ui/`, `src/audio/` | Interface and sound |
| `tools/world`, `tools/cars`, `tools/tex`, `tools/audio` | Generators that made the island, cars, textures and music |
| `tools/test/` | Automated tests |

## Driver's seat

Press the camera key once for the view from inside. Player 1 looks out of the side windows with Q and E, player 2 with `[` and `]` (or 4 and 6 on the number pad), and a gamepad uses the right stick. Manual gears are on Z and X.

The driver's hands act out what you do: the left presses the horn or flicks the light stalk, the right pulls the handbrake, changes gear and works the radio. Each move is a job in `_hands()` in `src/render/cockpit.js`.

Interiors are built by `node tools/cars/cabin.mjs [car ...]` from each car's own body shape, and drawn by `src/render/cockpit.js`. Trim colours are the `TRIMS` table there. Rerun the builder after changing a car's body.

## Two players

Player 1 pauses with Esc, player 2 with Backspace (or minus on the number pad), and a gamepad with its Menu button. The pause menu has a car button for each player: both share one garage, and `game.bench` is the car being worked on. If both pick the same car, player 2 gets a copy in another colour (`carFor()` in `src/main.js`).

## Common changes

- Add a race: one entry in `src/data/events.js`, then run `node tools/test/events.test.mjs 0/1`.
- Change a car's numbers: edit `tools/cars/data.mjs` and rerun it. Colours and prices live there too.
- Change the island: edit `tools/world/*.py`, run `terrain.py`, `roads.py`, `carve.py`, `paint.py` in that order, then the tests. `grade.py` (used by `carve.py`) solves all road heights together so junctions are level and no crest launches a car; its limits are in `KMAX`.

## Tests

    node tools/test/physics.test.mjs      # acceleration, braking, grip, a lap of the coast road
    node tools/test/events.test.mjs 0/1   # a full field of computer drivers on every course
    node tools/test/steps.test.mjs        # no sudden steps in any road surface
    node tools/test/bumps.test.mjs        # the speed at which each road's crests would lift a car
    node tools/test/air.test.mjs 0/1      # drives every road and counts time in the air
    node tools/test/blocked.test.mjs      # nothing solid standing in any road
    node tools/test/input.mjs             # real key presses through the menus and two-player driving

Append `?q=low`, `medium`, `high` or `ultra` to the address to force a graphics level.

## Credits

Everything in the game was made for it: the island, cars, characters, textures, sounds and music.
Third-party pieces: three.js (MIT), Overpass and Barlow Condensed (SIL Open Font License).
