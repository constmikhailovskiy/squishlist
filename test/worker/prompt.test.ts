import { describe, expect, it } from "vitest";
import { buildPrompt } from "../../worker/prompt";

describe("buildPrompt", () => {
  it("uses the English hint over the Ukrainian title", () => {
    const p = buildPrompt({ hint: "  a brass desk lamp ", title: "Лампа", tags: ["дім"] });
    expect(p).toContain("Subject, suggested rather than shown: a brass desk lamp.");
    expect(p).not.toContain("Лампа");
    expect(p).toContain("Context: дім.");
  });

  it("falls back to the title when the hint is blank", () => {
    expect(buildPrompt({ hint: "   ", title: " Лампа ", tags: [] })).toContain("suggested rather than shown: Лампа.");
  });

  it("caps the subject at 120 characters and keeps the fixed style", () => {
    const p = buildPrompt({ hint: "x".repeat(500), title: "", tags: [] });
    expect(p).toContain(`shown: ${"x".repeat(120)}.`);
    expect(p).not.toContain("x".repeat(121));
    expect(p).toContain("No text, no letters, no logos, no product photography.");
    expect(p).not.toContain("Context:");
  });
});
