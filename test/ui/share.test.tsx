// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SharePage } from "../../src/components/SharePage";
import { api, ApiError } from "../../src/lib/api";
import { setDeviceKey } from "../../src/lib/device";
import { copy } from "../../src/copy";
import type { VisitorItem } from "../../shared/types";
import { item, SHARE } from "./fixtures";

const v = (id: string, position: number, status: VisitorItem["status"], tags: string[] = []): VisitorItem => ({
  ...item(id, position, { tags, links: [`https://www.shop.example/${id}`, "javascript:alert(1)"] }),
  status,
});
const items = [v("a", 1, "available", ["books"]), v("b", 2, "reserved"), v("c", 3, "mine", ["desk", "books"]), v("d", 4, "available", ["desk"])];

function show(hash = "") {
  history.replaceState(null, "", `/l/${SHARE}${hash}`);
  return render(
    <MemoryRouter initialEntries={[`/l/${SHARE}`]}>
      <Routes>
        <Route path="/l/:shareId" element={<SharePage />} />
        <Route path="/me" element={<p>MY LIST</p>} />
      </Routes>
    </MemoryRouter>,
  );
}
const titles = () => screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"));
const tile = async (title: string) => (await screen.findByRole("article", { name: title })) as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  setDeviceKey("V".repeat(43));
  vi.spyOn(api, "share").mockResolvedValue({ title: "Список Олени", isOwner: false, items });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("visitor page", () => {
  it("sends the owner to their own list", async () => {
    vi.spyOn(api, "share").mockResolvedValue({ title: "", isOwner: true, items: [] });
    show();
    expect(await screen.findByText("MY LIST")).toBeInTheDocument();
  });

  it("shows each status under the item", async () => {
    show();
    const a = await tile("Річ a");
    expect(within(a).getByRole("button", { name: copy.reserve })).toBeEnabled();
    const b = await tile("Річ b");
    expect(b.querySelector("[data-status]")?.getAttribute("data-status")).toBe("reserved");
    expect(within(b).getByText(copy.reserved)).toBeInTheDocument();
    expect(within(b).queryByRole("button", { name: copy.reserve })).toBeNull();
    const c = await tile("Річ c");
    expect(within(c).getByText(copy.reservedByYou)).toBeInTheDocument();
    expect(within(c).getByRole("button", { name: copy.undo })).toBeInTheDocument();
    expect(within(c).queryByText(copy.reserved)).toBeNull();
    expect(within(a).queryByRole("button", { name: copy.undo })).toBeNull();
  });

  it("reserves, and undoes", async () => {
    const reserve = vi.spyOn(api, "reserve").mockResolvedValue({ status: "mine" });
    const unreserve = vi.spyOn(api, "unreserve").mockResolvedValue(undefined);
    show();
    const a = await tile("Річ a");
    await userEvent.click(within(a).getByRole("button", { name: copy.reserve }));
    expect(reserve).toHaveBeenCalledWith(SHARE, "a");
    expect(a.querySelector("[data-status]")?.getAttribute("data-status")).toBe("mine");
    await userEvent.click(within(a).getByRole("button", { name: copy.undo }));
    expect(unreserve).toHaveBeenCalledWith(SHARE, "a");
    expect(a.querySelector("[data-status]")?.getAttribute("data-status")).toBe("available");
  });

  it("says so when someone was faster", async () => {
    vi.spyOn(api, "reserve").mockRejectedValue(new ApiError(409));
    show();
    const a = await tile("Річ a");
    await userEvent.click(within(a).getByRole("button", { name: copy.reserve }));
    expect(await within(a).findByText(copy.alreadyTaken)).toBeInTheDocument();
    expect(a.querySelector("[data-status]")?.getAttribute("data-status")).toBe("reserved");
  });

  it("reorders by the selected tags, dims the rest and remembers them in the address", async () => {
    show();
    await tile("Річ a");
    expect(titles()).toEqual(["Річ a", "Річ b", "Річ c", "Річ d"]);
    await userEvent.click(screen.getByRole("button", { name: "desk" }));
    await userEvent.click(screen.getByRole("button", { name: "books" }));
    expect(titles()).toEqual(["Річ c", "Річ a", "Річ d", "Річ b"]);
    expect((await tile("Річ b")).classList.contains("dim")).toBe(true);
    expect(screen.getByRole("button", { name: "desk" })).toHaveAttribute("aria-pressed", "true");
    expect(location.hash).toBe("#tags=desk,books");
  });

  it("starts with the tags from the address", async () => {
    show("#tags=desk");
    await tile("Річ a");
    expect(titles()).toEqual(["Річ c", "Річ d", "Річ a", "Річ b"]);
  });

  it("survives a malformed tag address", async () => {
    show("#tags=%E0");
    expect(await tile("Річ a")).toBeInTheDocument();
  });

  it("ignores tags in the address the list no longer has, and matches them in any case", async () => {
    show("#tags=garden,DESK");
    await tile("Річ a");
    expect(titles()).toEqual(["Річ c", "Річ d", "Річ a", "Річ b"]);
    expect((await tile("Річ a")).classList.contains("dim")).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "desk" }));
    expect((await tile("Річ a")).classList.contains("dim")).toBe(false);
  });

  it("shows the price in hryvnias to visitors", async () => {
    vi.spyOn(api, "share").mockResolvedValue({ title: "", isOwner: false, items: [{ ...v("a", 1, "available"), priceUah: 1299 }] });
    show();
    const a = await tile("Річ a");
    expect(within(a).getByText(/^1\s299 ₴$/)).toBeInTheDocument();
  });

  it("has no small header line above the title", async () => {
    const { container } = show();
    await tile("Річ a");
    expect(container.querySelector(".wordmark")).toBeNull();
  });

  it("opens the item's shop from a click on the item, but Reserve only reserves", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    vi.spyOn(api, "reserve").mockResolvedValue({ status: "mine" });
    show();
    const a = await tile("Річ a");
    await userEvent.click(within(a).getByRole("img"));
    expect(open).toHaveBeenCalledWith("https://www.shop.example/a", "_blank", "noopener,noreferrer");
    await userEvent.click(within(a).getByRole("button", { name: copy.reserve }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("doesn't make an item without links clickable", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    vi.spyOn(api, "share").mockResolvedValue({ title: "", isOwner: false, items: [{ ...v("a", 1, "available"), links: [] }] });
    show();
    const a = await tile("Річ a");
    await userEvent.click(within(a).getByRole("img"));
    expect(open).not.toHaveBeenCalled();
    expect(a.classList.contains("clickable")).toBe(false);
    expect(within(a).queryByRole("link")).toBeNull();
  });

  it("shows only https links, by host name", async () => {
    show();
    const a = await tile("Річ a");
    const links = within(a).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["https://www.shop.example/a", "https://www.shop.example/a"]);
    expect(links[1]).toHaveTextContent("shop.example ↗");
  });

  it("still shows the list when the browser refuses storage", async () => {
    localStorage.clear();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("SecurityError"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("SecurityError"); });
    show();
    const a = await tile("Річ a");
    await userEvent.click(within(a).getByRole("button", { name: copy.reserve }));
    expect(await within(a).findByText(copy.noStorage)).toBeInTheDocument();
  });

  it("says when the list doesn't exist", async () => {
    vi.spyOn(api, "share").mockRejectedValue(new ApiError(404));
    show();
    expect(await screen.findByText(copy.notFound)).toBeInTheDocument();
  });
});
