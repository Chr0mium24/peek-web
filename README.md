# Peek

Two-person embedded pet simulator for a round-screen device concept.

## Run

```bash
bun install
bun run build
bun run start
```

Open the LAN URL printed by the server on desktop or mobile. Use slot `A` on one device and slot `B` on the other.

If Bun is not installed globally yet, prefix the commands with `npx`, for example `npx bun run start`.

## Scripts

- `bun run build`: type-check and build the mobile web frontend.
- `bun run start`: serve the built frontend and WebSocket API.
- `bun run dev`: build once, then run the Bun server in hot mode.
- `bun run dev:client`: run Vite only, proxying API and WebSocket requests to the Bun server.
- `bun run dev:server`: run only the Bun server.
