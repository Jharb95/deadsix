# Dead Six

Browser FPS built with three.js. Zombie Survival mode with a 6-operator squad (you + 5 AI), teams IDF (blue) and PLO (red).

## Run it
Serve the folder with any static server (opening index.html directly from disk won't load the modules):

    python -m http.server 8000

Then open http://localhost:8000. It also works as-is on GitHub Pages or Netlify.

## Where things live
- `js/config.js` — guns, skins, killstreaks, challenges, zombie stats (start here to tune balance)
- `js/maps.js` — the three maps and the zombie pathfinding grid
- `js/game.js` — player, squad bots, zombies, waves, shooting, streaks
- `js/weapons.js` — gun models and the first-person viewmodel
- `js/hud.js` — HUD, CoD-style minimap, killfeed, scoreboard
- `js/menu.js` — main menu, loadout, armory, challenges, settings
- `js/save.js` — profile and challenge progress (saved in localStorage)
- `js/net.js` — multiplayer plan / stub
- `assets/` — models (from the three.js examples) and textures
