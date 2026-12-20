// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { OwnerPage } from "../../src/components/OwnerPage";
import { api, ApiError } from "../../src/lib/api";
import { setDeviceKey } from "../../src/lib/device";
import { copy } from "../../src/copy";
import { item, KEY, SHARE } from "./fixtures";

const items = [item("a", 1, { title: "Лампа", note: "Тепле світло", tags: ["дім"] }), item("b", 2), item("c", 3)];

function show() {
  return render(
    <MemoryRouter>
      <OwnerPage />
    </MemoryRouter>,
  );
}
const tileOf = async (title: string) => (await screen.findByText(title)).closest("article") as HTMLElement;
const openMenu = async (title: string) => {
  const tile = await tileOf(title);
  await userEvent.click(within(tile).getByRole("button", { name: copy.more }));
  return tile;
};

beforeEach(() => {
  localStorage.clear();
  setDeviceKey(KEY);
  vi.spyOn(api, "myList").mockResolvedValue({ shareId: SHARE, title: "Мій список", items });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("owner page", () => {
  it("shows my items with no trace of reservations", async () => {
    const { container } = show();
    expect(await screen.findByText("Лампа")).toBeInTheDocument();
    expect(screen.getByText("Тепле світло")).toBeInTheDocument();
    expect(container.textContent?.toLowerCase()).not.toContain("заброньовано");
    expect(container.querySelector("[data-status]")).toBeNull();
    expect(screen.queryByRole("button", { name: copy.reserve })).toBeNull();
  });

  it("renames the list when the title field loses focus", async () => {
    const rename = vi.spyOn(api, "patchList").mockResolvedValue({ title: "Для дому" });
    show();
    const field = await screen.findByLabelText(copy.myListTitlePlaceholder);
    await userEvent.clear(field);
    await userEvent.type(field, "Для дому");
    fireEvent.blur(field);
    expect(rename).toHaveBeenCalledWith("Для дому");
  });

  it("has no small header line above the title", async () => {
    const { container } = show();
    await screen.findByText("Лампа");
    expect(container.querySelector(".wordmark")).toBeNull();
    expect(screen.queryByText(copy.appName)).toBeNull();
  });

  it("adds an item without a link, from my own picture address", async () => {
    const create = vi.spyOn(api, "createItem").mockResolvedValue(item("d", 4, { title: "Мій малюнок", links: [] }));
    show();
    await userEvent.click(await screen.findByRole("button", { name: copy.addNoLink }));
    await userEvent.type(screen.getByLabelText(copy.addTitle), "Мій малюнок");
    const pic = screen.getByLabelText(copy.addPictureLink);
    await userEvent.type(pic, "https://cdn.example/mine.jpg");
    fireEvent.blur(pic);
    const img = (await screen.findByAltText("Мій малюнок")) as HTMLImageElement;
    Object.defineProperty(img, "naturalWidth", { value: 600 });
    Object.defineProperty(img, "naturalHeight", { value: 900 });
    fireEvent.load(img);
    await userEvent.click(screen.getByRole("button", { name: copy.addSave }));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Мій малюнок", links: [], imageUrl: "https://cdn.example/mine.jpg", imageW: 600, imageH: 900 }),
    );
  });

  it("adds an item without a link or picture, leaving the picture to the generator", async () => {
    const create = vi.spyOn(api, "createItem").mockResolvedValue(item("d", 4, { title: "Мрія", links: [] }));
    show();
    await userEvent.click(await screen.findByRole("button", { name: copy.addNoLink }));
    await userEvent.type(screen.getByLabelText(copy.addTitle), "Мрія");
    await userEvent.type(screen.getByLabelText(copy.addHint), "a quiet lighthouse");
    await userEvent.click(screen.getByRole("button", { name: copy.addSave }));
    const sent = create.mock.calls[0]?.[0];
    expect(sent).toMatchObject({ title: "Мрія", links: [], imageHint: "a quiet lighthouse" });
    expect(sent).not.toHaveProperty("imageUrl");
  });

  it("opens the item's link from a click anywhere on the item, but not from the menu", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    show();
    const tile = await tileOf("Лампа");
    await userEvent.click(within(tile).getByRole("img"));
    expect(open).toHaveBeenCalledWith("https://shop.example/a", "_blank", "noopener,noreferrer");
    await userEvent.click(within(tile).getByText("Тепле світло"));
    expect(open).toHaveBeenCalledTimes(2);
    await userEvent.click(within(tile).getByRole("button", { name: copy.more }));
    expect(open).toHaveBeenCalledTimes(2);
    expect(within(tile).getByRole("link", { name: "Лампа" })).toHaveAttribute("href", "https://shop.example/a");
  });

  it("shows the share link and the private edit link", async () => {
    show();
    expect(await screen.findByDisplayValue(`${location.origin}/l/${SHARE}`)).toBeInTheDocument();
    expect(screen.getByDisplayValue(`${location.origin}/#k=${KEY}`)).toBeInTheDocument();
  });

  it("adds an item from a link, with the picture's real size", async () => {
    vi.spyOn(api, "preview").mockResolvedValue({ title: "Чайник", imageUrl: "https://cdn.example/k.jpg", priceUah: 1299, links: ["https://shop.example/k"] });
    const create = vi.spyOn(api, "createItem").mockResolvedValue(item("d", 4, { title: "Чайник" }));
    show();
    await userEvent.type(await screen.findByLabelText(copy.addPlaceholder), "https://shop.example/k");
    await userEvent.click(screen.getByRole("button", { name: copy.addFind }));
    const img = (await screen.findByAltText("Чайник")) as HTMLImageElement;
    Object.defineProperty(img, "naturalWidth", { value: 800 });
    Object.defineProperty(img, "naturalHeight", { value: 1000 });
    fireEvent.load(img);
    expect(screen.getByLabelText(copy.price)).toHaveValue("1299");
    await userEvent.type(screen.getByLabelText(copy.addTags), "Кухня, дім");
    await userEvent.click(screen.getByRole("button", { name: copy.addSave }));
    expect(create).toHaveBeenCalledWith({
      title: "Чайник",
      note: "",
      links: ["https://shop.example/k"],
      tags: ["Кухня", "дім"],
      imageHint: "",
      priceUah: 1299,
      imageUrl: "https://cdn.example/k.jpg",
      imageW: 800,
      imageH: 1000,
    });
    expect(await screen.findByText("Чайник")).toBeInTheDocument();
  });

  it("offers the English image hint when the page has no picture", async () => {
    vi.spyOn(api, "preview").mockResolvedValue({ title: "Плед", links: ["https://shop.example/p"] });
    show();
    await userEvent.type(await screen.findByLabelText(copy.addPlaceholder), "https://shop.example/p");
    await userEvent.click(screen.getByRole("button", { name: copy.addFind }));
    expect(await screen.findByText(copy.addNoPicture)).toBeInTheDocument();
    expect(screen.getByLabelText(copy.addHint)).toBeInTheDocument();
  });

  it("lets me type a price when the shop had none, and sends none when left empty", async () => {
    vi.spyOn(api, "preview").mockResolvedValue({ title: "Плед", links: ["https://shop.example/p"] });
    const create = vi.spyOn(api, "createItem").mockResolvedValue(item("d", 4, { title: "Плед" }));
    show();
    await userEvent.type(await screen.findByLabelText(copy.addPlaceholder), "https://shop.example/p");
    await userEvent.click(screen.getByRole("button", { name: copy.addFind }));
    const price = await screen.findByLabelText(copy.price);
    expect(price).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: copy.addSave }));
    expect(create.mock.calls[0]?.[0]).not.toHaveProperty("priceUah");
    await userEvent.type(await screen.findByLabelText(copy.addPlaceholder), "https://shop.example/p");
    await userEvent.click(screen.getByRole("button", { name: copy.addFind }));
    await userEvent.type(await screen.findByLabelText(copy.price), "2 450");
    await userEvent.click(screen.getByRole("button", { name: copy.addSave }));
    expect(create.mock.calls[1]?.[0]).toMatchObject({ priceUah: 2450 });
  });

  it("shows the price on the tag and clears it from the edit form", async () => {
    vi.spyOn(api, "myList").mockResolvedValue({ shareId: SHARE, title: "", items: [item("p", 1, { title: "Лампа", priceUah: 12500 })] });
    const patch = vi.spyOn(api, "patchItem").mockResolvedValue(item("p", 1, { title: "Лампа" }));
    show();
    const tile = await tileOf("Лампа");
    expect(within(tile).getByText(/^12\s500 ₴$/)).toBeInTheDocument();
    await userEvent.click(within(tile).getByRole("button", { name: copy.more }));
    await userEvent.click(within(tile).getByRole("button", { name: copy.edit }));
    const field = within(tile).getByLabelText(copy.price);
    expect(field).toHaveValue("12500");
    await userEvent.clear(field);
    await userEvent.click(within(tile).getByRole("button", { name: copy.save }));
    expect(patch).toHaveBeenCalledWith("p", expect.objectContaining({ priceUah: null }));
  });

  it("moves an item earlier by placing it between its new neighbours", async () => {
    const patch = vi.spyOn(api, "patchItem").mockResolvedValue(item("c", 1.5));
    show();
    const tile = await openMenu("Річ c");
    await userEvent.click(within(tile).getByRole("button", { name: copy.earlier }));
    expect(patch).toHaveBeenCalledWith("c", { position: 1.5 });
  });

  it("edits a title", async () => {
    const patch = vi.spyOn(api, "patchItem").mockResolvedValue(item("b", 2, { title: "Нова назва" }));
    show();
    const tile = await openMenu("Річ b");
    await userEvent.click(within(tile).getByRole("button", { name: copy.edit }));
    const field = within(tile).getByLabelText(copy.addTitle);
    await userEvent.clear(field);
    await userEvent.type(field, "Нова назва");
    await userEvent.click(within(tile).getByRole("button", { name: copy.save }));
    expect(patch).toHaveBeenCalledWith("b", expect.objectContaining({ title: "Нова назва" }));
    expect(await screen.findByText("Нова назва")).toBeInTheDocument();
  });

  it("keeps the edit form and my edits when saving fails", async () => {
    vi.spyOn(api, "patchItem").mockRejectedValue(new ApiError(500));
    show();
    const tile = await openMenu("Річ b");
    await userEvent.click(within(tile).getByRole("button", { name: copy.edit }));
    const field = within(tile).getByLabelText(copy.addTitle);
    await userEvent.clear(field);
    await userEvent.type(field, "Нова назва");
    await userEvent.click(within(tile).getByRole("button", { name: copy.save }));
    expect(await within(tile).findByText(copy.error)).toBeInTheDocument();
    expect(within(tile).getByLabelText(copy.addTitle)).toHaveValue("Нова назва");
  });

  it("loads the shop's picture without sending a referrer, so hotlink protection doesn't block it", async () => {
    vi.spyOn(api, "preview").mockResolvedValue({ title: "Чайник", imageUrl: "https://cdn.example/k.jpg", links: ["https://shop.example/k"] });
    show();
    await userEvent.type(await screen.findByLabelText(copy.addPlaceholder), "https://shop.example/k");
    await userEvent.click(screen.getByRole("button", { name: copy.addFind }));
    expect(await screen.findByAltText("Чайник")).toHaveAttribute("referrerpolicy", "no-referrer");
  });

  it("deletes after a confirmation", async () => {
    const del = vi.spyOn(api, "deleteItem").mockResolvedValue(undefined);
    show();
    const tile = await openMenu("Річ b");
    await userEvent.click(within(tile).getByRole("button", { name: copy.remove }));
    expect(del).not.toHaveBeenCalled();
    await userEvent.click(within(tile).getByRole("button", { name: copy.removeConfirm }));
    expect(del).toHaveBeenCalledWith("b");
    expect(screen.queryByText("Річ b")).toBeNull();
  });

  it("generates a picture and says when today's limit is reached", async () => {
    const gen = vi.spyOn(api, "generate").mockRejectedValue(new ApiError(429));
    show();
    const tile = await openMenu("Лампа");
    await userEvent.click(within(tile).getByRole("button", { name: copy.generate }));
    expect(gen).toHaveBeenCalledWith("a");
    expect(await screen.findByText(copy.limit)).toBeInTheDocument();
  });
});
