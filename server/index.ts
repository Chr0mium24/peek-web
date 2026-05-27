import { randomUUID } from "node:crypto";
import { networkInterfaces } from "node:os";
import { extname, join, normalize } from "node:path";
import type { ServerWebSocket } from "bun";
import {
  clamp,
  deviceSlots,
  emptyImu,
  emptyMotor,
  isDeviceSlot,
  otherSlot,
  type ClientMessage,
  type DeviceSlot,
  type ImuState,
  type PetDevice,
  type SnapshotMessage
} from "../src/shared";

interface ClientData {
  id: string;
  slot: DeviceSlot | null;
}

const port = Number(Bun.env.PORT ?? 3001);
const distRoot = normalize(join(import.meta.dir, "..", "dist"));
const clients = new Set<ServerWebSocket<ClientData>>();

const pets: Record<DeviceSlot, PetDevice> = {
  A: createPet("A", "Nemu"),
  B: createPet("B", "Mori")
};

function createPet(slot: DeviceSlot, name: string): PetDevice {
  return {
    slot,
    name,
    wakeCountToday: 0,
    mood: "sleeping",
    lastWakeAt: null,
    lastAction: "睡觉中",
    imu: emptyImu(),
    motor: emptyMotor(),
    updatedAt: Date.now()
  };
}

function connectionCounts(): Record<DeviceSlot, number> {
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

function lanUrls() {
  const urls = new Set<string>([`http://localhost:${port}`]);

  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        urls.add(`http://${entry.address}:${port}`);
      }
    }
  }

  return Array.from(urls);
}

function snapshot(): SnapshotMessage {
  return {
    type: "snapshot",
    serverTime: Date.now(),
    pets,
    connections: connectionCounts(),
    lanUrls: lanUrls()
  };
}

function broadcastSnapshot() {
  const payload = JSON.stringify(snapshot());
  for (const client of clients) {
    client.send(payload);
  }
}

function patchImu(current: ImuState, patch: Partial<ImuState>): ImuState {
  return {
    pitch: clamp(Number(patch.pitch ?? current.pitch), -90, 90),
    roll: clamp(Number(patch.roll ?? current.roll), -90, 90),
    yaw: clamp(Number(patch.yaw ?? current.yaw), -180, 180),
    ax: clamp(Number(patch.ax ?? current.ax), -4, 4),
    ay: clamp(Number(patch.ay ?? current.ay), -4, 4),
    az: clamp(Number(patch.az ?? current.az), -4, 4),
    source: patch.source ?? current.source,
    updatedAt: Date.now()
  };
}

function updateMoodFromImu(slot: DeviceSlot) {
  const pet = pets[slot];
  const roll = pet.imu.roll;
  const pitch = pet.imu.pitch;

  if (Math.abs(roll) > 42 || Math.abs(pitch) > 48) {
    pet.mood = "awake";
    pet.lastAction = roll > 0 ? "看向右边" : "看向左边";
    pet.updatedAt = Date.now();
  }

  if (pitch < -62) {
    pet.mood = "sleeping";
    pet.lastAction = "趴下睡觉";
    pet.updatedAt = Date.now();
  }
}

function handleButton(slot: DeviceSlot, press: "short" | "long") {
  const pet = pets[slot];
  const peer = pets[otherSlot(slot)];
  const now = Date.now();

  pet.wakeCountToday += 1;
  pet.lastWakeAt = now;
  pet.mood = press === "long" ? "happy" : "calling";
  pet.lastAction = press === "long" ? "被安抚" : "发出呼唤";
  pet.updatedAt = now;
  pet.motor.active = true;
  pet.motor.pulses += 1;
  pet.motor.lastPulseAt = now;

  peer.mood = "remote";
  peer.lastAction = "收到呼唤";
  peer.motor.active = true;
  peer.motor.pulses += 1;
  peer.motor.lastPulseAt = now;
  peer.updatedAt = now;
}

function clearExpiredMotorState() {
  const now = Date.now();

  for (const slot of deviceSlots) {
    const motor = pets[slot].motor;
    if (motor.active && motor.lastPulseAt && now - motor.lastPulseAt > 900) {
      motor.active = false;
    }
  }
}

function mimeType(pathname: string) {
  const types: Record<string, string> = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8"
  };

  return types[extname(pathname)] ?? "application/octet-stream";
}

async function serveStatic(pathname: string) {
  const safePath = normalize(join(distRoot, pathname === "/" ? "index.html" : pathname));

  if (!safePath.startsWith(distRoot)) {
    return new Response("Forbidden", { status: 403 });
  }

  const file = Bun.file(safePath);
  if (await file.exists()) {
    return new Response(file, {
      headers: {
        "Content-Type": mimeType(safePath)
      }
    });
  }

  const index = Bun.file(join(distRoot, "index.html"));
  if (await index.exists()) {
    return new Response(index, {
      headers: {
        "Content-Type": "text/html; charset=utf-8"
      }
    });
  }

  return Response.json(
    {
      error: {
        code: "BUILD_MISSING",
        message: "Run `bun run build` before `bun run start`."
      }
    },
    { status: 404 }
  );
}

setInterval(() => {
  clearExpiredMotorState();
  broadcastSnapshot();
}, 1000);

Bun.serve<ClientData>({
  port,
  hostname: "0.0.0.0",
  fetch(req, server) {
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

    if (url.pathname === "/api/health") {
      return Response.json({ data: { ok: true, serverTime: Date.now() } });
    }

    if (url.pathname === "/api/session") {
      return Response.json({ data: snapshot() });
    }

    return serveStatic(url.pathname);
  },
  websocket: {
    open(ws) {
      clients.add(ws);
      ws.send(JSON.stringify(snapshot()));
    },
    message(ws, rawMessage) {
      let message: ClientMessage;

      try {
        message = JSON.parse(String(rawMessage)) as ClientMessage;
      } catch {
        ws.send(JSON.stringify({ type: "notice", message: "Invalid JSON" }));
        return;
      }

      if (!("slot" in message) || !isDeviceSlot(message.slot)) {
        ws.send(JSON.stringify({ type: "notice", message: "Unknown device slot" }));
        return;
      }

      ws.data.slot = message.slot;

      if (message.type === "hello") {
        pets[message.slot].updatedAt = Date.now();
        broadcastSnapshot();
        return;
      }

      if (message.type === "button") {
        handleButton(message.slot, message.press);
        broadcastSnapshot();
        return;
      }

      if (message.type === "imu") {
        pets[message.slot].imu = patchImu(pets[message.slot].imu, message.imu);
        updateMoodFromImu(message.slot);
        broadcastSnapshot();
        return;
      }

      if (message.type === "motor") {
        const motor = pets[message.slot].motor;
        motor.strength = clamp(Number(message.strength), 0, 1);
        motor.active = Boolean(message.active);
        if (motor.active) {
          motor.pulses += 1;
          motor.lastPulseAt = Date.now();
        }
        pets[message.slot].updatedAt = Date.now();
        broadcastSnapshot();
      }
    },
    close(ws) {
      clients.delete(ws);
      broadcastSnapshot();
    }
  }
});

console.log(`Peek server listening on ${port}`);
for (const url of lanUrls()) {
  console.log(url);
}

