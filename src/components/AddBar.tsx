import { useState, type FormEvent } from "react";
import type { Item } from "../../shared/types";
import { api, type Preview } from "../lib/api";
import { copy } from "../copy";
import { priceFromInput } from "../lib/price";

export const splitTags = (s: string) => s.split(",").map((t) => t.trim()).filter(Boolean);

/** Вставити посилання → сервер дістає назву й картинку → власник уточнює → додати. */
export function AddBar({ onAdded }: { onAdded: (item: Item) => void }) {
  const [url, setUrl] = useState("");
  const [found, setFound] = useState<Preview | null>(null);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const [hint, setHint] = useState("");
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  function reset() {
    setUrl(""); setFound(null); setTitle(""); setNote(""); setTags(""); setHint(""); setPrice(""); setImageUrl(""); setSize(null); setMsg("");
  }

  async function find(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setBusy(true);
    try {
      const p = await api.preview(url.trim());
      setFound(p);
      setTitle(p.title ?? "");
      setImageUrl(p.imageUrl ?? "");
      setPrice(p.priceUah ? String(p.priceUah) : "");
      setSize(null);
      if (!p.title) setMsg(copy.previewFailed);
    } catch {
      setFound({ links: [url.trim()] });
      setMsg(copy.previewFailed);
    } finally {
      setBusy(false);
    }
  }

  /** Річ без магазину: та сама форма, без посилань; картинка — своя адреса або згенерована. */
  function withoutLink() {
    reset();
    setFound({ links: [] });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!found) return;
    setBusy(true);
    try {
      const item = await api.createItem({
        title: title.trim(),
        note: note.trim(),
        links: found.links,
        tags: splitTags(tags),
        imageHint: hint.trim(),
        ...(priceFromInput(price) !== null ? { priceUah: priceFromInput(price)! } : {}),
        ...(imageUrl ? { imageUrl, ...(size ? { imageW: size.w, imageH: size.h } : {}) } : {}),
      });
      onAdded(item);
      reset();
    } catch {
      setMsg(copy.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="add">
      <form className="row" onSubmit={find}>
        <label className="visually-hidden" htmlFor="add-url">{copy.addPlaceholder}</label>
        <input id="add-url" type="url" inputMode="url" placeholder={copy.addPlaceholder} value={url} onChange={(e) => setUrl(e.target.value)} required />
        <button type="submit" disabled={busy}>{copy.addFind}</button>
        <button type="button" onClick={withoutLink}>{copy.addNoLink}</button>
      </form>
      {found && (
        <form className="draft" onSubmit={save}>
          <div className="draft-picture">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={title}
                referrerPolicy="no-referrer"
                onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                onError={() => { setImageUrl(""); setSize(null); }}
              />
            ) : (
              <p className="help">{found.links.length ? copy.addNoPicture : copy.addOwnPicture}</p>
            )}
          </div>
          <div className="fields">
            <label htmlFor="add-title">{copy.addTitle}</label>
            <input id="add-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} required />
            <label htmlFor="add-note">{copy.addNote}</label>
            <textarea id="add-note" value={note} maxLength={280} rows={2} onChange={(e) => setNote(e.target.value)} />
            <label htmlFor="add-tags">{copy.addTags}</label>
            <input id="add-tags" value={tags} onChange={(e) => setTags(e.target.value)} />
            <label htmlFor="add-price">{copy.price}</label>
            <input id="add-price" inputMode="numeric" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} />
            {!imageUrl && (
              <>
                <label htmlFor="add-hint">{copy.addHint}</label>
                <input id="add-hint" lang="en" value={hint} maxLength={120} onChange={(e) => setHint(e.target.value)} />
                <p className="help">{copy.addHintHelp}</p>
                <label htmlFor="add-img">{copy.addPictureLink}</label>
                <input id="add-img" type="url" onBlur={(e) => e.currentTarget.value.startsWith("https://") && setImageUrl(e.currentTarget.value)} />
              </>
            )}
            {msg && <p className="error" role="status">{msg}</p>}
            <div className="row">
              <button className="primary" type="submit" disabled={busy || !title.trim()}>{copy.addSave}</button>
              <button type="button" onClick={reset}>{copy.cancel}</button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
