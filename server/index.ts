import { randomUUID } from "node:crypto";
import { networkInterfaces } from "node:os";
import { extname, join, normalize } from "node:path";
import type { ServerWebSocket } from "bun";
import {
  clamp,
  deviceSlots,
  emptyBattery,
  emptyImu,
  emptyMotor,
  emptyWeather,
  isDeviceSlot,
  otherSlot,
  type ClientMessage,
  type DeviceSlot,
  type ImuState,
  type PetDevice,
  type SnapshotMessage,
  type WeatherState
} from "../src/shared";

interface ClientData {
  id: string;
  slot: DeviceSlot | null;
}

interface GeocodingResult {
  name: string;
  country_code?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

interface GeocodingResponse {
  results?: GeocodingResult[];
}

interface ForecastResponse {
  current?: {
    temperature_2m?: number;
    weather_code?: number;
  };
}

const port = Number(Bun.env.PORT ?? 3001);
const distRoot = normalize(join(import.meta.dir, "..", "dist"));
const clients = new Set<ServerWebSocket<ClientData>>();
const defaultCity = Bun.env.PEEK_CITY ?? "Shanghai";

const pets: Record<DeviceSlot, PetDevice> = {
  A: createPet("A", "Nemu"),
  B: createPet("B", "Mori")
};

let weather: WeatherState = emptyWeather(defaultCity);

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
    battery: emptyBattery(slot === "A" ? 92 : 79),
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
    weather,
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

function conditionFromCode(code: number | null): Pick<WeatherState, "condition" | "icon"> {
  if (code === null) {
    return { condition: "未知", icon: "unknown" };
  }

  if (code === 0) {
    return { condition: "晴", icon: "sun" };
  }

  if ([1, 2, 3].includes(code)) {
    return { condition: "多云", icon: "cloud" };
  }

  if ([45, 48].includes(code)) {
    return { condition: "雾", icon: "fog" };
  }

  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    return { condition: "雨", icon: "rain" };
  }

  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { condition: "雪", icon: "snow" };
  }

  if ([95, 96, 99].includes(code)) {
    return { condition: "雷雨", icon: "storm" };
  }

  return { condition: "天气", icon: "unknown" };
}

async function refreshWeather(city: string) {
  const nextCity = city.trim();
  if (nextCity.length < 2) {
    throw new Error("城市名至少需要 2 个字符");
  }

  weather = {
    ...weather,
    city: nextCity,
    displayName: nextCity,
    status: "loading",
    message: null
  };
  broadcastSnapshot();

  const geocodingUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geocodingUrl.searchParams.set("name", nextCity);
  geocodingUrl.searchParams.set("count", "1");
  geocodingUrl.searchParams.set("language", "zh");
  geocodingUrl.searchParams.set("format", "json");

  const geocodingResponse = await fetch(geocodingUrl);
  if (!geocodingResponse.ok) {
    throw new Error(`城市查询失败：${geocodingResponse.status}`);
  }

  const geocoding = (await geocodingResponse.json()) as GeocodingResponse;
  const location = geocoding.results?.[0];
  if (!location) {
    throw new Error(`没有找到城市：${nextCity}`);
  }

  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.searchParams.set("latitude", String(location.latitude));
  forecastUrl.searchParams.set("longitude", String(location.longitude));
  forecastUrl.searchParams.set("current", "temperature_2m,weather_code");
  forecastUrl.searchParams.set("timezone", location.timezone ?? "auto");
  forecastUrl.searchParams.set("forecast_days", "1");

  const forecastResponse = await fetch(forecastUrl);
  if (!forecastResponse.ok) {
    throw new Error(`天气查询失败：${forecastResponse.status}`);
  }

  const forecast = (await forecastResponse.json()) as ForecastResponse;
  const temperatureC = forecast.current?.temperature_2m ?? null;
  const weatherCode = forecast.current?.weather_code ?? null;
  const condition = conditionFromCode(weatherCode);

  weather = {
    city: nextCity,
    displayName: location.name,
    country: location.country_code ?? "",
    latitude: location.latitude,
    longitude: location.longitude,
    temperatureC,
    weatherCode,
    condition: condition.condition,
    icon: condition.icon,
    status: "ready",
    message: null,
    updatedAt: Date.now()
  };
  broadcastSnapshot();
}

async function tryRefreshWeather(city: string) {
  try {
    await refreshWeather(city);
  } catch (error) {
    weather = {
      ...weather,
      city,
      status: "error",
      message: error instanceof Error ? error.message : "天气更新失败"
    };
    broadcastSnapshot();
  }
}

function drainBattery(slot: DeviceSlot, amount: number) {
  const battery = pets[slot].battery;
  battery.level = clamp(Number((battery.level - amount).toFixed(1)), 2, 100);
  battery.updatedAt = Date.now();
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
  drainBattery(slot, press === "long" ? 0.3 : 0.2);
  drainBattery(otherSlot(slot), 0.1);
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

async function handleCityConfig(req: Request) {
  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return Response.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "请求体需要是 JSON"
        }
      },
      { status: 400 }
    );
  }

  const city = typeof body === "object" && body && "city" in body ? String(body.city) : "";

  try {
    await refreshWeather(city);
  } catch (error) {
    weather = {
      ...weather,
      city,
      status: "error",
      message: error instanceof Error ? error.message : "天气更新失败"
    };
    broadcastSnapshot();

    return Response.json(
      {
        error: {
          code: "WEATHER_LOOKUP_FAILED",
          message: weather.message
        }
      },
      { status: 422 }
    );
  }

  return Response.json({ data: snapshot() });
}

void tryRefreshWeather(defaultCity);

setInterval(() => {
  clearExpiredMotorState();
  broadcastSnapshot();
}, 1000);

setInterval(() => {
  void tryRefreshWeather(weather.city);
}, 15 * 60 * 1000);

Bun.serve<ClientData>({
  port,
  hostname: "0.0.0.0",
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

    if (url.pathname === "/api/health") {
      return Response.json({ data: { ok: true, serverTime: Date.now() } });
    }

    if (url.pathname === "/api/session") {
      return Response.json({ data: snapshot() });
    }

    if (url.pathname === "/api/config/city" && req.method === "POST") {
      return handleCityConfig(req);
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
          drainBattery(message.slot, 0.1);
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
