import {
  clamp,
  deviceSlots,
  emptyBattery,
  emptyImu,
  emptyMotor,
  otherSlot,
  type DeviceSlot,
  type ImuState,
  type PetDevice,
  type PressKind
} from "../src/shared";
import { getSettings } from "./database";

export const pets: Record<DeviceSlot, PetDevice> = {
  A: createPet("A", "Nemu"),
  B: createPet("B", "Mori")
};

function createPet(slot: DeviceSlot, name: string): PetDevice {
  return {
    slot,
    name,
    wakeCountToday: 0,
    mood: "sleeping",
    lastWakeAt: null,
    lastAction: "睡觉中",
    imu: emptyImu(),
    motor: emptyMotor(),
    battery: emptyBattery(slot === "A" ? 92 : 79),
    updatedAt: Date.now()
  };
}

export function drainBattery(slot: DeviceSlot, amount: number) {
  const battery = pets[slot].battery;
  battery.level = clamp(Number((battery.level - amount).toFixed(1)), 2, 100);
  battery.updatedAt = Date.now();
}

export function patchImu(current: ImuState, patch: Partial<ImuState>): ImuState {
  return {
    pitch: clamp(Number(patch.pitch ?? current.pitch), -90, 90),
    roll: clamp(Number(patch.roll ?? current.roll), -90, 90),
    yaw: clamp(Number(patch.yaw ?? current.yaw), -180, 180),
    ax: clamp(Number(patch.ax ?? current.ax), -4, 4),
    ay: clamp(Number(patch.ay ?? current.ay), -4, 4),
    az: clamp(Number(patch.az ?? current.az), -4, 4),
    source: patch.source ?? current.source,
    updatedAt: Date.now()
  };
}

export function updateMoodFromImu(slot: DeviceSlot) {
  const pet = pets[slot];
  const roll = pet.imu.roll;
  const pitch = pet.imu.pitch;

  if (Math.abs(roll) > 42 || Math.abs(pitch) > 48) {
    pet.mood = "awake";
    pet.lastAction = roll > 0 ? "看向右边" : "看向左边";
    pet.updatedAt = Date.now();
  }

  if (pitch < -62) {
    pet.mood = "sleeping";
    pet.lastAction = "趴下睡觉";
    pet.updatedAt = Date.now();
  }
}

export function handleButton(slot: DeviceSlot, press: PressKind) {
  const pet = pets[slot];
  const peer = pets[otherSlot(slot)];
  const now = Date.now();
  const motorStrength = getSettings().motorStrength;

  pet.wakeCountToday += 1;
  pet.lastWakeAt = now;
  pet.mood = press === "long" ? "happy" : "calling";
  pet.lastAction = press === "long" ? "被安抚" : "发出呼唤";
  pet.updatedAt = now;
  pet.motor.active = true;
  pet.motor.strength = motorStrength;
  pet.motor.pulses += 1;
  pet.motor.lastPulseAt = now;

  peer.mood = "remote";
  peer.lastAction = "收到呼唤";
  peer.motor.active = true;
  peer.motor.strength = motorStrength;
  peer.motor.pulses += 1;
  peer.motor.lastPulseAt = now;
  peer.updatedAt = now;

  drainBattery(slot, press === "long" ? 0.3 : 0.2);
  drainBattery(otherSlot(slot), 0.1);
}

export function handleMotor(slot: DeviceSlot, strength: number, active?: boolean) {
  const motor = pets[slot].motor;
  motor.strength = clamp(Number(strength), 0, 1);
  motor.active = Boolean(active);

  if (motor.active) {
    motor.pulses += 1;
    motor.lastPulseAt = Date.now();
    drainBattery(slot, 0.1);
  }

  pets[slot].updatedAt = Date.now();
}

export function clearExpiredMotorState() {
  const now = Date.now();

  for (const slot of deviceSlots) {
    const motor = pets[slot].motor;
    if (motor.active && motor.lastPulseAt && now - motor.lastPulseAt > 900) {
      motor.active = false;
    }
  }
}
