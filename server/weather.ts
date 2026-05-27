import { deviceSlots, emptyWeather, type DeviceSlot, type WeatherState } from "../src/shared";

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

type ChangeHandler = () => void;

let weather: Record<DeviceSlot, WeatherState> = {
  A: emptyWeather(),
  B: emptyWeather()
};

export function getWeather(): Record<DeviceSlot, WeatherState> {
  return weather;
}

export function getWeatherForSlot(slot: DeviceSlot) {
  return weather[slot];
}

export function setWeatherError(
  slot: DeviceSlot,
  city: string,
  error: unknown,
  onChange: ChangeHandler
) {
  weather = {
    ...weather,
    [slot]: {
      ...weather[slot],
      city,
      status: "error",
      message: error instanceof Error ? error.message : "天气更新失败"
    }
  };
  onChange();
}

export async function tryRefreshWeather(slot: DeviceSlot, city: string, onChange: ChangeHandler) {
  try {
    await refreshWeather(slot, city, onChange);
  } catch (error) {
    setWeatherError(slot, city, error, onChange);
  }
}

export async function refreshAllWeather(city: string, onChange: ChangeHandler) {
  await Promise.all(deviceSlots.map((slot) => refreshWeather(slot, city, onChange)));
}

export async function refreshWeather(slot: DeviceSlot, city: string, onChange: ChangeHandler) {
  const nextCity = city.trim();
  if (nextCity.length < 2) {
    throw new Error("城市名至少需要 2 个字符");
  }

  weather = {
    ...weather,
    [slot]: {
      ...weather[slot],
      city: nextCity,
      displayName: nextCity,
      status: "loading",
      message: null
    }
  };
  onChange();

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
    ...weather,
    [slot]: {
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
    }
  };
  onChange();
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
