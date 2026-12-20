import type { Context } from "hono";
import type { z } from "zod";

/** Тіло запиту за схемою або null (невалідний JSON чи схема). */
export async function readJson<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S> | null> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return null;
  }
  const r = schema.safeParse(raw);
  return r.success ? r.data : null;
}
