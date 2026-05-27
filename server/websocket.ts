import type { ServerWebSocket } from "bun";
import { isDeviceSlot, type ClientMessage } from "../src/shared";
import { recordInteraction } from "./database";
import { handleButton, handleMotor, patchImu, pets, updateMoodFromImu } from "./pet-state";
import { broadcastSnapshot, clients, snapshot } from "./session";
import type { ClientData } from "./types";

export const websocketHandlers = {
  open(ws: ServerWebSocket<ClientData>) {
    clients.add(ws);
    ws.send(JSON.stringify(snapshot()));
  },
  message(ws: ServerWebSocket<ClientData>, rawMessage: string | Buffer) {
    let message: ClientMessage;

    try {
      message = JSON.parse(String(rawMessage)) as ClientMessage;
    } catch {
      ws.send(JSON.stringify({ type: "notice", message: "Invalid JSON" }));
      return;
    }

    if (!("slot" in message) || !isDeviceSlot(message.slot)) {
      ws.send(JSON.stringify({ type: "notice", message: "Unknown device slot" }));
      return;
    }

    ws.data.slot = message.slot;

    if (message.type === "hello") {
      pets[message.slot].updatedAt = Date.now();
      broadcastSnapshot();
      return;
    }

    if (message.type === "button") {
      handleButton(message.slot, message.press, message.motorStrength);
      recordInteraction(message.slot);
      broadcastSnapshot();
      return;
    }

    if (message.type === "imu") {
      pets[message.slot].imu = patchImu(pets[message.slot].imu, message.imu);
      updateMoodFromImu(message.slot);
      broadcastSnapshot();
      return;
    }

    if (message.type === "motor") {
      handleMotor(message.slot, message.strength, message.active);
      broadcastSnapshot();
    }
  },
  close(ws: ServerWebSocket<ClientData>) {
    clients.delete(ws);
    broadcastSnapshot();
  }
};
