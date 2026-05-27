import type { ServerWebSocket } from "bun";
import { port } from "./config";
import { getSettings } from "./database";
import { lanUrls } from "./network";
import { pets } from "./pet-state";
import type { ClientData } from "./types";
import { getWeather } from "./weather";
import type { DeviceSlot, SnapshotMessage } from "../src/shared";

export const clients = new Set<ServerWebSocket<ClientData>>();

export function connectionCounts(): Record<DeviceSlot, number> {
  return Array.from(clients).reduce(
    (counts, client) => {
      if (client.data.slot) {
        counts[client.data.slot] += 1;
      }
      return counts;
    },
    { A: 0, B: 0 } satisfies Record<DeviceSlot, number>
  );
}

export function snapshot(): SnapshotMessage {
  return {
    type: "snapshot",
    serverTime: Date.now(),
    pets,
    weather: getWeather(),
    settings: getSettings(),
    connections: connectionCounts(),
    lanUrls: lanUrls(port)
  };
}

export function broadcastSnapshot() {
  const payload = JSON.stringify(snapshot());
  for (const client of clients) {
    client.send(payload);
  }
}
