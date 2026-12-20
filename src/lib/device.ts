const STORAGE_KEY = "wishlist.device";
export const DEVICE_KEY = /^[A-Za-z0-9_-]{43}$/;

/** Ключ цього браузера або null (немає, або сховище недоступне — наприклад, приватний режим Safari). */
export function getDeviceKey(): string | null {
  try {
    const k = localStorage.getItem(STORAGE_KEY);
    return k && DEVICE_KEY.test(k) ? k : null;
  } catch {
    return null;
  }
}

export function setDeviceKey(key: string): void {
  if (!DEVICE_KEY.test(key)) throw new Error("bad device key");
  localStorage.setItem(STORAGE_KEY, key);
}

function newKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Наявний ключ або новий. null — якщо браузер не дає нічого зберегти. */
export function ensureDeviceKey(): string | null {
  const have = getDeviceKey();
  if (have) return have;
  try {
    const k = newKey();
    setDeviceKey(k);
    return getDeviceKey();
  } catch {
    return null;
  }
}
