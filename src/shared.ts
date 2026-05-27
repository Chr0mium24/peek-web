export type DeviceSlot = "A" | "B";

export type PetMood = "sleeping" | "awake" | "happy" | "calling" | "remote";

export type PressKind = "short" | "long";

export interface ImuState {
  pitch: number;
  roll: number;
  yaw: number;
  ax: number;
  ay: number;
  az: number;
  source: "manual" | "phone" | "idle";
  updatedAt: number;
}

export interface MotorState {
  strength: number;
  active: boolean;
  pulses: number;
  lastPulseAt: number | null;
}

export interface BatteryState {
  level: number;
  charging: boolean;
  updatedAt: number;
}

export interface WeatherState {
  city: string;
  displayName: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  temperatureC: number | null;
  weatherCode: number | null;
  condition: string;
  icon: "sun" | "cloud" | "rain" | "storm" | "snow" | "fog" | "unknown";
  status: "idle" | "loading" | "ready" | "error";
  message: string | null;
  updatedAt: number | null;
}

export interface DeviceSettings {
  sleepStartMinutes: number;
  sleepEndMinutes: number;
  sensorThresholdDeg: number;
  motorStrength: number;
}

export interface InteractionBucket {
  bucketStart: number;
  count: number;
}

export interface DailyInteractionStats {
  date: string;
  bucketMinutes: 5;
  total: number;
  buckets: InteractionBucket[];
}

export interface WeeklyInteractionDay {
  date: string;
  count: number;
}

export interface WeeklyInteractionStats {
  startsAt: number;
  total: number;
  days: WeeklyInteractionDay[];
}

export interface InteractionStats {
  today: DailyInteractionStats;
  week: WeeklyInteractionStats;
}

export interface PetDevice {
  slot: DeviceSlot;
  name: string;
  wakeCountToday: number;
  mood: PetMood;
  lastWakeAt: number | null;
  lastAction: string;
  imu: ImuState;
  motor: MotorState;
  battery: BatteryState;
  updatedAt: number;
}

export interface SnapshotMessage {
  type: "snapshot";
  serverTime: number;
  pets: Record<DeviceSlot, PetDevice>;
  weather: Record<DeviceSlot, WeatherState>;
  connections: Record<DeviceSlot, number>;
  lanUrls: string[];
}

export interface NoticeMessage {
  type: "notice";
  message: string;
}

export type ServerMessage = SnapshotMessage | NoticeMessage;

export type ClientMessage =
  | {
      type: "hello";
      slot: DeviceSlot;
      clientId: string;
      label?: string;
    }
  | {
      type: "button";
      slot: DeviceSlot;
      press: PressKind;
      at: number;
      motorStrength?: number;
    }
  | {
      type: "imu";
      slot: DeviceSlot;
      imu: Partial<ImuState>;
    }
  | {
      type: "motor";
      slot: DeviceSlot;
      strength: number;
      active?: boolean;
    };

export const deviceSlots: DeviceSlot[] = ["A", "B"];

export const emptyImu = (): ImuState => ({
  pitch: 0,
  roll: 0,
  yaw: 0,
  ax: 0,
  ay: 0,
  az: 1,
  source: "idle",
  updatedAt: Date.now()
});

export const emptyMotor = (): MotorState => ({
  strength: 0.45,
  active: false,
  pulses: 0,
  lastPulseAt: null
});

export const emptyBattery = (level = 88): BatteryState => ({
  level,
  charging: false,
  updatedAt: Date.now()
});

export const emptyWeather = (city = "Shanghai"): WeatherState => ({
  city,
  displayName: city,
  country: "",
  latitude: null,
  longitude: null,
  temperatureC: null,
  weatherCode: null,
  condition: "待更新",
  icon: "unknown",
  status: "idle",
  message: null,
  updatedAt: null
});

export const defaultDeviceSettings = (): DeviceSettings => ({
  sleepStartMinutes: 23 * 60,
  sleepEndMinutes: 7 * 60,
  sensorThresholdDeg: 40,
  motorStrength: 0.45
});

export const otherSlot = (slot: DeviceSlot): DeviceSlot => (slot === "A" ? "B" : "A");

export const isDeviceSlot = (value: string): value is DeviceSlot =>
  deviceSlots.includes(value as DeviceSlot);

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);
