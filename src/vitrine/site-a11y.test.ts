import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parse } from "node-html-parser";
import { contrasteHex } from "../presse/oklch.ts";
import { cssJetons, lisibiliteJetons } from "./jetons.ts";
import { documentDe } from "./modele.ts";
import { PREREGLAGES } from "./prereglages.ts";
import { fixtureMaison, rendreSite } from "./site.ts";

function extraireVariable(css: string, nom: string): string | null {
  const m = new RegExp(`${nom}\\s*:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  return m ? m[1]! : null;
}

describe("vitrine/site-a11y — conformité accessibilité WCAG 2.2 AA sur le site multipage (Lot 12a)", () => {
  it("assure la lecture sans JS, les repères, l'ordre de focus, les noms accessibles et les images sur les 4 pages Maison", () => {
    const { document: doc, collections } = fixtureMaison();
    const site = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });

    for (const page of site.manifeste.pages) {
      const html = site.fichiers[page.fichier]!;
      const dom = parse(html);

      // Langue, titre, zéro <script> exécutable requis pour la lecture.
      assert.equal(dom.querySelector("html")?.getAttribute("lang"), "fr", `lang manquant sur ${page.fichier}`);
      assert.ok((dom.querySelector("title")?.text.trim() ?? "").length > 0, `title vide sur ${page.fichier}`);
      const scriptsExec = dom
        .querySelectorAll("script")
        .filter((s) => (s.getAttribute("type") ?? "").toLowerCase() !== "application/ld+json");
      assert.equal(scriptsExec.length, 0, `script exécutable inattendu sur ${page.fichier}`);

      // Lien d'évitement → cible <main id="v-contenu" tabindex="-1">.
      const evitement = dom.querySelector('a.v-evitement[href="#v-contenu"]');
      assert.ok(evitement, `lien d'évitement absent sur ${page.fichier}`);
      const main = dom.querySelector("main#v-contenu");
      assert.ok(main, `repère <main id="v-contenu"> absent sur ${page.fichier}`);
      assert.equal(main.getAttribute("tabindex"), "-1", `main sans tabindex="-1" sur ${page.fichier}`);

      // Exactement un <h1> par page et aucun saut de niveau absurde (ex. h1 → h4).
      const h1s = dom.querySelectorAll("h1");
      assert.equal(h1s.length, 1, `attendu exactement un h1 sur ${page.fichier}, trouvé ${h1s.length}`);
      let precedent = 0;
      for (const t of dom.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
        const niveau = Number(t.tagName.slice(1));
        if (precedent > 0) {
          assert.ok(
            niveau <= precedent + 1,
            `saut de titre h${precedent} → h${niveau} dans ${page.fichier}`,
          );
        }
        precedent = niveau;
      }

      // Unicité des identifiants et préservation de l'ordre de focus natif (aucun tabindex > 0).
      const ids = new Set<string>();
      for (const el of dom.querySelectorAll("[id]")) {
        const id = el.getAttribute("id")!;
        assert.ok(!ids.has(id), `id dupliqué « ${id} » sur ${page.fichier}`);
        ids.add(id);
      }
      for (const el of dom.querySelectorAll("[tabindex]")) {
        const ti = Number(el.getAttribute("tabindex"));
        assert.ok(ti <= 0, `tabindex positif (${ti}) interdit sur ${page.fichier}`);
      }

      // Tous les boutons ont un nom accessible ; tous les liens ont un href non vide.
      for (const btn of dom.querySelectorAll("button")) {
        const nom = (btn.getAttribute("aria-label") ?? btn.text).trim();
        assert.ok(nom.length > 0, `bouton sans nom accessible sur ${page.fichier}`);
      }
      for (const a of dom.querySelectorAll("a")) {
        const href = (a.getAttribute("href") ?? "").trim();
        assert.ok(href.length > 0, `lien <a> sans href sur ${page.fichier}`);
      }

      // Toutes les images ont un attribut alt et des dimensions explicites (width/height > 0).
      for (const img of dom.querySelectorAll("img")) {
        assert.notEqual(img.getAttribute("alt"), undefined, `image sans attribut alt sur ${page.fichier}`);
        assert.ok(Number(img.getAttribute("width")) > 0, `image sans width sur ${page.fichier}`);
        assert.ok(Number(img.getAttribute("height")) > 0, `image sans height sur ${page.fichier}`);
      }

      // Tous les champs de formulaire visibles (hors hidden) ont un label associé ou aria-label.
      const labelsFor = new Set(
        dom.querySelectorAll("label[for]").map((l) => l.getAttribute("for")!),
      );
      for (const champ of dom.querySelectorAll("input, select, textarea")) {
        if ((champ.getAttribute("type") ?? "").toLowerCase() === "hidden") continue;
        const id = champ.getAttribute("id");
        const aLabel =
          Boolean(champ.getAttribute("aria-label")?.trim()) ||
          Boolean(champ.getAttribute("aria-labelledby")?.trim()) ||
          Boolean(id && labelsFor.has(id)) ||
          Boolean(champ.closest("label"));
        assert.ok(aLabel, `champ de formulaire sans étiquette sur ${page.fichier} : ${champ.outerHTML.slice(0, 120)}`);
      }
    }
  });

  it("garantit le contraste WCAG AA (≥ 4,5:1) sur les jetons des 4 boutiques préréglées", () => {
    for (const p of PREREGLAGES) {
      const css = cssJetons(p.jetons, ".vitrine");
      const papier = extraireVariable(css, "--presse-papier");
      const encre = extraireVariable(css, "--presse-encre");
      const encreDouce = extraireVariable(css, "--presse-encre-douce");
      const accent = extraireVariable(css, "--presse-accent-1");
      const accentTexte = extraireVariable(css, "--presse-accent-1-texte");
      const surAccent = extraireVariable(css, "--v-sur-accent");

      assert.ok(papier && encre && encreDouce && accent && accentTexte && surAccent, `variables manquantes pour ${p.id}`);
      assert.ok(contrasteHex(encre, papier) >= 4.5, `contraste encre/papier insuffisant sur ${p.id}`);
      assert.ok(contrasteHex(encreDouce, papier) >= 4.5, `contraste encre-douce/papier insuffisant sur ${p.id}`);
      assert.ok(contrasteHex(accentTexte, papier) >= 4.5, `contraste accent-texte/papier insuffisant sur ${p.id}`);
      assert.ok(contrasteHex(surAccent, accent) >= 4.5, `contraste bouton accent insuffisant sur ${p.id}`);
    }
  });

  it("dit quand un fond clair et une surface sombre n'ont pas d'encre commune, et propose une surface qui en a une", () => {
    const j = { ...PREREGLAGES[0]!.jetons, papier: "#f5f0e6", surface: "#1c2430" };
    const { ratio, surface } = lisibiliteJetons(j);
    assert.ok(ratio < 4.5 && surface);
    assert.ok(lisibiliteJetons({ ...j, surface }).ratio >= 4.5);
    for (const p of PREREGLAGES) assert.ok(lisibiliteJetons(p.jetons).ratio >= 4.5, p.id);
  });

  it("valide l'accessibilité structurelle (h1 unique, repères, images, contrôles) sur District, Tribus et Atelier multipages", () => {
    for (const pr of PREREGLAGES) {
      if (pr.id === "maison") continue;
      const doc = documentDe(pr.plan, pr.jetons, pr.id);
      const site = rendreSite(doc, { origine: "https://vitrine.exemple.test", base: `/${pr.id}/` });
      // Échantillonner accueil + 1ère collection + 1ère fiche produit de chaque boutique.
      const echantillon = [
        site.manifeste.pages.find((p) => p.type === "accueil")!,
        site.manifeste.pages.find((p) => p.type === "collection")!,
        site.manifeste.pages.find((p) => p.type === "produit")!,
      ];
      for (const page of echantillon) {
        const dom = parse(site.fichiers[page.fichier]!);
        assert.equal(dom.querySelector("html")?.getAttribute("lang"), "fr");
        assert.equal(dom.querySelectorAll("h1").length, 1, `h1 unique requis sur ${pr.id}/${page.fichier}`);
        assert.ok(dom.querySelector('a.v-evitement[href="#v-contenu"]'), `évitement requis sur ${pr.id}/${page.fichier}`);
        assert.ok(dom.querySelector("main#v-contenu"), `main requis sur ${pr.id}/${page.fichier}`);
        for (const img of dom.querySelectorAll("img")) {
          assert.notEqual(img.getAttribute("alt"), undefined, `alt requis sur ${pr.id}/${page.fichier}`);
          assert.ok(Number(img.getAttribute("width")) > 0 && Number(img.getAttribute("height")) > 0);
        }
        for (const btn of dom.querySelectorAll("button")) {
          const nom = (btn.getAttribute("aria-label") ?? btn.text).trim();
          assert.ok(nom.length > 0, `bouton sans nom sur ${pr.id}/${page.fichier}`);
        }
      }
    }
  });
});
