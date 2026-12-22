import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { columnGap, columns, GAP_PX, ROW_PX, rowSpan, TILE_GAP_PX } from "../lib/masonry";

type Masonry = { cols: number; colWidth: number; gap: number };
const MasonryCtx = createContext<Masonry>({ cols: 2, colWidth: 160, gap: GAP_PX });

/** Сітка з рядками по 8px: кожна плитка сама рахує, скільки рядків їй треба, і порядок лишається зліва направо. */
export function Grid({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [m, setM] = useState<Masonry>({ cols: 2, colWidth: 160, gap: GAP_PX });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth || window.innerWidth;
      const cols = columns(width);
      const gap = columnGap(width);
      setM({ cols, colWidth: (width - (cols - 1) * gap) / cols, gap });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <MasonryCtx.Provider value={m}>
      <div ref={ref} className="grid" style={{ gridTemplateColumns: `repeat(${m.cols}, minmax(0, 1fr))`, columnGap: m.gap }}>
        {children}
      </div>
    </MasonryCtx.Provider>
  );
}

/** Плитка: картинка зверху, під нею — підпис. */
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
  const { cols, colWidth, gap } = useContext(MasonryCtx);
  const span2 = wide && cols >= 3;
  const width = span2 ? colWidth * 2 + gap : colWidth;
  const captionRef = useRef<HTMLDivElement>(null);
  const [captionH, setCaptionH] = useState(160);
  useLayoutEffect(() => {
    const el = captionRef.current;
    if (!el) return;
    const measure = () => setCaptionH(el.offsetHeight || 160);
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
  const style: CSSProperties = { gridRowEnd: `span ${rowSpan(width, aspect, captionH, ROW_PX, TILE_GAP_PX)}`, ...(span2 ? { gridColumn: "span 2" } : {}) };
  return (
    <article className={["tile", dim && "dim", href && "clickable"].filter(Boolean).join(" ")} style={style} aria-label={label} onClick={onClick}>
      <div className="picture" style={{ aspectRatio: String(aspect) }}>
        {picture}
        {corner}
      </div>
      <div className="under" ref={captionRef}>
        {children}
      </div>
    </article>
  );
}
