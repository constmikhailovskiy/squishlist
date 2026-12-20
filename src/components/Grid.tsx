import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { columns, GAP_PX, rowSpan } from "../lib/masonry";

type Masonry = { cols: number; colWidth: number };
const MasonryCtx = createContext<Masonry>({ cols: 2, colWidth: 160 });

/** Сітка з рядками по 8px: кожна плитка сама рахує, скільки рядків їй треба, і порядок лишається зліва направо. */
export function Grid({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [m, setM] = useState<Masonry>({ cols: 2, colWidth: 160 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth || window.innerWidth;
      const cols = columns(width);
      setM({ cols, colWidth: (width - (cols - 1) * GAP_PX) / cols });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <MasonryCtx.Provider value={m}>
      <div ref={ref} className="grid" style={{ gridTemplateColumns: `repeat(${m.cols}, minmax(0, 1fr))` }}>
        {children}
      </div>
    </MasonryCtx.Provider>
  );
}

/** Плитка: картинка зверху, під нею на нитці — бірка. */
export function Tile({
  aspect,
  wide,
  dim,
  picture,
  corner,
  children,
  label,
  href,
}: {
  aspect: number;
  wide: boolean;
  dim?: boolean;
  picture: ReactNode;
  corner?: ReactNode;
  children: ReactNode;
  label: string;
  /** Куди веде клік по плитці (перше посилання). Немає — плитка не клікабельна. */
  href?: string | undefined;
}) {
  const { cols, colWidth } = useContext(MasonryCtx);
  const span2 = wide && cols >= 3;
  const width = span2 ? colWidth * 2 + GAP_PX : colWidth;
  const tagRef = useRef<HTMLDivElement>(null);
  const [tagH, setTagH] = useState(160);
  useLayoutEffect(() => {
    const el = tagRef.current;
    if (!el) return;
    const measure = () => setTagH(el.offsetHeight || 160);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Клік будь-де по плитці відкриває магазин; кнопки, посилання, меню й поля роблять своє.
  const onClick = (e: MouseEvent<HTMLElement>) => {
    if (!href) return;
    if ((e.target as Element).closest("a, button, input, textarea, select, label, form, .menu")) return;
    window.open(href, "_blank", "noopener,noreferrer");
  };
  const style: CSSProperties = { gridRowEnd: `span ${rowSpan(width, aspect, tagH)}`, ...(span2 ? { gridColumn: "span 2" } : {}) };
  return (
    <article className={["tile", dim && "dim", href && "clickable"].filter(Boolean).join(" ")} style={style} aria-label={label} onClick={onClick}>
      <div className="picture" style={{ aspectRatio: String(aspect) }}>
        {picture}
        {corner}
      </div>
      <div className="hang" ref={tagRef}>
        {children}
      </div>
    </article>
  );
}
