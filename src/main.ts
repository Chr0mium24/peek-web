import {
  Activity,
  Battery,
  Bell,
  CircleDot,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  createIcons,
  Heart,
  MapPin,
  Moon,
  Radio,
  Send,
  Smartphone,
  Sun,
  Vibrate,
  Wifi,
  WifiOff,
  Zap
} from "lucide";
import "./styles.css";
import {
  clamp,
  emptyImu,
  isDeviceSlot,
  otherSlot,
  type ClientMessage,
  type DeviceSlot,
  type ImuState,
  type PetDevice,
  type ServerMessage,
  type SnapshotMessage,
  type WeatherState
} from "./shared";

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Missing app root");
}

const clientId = getOrCreateClientId();
let slot = readInitialSlot();
let socket: WebSocket | null = null;
let snapshot: SnapshotMessage | null = null;
let socketState: "connecting" | "online" | "offline" = "connecting";
let currentImu: ImuState = emptyImu();
let lastImuSendAt = 0;
let pressStartedAt = 0;
let motionEnabled = false;
const lucideIcons = {
  Activity,
  Battery,
  Bell,
  CircleDot,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Heart,
  MapPin,
  Moon,
  Radio,
  Send,
  Smartphone,
  Sun,
  Vibrate,
  Wifi,
  WifiOff,
  Zap
};

app.innerHTML = `
  <main class="simulator">
    <section class="device-area" aria-label="设备模拟">
      <div class="device-shell">
        <div class="slot-row" role="group" aria-label="设备槽位">
          <button class="slot-button" data-slot="A" type="button">A</button>
          <button class="slot-button" data-slot="B" type="button">B</button>
        </div>

        <div class="screen-bezel">
          <div class="screen" id="screen">
            <div class="screen-topline">
              <div class="weather-chip">
                <span id="screen-weather-icon">${icon("cloud-sun")}</span>
                <span id="screen-temp">--</span>
              </div>
              <div class="screen-batteries" aria-label="设备电量">
                <span id="screen-battery-a">A --</span>
                <span id="screen-battery-b">B --</span>
              </div>
            </div>

            <div class="pet-stage" id="pet-stage">
              <span class="pet-icon" id="pet-icon">${icon("moon")}</span>
              <span class="pet-text" id="pet-text">眠</span>
              <span class="pet-subtext" id="pet-subtext">A</span>
            </div>

            <div class="wake-count" aria-label="唤醒次数">
              ${icon("bell")}
              <strong id="local-wake">0</strong>
              <span>+</span>
              <strong class="peer-count" id="peer-wake">0</strong>
            </div>
          </div>
        </div>

        <button class="hardware-button" id="hardware-button" type="button" aria-label="实体按钮" title="实体按钮">
          ${icon("circle-dot")}
        </button>
      </div>
    </section>

    <aside class="telemetry-panel" aria-label="遥测">
      <div class="panel-header">
        <div>
          <p class="eyebrow">Peek</p>
          <h1>Pair Console</h1>
        </div>
        <span class="status-chip" id="status-chip">${icon("wifi")}<span>连接中</span></span>
      </div>

      <section class="info-block location-block">
        <div class="block-heading">
          <h2>${icon("map-pin")} 城市</h2>
          <span class="mini-state" id="weather-state">--</span>
        </div>
        <form class="city-form" id="city-form">
          <input id="city-input" name="city" type="text" value="Shanghai" autocomplete="address-level2" />
          <button class="icon-button" id="city-submit" type="submit" title="更新城市" aria-label="更新城市">
            ${icon("send")}
          </button>
        </form>
        <div class="weather-readout">
          <span class="weather-large" id="weather-large">${icon("cloud-sun")}</span>
          <div>
            <strong id="weather-temp">--</strong>
            <span id="weather-city">Shanghai</span>
          </div>
          <span id="weather-condition">--</span>
        </div>
      </section>

      <section class="info-block pair-block">
        <div class="block-heading">
          <h2>${icon("battery")} 电量</h2>
          <span id="connection-count">0 + 0</span>
        </div>
        <div class="battery-list">
          <div class="battery-row">
            <span id="battery-a-label">A</span>
            <div class="battery-track"><span id="battery-a-bar"></span></div>
            <strong id="battery-a-value">--</strong>
          </div>
          <div class="battery-row">
            <span id="battery-b-label">B</span>
            <div class="battery-track"><span id="battery-b-bar"></span></div>
            <strong id="battery-b-value">--</strong>
          </div>
        </div>
      </section>

      <section class="info-block compact-block">
        <div class="block-heading">
          <h2>${icon("activity")} IMU</h2>
          <button class="icon-button" id="motion-button" type="button" title="启用手机传感器" aria-label="启用手机传感器">
            ${icon("smartphone")}
          </button>
        </div>
        <div class="metric-grid">
          <div class="metric"><span>P</span><strong id="pitch-value">0</strong></div>
          <div class="metric"><span>R</span><strong id="roll-value">0</strong></div>
          <div class="metric"><span>Y</span><strong id="yaw-value">0</strong></div>
        </div>
        <label class="range-line">
          <span>P</span>
          <input id="pitch-range" type="range" min="-80" max="80" value="0" />
        </label>
        <label class="range-line">
          <span>R</span>
          <input id="roll-range" type="range" min="-80" max="80" value="0" />
        </label>
        <p class="source-line" id="imu-source">idle</p>
      </section>

      <section class="info-block compact-block">
        <div class="block-heading">
          <h2>${icon("vibrate")} 马达</h2>
          <button class="icon-button" id="motor-pulse" type="button" title="触发震动" aria-label="触发震动">
            ${icon("zap")}
          </button>
        </div>
        <div class="motor-readout">
          <span id="motor-state">待机</span>
          <strong id="motor-pulses">0</strong>
        </div>
        <label class="range-line">
          <span>%</span>
          <input id="motor-strength" type="range" min="0" max="100" value="45" />
        </label>
      </section>

      <section class="info-block sync-block">
        <div class="block-heading">
          <h2>${icon("radio")} 同步</h2>
          <div class="peer-strip">
            <span id="local-slot">A</span>
            <span id="peer-slot">B</span>
          </div>
        </div>
        <div class="url-list" id="url-list"></div>
      </section>
    </aside>
  </main>
`;

const refs = {
  screen: byId<HTMLDivElement>("screen"),
  petStage: byId<HTMLDivElement>("pet-stage"),
  petIcon: byId<HTMLSpanElement>("pet-icon"),
  petText: byId<HTMLSpanElement>("pet-text"),
  petSubtext: byId<HTMLSpanElement>("pet-subtext"),
  localWake: byId<HTMLElement>("local-wake"),
  peerWake: byId<HTMLElement>("peer-wake"),
  screenWeatherIcon: byId<HTMLElement>("screen-weather-icon"),
  screenTemp: byId<HTMLElement>("screen-temp"),
  screenBatteryA: byId<HTMLElement>("screen-battery-a"),
  screenBatteryB: byId<HTMLElement>("screen-battery-b"),
  hardwareButton: byId<HTMLButtonElement>("hardware-button"),
  statusChip: byId<HTMLSpanElement>("status-chip"),
  cityForm: byId<HTMLFormElement>("city-form"),
  cityInput: byId<HTMLInputElement>("city-input"),
  citySubmit: byId<HTMLButtonElement>("city-submit"),
  weatherState: byId<HTMLElement>("weather-state"),
  weatherLarge: byId<HTMLElement>("weather-large"),
  weatherTemp: byId<HTMLElement>("weather-temp"),
  weatherCity: byId<HTMLElement>("weather-city"),
  weatherCondition: byId<HTMLElement>("weather-condition"),
  batteryALabel: byId<HTMLElement>("battery-a-label"),
  batteryBLabel: byId<HTMLElement>("battery-b-label"),
  batteryABar: byId<HTMLElement>("battery-a-bar"),
  batteryBBar: byId<HTMLElement>("battery-b-bar"),
  batteryAValue: byId<HTMLElement>("battery-a-value"),
  batteryBValue: byId<HTMLElement>("battery-b-value"),
  pitchValue: byId<HTMLElement>("pitch-value"),
  rollValue: byId<HTMLElement>("roll-value"),
  yawValue: byId<HTMLElement>("yaw-value"),
  pitchRange: byId<HTMLInputElement>("pitch-range"),
  rollRange: byId<HTMLInputElement>("roll-range"),
  imuSource: byId<HTMLElement>("imu-source"),
  motionButton: byId<HTMLButtonElement>("motion-button"),
  motorPulse: byId<HTMLButtonElement>("motor-pulse"),
  motorState: byId<HTMLElement>("motor-state"),
  motorPulses: byId<HTMLElement>("motor-pulses"),
  motorStrength: byId<HTMLInputElement>("motor-strength"),
  connectionCount: byId<HTMLElement>("connection-count"),
  localSlot: byId<HTMLElement>("local-slot"),
  peerSlot: byId<HTMLElement>("peer-slot"),
  urlList: byId<HTMLDivElement>("url-list")
};

document.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((button) => {
  button.addEventListener("click", () => {
    const nextSlot = button.dataset.slot;
    if (!nextSlot || !isDeviceSlot(nextSlot)) {
      return;
    }
    slot = nextSlot;
    localStorage.setItem("peek-device-slot", slot);
    hello();
    syncUi();
  });
});

refs.hardwareButton.addEventListener("pointerdown", () => {
  pressStartedAt = Date.now();
  refs.hardwareButton.classList.add("is-pressing");
});

refs.hardwareButton.addEventListener("pointerup", () => {
  refs.hardwareButton.classList.remove("is-pressing");
  const press = Date.now() - pressStartedAt > 650 ? "long" : "short";
  send({ type: "button", slot, press, at: Date.now() });
  vibrateForCurrentStrength();
});

refs.hardwareButton.addEventListener("pointercancel", () => {
  refs.hardwareButton.classList.remove("is-pressing");
});

refs.cityForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const city = refs.cityInput.value.trim();
  if (!city) {
    return;
  }

  refs.citySubmit.disabled = true;
  refs.weatherState.textContent = "更新中";

  try {
    const response = await fetch("/api/config/city", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ city })
    });
    const body = (await response.json()) as { data?: SnapshotMessage; error?: { message?: string } };
    if (!response.ok) {
      refs.weatherState.textContent = body.error?.message ?? "失败";
      return;
    }
    if (body.data) {
      snapshot = body.data;
      syncUi();
    }
  } finally {
    refs.citySubmit.disabled = false;
  }
});

refs.pitchRange.addEventListener("input", () => {
  currentImu = {
    ...currentImu,
    pitch: Number(refs.pitchRange.value),
    source: "manual",
    updatedAt: Date.now()
  };
  sendImu();
});

refs.rollRange.addEventListener("input", () => {
  currentImu = {
    ...currentImu,
    roll: Number(refs.rollRange.value),
    source: "manual",
    updatedAt: Date.now()
  };
  sendImu();
});

refs.motionButton.addEventListener("click", enableMotion);

refs.motorPulse.addEventListener("click", () => {
  const strength = Number(refs.motorStrength.value) / 100;
  send({ type: "motor", slot, strength, active: true });
  vibrateForCurrentStrength();
});

refs.motorStrength.addEventListener("input", () => {
  send({ type: "motor", slot, strength: Number(refs.motorStrength.value) / 100 });
});

connect();
syncUi();
refreshIcons();

function connect() {
  socketState = "connecting";
  syncUi();

  socket = new WebSocket(wsUrl());

  socket.addEventListener("open", () => {
    socketState = "online";
    hello();
    syncUi();
  });

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as ServerMessage;
    if (message.type === "snapshot") {
      snapshot = message;
      const pet = message.pets[slot];
      currentImu = pet.imu;
      syncUi();
    }
  });

  socket.addEventListener("close", () => {
    socketState = "offline";
    syncUi();
    window.setTimeout(connect, 1200);
  });
}

function hello() {
  send({
    type: "hello",
    slot,
    clientId,
    label: navigator.userAgent.includes("Mobile") ? "phone" : "desktop"
  });
}

function send(message: ClientMessage) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    return;
  }

  socket.send(JSON.stringify(message));
}

function sendImu() {
  const now = Date.now();
  if (now - lastImuSendAt < 110) {
    return;
  }
  lastImuSendAt = now;
  send({ type: "imu", slot, imu: currentImu });
}

async function enableMotion() {
  if (!("DeviceOrientationEvent" in window)) {
    return;
  }

  const orientationApi = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<PermissionState>;
  };

  if (orientationApi.requestPermission) {
    const result = await orientationApi.requestPermission();
    if (result !== "granted") {
      return;
    }
  }

  if (!motionEnabled) {
    window.addEventListener("deviceorientation", handleOrientation);
    window.addEventListener("devicemotion", handleMotion);
  }

  motionEnabled = true;
  refs.motionButton.classList.add("is-active");
}

function handleOrientation(event: DeviceOrientationEvent) {
  currentImu = {
    ...currentImu,
    pitch: clamp(Number(event.beta ?? currentImu.pitch), -90, 90),
    roll: clamp(Number(event.gamma ?? currentImu.roll), -90, 90),
    yaw: clamp(Number(event.alpha ?? currentImu.yaw), -180, 180),
    source: "phone",
    updatedAt: Date.now()
  };
  refs.pitchRange.value = String(Math.round(currentImu.pitch));
  refs.rollRange.value = String(Math.round(currentImu.roll));
  sendImu();
}

function handleMotion(event: DeviceMotionEvent) {
  const acceleration = event.accelerationIncludingGravity;
  currentImu = {
    ...currentImu,
    ax: Number(acceleration?.x ?? currentImu.ax),
    ay: Number(acceleration?.y ?? currentImu.ay),
    az: Number(acceleration?.z ?? currentImu.az),
    source: "phone",
    updatedAt: Date.now()
  };
  sendImu();
}

function syncUi() {
  const pet = snapshot?.pets[slot];
  const peer = snapshot?.pets[otherSlot(slot)];
  const activePet = pet ?? fallbackPet(slot);
  const activeImu = activePet.imu;
  const weather = snapshot?.weather;
  const localOnline = snapshot ? snapshot.connections[slot] > 0 : false;

  refs.petIcon.innerHTML = icon(petIconName(activePet.mood, activeImu));
  refs.petText.textContent = petGlyph(activePet.mood, activeImu);
  refs.petSubtext.textContent = slot;
  refs.localWake.textContent = String(activePet.wakeCountToday);
  refs.peerWake.textContent = String(peer?.wakeCountToday ?? 0);
  refs.screenWeatherIcon.innerHTML = icon(weatherIconName(weather?.icon ?? "unknown"));
  refs.screenTemp.textContent = formatTemperature(weather);
  refs.screenBatteryA.textContent = `A ${batteryPercent(snapshot?.pets.A.battery.level)}`;
  refs.screenBatteryB.textContent = `B ${batteryPercent(snapshot?.pets.B.battery.level)}`;

  refs.statusChip.innerHTML = `${icon(socketState === "online" ? "wifi" : "wifi-off")}<span>${statusText(socketState)}</span>`;
  refs.statusChip.dataset.state = socketState;

  if (document.activeElement !== refs.cityInput && weather?.city) {
    refs.cityInput.value = weather.city;
  }
  refs.weatherState.textContent = weatherStateLabel(weather);
  refs.weatherLarge.innerHTML = icon(weatherIconName(weather?.icon ?? "unknown"));
  refs.weatherTemp.textContent = formatTemperature(weather);
  refs.weatherCity.textContent = weather?.displayName ?? "城市";
  refs.weatherCondition.textContent = weather?.condition ?? "--";

  renderBattery("A", refs.batteryALabel, refs.batteryABar, refs.batteryAValue);
  renderBattery("B", refs.batteryBLabel, refs.batteryBBar, refs.batteryBValue);

  refs.pitchValue.textContent = degree(activeImu.pitch);
  refs.rollValue.textContent = degree(activeImu.roll);
  refs.yawValue.textContent = degree(activeImu.yaw);
  refs.imuSource.textContent = activeImu.source;
  refs.motorState.textContent = activePet.motor.active ? "震动" : "待机";
  refs.motorPulses.textContent = String(activePet.motor.pulses);
  refs.motorStrength.value = String(Math.round(activePet.motor.strength * 100));
  refs.connectionCount.textContent = snapshot
    ? `${snapshot.connections.A} + ${snapshot.connections.B}`
    : "0 + 0";
  refs.localSlot.textContent = slot;
  refs.peerSlot.textContent = otherSlot(slot);

  refs.screen.style.setProperty("--tilt-x", `${clamp(activeImu.roll / 4, -14, 14)}px`);
  refs.screen.style.setProperty("--tilt-y", `${clamp(activeImu.pitch / 5, -12, 12)}px`);
  refs.petStage.dataset.mood = activePet.mood;
  refs.screen.dataset.online = String(localOnline);

  document.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.slot === slot);
  });

  renderUrls(snapshot?.lanUrls ?? [window.location.origin]);
  refreshIcons();
}

function renderBattery(
  targetSlot: DeviceSlot,
  label: HTMLElement,
  bar: HTMLElement,
  value: HTMLElement
) {
  const pet = snapshot?.pets[targetSlot];
  const level = pet?.battery.level ?? 0;
  label.textContent = `${targetSlot} ${pet?.name ?? ""}`;
  bar.style.width = `${clamp(level, 0, 100)}%`;
  bar.dataset.level = batteryLevel(level);
  value.textContent = batteryPercent(level);
}

function renderUrls(urls: string[]) {
  refs.urlList.replaceChildren(
    ...urls.map((url) => {
      const link = document.createElement("a");
      link.href = url;
      link.textContent = url.replace("http://", "");
      link.target = "_blank";
      link.rel = "noreferrer";
      return link;
    })
  );
}

function fallbackPet(targetSlot: DeviceSlot): PetDevice {
  return {
    slot: targetSlot,
    name: targetSlot === "A" ? "Nemu" : "Mori",
    wakeCountToday: 0,
    mood: "sleeping",
    lastWakeAt: null,
    lastAction: "睡觉中",
    imu: currentImu,
    motor: { strength: 0.45, active: false, pulses: 0, lastPulseAt: null },
    battery: { level: targetSlot === "A" ? 92 : 79, charging: false, updatedAt: Date.now() },
    updatedAt: Date.now()
  };
}

function petGlyph(mood: PetDevice["mood"], imu: ImuState) {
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

function petIconName(mood: PetDevice["mood"], imu: ImuState) {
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

function weatherIconName(iconKey: WeatherState["icon"]) {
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

function weatherStateLabel(weather: WeatherState | undefined) {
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

function formatTemperature(weather: WeatherState | undefined) {
  if (!weather || weather.temperatureC === null) {
    return "--";
  }

  return `${Math.round(weather.temperatureC)}°`;
}

function timeLabel(timestamp: number) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(timestamp);
}

function statusText(state: typeof socketState) {
  if (state === "online") {
    return "在线";
  }
  if (state === "offline") {
    return "离线";
  }
  return "连接中";
}

function degree(value: number) {
  return `${Math.round(value)}°`;
}

function batteryPercent(level: number | undefined) {
  if (level === undefined) {
    return "--";
  }

  return `${Math.round(level)}%`;
}

function batteryLevel(level: number) {
  if (level < 24) {
    return "low";
  }
  if (level < 55) {
    return "mid";
  }
  return "high";
}

function vibrateForCurrentStrength() {
  const pet = snapshot?.pets[slot];
  const strength = pet?.motor.strength ?? Number(refs.motorStrength.value) / 100;
  const duration = Math.round(35 + strength * 160);
  navigator.vibrate?.(duration);
}

function wsUrl() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

function icon(name: string) {
  return `<i data-lucide="${name}" aria-hidden="true"></i>`;
}

function refreshIcons() {
  createIcons({ icons: lucideIcons });
}

function byId<T extends HTMLElement>(id: string) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element as T;
}

function getOrCreateClientId() {
  const existing = localStorage.getItem("peek-client-id");
  if (existing) {
    return existing;
  }

  const next = createClientId();
  localStorage.setItem("peek-client-id", next);
  return next;
}

function createClientId() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }

  if (cryptoApi?.getRandomValues) {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
    return [
      hex.slice(0, 4).join(""),
      hex.slice(4, 6).join(""),
      hex.slice(6, 8).join(""),
      hex.slice(8, 10).join(""),
      hex.slice(10).join("")
    ].join("-");
  }

  return `peek-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function readInitialSlot(): DeviceSlot {
  const stored = localStorage.getItem("peek-device-slot");
  return stored && isDeviceSlot(stored) ? stored : "A";
}
