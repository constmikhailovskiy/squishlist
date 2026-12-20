export type Env = {
  DB: D1Database;
  IMAGES: R2Bucket;
  AI: Ai;
  INVITE_CODE: string;
  /** Workers rate limit: 60 записів за хвилину з однієї IP. Немає прив'язки — немає ліміту (тести, локально). */
  RATE_LIMITER?: RateLimit;
  ASSETS?: Fetcher;
};

/** Залежності, які тести підміняють: годинник і мережа. */
export type Deps = { now: () => Date; fetch: typeof fetch };
