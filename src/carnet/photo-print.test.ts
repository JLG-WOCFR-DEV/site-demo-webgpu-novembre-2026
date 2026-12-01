import { test } from "node:test";
import assert from "node:assert/strict";
import { photoPrintCaption, photoPrintSize } from "./photo-print.ts";

test("le tirage garde la date civile et distingue les dates du fichier", () => {
  assert.deepEqual(photoPrintCaption({ takenDay: "2024-02-29", approx: false }), {
    text: "29.02.2024", label: "Prise de vue le 29.02.2024",
  });
  assert.equal(photoPrintCaption({ takenDay: "2024-02-29", approx: true }).text, "≈ 29.02.2024");
  assert.equal(photoPrintCaption({ approx: true }).text, "Date inconnue");
});

test("la marge de date reste présente avec une photo panoramique ou très étroite", () => {
  const horizontal = photoPrintSize(20);
  assert.equal(horizontal.imgWidth, 150);
  assert.equal(horizontal.imgWidth / horizontal.imgHeight, 20);
  const vertical = photoPrintSize(.05);
  assert.equal(vertical.imgHeight, 150);
  assert.ok(vertical.width >= 80);
  for (const print of [horizontal, vertical]) {
    assert.ok(print.captionY > print.imageY + print.imgHeight && print.captionY < print.height);
    assert.ok(print.imageX > 0);
  }
});
