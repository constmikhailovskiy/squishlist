import { z } from "zod";

export const LIMITS = {
  listTitle: 80,
  title: 120,
  note: 280,
  hint: 120,
  links: 3,
  tags: 6,
  tag: 24,
  body: 16 * 1024,
  image: 5 * 1024 * 1024,
} as const;

const httpsUrl = z.url({ protocol: /^https$/ }).max(2000);

export const CreateList = z.object({ invite: z.string().min(1).max(200) });
export const PatchList = z.object({ title: z.string().trim().max(LIMITS.listTitle) });

/** Ціла кількість гривень, 1…10 000 000; null у редагуванні — прибрати ціну. */
const priceUah = z.number().int().min(1).max(10_000_000);

const tags = z.array(z.string().max(LIMITS.tag)).max(LIMITS.tags * 2);

export const CreateItem = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  note: z.string().trim().max(LIMITS.note).default(""),
  // Посилання необов'язкові: річ можна додати й без магазину.
  links: z.array(httpsUrl).max(LIMITS.links).default([]),
  tags: tags.default([]),
  wantMost: z.boolean().default(false),
  imageHint: z.string().trim().max(LIMITS.hint).default(""),
  priceUah: priceUah.optional(),
  imageUrl: z.string().max(2000).optional(),
  imageW: z.number().int().positive().max(20000).optional(),
  imageH: z.number().int().positive().max(20000).optional(),
});

export const PatchItem = z.object({
  title: z.string().trim().min(1).max(LIMITS.title).optional(),
  note: z.string().trim().max(LIMITS.note).optional(),
  links: z.array(httpsUrl).max(LIMITS.links).optional(),
  tags: tags.optional(),
  wantMost: z.boolean().optional(),
  imageHint: z.string().trim().max(LIMITS.hint).optional(),
  priceUah: priceUah.nullable().optional(),
  position: z.number().finite().optional(),
  useImage: z.enum(["preview", "generated"]).optional(),
});

export const PreviewReq = z.object({ url: httpsUrl });
