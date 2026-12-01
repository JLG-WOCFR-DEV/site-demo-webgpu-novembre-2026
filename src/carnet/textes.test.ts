import { test } from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { parse as parseHtml, NodeType } from "node-html-parser";
import { parseAst, Visitor, type ESTree } from "vite";
import { htmlCarnet, libelle, manifesteCarnet } from "../../tools/carnet-libelles.ts";
import { pages, recherche, sauvegardes, suivis } from "./textes.ts";

const racine = new URL("../../", import.meta.url);
const lire = (chemin: string) => readFileSync(new URL(chemin, racine), "utf8");
const attributs = new Set(["aria-label", "aria-description", "aria-valuetext", "title", "placeholder", "alt"]);
const mots = /\p{L}/u;

function textesHtml(source: string) {
  const textes: string[] = [];
  const doc = parseHtml(source.replace(/<!doctype html>/ig, ""));
  for (const element of [doc, ...doc.querySelectorAll("*")]) {
    if (["SCRIPT", "STYLE", "KBD"].includes(element.tagName)) continue;
    for (const enfant of element.childNodes) {
      if (enfant.nodeType === NodeType.TEXT_NODE && mots.test(enfant.text)) textes.push(enfant.text.trim());
    }
    for (const [nom, valeur] of Object.entries(element.attributes)) {
      if (attributs.has(nom) || (nom === "content" && element.getAttribute("name") === "description")) {
        if (mots.test(valeur)) textes.push(valeur);
      }
    }
  }
  return textes;
}

function nomDuNoeud(node?: ESTree.Node): string | undefined {
  if (node?.type === "Identifier") return node.name;
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "MemberExpression") return nomDuNoeud(node.property);
}

function textesDirects(source: string) {
  const ast = parseAst(source, { lang: "ts" });
  const trouves: string[] = [];
  // Résoudre aussi les constantes locales, sans attribuer un homonyme d’un autre bloc à la commande.
  const portees = [new Map<string, ESTree.Node | null>()];
  function verifier(node?: ESTree.Node | null, html = false, visites = new Set<ESTree.Node>()) {
    if (!node || visites.has(node)) return;
    visites.add(node);
    const suite = (valeur?: ESTree.Node | null) => verifier(valeur, html, visites);
    let texte: string;
    switch (node.type) {
      case "Identifier":
        for (const portee of [...portees].reverse()) {
          if (portee.has(node.name)) { suite(portee.get(node.name)); break; }
        }
        return;
      case "Literal":
        if (typeof node.value !== "string") return;
        texte = node.value;
        break;
      case "TemplateLiteral":
        texte = node.quasis.map(q => q.value.cooked ?? "").join("");
        node.expressions.forEach(suite);
        break;
      case "ConditionalExpression": suite(node.consequent); suite(node.alternate); return;
      case "LogicalExpression": suite(node.left); suite(node.right); return;
      case "BinaryExpression": if (node.operator === "+") { suite(node.left); suite(node.right); } return;
      case "ParenthesizedExpression":
      case "TSAsExpression":
      case "TSNonNullExpression": suite(node.expression); return;
      default: return;
    }
    if (html) trouves.push(...textesHtml(texte));
    else if (mots.test(texte)) trouves.push(texte);
  }
  new Visitor({
    BlockStatement() { portees.push(new Map()); },
    "BlockStatement:exit"() { portees.pop(); },
    VariableDeclarator(n) { if (n.id.type === "Identifier") portees.at(-1)!.set(n.id.name, n.init); },
    AssignmentExpression(n) {
      if (n.left.type !== "MemberExpression") return;
      const propriete = nomDuNoeud(n.left.property);
      if (["textContent", "innerText", "innerHTML", "placeholder", "title", "alt", "ariaLabel", "label"].includes(propriete ?? "")) {
        verifier(n.right, propriete === "innerHTML");
      }
    },
    Property(n) {
      if (["label", "title", "placeholder", "hint", "lede", "intro", "verdict", "text"].includes(nomDuNoeud(n.key) ?? "")) verifier(n.value);
    },
    NewExpression(n) {
      if (["Option", "Error", "Text"].includes(nomDuNoeud(n.callee) ?? "")) verifier(n.arguments[0]);
    },
    CallExpression(n) {
      const nom = nomDuNoeud(n.callee);
      const [premier, second, troisieme] = n.arguments;
      if (nom === "el") verifier(troisieme);
      if (nom === "setAttribute" && attributs.has(nomDuNoeud(premier) ?? "")) verifier(second);
      if (nom === "insertAdjacentHTML") verifier(second, true);
      if (["toast", "announce", "alert", "confirm", "prompt", "btn", "createTextNode", "insertAdjacentText", "setCustomValidity", "setReadOnly"].includes(nom ?? "")) {
        verifier(nom === "insertAdjacentText" ? second : premier);
      }
      if (["append", "prepend", "replaceChildren"].includes(nom ?? "")) n.arguments.forEach(a => verifier(a));
    },
  }).visit(ast);
  return trouves;
}

test("les modules du carnet prennent leurs libellés dans le catalogue", () => {
  for (const fichier of globSync("src/carnet/**/*.{ts,js}", { cwd: racine, exclude: ["**/*.test.ts", "**/*.d.ts", "src/carnet/wasm/carnet.js", "src/carnet/vault/vault.js", "src/carnet/ical/ical.js", "**/textes.ts"] })) {
    assert.deepEqual(textesDirects(lire(fichier)), [], fichier);
  }
});

test("le contrôle distingue les messages des sélecteurs, des touches et des valeurs du carnet", () => {
  const source = `
    const message = "En attente";
    el("button", "cn-btn", message);
    titre.textContent = actif ? textes.titre : "Essayer";
    el.setAttribute("aria-label", \`Modifier \${nom}\`);
    panel.innerHTML = '<button title="Ouvrir">Lire</button>';
    document.querySelector("[title]").textContent = texte;
    if (touche === "Enter") toast(entree.text);
  `;
  assert.deepEqual(textesDirects(source).sort(), ["En attente", "Essayer", "Modifier ", "Lire", "Ouvrir"].sort());
});

test("les pages, les textes CSS et le manifeste se résolvent avant le démarrage", () => {
  for (const fichier of globSync("carnet*.html", { cwd: racine })) {
    const source = lire(fichier);
    assert.deepEqual(textesHtml(source.replace(/\{\{[\w.]+\}\}/g, "")), [], fichier);
    assert.doesNotMatch(htmlCarnet(source), /\{\{/);
  }
  for (const fichier of globSync("src/carnet/**/*.css", { cwd: racine })) {
    const css = lire(fichier);
    assert.doesNotMatch(css, /\bcontent:\s*["'][^"']*\p{L}/u);
    for (const [, cle] of css.matchAll(/carnet-texte\(([\w.]+)\)/g)) assert.ok(libelle(cle!));
  }
  const modele = JSON.parse(lire("design/carnet.webmanifest"));
  for (const section of [modele, ...modele.shortcuts]) {
    for (const cle of ["name", "short_name", "description"]) {
      if (section[cle]) assert.match(section[cle], /^\{\{[\w.]+\}\}$/);
    }
  }
  assert.equal(JSON.parse(manifesteCarnet()).shortcuts[0].name, "Aujourd’hui");
  assert.throws(() => htmlCarnet("{{commun.inconnu}}"), /inconnu/);
});

test("les compteurs français gardent les accords et séparent les milliers", () => {
  assert.equal(suivis.joursCoches(1, 31), "1 jour coché sur 31");
  assert.equal(pages.progression(1, 1), "1 sur 1 tâche terminée");
  assert.equal(recherche.nombreResultats(1234), "1\u202f234 résultats");
  assert.equal(sauvegardes.megaOctets(1.5), "1,5 Mo");
});
