import { isDeviceSlot, type DeviceSlot } from "./shared";

export function getOrCreateClientId() {
  const existing = localStorage.getItem("peek-client-id");
  if (existing) {
    return existing;
  }

  const next = createClientId();
  localStorage.setItem("peek-client-id", next);
  return next;
}

export function readInitialSlot(): DeviceSlot {
  const stored = localStorage.getItem("peek-device-slot");
  return stored && isDeviceSlot(stored) ? stored : "A";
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

