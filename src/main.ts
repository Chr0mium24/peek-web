import "./styles.css";
import { createRefs } from "./dom";
import { getOrCreateClientId, readInitialSlot } from "./device";
import {
  batteryLevel,
  batteryPercent,
  degree,
  fallbackPet,
  formatTemperature,
  petGifUrl,
  statusText,
  weatherIconName,
  weatherStateLabel
} from "./display";
import { icon, refreshIcons } from "./icons";
import { appTemplate } from "./template";
import {
  clamp,
  defaultDeviceSettings,
  deviceSlots,
  emptyImu,
  isDeviceSlot,
  otherSlot,
  type ClientMessage,
  type DeviceSettings,
  type DeviceSlot,
  type InteractionStats,
  type ImuState,
  type PetDevice,
  type ServerMessage,
  type SnapshotMessage
} from "./shared";

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Missing app root");
}

app.innerHTML = appTemplate();

const refs = createRefs();
const clientId = getOrCreateClientId();
let slot = readInitialSlot();
let socket: WebSocket | null = null;
let snapshot: SnapshotMessage | null = null;
let socketState: "connecting" | "online" | "offline" = "connecting";
let currentImu: ImuState = emptyImu();
let settings: DeviceSettings = readLocalSettings();
let interactionStats: InteractionStats | null = null;
let screenMode: "home" | "settings" = "home";
let panelMode: "dashboard" | "settings" = "dashboard";
let lastImuSendAt = 0;
let pressStartedAt = 0;
let motionEnabled = false;
let settingsPatchTimer: number | undefined;
const lastSeenMotorPulses: Record<DeviceSlot, number | null> = { A: null, B: null };
const suppressedLocalPulses: Record<DeviceSlot, number> = { A: 0, B: 0 };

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
  toggleScreenMode();
  if (send({ type: "button", slot, press, at: Date.now(), motorStrength: settings.motorStrength })) {
    suppressNextMotorPulse(slot);
  }
  vibrateForStrength(settings.motorStrength);
  window.setTimeout(loadInteractionStats, 180);
});

refs.hardwareButton.addEventListener("pointercancel", () => {
  refs.hardwareButton.classList.remove("is-pressing");
});

refs.dashboardTab.addEventListener("click", () => {
  panelMode = "dashboard";
  syncUi();
});

refs.settingsTab.addEventListener("click", () => {
  panelMode = "settings";
  void loadInteractionStats();
  syncUi();
});

bindCityForm(refs.cityForm, refs.localCityInput, refs.localCitySubmit, () => slot, "自己");
bindCityForm(
  refs.peerCityForm,
  refs.peerCityInput,
  refs.peerCitySubmit,
  () => otherSlot(slot),
  "对方"
);

function bindCityForm(
  form: HTMLFormElement,
  input: HTMLInputElement,
  submit: HTMLButtonElement,
  targetSlot: () => DeviceSlot,
  owner: "自己" | "对方"
) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const city = input.value.trim();
    if (!city) {
      return;
    }

    submit.disabled = true;
    refs.weatherState.textContent = `${owner}更新中`;

    try {
      const response = await fetch("/api/config/city", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ city, slot: targetSlot() })
      });
      const body = (await response.json()) as {
        data?: SnapshotMessage;
        error?: { message?: string };
      };
      if (!response.ok) {
        refs.weatherState.textContent = body.error?.message ?? "失败";
        return;
      }
      if (body.data) {
        snapshot = body.data;
        syncUi();
      }
    } finally {
      submit.disabled = false;
    }
  });
}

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
  if (send({ type: "motor", slot, strength, active: true })) {
    suppressNextMotorPulse(slot);
  }
  vibrateForStrength(strength);
});

refs.motorStrength.addEventListener("input", () => {
  send({ type: "motor", slot, strength: Number(refs.motorStrength.value) / 100 });
});

refs.sleepStartInput.addEventListener("change", () => {
  void patchSettings({ sleepStartMinutes: timeInputToMinutes(refs.sleepStartInput.value) });
});

refs.sleepEndInput.addEventListener("change", () => {
  void patchSettings({ sleepEndMinutes: timeInputToMinutes(refs.sleepEndInput.value) });
});

refs.sensorThresholdRange.addEventListener("input", () => {
  refs.sensorThresholdValue.textContent = `${refs.sensorThresholdRange.value}°`;
  queueSettingsPatch({ sensorThresholdDeg: Number(refs.sensorThresholdRange.value) });
});

refs.motorDefaultRange.addEventListener("input", () => {
  const strength = Number(refs.motorDefaultRange.value) / 100;
  refs.motorDefaultValue.textContent = `${refs.motorDefaultRange.value}%`;
  refs.motorStrength.value = refs.motorDefaultRange.value;
  queueSettingsPatch({ motorStrength: strength });
});

window.addEventListener("beforeunload", () => {
  navigator.vibrate?.(0);
});

connect();
syncUi();
refreshIcons();
void loadInteractionStats();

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
      handleMotorFeedback(message);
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
    return false;
  }

  socket.send(JSON.stringify(message));
  return true;
}

function sendImu() {
  const now = Date.now();
  if (now - lastImuSendAt < 110) {
    return;
  }
  lastImuSendAt = now;
  send({ type: "imu", slot, imu: currentImu });
}

function handleMotorFeedback(message: SnapshotMessage) {
  const activePet = message.pets[slot];
  const previous = lastSeenMotorPulses[slot];

  for (const deviceSlot of deviceSlots) {
    lastSeenMotorPulses[deviceSlot] = message.pets[deviceSlot].motor.pulses;
  }

  if (previous === null || activePet.motor.pulses <= previous || !activePet.motor.active) {
    return;
  }

  if (suppressedLocalPulses[slot] > 0) {
    suppressedLocalPulses[slot] -= 1;
    return;
  }

  vibrateForStrength(activePet.motor.strength);
}

function suppressNextMotorPulse(targetSlot: DeviceSlot) {
  suppressedLocalPulses[targetSlot] += 1;
}

async function enableMotion() {
  if (!("DeviceOrientationEvent" in window)) {
    refs.imuSource.textContent = "no imu";
    return;
  }

  const orientationApi = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<PermissionState>;
  };

  if (orientationApi.requestPermission) {
    const result = await orientationApi.requestPermission();
    if (result !== "granted") {
      refs.imuSource.textContent = "denied";
      return;
    }
  }

  if (!motionEnabled) {
    window.addEventListener("deviceorientation", handleOrientation);
    window.addEventListener("devicemotion", handleMotion);
  }

  motionEnabled = true;
  refs.motionButton.classList.add("is-active");
  refs.imuSource.textContent = "phone";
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
  const peerSlot = otherSlot(slot);
  const peer = snapshot?.pets[peerSlot];
  const activePet = pet ?? fallbackPet(slot, currentImu);
  const peerPet = peer ?? fallbackPet(peerSlot, emptyImu());
  const activeImu = activePet.imu;
  const localWeather = snapshot?.weather[slot];
  const peerWeather = snapshot?.weather[peerSlot];
  const localOnline = snapshot ? snapshot.connections[slot] > 0 : false;
  const peerOnline = snapshot ? snapshot.connections[peerSlot] > 0 : false;

  refs.petGif.src = petGifUrl(activePet.mood, activeImu);
  refs.petGif.alt = activePet.name;
  refs.localWake.textContent = String(activePet.wakeCountToday);
  refs.peerWake.textContent = String(peerPet.wakeCountToday);
  refs.screenLocalWeatherIcon.innerHTML = icon(weatherIconName(localWeather?.icon ?? "unknown"));
  refs.screenPeerWeatherIcon.innerHTML = icon(weatherIconName(peerWeather?.icon ?? "unknown"));
  refs.screenLocalTemp.textContent = formatTemperature(localWeather);
  refs.screenPeerTemp.textContent = formatTemperature(peerWeather);
  renderEdgeBattery(activePet, refs.screenLocalBattery, refs.screenLocalBatteryLabel, "自己");
  renderEdgeBattery(peerPet, refs.screenPeerBattery, refs.screenPeerBatteryLabel, "对方");

  refs.statusChip.innerHTML = `${icon(socketState === "online" ? "wifi" : "wifi-off")}<span>${statusText(socketState)}</span>`;
  refs.statusChip.dataset.state = socketState;

  if (document.activeElement !== refs.localCityInput && localWeather?.city) {
    refs.localCityInput.value = localWeather.city;
  }
  if (document.activeElement !== refs.peerCityInput && peerWeather?.city) {
    refs.peerCityInput.value = peerWeather.city;
  }
  refs.weatherState.textContent = `${weatherStateLabel(localWeather)} / ${weatherStateLabel(peerWeather)}`;
  renderWeather(localWeather, refs.localWeatherLarge, refs.localWeatherTemp, refs.localWeatherCity, refs.localWeatherCondition);
  renderWeather(peerWeather, refs.peerWeatherLarge, refs.peerWeatherTemp, refs.peerWeatherCity, refs.peerWeatherCondition);

  renderBattery(activePet, refs.batteryALabel, refs.batteryABar, refs.batteryAValue, "自己");
  renderBattery(peerPet, refs.batteryBLabel, refs.batteryBBar, refs.batteryBValue, "对方");

  refs.pitchValue.textContent = degree(activeImu.pitch);
  refs.rollValue.textContent = degree(activeImu.roll);
  refs.yawValue.textContent = degree(activeImu.yaw);
  if (document.activeElement !== refs.pitchRange) {
    refs.pitchRange.value = String(Math.round(activeImu.pitch));
  }
  if (document.activeElement !== refs.rollRange) {
    refs.rollRange.value = String(Math.round(activeImu.roll));
  }
  refs.imuSource.textContent = activeImu.source;
  refs.motorState.textContent = activePet.motor.active ? "震动" : "待机";
  refs.motorPulses.textContent = String(activePet.motor.pulses);
  refs.motorStrength.value = String(
    Math.round((activePet.motor.active ? activePet.motor.strength : settings.motorStrength) * 100)
  );
  refs.connectionCount.textContent = snapshot
    ? `${snapshot.connections[slot]} + ${snapshot.connections[peerSlot]}`
    : "0 + 0";
  refs.localSlot.textContent = slot;
  refs.peerSlot.textContent = peerSlot;

  refs.screen.style.setProperty("--tilt-x", `${clamp(activeImu.roll / 7, -9, 9)}px`);
  refs.screen.style.setProperty("--tilt-y", `${clamp(activeImu.pitch / 8, -8, 8)}px`);
  refs.screen.style.setProperty("--tilt-rx", `${clamp(-activeImu.pitch / 8, -8, 8)}deg`);
  refs.screen.style.setProperty("--tilt-ry", `${clamp(activeImu.roll / 8, -8, 8)}deg`);
  refs.screen.style.setProperty("--pet-x", `${clamp(activeImu.roll / 3, -18, 18)}px`);
  refs.screen.style.setProperty("--pet-y", `${clamp(activeImu.pitch / 4, -16, 16)}px`);
  refs.screen.style.setProperty("--pet-rotate", `${clamp(activeImu.roll / 12, -7, 7)}deg`);
  refs.petStage.dataset.mood = activePet.mood;
  refs.screen.dataset.online = String(localOnline);
  refs.screen.dataset.peerOnline = String(peerOnline);
  refs.screen.dataset.mode = screenMode;
  refs.screen.dataset.poseAlert = String(
    Math.max(Math.abs(activeImu.pitch), Math.abs(activeImu.roll)) >= settings.sensorThresholdDeg
  );

  document.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.slot === slot);
  });

  renderPanelMode();
  renderSettingsControls(settings);
  renderScreenSettings(settings, interactionStats);
  renderInteractionStats(interactionStats);
  renderUrls(snapshot?.lanUrls ?? [window.location.origin]);
  refreshIcons();
}

function toggleScreenMode() {
  screenMode = screenMode === "settings" ? "home" : "settings";
  if (screenMode === "settings") {
    void loadInteractionStats();
  }
  syncUi();
}

function renderPanelMode() {
  const isSettings = panelMode === "settings";
  refs.dashboardPage.hidden = isSettings;
  refs.settingsPage.hidden = !isSettings;
  refs.dashboardTab.classList.toggle("is-active", !isSettings);
  refs.settingsTab.classList.toggle("is-active", isSettings);
  refs.dashboardTab.setAttribute("aria-selected", String(!isSettings));
  refs.settingsTab.setAttribute("aria-selected", String(isSettings));
  refs.hardwareButton.classList.toggle("is-settings-mode", screenMode === "settings");
}

function renderScreenSettings(nextSettings: DeviceSettings, stats: InteractionStats | null) {
  refs.screenSettingsPage.hidden = screenMode !== "settings";
  refs.screenDailyTotal.textContent = stats ? String(stats.today.total) : "--";
  refs.screenWeekTotal.textContent = stats ? String(stats.week.total) : "--";
  refs.screenSleepWindow.textContent = `${minutesToTimeInput(nextSettings.sleepStartMinutes)}-${minutesToTimeInput(
    nextSettings.sleepEndMinutes
  )}`;
  refs.screenThresholdValue.textContent = `${Math.round(nextSettings.sensorThresholdDeg)}°`;
  refs.screenMotorValue.textContent = `${Math.round(nextSettings.motorStrength * 100)}%`;

  if (!stats) {
    refs.screenDailyChart.replaceChildren();
    return;
  }

  renderBarChart(
    refs.screenDailyChart,
    stats.today.buckets,
    (bucket) => bucket.count,
    (bucket) => `${timeLabel(bucket.bucketStart)} ${bucket.count}`
  );
}

function renderSettingsControls(nextSettings: DeviceSettings) {
  if (document.activeElement !== refs.sleepStartInput) {
    refs.sleepStartInput.value = minutesToTimeInput(nextSettings.sleepStartMinutes);
  }
  if (document.activeElement !== refs.sleepEndInput) {
    refs.sleepEndInput.value = minutesToTimeInput(nextSettings.sleepEndMinutes);
  }
  if (document.activeElement !== refs.sensorThresholdRange) {
    refs.sensorThresholdRange.value = String(Math.round(nextSettings.sensorThresholdDeg));
  }
  refs.sensorThresholdValue.textContent = `${Math.round(nextSettings.sensorThresholdDeg)}°`;
  if (document.activeElement !== refs.motorDefaultRange) {
    refs.motorDefaultRange.value = String(Math.round(nextSettings.motorStrength * 100));
  }
  refs.motorDefaultValue.textContent = `${Math.round(nextSettings.motorStrength * 100)}%`;
}

function renderInteractionStats(stats: InteractionStats | null) {
  if (!stats) {
    refs.dailyTotal.textContent = "--";
    refs.weeklyTotal.textContent = "--";
    refs.weekTotal.textContent = "--";
    refs.dailyChart.replaceChildren();
    refs.weeklyChart.replaceChildren();
    return;
  }

  refs.dailyTotal.textContent = String(stats.today.total);
  refs.weeklyTotal.textContent = `${stats.week.total}`;
  refs.weekTotal.textContent = String(stats.week.total);
  renderBarChart(
    refs.dailyChart,
    stats.today.buckets,
    (bucket) => bucket.count,
    (bucket) => `${timeLabel(bucket.bucketStart)} ${bucket.count}`
  );
  renderBarChart(
    refs.weeklyChart,
    stats.week.days,
    (day) => day.count,
    (day) => `${day.date} ${day.count}`
  );
}

function renderBarChart<T>(
  container: HTMLElement,
  items: T[],
  countForItem: (item: T) => number,
  labelForItem: (item: T) => string
) {
  const max = Math.max(1, ...items.map(countForItem));
  container.replaceChildren(
    ...items.map((item) => {
      const count = countForItem(item);
      const bar = document.createElement("span");
      bar.style.height = `${Math.max(4, (count / max) * 100)}%`;
      bar.dataset.empty = String(count === 0);
      bar.setAttribute("aria-hidden", "true");
      bar.title = labelForItem(item);
      return bar;
    })
  );
}

async function loadInteractionStats() {
  try {
    const response = await fetch("/api/stats/interaction");
    const body = (await response.json()) as { data?: InteractionStats };
    if (body.data) {
      interactionStats = body.data;
      syncUi();
    }
  } catch {
    refs.settingsState.textContent = "统计离线";
  }
}

function queueSettingsPatch(patch: Partial<DeviceSettings>) {
  if (settingsPatchTimer) {
    window.clearTimeout(settingsPatchTimer);
  }
  settingsPatchTimer = window.setTimeout(() => {
    void patchSettings(patch);
  }, 260);
}

function readLocalSettings(): DeviceSettings {
  const fallback = defaultDeviceSettings();
  const raw = localStorage.getItem("peek-device-settings");
  if (!raw) {
    return fallback;
  }

  try {
    return normalizeLocalSettings({ ...fallback, ...(JSON.parse(raw) as Partial<DeviceSettings>) });
  } catch {
    return fallback;
  }
}

function writeLocalSettings(nextSettings: DeviceSettings) {
  localStorage.setItem("peek-device-settings", JSON.stringify(nextSettings));
}

function normalizeLocalSettings(nextSettings: DeviceSettings): DeviceSettings {
  return {
    sleepStartMinutes: clamp(Math.round(nextSettings.sleepStartMinutes), 0, 1439),
    sleepEndMinutes: clamp(Math.round(nextSettings.sleepEndMinutes), 0, 1439),
    sensorThresholdDeg: clamp(Math.round(nextSettings.sensorThresholdDeg), 15, 75),
    motorStrength: clamp(Number(nextSettings.motorStrength), 0, 1)
  };
}

async function patchSettings(patch: Partial<DeviceSettings>) {
  settings = normalizeLocalSettings({ ...settings, ...patch });
  writeLocalSettings(settings);
  refs.settingsState.textContent = "本地已保存";
  syncUi();
}

function renderWeather(
  weather: SnapshotMessage["weather"][DeviceSlot] | undefined,
  iconTarget: HTMLElement,
  temp: HTMLElement,
  city: HTMLElement,
  condition: HTMLElement
) {
  iconTarget.innerHTML = icon(weatherIconName(weather?.icon ?? "unknown"));
  temp.textContent = formatTemperature(weather);
  city.textContent = weather?.displayName ?? "城市";
  condition.textContent = weather?.condition ?? "--";
}

function renderEdgeBattery(
  pet: PetDevice,
  bar: SVGPathElement,
  label: HTMLElement,
  owner: "自己" | "对方"
) {
  const level = clamp(pet.battery.level, 0, 100);
  bar.style.strokeDashoffset = String(100 - level);
  bar.dataset.level = batteryLevel(level);
  label.textContent = `${owner}电量 ${batteryPercent(level)}`;
}

function renderBattery(
  pet: PetDevice,
  label: HTMLElement,
  bar: HTMLElement,
  value: HTMLElement,
  owner: "自己" | "对方"
) {
  const level = pet.battery.level;
  label.textContent = `${owner} ${pet.slot}`;
  bar.style.width = `${clamp(level, 0, 100)}%`;
  bar.dataset.level = batteryLevel(level);
  value.textContent = batteryPercent(level);
}

function renderUrls(urls: string[]) {
  refs.urlList.replaceChildren(
    ...urls.map((url) => {
      const link = document.createElement("a");
      link.href = url;
      link.textContent = url.replace(/^https?:\/\//, "");
      link.target = "_blank";
      link.rel = "noreferrer";
      return link;
    })
  );
}

function vibrateForStrength(strength: number) {
  const duration = Math.round(35 + strength * 160);
  const supported = navigator.vibrate?.(duration) ?? false;
  if (!supported && refs.motorState.textContent !== "震动") {
    refs.motorState.textContent = "不支持";
  }
}

function minutesToTimeInput(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function timeInputToMinutes(value: string) {
  const [hours = "0", minutes = "0"] = value.split(":");
  return clamp(Number(hours) * 60 + Number(minutes), 0, 1439);
}

function timeLabel(timestamp: number) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(timestamp);
}

function wsUrl() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}
