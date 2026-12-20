// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureDeviceKey, getDeviceKey, setDeviceKey } from "../../src/lib/device";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("device key", () => {
  it("is created once, 43 url-safe characters, and kept", () => {
    expect(getDeviceKey()).toBeNull();
    const k = ensureDeviceKey();
    expect(k).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ensureDeviceKey()).toBe(k);
    expect(getDeviceKey()).toBe(k);
  });

  it("refuses to store a malformed key", () => {
    expect(() => setDeviceKey("short")).toThrow();
    expect(getDeviceKey()).toBeNull();
  });

  it("is null, not a crash, when the browser refuses storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("SecurityError"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("SecurityError"); });
    expect(getDeviceKey()).toBeNull();
    expect(ensureDeviceKey()).toBeNull();
  });
});
