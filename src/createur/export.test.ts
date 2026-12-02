import assert from "node:assert/strict";
import test from "node:test";
import { pageFromTemplate } from "./export.ts";
import { normalize } from "./model.ts";

test("le site autonome conserve les caractères littéraux des métadonnées", () => {
  const site = normalize({
    page: {
      title: "Budget $& < 5 €",
      description: "Repères : $$, $& et $'",
      lang: "$&",
    },
  });
  const gabarit = `<!doctype html>
<html lang="fr">
<head>
  <title>Site</title>
  <meta name="description" content="" />
</head>
<body><main data-ps-main></main></body>
</html>`;
  const html = pageFromTemplate(gabarit, site, site.pages[0]!);
  assert.ok(html.includes('lang="$&amp;"'));
  assert.ok(html.includes("<title>Budget $&amp; &lt; 5 €</title>"));
  assert.ok(html.includes(`<meta name="description" content="Repères : $$, $&amp; et $'" />`));
});
