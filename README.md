# QuizVerse

Multiplayer quiz games with 3D characters. Car Racing is the main one: the cars stop for a question every 10 seconds, and the faster you answer correctly, the bigger your boost.

## Run it

You need [Node.js](https://nodejs.org) 24 or newer.

```powershell
npm install
npm run build
npm start
```

Open http://localhost:8787. The window also prints the address that phones and laptops on the same Wi-Fi can use. Windows may ask to allow Node through the firewall the first time: choose private networks.

To play as two people on one computer, use two different browsers, or one normal and one private window.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the site and reloads as you edit (this computer only) |
| `npm run build` | Checks types and builds the site into `dist` |
| `npm test` | Runs the physics tests and real multiplayer games (about 10 minutes) |

- `server/` accounts, quizzes, rooms and every game's rules
- `shared/` car physics, tracks, shop items and types used by both sides
- `src/` the website, 3D models and game screens
- `data/` the database and uploaded pictures. Back this up. Delete it to start again.

## Turn on the AI question writer

It is off until you add credentials, and Anthropic charges for use. Either:

1. Run `ant auth login`, then put `QUIZVERSE_AI=1` in a file called `.env` in this folder.
2. Or put `ANTHROPIC_API_KEY=your-key` in `.env`.

Restart the server afterwards. Never share `.env`.

## Play with friends elsewhere

The included `render.yaml` sets everything up on [Render](https://render.com):

1. Sign in to Render with GitHub.
2. Choose **New**, then **Blueprint**, and pick this repository.
3. Confirm. Render builds the game and shows its public address.

It uses the free plan, so accounts, scores and new quizzes are wiped whenever the server restarts. `render.yaml` explains how to switch to a paid plan that keeps them.

Each upload to the `main` branch restarts the site for a few seconds and ends any games being played.

On another host, run Node all the time with a saved disk and WebSockets. Use `npm run build` then `npm start`, set `PORT` if the host needs it, point `DATA_DIR` at the saved disk, and serve it over HTTPS with `COOKIE_SECURE=1`. Set `TRUST_PROXY=1` only if the host sits in front of the server and sets `X-Forwarded-For`.

## Good to know

- There is no email password reset.
- Cars are cosmetic. They all drive the same, so nobody can buy a win.
- Practising alone earns reduced rewards and does not count as a win.
