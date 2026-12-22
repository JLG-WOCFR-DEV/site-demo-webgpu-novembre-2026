import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { adressesHtml } from "../vitrine/ressources.ts";
import { allegerImages, type ManifesteImages } from "./images-site.ts";
import { PHOTOS } from "./model.ts";

const manifeste = JSON.parse(fs.readFileSync("public/img/manifest.json", "utf8")) as ManifesteImages;

test("une photo de la bibliothèque propose ses variantes et garde son original", () => {
  const h = allegerImages('<figure class="ps-fig ps-proj-fig" style="--ratio: 3/2"><img data-gl-img src="./plates/pont.jpg" width="1728" height="1150" alt="A > B" /></figure>', manifeste);
  assert.match(h, /^<figure[^>]*><picture><source type="image\/avif" srcset="\.\/img\/pont-480\.avif 480w, [^"]*1440w" sizes="\(max-width: 760px\) 100vw, 50vw"><img /);
  assert.match(h, /data-gl-tex="\.\/img\/pont-1440\.avif"/);
  assert.match(h, /src="\.\/plates\/pont\.jpg" width="1728" height="1150" alt="A > B" \/><\/picture><\/figure>$/);
  assert.equal(allegerImages(h, manifeste), h, "appliqué deux fois, rien ne change");
});

test("chaque variante proposée existe, pour toutes les photos de la bibliothèque", () => {
  for (const p of PHOTOS) {
    for (const moteur of [" data-gl-img", ""]) {
      const adresses = adressesHtml(allegerImages(`<img${moteur} src="${p.src}" alt="">`, manifeste));
      assert.ok(adresses.length >= 4, p.src);
      for (const a of adresses) assert.ok(fs.existsSync(`public/${a.slice(2)}`), a);
    }
  }
});

test("ce qui n'est pas une photo connue ne bouge pas", () => {
  for (const h of ['<img src="./moi.jpg" alt="">', '<img src="https://x.test/plates/pont.jpg" alt="">', '<script>x = \'<img src="./plates/pont.jpg">\'</script>', '<!-- <img src="./plates/pont.jpg"> -->']) assert.equal(allegerImages(h, manifeste), h);
});
