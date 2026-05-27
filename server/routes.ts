import { getInteractionStats } from "./database";
import { broadcastSnapshot, snapshot } from "./session";
import { refreshWeather, setWeatherError } from "./weather";
import { isDeviceSlot } from "../src/shared";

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

  if (url.pathname === "/api/config/city" && req.method === "POST") {
    return handleCityConfig(req);
  }

  if (url.pathname.startsWith("/api/")) {
    return Response.json(
      {
        error: {
          code: "NOT_FOUND",
          message: "API 不存在"
        }
      },
      { status: 404 }
    );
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
