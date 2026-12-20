/** Сталий стиль: напівабстрактна концептуальна картинка, як обкладинка треку, але статична. */
export function buildPrompt(p: { hint: string; title: string; tags: string[] }): string {
  const subject = (p.hint.trim() || p.title.trim()).slice(0, 120);
  const context = p.tags.slice(0, 6).join(", ");
  return [
    "Half-abstract conceptual still image, like the artwork behind a music track.",
    `Subject, suggested rather than shown: ${subject}.`,
    ...(context ? [`Context: ${context}.`] : []),
    "Flat colour fields, soft directional light, fine film grain, muted graphite and bone tones with one colour taken from the subject.",
    "No text, no letters, no logos, no product photography.",
  ].join(" ");
}
