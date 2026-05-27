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
  emptyImu,
  isDeviceSlot,
  otherSlot,
  type ClientMessage,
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
let lastImuSendAt = 0;
let pressStartedAt = 0;
let motionEnabled = false;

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
  const peerSlot = otherSlot(slot);
  const peer = snapshot?.pets[peerSlot];
  const activePet = pet ?? fallbackPet(slot, currentImu);
  const peerPet = peer ?? fallbackPet(peerSlot, emptyImu());
  const activeImu = activePet.imu;
  const weather = snapshot?.weather;
  const localOnline = snapshot ? snapshot.connections[slot] > 0 : false;
  const peerOnline = snapshot ? snapshot.connections[peerSlot] > 0 : false;

  refs.petGif.src = petGifUrl(activePet.mood, activeImu);
  refs.petGif.alt = activePet.name;
  refs.screenLocalSlot.textContent = slot;
  refs.screenPeerSlot.textContent = peerSlot;
  refs.screenLocalSlot.dataset.online = String(localOnline);
  refs.screenPeerSlot.dataset.online = String(peerOnline);
  refs.localWake.textContent = String(activePet.wakeCountToday);
  refs.peerWake.textContent = String(peerPet.wakeCountToday);
  refs.screenWeatherIcon.innerHTML = icon(weatherIconName(weather?.icon ?? "unknown"));
  refs.screenTemp.textContent = formatTemperature(weather);
  renderEdgeBattery(activePet, refs.screenLocalBattery);
  renderEdgeBattery(peerPet, refs.screenPeerBattery);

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
  refs.motorStrength.value = String(Math.round(activePet.motor.strength * 100));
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

  document.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.slot === slot);
  });

  renderUrls(snapshot?.lanUrls ?? [window.location.origin]);
  refreshIcons();
}

function renderEdgeBattery(pet: PetDevice, bar: HTMLElement) {
  const level = clamp(pet.battery.level, 0, 100);
  bar.style.height = `${level}%`;
  bar.dataset.level = batteryLevel(level);
  bar.parentElement?.setAttribute("aria-valuenow", String(Math.round(level)));
  bar.parentElement?.setAttribute("title", `${pet.slot} ${batteryPercent(level)}`);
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
      link.textContent = url.replace("http://", "");
      link.target = "_blank";
      link.rel = "noreferrer";
      return link;
    })
  );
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
