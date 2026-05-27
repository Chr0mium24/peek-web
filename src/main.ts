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
  type SnapshotMessage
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
              <span class="sync-dot" id="sync-dot"></span>
              <span id="peer-label">对方离线</span>
            </div>

            <div class="pet-stage" id="pet-stage">
              <span class="pet-name" id="pet-name">Peek</span>
              <span class="pet-text" id="pet-text">睡觉中</span>
              <span class="pet-subtext" id="pet-subtext">等待同步</span>
            </div>

            <div class="wake-count">
              <span>今日唤醒</span>
              <strong id="local-wake">0</strong>
              <span>+</span>
              <strong class="peer-count" id="peer-wake">0</strong>
            </div>
          </div>
        </div>

        <button class="hardware-button" id="hardware-button" type="button" aria-label="实体按钮">
          <span></span>
        </button>
      </div>
    </section>

    <aside class="telemetry-panel" aria-label="遥测">
      <div class="panel-header">
        <div>
          <p class="eyebrow">Peek Pair</p>
          <h1>双人宠物模拟</h1>
        </div>
        <span class="status-chip" id="status-chip">连接中</span>
      </div>

      <section class="info-block">
        <div class="block-heading">
          <h2>IMU</h2>
          <button class="icon-command" id="motion-button" type="button" title="启用手机传感器">传感器</button>
        </div>
        <div class="metric-grid">
          <div class="metric"><span>Pitch</span><strong id="pitch-value">0</strong></div>
          <div class="metric"><span>Roll</span><strong id="roll-value">0</strong></div>
          <div class="metric"><span>Yaw</span><strong id="yaw-value">0</strong></div>
        </div>
        <label class="range-line">
          <span>前后</span>
          <input id="pitch-range" type="range" min="-80" max="80" value="0" />
        </label>
        <label class="range-line">
          <span>左右</span>
          <input id="roll-range" type="range" min="-80" max="80" value="0" />
        </label>
        <p class="source-line" id="imu-source">idle</p>
      </section>

      <section class="info-block">
        <div class="block-heading">
          <h2>马达</h2>
          <button class="icon-command" id="motor-pulse" type="button" title="触发震动">脉冲</button>
        </div>
        <div class="motor-readout">
          <span id="motor-state">待机</span>
          <strong id="motor-pulses">0</strong>
        </div>
        <label class="range-line">
          <span>力度</span>
          <input id="motor-strength" type="range" min="0" max="100" value="45" />
        </label>
      </section>

      <section class="info-block">
        <div class="block-heading">
          <h2>同步</h2>
          <span id="connection-count">0 + 0</span>
        </div>
        <div class="peer-strip">
          <span id="local-slot">A</span>
          <span id="peer-slot">B</span>
        </div>
        <div class="url-list" id="url-list"></div>
      </section>
    </aside>
  </main>
`;

const refs = {
  screen: byId<HTMLDivElement>("screen"),
  petStage: byId<HTMLDivElement>("pet-stage"),
  petName: byId<HTMLSpanElement>("pet-name"),
  petText: byId<HTMLSpanElement>("pet-text"),
  petSubtext: byId<HTMLSpanElement>("pet-subtext"),
  peerLabel: byId<HTMLSpanElement>("peer-label"),
  syncDot: byId<HTMLSpanElement>("sync-dot"),
  localWake: byId<HTMLElement>("local-wake"),
  peerWake: byId<HTMLElement>("peer-wake"),
  hardwareButton: byId<HTMLButtonElement>("hardware-button"),
  statusChip: byId<HTMLSpanElement>("status-chip"),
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
  const orientationApi = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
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
  const fallbackPet: Pick<PetDevice, "name" | "wakeCountToday" | "mood" | "lastAction" | "imu" | "motor"> = {
    name: slot === "A" ? "Nemu" : "Mori",
    wakeCountToday: 0,
    mood: "sleeping",
    lastAction: "睡觉中",
    imu: currentImu,
    motor: { strength: 0.45, active: false, pulses: 0, lastPulseAt: null }
  };
  const activePet = pet ?? fallbackPet;
  const activeImu = activePet.imu;
  const peerOnline = snapshot ? snapshot.connections[otherSlot(slot)] > 0 : false;
  const localOnline = snapshot ? snapshot.connections[slot] > 0 : false;

  refs.petName.textContent = `${activePet.name} / ${slot}`;
  refs.petText.textContent = petText(activePet.mood, activePet.lastAction, activeImu);
  refs.petSubtext.textContent = subtext(activeImu, peerOnline);
  refs.peerLabel.textContent = peerOnline ? `对方在线 ${peer?.lastAction ?? ""}` : "对方离线";
  refs.localWake.textContent = String(activePet.wakeCountToday);
  refs.peerWake.textContent = String(peer?.wakeCountToday ?? 0);
  refs.pitchValue.textContent = degree(activeImu.pitch);
  refs.rollValue.textContent = degree(activeImu.roll);
  refs.yawValue.textContent = degree(activeImu.yaw);
  refs.imuSource.textContent = activeImu.source;
  refs.motorState.textContent = activePet.motor.active ? "震动中" : "待机";
  refs.motorPulses.textContent = String(activePet.motor.pulses);
  refs.motorStrength.value = String(Math.round(activePet.motor.strength * 100));
  refs.connectionCount.textContent = snapshot
    ? `${snapshot.connections.A} + ${snapshot.connections.B}`
    : "0 + 0";
  refs.localSlot.textContent = `本机 ${slot}`;
  refs.peerSlot.textContent = `对方 ${otherSlot(slot)}`;
  refs.statusChip.textContent = statusText(socketState);

  refs.screen.style.setProperty("--tilt-x", `${clamp(activeImu.roll / 4, -14, 14)}px`);
  refs.screen.style.setProperty("--tilt-y", `${clamp(activeImu.pitch / 5, -12, 12)}px`);
  refs.petStage.dataset.mood = activePet.mood;
  refs.syncDot.dataset.state = socketState;
  refs.statusChip.dataset.state = socketState;

  document.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.slot === slot);
  });

  renderUrls(snapshot?.lanUrls ?? [window.location.origin]);
  refs.syncDot.classList.toggle("is-online", localOnline);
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

function petText(mood: PetDevice["mood"], action: string, imu: ImuState) {
  if (imu.pitch < -58) {
    return "趴下睡觉";
  }
  if (Math.abs(imu.roll) > 36) {
    return imu.roll > 0 ? "看向右边" : "看向左边";
  }

  const textByMood: Record<PetDevice["mood"], string> = {
    sleeping: "睡觉中",
    awake: "醒着",
    happy: "被摸舒服了",
    calling: "正在呼唤",
    remote: "听到对方"
  };

  return action || textByMood[mood];
}

function subtext(imu: ImuState, peerOnline: boolean) {
  if (imu.source === "phone") {
    return "手机姿态";
  }
  if (peerOnline) {
    return "同步中";
  }
  return "本地模拟";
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

  const next = crypto.randomUUID();
  localStorage.setItem("peek-client-id", next);
  return next;
}

function readInitialSlot(): DeviceSlot {
  const stored = localStorage.getItem("peek-device-slot");
  return stored && isDeviceSlot(stored) ? stored : "A";
}

