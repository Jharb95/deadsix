# DEAD SIX game server

Cloudflare Worker that runs online accounts, cloud saves, the global kills
leaderboard, and live match lobbies.

| Piece | What it uses |
|---|---|
| Accounts, saves, leaderboard | D1 database (SQLite), created automatically on first deploy |
| Match lobbies (4-player Zombies, 6v6 TDM) | Durable Objects: one `Lobby` per match, one `Matchmaker` |

Everything fits in Cloudflare's free Workers plan while the player count is small.

## Deploy from the Cloudflare dashboard (no installs needed)

1. Sign up or log in at dash.cloudflare.com.
2. Go to **Workers & Pages** → **Create** → **Import a repository**, and connect your GitHub account.
3. Pick the **deadsix** repo.
4. In the build settings, set **Root directory** (sometimes called *Path*) to `server`.
   Leave the deploy command as `npx wrangler deploy`.
5. Click **Deploy**. When it finishes, copy the Worker's URL. It looks like
   `https://deadsix-api.<your-name>.workers.dev`.
6. Check it works: open `<that URL>/api/health` in a browser. You should see `{"ok":true,...}`.
7. Put the URL in `js/config.js` as `API_URL` (or send it to Claude to do it) and push.

After that, every push to `main` that changes `server/` redeploys the backend automatically.

If the first deploy complains about the database, create one by hand:
**Storage & Databases** → **D1** → **Create**, name it `deadsix`, then add its
ID to `wrangler.toml` under `[[d1_databases]]` as `database_id = "..."`.

## Deploy from a terminal (optional, needs Node.js)

```
cd server
npm install
npx wrangler login
npx wrangler deploy
```

## Run it on your own computer

```
cd server
npm install
npx wrangler dev
```

Then, in the game's browser console:
`localStorage.setItem('deadsix.api', 'http://127.0.0.1:8787')` and reload.

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/api/health` | Server is up |
| POST | `/api/register` | `{ username, key, profile? }` → `{ token, name, profile }` |
| POST | `/api/login` | `{ username, key }` → `{ token, name, profile, savedAt }` |
| POST | `/api/logout` | Ends this session |
| GET | `/api/me` | Your saved profile |
| PUT | `/api/profile` | `{ profile }`, saves progress and updates your leaderboard row |
| POST | `/api/password` | `{ oldKey, newKey }`, logs out your other devices |
| GET | `/api/leaderboard?limit=50` | Top players by total kills, plus your rank |
| GET | `/api/match?mode=zombies\|tdm` | A lobby with a free slot |
| WS | `/api/lobby/<id>?mode=…&token=…` | Join that match |

Signed-in calls send `Authorization: Bearer <token>`.

**Passwords:** the game stretches the password in the browser (PBKDF2-SHA256,
150,000 rounds) and sends only that key. The server salts and hashes it again
before storing it. Real passwords never reach the server or the database.
After 8 wrong passwords, logins for that name are paused for 5 minutes.

**Settings** (`wrangler.toml` → `[vars]`): `ALLOWED_ORIGINS` limits which sites
may call the API, for example `https://jharb95.github.io`. The default `*` allows any site.
