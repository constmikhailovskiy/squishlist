import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Item, ListView } from "../../shared/types";
import { api, ApiError } from "../lib/api";
import { getDeviceKey } from "../lib/device";
import { copy } from "../copy";
import { AddBar } from "./AddBar";
import { Grid } from "./Grid";
import { OwnerItem } from "./OwnerItem";
import { CopyField } from "./CopyField";
import { Ring } from "./Ring";

const byPosition = (a: Item, b: Item) => a.position - b.position;

/** Нова позиція між майбутніми сусідами: пишемо лише один рядок. */
export function movedPosition(items: Item[], id: string, dir: -1 | 1): number | null {
  const sorted = [...items].sort(byPosition);
  const i = sorted.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return null;
  const near = sorted[j]!.position;
  const beyond = sorted[j + dir]?.position;
  return beyond === undefined ? near + dir : (near + beyond) / 2;
}

export function OwnerPage() {
  const [list, setList] = useState<ListView | null>(null);
  const [title, setTitle] = useState("");
  const [state, setState] = useState<"loading" | "none" | "error" | "ok">("loading");

  useEffect(() => {
    if (!getDeviceKey()) return setState("none");
    api.myList().then(
      (l) => { setList({ ...l, items: [...l.items].sort(byPosition) }); setTitle(l.title); setState("ok"); },
      (e) => setState(e instanceof ApiError && (e.status === 404 || e.status === 401) ? "none" : "error"),
    );
  }, []);

  if (state === "loading") return <main className="page"><p className="help">{copy.loading}</p></main>;
  if (state === "none")
    return (
      <main className="page">
        <Link className="button primary" to="/">{copy.startMine}</Link>
      </main>
    );
  if (state === "error" || !list) return <main className="page"><p className="error">{copy.error}</p></main>;

  const setItems = (f: (items: Item[]) => Item[]) => setList((l) => (l ? { ...l, items: f(l.items).sort(byPosition) } : l));
  const replace = (it: Item) => setItems((xs) => xs.map((x) => (x.id === it.id ? it : x)));
  const move = async (id: string, dir: -1 | 1) => {
    const position = movedPosition(list.items, id, dir);
    if (position === null) return;
    replace(await api.patchItem(id, { position }));
  };

  return (
    <main className="page">
      <header className="head">
        <Ring />
        <h1 className="title">
          <label className="visually-hidden" htmlFor="list-title">{copy.myListTitlePlaceholder}</label>
          {/* Поле росте разом із назвою: невидимий двійник (::after) тримає висоту. */}
          <span className="grow" data-value={title || copy.untitled}>
            <textarea
              id="list-title"
              className="title"
              rows={1}
              value={title}
              placeholder={copy.untitled}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value.replace(/\s*\n\s*/g, " "))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              onBlur={() => {
                const t = title.trim();
                if (t !== list.title) api.patchList(t).then((r) => setList((l) => (l ? { ...l, title: r.title } : l)), () => undefined);
              }}
            />
          </span>
        </h1>
      </header>
      <AddBar onAdded={(it) => setItems((xs) => [...xs, it])} />
      {list.items.length === 0 ? (
        <p className="help empty">{copy.empty}</p>
      ) : (
        <Grid>
          {list.items.map((it) => (
            <OwnerItem key={it.id} item={it} onChange={replace} onRemove={(rid) => setItems((xs) => xs.filter((x) => x.id !== rid))} onMove={move} />
          ))}
        </Grid>
      )}
      <footer className="panels">
        <CopyField id="share-link" label={copy.shareHeading} help={copy.shareHelp} value={`${location.origin}/l/${list.shareId}`} />
        <CopyField id="keep-link" label={copy.keepHeading} help={copy.keepHelp} value={`${location.origin}/#k=${getDeviceKey() ?? ""}`} />
      </footer>
    </main>
  );
}
