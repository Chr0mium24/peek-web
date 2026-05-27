import { broadcastSnapshot, snapshot } from "./session";
import { refreshWeather, setWeatherError } from "./weather";

export async function handleApiRequest(req: Request, url: URL): Promise<Response | null> {
  if (url.pathname === "/api/health") {
    return Response.json({ data: { ok: true, serverTime: Date.now() } });
  }

  if (url.pathname === "/api/session") {
    return Response.json({ data: snapshot() });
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

  try {
    await refreshWeather(city, broadcastSnapshot);
  } catch (error) {
    setWeatherError(city, error, broadcastSnapshot);

    return Response.json(
      {
        error: {
          code: "WEATHER_LOOKUP_FAILED",
          message: snapshot().weather.message
        }
      },
      { status: 422 }
    );
  }

  return Response.json({ data: snapshot() });
}

