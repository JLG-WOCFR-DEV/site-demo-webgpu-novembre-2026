import { test } from "node:test";
import assert from "node:assert/strict";
import { darkPaper, inks, papers } from "./paper.ts";
import { tokens } from "./tokens.generated.ts";
import { accents, contrast, THEMES } from "./themes.ts";

test("chaque encre atteint 7:1 sur chacun des cinq fonds, en clair et en sombre", () => {
  for (const paper of Object.values(papers)) {
    for (const ink of Object.values(inks)) {
      assert.ok(contrast(ink.light, paper.color) >= 7, `${ink.label} sur ${paper.label}`);
      assert.ok(contrast(ink.dark, darkPaper) >= 7, `${ink.label} sur ${paper.label} sombre`);
    }
  }
});

test("les accents des douze thèmes s’ajustent au papier choisi", () => {
  for (const paper of Object.values(papers)) {
    for (const theme of THEMES) {
      const {light, dark} = accents(theme, paper.color);
      assert.ok(contrast(light, paper.color) >= 4.5, `${theme.name} sur ${paper.label}`);
      assert.ok(contrast(dark, darkPaper) >= 4.5, `${theme.name} sur papier sombre`);
    }
  }
});

test("les jetons sémantiques restent lisibles sur les papiers du carnet", () => {
  for (const [fg, bg] of [
    ["ink-soft-light", "paper-light"], ["pencil-light", "paper-light"], ["accent-light", "paper-light"],
    ["ink-soft-dark", "paper-dark"], ["pencil-dark", "paper-dark"], ["accent-dark", "paper-dark"],
    ["kraft-ink-soft", "paper-kraft"], ["kraft-pencil", "paper-kraft"], ["kraft-accent", "paper-kraft"],
    ["error-light", "paper-light"], ["error-dark", "paper-dark"],
  ] as const) assert.ok(contrast(tokens[fg], tokens[bg]) >= 4.5, fg);
  for (const [fg, bg] of [
    ["ink-soft-light", "paper-light"], ["ink-soft-dark", "paper-dark"], ["kraft-ink-soft", "paper-kraft"],
  ] as const) assert.ok(contrast(tokens[fg], tokens[bg]) >= 3, `Contour ${fg}`);
});
