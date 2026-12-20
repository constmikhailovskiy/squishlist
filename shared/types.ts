export type Picture = { url: string; kind: "preview" | "generated"; w: number; h: number };

/** Позиція так, як її бачить власник. Жодного поля про бронювання — і не буде. */
export type Item = {
  id: string;
  title: string;
  note: string;
  links: string[];
  tags: string[];
  wantMost: boolean;
  imageHint: string;
  image: Picture | null;
  hasPreview: boolean;
  /** Ціна в цілих гривнях, або null. */
  priceUah: number | null;
  position: number;
};

export type Status = "available" | "reserved" | "mine";
export type VisitorItem = Item & { status: Status };

export type ListView = { shareId: string; title: string; items: Item[] };
export type ShareView = { title: string; isOwner: boolean; items: Item[] | VisitorItem[] };
