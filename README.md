# Peek

Two-person embedded pet simulator for a round-screen device concept.

## Run

```bash
bun install
bun run build
bun run start
```

Open the LAN URL printed by the server on desktop or mobile. Use slot `A` on one device and slot `B` on the other.

The server uses HTTPS by default so phone motion APIs can run in a secure context. It creates a local self-signed certificate in `.peek-data/certs` on first start, so the browser may ask you to continue or trust the certificate. If your LAN IP changes and the phone reports a certificate hostname mismatch, delete `.peek-data/certs` and restart. For plain HTTP during debugging, run `PEEK_HTTPS=0 bun run start`.

On a phone, tap the IMU phone button to grant motion access. Button presses call the browser Vibration API locally, and remote motor pulses vibrate the paired phone when the browser supports `navigator.vibrate`.

If Bun is not installed globally yet, prefix the commands with `npx`, for example `npx bun run start`.

Set an initial weather city with:

```bash
PEEK_CITY=Shenzhen bun run start
```

## Scripts

- `bun run build`: type-check and build the mobile web frontend.
- `bun run start`: serve the built frontend and WebSocket API.
- `bun run dev`: build once, then run the Bun server in hot mode.
- `bun run dev:client`: run Vite only, proxying API and WebSocket requests to the Bun server.
- `bun run dev:server`: run only the Bun server.

## API

- `GET /api/session`: current pair snapshot.
- `GET /api/stats/interaction`: today 5-minute interaction buckets and current-week interaction totals.
- `POST /api/config/city`: body `{ "slot": "A", "city": "Shenzhen" }`; updates that device slot's weather city and broadcasts the new snapshot.

Device settings, such as sleep time, sensor threshold, and motor strength, are stored locally in the browser with `localStorage`.

## Structure

- `server/index.ts`: Bun server entry, timers, WebSocket upgrade.
- `server/routes.ts`: HTTP API routes.
- `server/database.ts`: SQLite interaction statistics.
- `server/websocket.ts`: WebSocket message handling.
- `server/pet-state.ts`: pair pet state, IMU, motor, battery behavior.
- `server/weather.ts`: city lookup and weather refresh.
- `server/static.ts`: production frontend serving.
- `src/main.ts`: browser app wiring and event flow.
- `src/template.ts`: HTML shell.
- `src/dom.ts`: DOM references.
- `src/display.ts`: UI formatting and display mapping.
- `src/device.ts`: local client id and slot storage.
- `src/icons.ts`: Lucide icon registry.
