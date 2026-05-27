import type { DeviceSlot, ImuState, PetDevice, WeatherState } from "./shared";

export function fallbackPet(targetSlot: DeviceSlot, imu: ImuState): PetDevice {
  return {
    slot: targetSlot,
    name: targetSlot === "A" ? "Nemu" : "Mori",
    wakeCountToday: 0,
    mood: "sleeping",
    lastWakeAt: null,
    lastAction: "睡觉中",
    imu,
    motor: { strength: 0.45, active: false, pulses: 0, lastPulseAt: null },
    battery: { level: targetSlot === "A" ? 92 : 79, charging: false, updatedAt: Date.now() },
    updatedAt: Date.now()
  };
}

export function petGlyph(mood: PetDevice["mood"], imu: ImuState) {
  if (imu.pitch < -58) {
    return "眠";
  }
  if (Math.abs(imu.roll) > 36) {
    return imu.roll > 0 ? "右" : "左";
  }

  const glyphByMood: Record<PetDevice["mood"], string> = {
    sleeping: "眠",
    awake: "醒",
    happy: "喜",
    calling: "呼",
    remote: "应"
  };

  return glyphByMood[mood];
}

export function petIconName(mood: PetDevice["mood"], imu: ImuState) {
  if (imu.pitch < -58) {
    return "moon";
  }
  if (Math.abs(imu.roll) > 36) {
    return "activity";
  }

  const iconByMood: Record<PetDevice["mood"], string> = {
    sleeping: "moon",
    awake: "circle-dot",
    happy: "heart",
    calling: "radio",
    remote: "wifi"
  };

  return iconByMood[mood];
}

export function weatherIconName(iconKey: WeatherState["icon"]) {
  const iconByWeather: Record<WeatherState["icon"], string> = {
    sun: "sun",
    cloud: "cloud",
    rain: "cloud-rain",
    storm: "cloud-lightning",
    snow: "cloud-snow",
    fog: "cloud-fog",
    unknown: "cloud-sun"
  };

  return iconByWeather[iconKey];
}

export function weatherStateLabel(weather: WeatherState | undefined) {
  if (!weather) {
    return "--";
  }

  if (weather.status === "loading") {
    return "更新中";
  }
  if (weather.status === "error") {
    return weather.message ?? "失败";
  }
  return weather.updatedAt ? timeLabel(weather.updatedAt) : "就绪";
}

export function formatTemperature(weather: WeatherState | undefined) {
  if (!weather || weather.temperatureC === null) {
    return "--";
  }

  return `${Math.round(weather.temperatureC)}°`;
}

export function statusText(state: "connecting" | "online" | "offline") {
  if (state === "online") {
    return "在线";
  }
  if (state === "offline") {
    return "离线";
  }
  return "连接中";
}

export function degree(value: number) {
  return `${Math.round(value)}°`;
}

export function batteryPercent(level: number | undefined) {
  if (level === undefined) {
    return "--";
  }

  return `${Math.round(level)}%`;
}

export function batteryLevel(level: number) {
  if (level < 24) {
    return "low";
  }
  if (level < 55) {
    return "mid";
  }
  return "high";
}

function timeLabel(timestamp: number) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(timestamp);
}

