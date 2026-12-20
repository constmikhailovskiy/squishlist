import { useEffect, useMemo, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import type { Status, VisitorItem } from "../../shared/types";
import { api, ApiError } from "../lib/api";
import { ensureDeviceKey } from "../lib/device";
import { allTags, orderByTags } from "../lib/order";
import { tileAspect } from "../lib/masonry";
import { copy } from "../copy";
import { Grid, Tile } from "./Grid";
import { HangTag, PictureOf } from "./HangTag";

/** Теги з адреси. Зламаний запис (#tags=%E0) — просто без тегів, а не порожня сторінка. */
const readTags = () => {
  const m = /^#tags=(.*)$/.exec(location.hash);
  if (!m?.[1]) return [];
  try {
    return decodeURIComponent(m[1]).split(",").map((t) => t.trim().toLocaleLowerCase("uk")).filter(Boolean);
  } catch {
    return [];
  }
};
const writeTags = (tags: string[]) => {
  try {
    history.replaceState(null, "", location.pathname + location.search + (tags.length ? `#tags=${tags.map(encodeURIComponent).join(",")}` : ""));
  } catch {
    /* без адреси вибір просто не запам'ятається */
  }
};

type Loaded = { title: string; items: VisitorItem[] };

export function SharePage() {
  const { shareId = "" } = useParams();
  const [data, setData] = useState<Loaded | null>(null);
  const [state, setState] = useState<"loading" | "owner" | "missing" | "error" | "ok">("loading");
  const [selected, setSelected] = useState<string[]>(readTags);

  useEffect(() => {
    api.share(shareId).then(
      (v) => {
        if (v.isOwner) return setState("owner");
        setData({ title: v.title, items: v.items as VisitorItem[] });
        setState("ok");
      },
      (e) => setState(e instanceof ApiError && e.status === 404 ? "missing" : "error"),
    );
  }, [shareId]);

  const tags = useMemo(() => (data ? allTags(data.items) : []), [data]);
  // Лише теги, які в списку ще є: інакше застаріле посилання приглушило б усе без кнопки, щоб це зняти.
  const active = useMemo(() => selected.filter((t) => tags.includes(t)), [selected, tags]);
  const ordered = useMemo(() => (data ? orderByTags(data.items, active) : []), [data, active]);

  if (state === "owner") return <Navigate to="/me" replace />;
  if (state === "loading") return <main className="page"><p className="help">{copy.loading}</p></main>;
  if (state === "missing") return <main className="page"><p className="lead">{copy.notFound}</p></main>;
  if (state === "error" || !data) return <main className="page"><p className="error">{copy.error}</p></main>;

  const toggle = (t: string) => {
    const next = active.includes(t) ? active.filter((x) => x !== t) : [...active, t];
    setSelected(next);
    writeTags(next);
  };
  const setStatus = (id: string, status: Status) =>
    setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === id ? { ...x, status } : x)) } : d));

  return (
    <main className="page">
      <header className="head">
        <span className="wordmark">{copy.appName}</span>
        <h1 className="title">{data.title || copy.untitled}</h1>
      </header>
      {tags.length > 0 && (
        <nav className="tagrow" aria-label={copy.tagsAll}>
          {tags.map((t) => (
            <button key={t} className="pill" aria-pressed={active.includes(t)} onClick={() => toggle(t)}>
              #{t}
            </button>
          ))}
        </nav>
      )}
      {data.items.length === 0 ? (
        <p className="help empty">{copy.shareEmpty}</p>
      ) : (
        <Grid>
          {ordered.map(({ item, matches }) => (
            <VisitorTile key={item.id} shareId={shareId} item={item} dim={active.length > 0 && matches === 0} onStatus={setStatus} />
          ))}
        </Grid>
      )}
    </main>
  );
}

function VisitorTile({ shareId, item, dim, onStatus }: { shareId: string; item: VisitorItem; dim: boolean; onStatus: (id: string, s: Status) => void }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function act(kind: "reserve" | "undo") {
    setMsg("");
    if (!ensureDeviceKey()) return setMsg(copy.noStorage);
    setBusy(true);
    try {
      if (kind === "reserve") {
        await api.reserve(shareId, item.id);
        onStatus(item.id, "mine");
      } else {
        await api.unreserve(shareId, item.id);
        onStatus(item.id, "available");
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        onStatus(item.id, "reserved");
        setMsg(copy.alreadyTaken);
      } else setMsg(copy.error);
    } finally {
      setBusy(false);
    }
  }

  const front =
    item.status === "available" ? (
      <button className="reserve" disabled={busy} onClick={() => act("reserve")}>{copy.reserve}</button>
    ) : null;
  const back =
    item.status === "mine" ? (
      <>
        <p className="stamp">{copy.reservedByYou}</p>
        <button className="link-button" disabled={busy} onClick={() => act("undo")}>{copy.undo}</button>
      </>
    ) : (
      <p className="stamp">{copy.reserved}</p>
    );

  return (
    <Tile aspect={tileAspect(item)} wide={item.wantMost} dim={dim} picture={<PictureOf image={item.image} title={item.title} />} label={item.title}>
      <HangTag item={item} status={item.status} front={front} back={back} />
      {msg && <p className="error" role="status">{msg}</p>}
    </Tile>
  );
}
