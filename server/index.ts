import { randomUUID } from "node:crypto";
import { defaultCity, distRoot, httpsEnabled, port } from "./config";
import { lanUrls } from "./network";
import { clearExpiredMotorState } from "./pet-state";
import { handleApiRequest } from "./routes";
import { broadcastSnapshot } from "./session";
import { serveStatic } from "./static";
import { loadTlsOptions } from "./tls";
import type { ClientData } from "./types";
import { getWeatherForSlot, tryRefreshWeather } from "./weather";
import { websocketHandlers } from "./websocket";
import { deviceSlots } from "../src/shared";

for (const slot of deviceSlots) {
  void tryRefreshWeather(slot, defaultCity, broadcastSnapshot);
}

setInterval(() => {
  clearExpiredMotorState();
  broadcastSnapshot();
}, 1000);

setInterval(() => {
  for (const slot of deviceSlots) {
    void tryRefreshWeather(slot, getWeatherForSlot(slot).city, broadcastSnapshot);
  }
}, 15 * 60 * 1000);

Bun.serve<ClientData>({
  port,
  hostname: "0.0.0.0",
  tls: httpsEnabled ? loadTlsOptions() : undefined,
  async fetch(req, server) {
    const url = new URL(req.url);

    if (url.pathname === "/ws") {
      const upgraded = server.upgrade(req, {
        data: {
          id: randomUUID(),
          slot: null
        }
      });
      return upgraded ? undefined : new Response("Upgrade failed", { status: 400 });
    }

    const apiResponse = await handleApiRequest(req, url);
    if (apiResponse) {
      return apiResponse;
    }

    return serveStatic(distRoot, url.pathname);
  },
  websocket: websocketHandlers
});

const protocol = httpsEnabled ? "https" : "http";
console.log(`Peek ${protocol.toUpperCase()} server listening on ${port}`);
for (const url of lanUrls(port, protocol)) {
  console.log(url);
}
