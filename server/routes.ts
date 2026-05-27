import {
  getInteractionStats,
  getSettings,
  updateSettings
} from "./database";
import { broadcastSnapshot, snapshot } from "./session";
import { refreshWeather, setWeatherError } from "./weather";
import { clamp, isDeviceSlot, type DeviceSettings } from "../src/shared";

export async function handleApiRequest(req: Request, url: URL): Promise<Response | null> {
  if (url.pathname === "/api/health") {
    return Response.json({ data: { ok: true, serverTime: Date.now() } });
  }

  if (url.pathname === "/api/session") {
    return Response.json({ data: snapshot() });
  }

  if (url.pathname === "/api/stats/interaction" && req.method === "GET") {
    return Response.json({ data: getInteractionStats() });
  }

  if (url.pathname === "/api/settings" && req.method === "GET") {
    return Response.json({ data: getSettings() });
  }

  if (url.pathname === "/api/settings" && req.method === "PATCH") {
    return handleSettingsPatch(req);
  }

  if (url.pathname === "/api/config/city" && req.method === "POST") {
    return handleCityConfig(req);
  }

  return null;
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
  const slotValue = typeof body === "object" && body && "slot" in body ? String(body.slot) : "A";

  if (!isDeviceSlot(slotValue)) {
    return Response.json(
      {
        error: {
          code: "INVALID_SLOT",
          message: "slot 需要是 A 或 B"
        }
      },
      { status: 400 }
    );
  }

  try {
    await refreshWeather(slotValue, city, broadcastSnapshot);
  } catch (error) {
    setWeatherError(slotValue, city, error, broadcastSnapshot);

    return Response.json(
      {
        error: {
          code: "WEATHER_LOOKUP_FAILED",
          message: snapshot().weather[slotValue].message
        }
      },
      { status: 422 }
    );
  }

  return Response.json({ data: snapshot() });
}

async function handleSettingsPatch(req: Request) {
  const body = await readJson(req);
  if (!body.ok) {
    return body.response;
  }

  const patch: Partial<DeviceSettings> = {};

  if ("sleepStartMinutes" in body.data) {
    patch.sleepStartMinutes = readNumber(body.data.sleepStartMinutes, 0, 1439);
  }
  if ("sleepEndMinutes" in body.data) {
    patch.sleepEndMinutes = readNumber(body.data.sleepEndMinutes, 0, 1439);
  }
  if ("sensorThresholdDeg" in body.data) {
    patch.sensorThresholdDeg = readNumber(body.data.sensorThresholdDeg, 15, 75);
  }
  if ("motorStrength" in body.data) {
    patch.motorStrength = readNumber(body.data.motorStrength, 0, 1);
  }

  const settings = updateSettings(patch);
  broadcastSnapshot();

  return Response.json({ data: settings });
}

async function readJson(req: Request): Promise<
  | { ok: true; data: Record<string, unknown> }
  | {
      ok: false;
      response: Response;
    }
> {
  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return {
      ok: false,
      response: Response.json(
        {
          error: {
            code: "INVALID_JSON",
            message: "请求体需要是 JSON"
          }
        },
        { status: 400 }
      )
    };
  }

  if (!body || typeof body !== "object") {
    return {
      ok: false,
      response: Response.json(
        {
          error: {
            code: "INVALID_BODY",
            message: "请求体需要是对象"
          }
        },
        { status: 400 }
      )
    };
  }

  return { ok: true, data: body as Record<string, unknown> };
}

function readNumber(value: unknown, min: number, max: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return min;
  }

  return clamp(number, min, max);
}
