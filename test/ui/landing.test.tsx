// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Landing } from "../../src/components/Landing";
import { Recover } from "../../src/components/Recover";
import { api, ApiError } from "../../src/lib/api";
import { copy } from "../../src/copy";
import { getDeviceKey, setDeviceKey } from "../../src/lib/device";

const KEY = "K".repeat(43);
const OTHER = "Z".repeat(43);

function at(el: React.ReactNode, path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={el} />
        <Route path="/me" element={<p>MY LIST</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("landing", () => {
  it("links to my list when this device has one", async () => {
    setDeviceKey(KEY);
    vi.spyOn(api, "myList").mockResolvedValue({ shareId: "s".repeat(22), title: "", items: [] });
    at(<Landing />);
    expect(await screen.findByRole("link", { name: copy.openMine })).toHaveAttribute("href", "/me");
  });

  it("asks for the invite code, creates the list and opens it", async () => {
    vi.spyOn(api, "myList").mockRejectedValue(new ApiError(404));
    const create = vi.spyOn(api, "createList").mockResolvedValue({ shareId: "s".repeat(22), title: "" });
    at(<Landing />);
    await userEvent.type(await screen.findByLabelText(copy.inviteLabel), "seed-42");
    await userEvent.click(screen.getByRole("button", { name: copy.startMine }));
    expect(create).toHaveBeenCalledWith("seed-42");
    expect(await screen.findByText("MY LIST")).toBeInTheDocument();
    expect(getDeviceKey()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("says so when the code is wrong", async () => {
    vi.spyOn(api, "myList").mockRejectedValue(new ApiError(404));
    vi.spyOn(api, "createList").mockRejectedValue(new ApiError(403));
    at(<Landing />);
    await userEvent.type(await screen.findByLabelText(copy.inviteLabel), "nope");
    await userEvent.click(screen.getByRole("button", { name: copy.startMine }));
    expect(await screen.findByText(copy.inviteWrong)).toBeInTheDocument();
  });
});

describe("edit link", () => {
  it("stores the key on a fresh device, clears the hash and opens my list", async () => {
    at(<Recover hashKey={KEY} />);
    expect(await screen.findByText("MY LIST")).toBeInTheDocument();
    expect(getDeviceKey()).toBe(KEY);
  });

  it("asks before replacing a different key, and Cancel keeps the old one", async () => {
    setDeviceKey(OTHER);
    at(<Recover hashKey={KEY} />);
    expect(await screen.findByText(copy.replaceKeyWarning)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: copy.cancel }));
    expect(getDeviceKey()).toBe(OTHER);
  });

  it("replaces the key when confirmed", async () => {
    setDeviceKey(OTHER);
    at(<Recover hashKey={KEY} />);
    await userEvent.click(await screen.findByRole("button", { name: copy.replaceKey }));
    expect(getDeviceKey()).toBe(KEY);
    expect(await screen.findByText("MY LIST")).toBeInTheDocument();
  });
});
