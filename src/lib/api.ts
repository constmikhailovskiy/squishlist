import type { Item, ListView, ShareView } from "../../shared/types";
import { getDeviceKey } from "./device";

export class ApiError extends Error {
  constructor(public status: number) {
    super(`api ${status}`);
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const key = getDeviceKey();
  if (key) headers.authorization = `Bearer ${key}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(path, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  if (!res.ok) throw new ApiError(res.status);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export type NewItem = {
  title: string;
  note?: string;
  links: string[];
  tags?: string[];
  wantMost?: boolean;
  imageHint?: string;
  priceUah?: number;
  imageUrl?: string;
  imageW?: number;
  imageH?: number;
};
export type ItemPatch = Partial<Omit<NewItem, "imageUrl" | "imageW" | "imageH" | "priceUah">> & {
  priceUah?: number | null;
  position?: number;
  useImage?: "preview" | "generated";
};
export type Preview = { title?: string; imageUrl?: string; priceUah?: number; links: string[] };

/** Методи — властивості об'єкта, щоб тести могли підмінити будь-який через vi.spyOn. */
export const api = {
  createList: (invite: string) => req<{ shareId: string; title: string }>("POST", "/api/list", { invite }),
  myList: () => req<ListView>("GET", "/api/list"),
  patchList: (title: string) => req<{ title: string }>("PATCH", "/api/list", { title }),
  preview: (url: string) => req<Preview>("POST", "/api/items/preview", { url }),
  createItem: (item: NewItem) => req<Item>("POST", "/api/items", item),
  patchItem: (id: string, patch: ItemPatch) => req<Item>("PATCH", `/api/items/${encodeURIComponent(id)}`, patch),
  deleteItem: (id: string) => req<void>("DELETE", `/api/items/${encodeURIComponent(id)}`),
  generate: (id: string) => req<Item>("POST", `/api/items/${encodeURIComponent(id)}/generate`, {}),
  share: (shareId: string) => req<ShareView>("GET", `/api/l/${encodeURIComponent(shareId)}`),
  reserve: (shareId: string, id: string) =>
    req<{ status: "mine" }>("POST", `/api/l/${encodeURIComponent(shareId)}/items/${encodeURIComponent(id)}/reserve`, {}),
  unreserve: (shareId: string, id: string) =>
    req<void>("DELETE", `/api/l/${encodeURIComponent(shareId)}/items/${encodeURIComponent(id)}/reserve`),
};
