import type { ReactNode } from "react";
import type { Item, Picture, Status } from "../../shared/types";
import { copy } from "../copy";
import { formatUah } from "../lib/price";

/** Невеликий нахил бірки, стабільний для позиції: −2°…2°. */
export function tilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 9) - 4) / 2;
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return copy.shop;
  }
};

/** Перше https-посилання позиції — туди веде клік по плитці й назва. */
export const mainLink = (links: string[]): string | undefined => links.find((l) => l.startsWith("https://"));

export function PictureOf({ image, title }: { image: Picture | null; title: string }) {
  if (!image) return <div className="blank title">{title}</div>;
  return <img src={image.url} alt={title} loading="lazy" decoding="async" />;
}

/**
 * Паперова бірка на нитці. Лицьовий бік — назва, нотатка, теги, посилання.
 * Зворотний бік існує лише для відвідувача (status передано): бірка перевертається, коли річ заброньовано.
 * Власник status не отримує — у нього бірка ніколи не перевертається і зворотного боку не має.
 */
export function HangTag({ item, status, front, back }: { item: Item; status?: Status; front?: ReactNode; back?: ReactNode }) {
  const flipped = status !== undefined && status !== "available";
  return (
    <div className="thread" style={{ ["--tilt" as string]: `${tilt(item.id)}deg` }}>
      <div className={flipped ? "tag flipped" : "tag"} {...(status ? { "data-status": status } : {})}>
        <div className="face front" aria-hidden={flipped || undefined}>
          <h2 className="title">
            {mainLink(item.links) ? (
              <a className="title-link" href={mainLink(item.links)} target="_blank" rel="noopener noreferrer nofollow">
                {item.title}
              </a>
            ) : (
              item.title
            )}
          </h2>
          {item.note && <p className="note">{item.note}</p>}
          {item.priceUah !== null && item.priceUah !== undefined && <p className="price">{formatUah(item.priceUah)}</p>}
          {item.tags.length > 0 && <p className="tags">{item.tags.map((t) => `#${t}`).join(" ")}</p>}
          {item.links.length > 0 && <p className="links">
            {item.links
              .filter((l) => l.startsWith("https://"))
              .map((l) => (
                <a key={l} href={l} target="_blank" rel="noopener noreferrer nofollow">
                  {host(l)} ↗
                </a>
              ))}
          </p>}
          {front}
        </div>
        {status !== undefined && (
          <div className="face back" aria-hidden={!flipped || undefined}>
            {back}
          </div>
        )}
      </div>
    </div>
  );
}
