export function createRefs() {
  return {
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
}

function byId<T extends HTMLElement>(id: string) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element as T;
}

