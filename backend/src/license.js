// License rules. The app sends { key, device, appId, version }.
// The app accepts: valid:true, expiresAt:"yyyy-MM-dd'T'HH:mm:ss.SSS'Z'" (UTC)
// or valid:true with no expiresAt for a permanent key.
import { getKey, putKey, getConfig } from "./store.js";

export const CODES = {
  VALID: "VALID",
  INVALID_KEY: "INVALID_KEY",
  EXPIRED_KEY: "EXPIRED_KEY",
  REVOKED_KEY: "REVOKED_KEY",
  BANNED: "BANNED",
  DEVICE_LIMIT: "DEVICE_LIMIT",
  DEVICE_MISMATCH: "DEVICE_MISMATCH",
  MAINTENANCE: "MAINTENANCE",
  DISABLED: "DISABLED"
};

// The app parses this exact shape: 2026-01-31T23:59:59.000Z
export function isoExpiry(ms) {
  return new Date(ms).toISOString().replace(/\.(\d{3})Z$/, ".$1Z");
}

function permanent(record) {
  return record.days === 0 || record.expiresAt === null;
}

function expired(record) {
  if (permanent(record)) return false;
  return record.expiresAt <= Date.now();
}

// Touch the record with the device that used the key.
function bindDevice(record, device) {
  const list = record.devices || (record.devices = []);
  const found = list.find((d) => d.id === device);
  if (found) {
    found.lastSeen = Date.now();
    found.uses = (found.uses || 0) + 1;
  } else {
    list.push({ id: device, firstSeen: Date.now(), lastSeen: Date.now(), uses: 1 });
  }
  record.lastUsedAt = Date.now();
  putKey(record);
}

// Returns { valid, code, message, expiresAt } for the app.
export function checkLicense({ key, device }) {
  const config = getConfig();

  if (config.maintenance) {
    return { valid: false, code: CODES.MAINTENANCE, message: config.maintenanceMessage };
  }

  const record = getKey(key);
  if (!record) {
    return { valid: false, code: CODES.INVALID_KEY, message: "Key no existe." };
  }
  if (record.status === "banned") {
    return { valid: false, code: CODES.BANNED, message: "Key bloqueada." };
  }
  if (record.status === "revoked") {
    return { valid: false, code: CODES.REVOKED_KEY, message: "Key revocada." };
  }
  if (record.status === "disabled") {
    return { valid: false, code: CODES.DISABLED, message: "Key desactivada." };
  }
  if (expired(record)) {
    return { valid: false, code: CODES.EXPIRED_KEY, message: "Key vencida." };
  }

  // Device lock. Limit 0 means no limit.
  if (device) {
    const list = record.devices || [];
    const known = list.some((d) => d.id === device);
    const limit = record.deviceLimit || 0;
    if (!known && limit > 0 && list.length >= limit) {
      return {
        valid: false,
        code: CODES.DEVICE_LIMIT,
        message: `Limite de ${limit} dispositivo(s) alcanzado.`
      };
    }
    if (record.lockDevice && !known && list.length > 0) {
      return {
        valid: false,
        code: CODES.DEVICE_MISMATCH,
        message: "Esta key esta ligada a otro dispositivo."
      };
    }
    bindDevice(record, device);
  }

  return {
    valid: true,
    code: CODES.VALID,
    message: "Acceso valido.",
    expiresAt: permanent(record) ? null : isoExpiry(record.expiresAt)
  };
}

// Build a new key record.
export function makeRecord({ key, days = 30, note = "", deviceLimit = 1, lockDevice = false }) {
  const now = Date.now();
  return {
    key,
    status: "active",
    days,
    createdAt: now,
    expiresAt: days === 0 ? null : now + days * 86400000,
    note,
    deviceLimit,
    lockDevice,
    devices: [],
    lastUsedAt: null
  };
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomKey(prefix = "RIXXY") {
  const block = () =>
    Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
  return `${prefix}-${block()}-${block()}-${block()}`;
}
