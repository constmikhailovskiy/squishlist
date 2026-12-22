import { useState, type ReactNode } from "react";
import type { Item, Picture, Status } from "../../shared/types";
import { copy } from "../copy";
import { imageIsCutout } from "../lib/cutout";
import { formatUah } from "../lib/price";

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return copy.shop;
  }
};

/** Перше https-посилання позиції — туди веде клік по плитці й назва. */
export const mainLink = (links: string[]): string | undefined => links.find((l) => l.startsWith("https://"));

/** Фото на білому тлі «втрачає» тло і лежить просто на сторінці; решта картинок — заокруглені картки. */
export function PictureOf({ image, title }: { image: Picture | null; title: string }) {
  const [cutout, setCutout] = useState(false);
  if (!image) return <div className="blank title">{title}</div>;
  return (
    <img
      src={image.url}
      alt={title}
      loading="lazy"
      decoding="async"
      className={cutout ? "cutout" : undefined}
      onLoad={(e) => setCutout(image.kind === "preview" && imageIsCutout(e.currentTarget))}
    />
  );
}

/**
 * Підпис під картинкою: назва, нотатка, ціна, посилання.
 * status є лише у відвідувача, тоді під підписом стоїть children: бронювання чи його стан.
 * Власник status не отримує; натомість бачить теги, бо він їх і пише.
 */
export function Caption({ item, status, children }: { item: Item; status?: Status; children?: ReactNode }) {
  const href = mainLink(item.links);
  const links = item.links.filter((l) => l.startsWith("https://"));
  const price = item.priceUah ?? null;
  return (
    <div className="caption" {...(status ? { "data-status": status } : {})}>
      <h2 className="title">
        {href ? (
          <a className="title-link" href={href} target="_blank" rel="noopener noreferrer nofollow">
            {item.title}
          </a>
        ) : (
          item.title
        )}
      </h2>
      {item.note && <p className="note">{item.note}</p>}
      {(price !== null || links.length > 0) && (
        <div className="facts">
          {price !== null && <span className="price">{formatUah(price)}</span>}
          {links.map((l) => (
            <a key={l} href={l} target="_blank" rel="noopener noreferrer nofollow">
              {host(l)} ↗
            </a>
          ))}
        </div>
      )}
      {status === undefined && item.tags.length > 0 && <p className="tags">{item.tags.join(", ")}</p>}
      {children}
    </div>
  );
}
