import { useState, type FormEvent } from "react";
import type { Item } from "../../shared/types";
import { api, ApiError, type ItemPatch } from "../lib/api";
import { tileAspect } from "../lib/masonry";
import { copy } from "../copy";
import { Tile } from "./Grid";
import { HangTag, mainLink, PictureOf } from "./HangTag";
import { splitTags } from "./AddBar";
import { priceFromInput } from "../lib/price";

type Props = {
  item: Item;
  onChange: (item: Item) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
};

export function OwnerItem({ item, onChange, onRemove, onMove }: Props) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  /** true — якщо вдалося; помилка лишається повідомленням на плитці. */
  async function run(fn: () => Promise<Item | void>): Promise<boolean> {
    setBusy(true);
    setMsg("");
    try {
      const out = await fn();
      if (out) onChange(out);
      setMenu(false);
      return true;
    } catch (e) {
      setMsg(e instanceof ApiError && e.status === 429 ? copy.limit : e instanceof ApiError && e.status === 502 ? copy.genFailed : copy.error);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const patch = (p: ItemPatch) => run(() => api.patchItem(item.id, p));

  const corner = (
    <div className="corner">
      <button className="dots" aria-label={copy.more} aria-expanded={menu} onClick={() => { setMenu(!menu); setConfirm(false); }}>
        ···
      </button>
      {menu && (
        <div className="menu" role="group" aria-label={copy.more}>
          <button onClick={() => { setEditing(true); setMenu(false); }}>{copy.edit}</button>
          <button disabled={busy} onClick={() => run(() => api.generate(item.id))}>
            {item.image?.kind === "generated" ? copy.regenerate : copy.generate}
          </button>
          {item.image?.kind === "generated" && item.hasPreview && <button onClick={() => patch({ useImage: "preview" })}>{copy.useOriginal}</button>}
          <button onClick={() => patch({ wantMost: !item.wantMost })}>{item.wantMost ? copy.notWantMost : copy.wantMost}</button>
          <button onClick={() => { onMove(item.id, -1); setMenu(false); }}>{copy.earlier}</button>
          <button onClick={() => { onMove(item.id, 1); setMenu(false); }}>{copy.later}</button>
          {confirm ? (
            <button className="danger" onClick={() => run(async () => { await api.deleteItem(item.id); onRemove(item.id); })}>
              {copy.removeConfirm}
            </button>
          ) : (
            <button onClick={() => setConfirm(true)}>{copy.remove}</button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Tile aspect={tileAspect(item)} wide={item.wantMost} picture={<PictureOf image={item.image} title={item.title} />} corner={corner} label={item.title} href={editing ? undefined : mainLink(item.links)}>
      {editing ? (
        <EditForm item={item} busy={busy} onCancel={() => setEditing(false)} onSave={async (p) => { if (await patch(p)) setEditing(false); }} />
      ) : (
        <HangTag item={item} />
      )}
      {msg && <p className="error" role="status">{msg}</p>}
    </Tile>
  );
}

function EditForm({ item, busy, onSave, onCancel }: { item: Item; busy: boolean; onSave: (p: ItemPatch) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [note, setNote] = useState(item.note);
  const [tags, setTags] = useState(item.tags.join(", "));
  const [hint, setHint] = useState(item.imageHint);
  const [price, setPrice] = useState(item.priceUah ? String(item.priceUah) : "");
  const id = (f: string) => `edit-${f}-${item.id}`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ title: title.trim(), note: note.trim(), tags: splitTags(tags), imageHint: hint.trim(), priceUah: priceFromInput(price) });
  };
  return (
    <form className="tag editing" onSubmit={submit}>
      <label htmlFor={id("title")}>{copy.addTitle}</label>
      <input id={id("title")} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} required />
      <label htmlFor={id("note")}>{copy.addNote}</label>
      <textarea id={id("note")} value={note} maxLength={280} rows={2} onChange={(e) => setNote(e.target.value)} />
      <label htmlFor={id("tags")}>{copy.addTags}</label>
      <input id={id("tags")} value={tags} onChange={(e) => setTags(e.target.value)} />
      <label htmlFor={id("price")}>{copy.price}</label>
      <input id={id("price")} inputMode="numeric" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} />
      <label htmlFor={id("hint")}>{copy.addHint}</label>
      <input id={id("hint")} lang="en" value={hint} maxLength={120} onChange={(e) => setHint(e.target.value)} />
      <div className="row">
        <button className="primary" type="submit" disabled={busy}>{copy.save}</button>
        <button type="button" onClick={onCancel}>{copy.cancel}</button>
      </div>
    </form>
  );
}
