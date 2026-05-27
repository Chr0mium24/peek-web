export function createRefs() {
  return {
    screen: byId<HTMLDivElement>("screen"),
    petStage: byId<HTMLDivElement>("pet-stage"),
    petGif: byId<HTMLImageElement>("pet-gif"),
    screenLocalBattery: byId<SVGPathElement>("screen-local-battery"),
    screenPeerBattery: byId<SVGPathElement>("screen-peer-battery"),
    screenLocalBatteryLabel: byId<HTMLElement>("screen-local-battery-label"),
    screenPeerBatteryLabel: byId<HTMLElement>("screen-peer-battery-label"),
    localWake: byId<HTMLElement>("local-wake"),
    peerWake: byId<HTMLElement>("peer-wake"),
    screenLocalWeatherIcon: byId<HTMLElement>("screen-local-weather-icon"),
    screenPeerWeatherIcon: byId<HTMLElement>("screen-peer-weather-icon"),
    screenLocalTemp: byId<HTMLElement>("screen-local-temp"),
    screenPeerTemp: byId<HTMLElement>("screen-peer-temp"),
    hardwareButton: byId<HTMLButtonElement>("hardware-button"),
    statusChip: byId<HTMLSpanElement>("status-chip"),
    cityForm: byId<HTMLFormElement>("city-form"),
    peerCityForm: byId<HTMLFormElement>("peer-city-form"),
    localCityInput: byId<HTMLInputElement>("local-city-input"),
    peerCityInput: byId<HTMLInputElement>("peer-city-input"),
    localCitySubmit: byId<HTMLButtonElement>("local-city-submit"),
    peerCitySubmit: byId<HTMLButtonElement>("peer-city-submit"),
    weatherState: byId<HTMLElement>("weather-state"),
    localWeatherLarge: byId<HTMLElement>("local-weather-large"),
    peerWeatherLarge: byId<HTMLElement>("peer-weather-large"),
    localWeatherTemp: byId<HTMLElement>("local-weather-temp"),
    peerWeatherTemp: byId<HTMLElement>("peer-weather-temp"),
    localWeatherCity: byId<HTMLElement>("local-weather-city"),
    peerWeatherCity: byId<HTMLElement>("peer-weather-city"),
    localWeatherCondition: byId<HTMLElement>("local-weather-condition"),
    peerWeatherCondition: byId<HTMLElement>("peer-weather-condition"),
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

function byId<T extends Element>(id: string) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element as unknown as T;
}
