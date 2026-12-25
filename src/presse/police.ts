/**
 * Presse — les fichiers d'une police. Fontsource découpe chaque police en fichiers (latin, latin étendu, signes…), et sa
 * feuille annonce les signes de chacun (`unicode-range`) : le navigateur ne charge que ceux dont le texte a besoin.
 */

/**
 * Le texte à donner à `document.fonts.load` et `check`. Sans espaces : ils figurent dans tous les fichiers et les feraient
 * tous venir. C'est aussi le texte par défaut du navigateur, d'où une lettre quand il n'y a rien d'autre.
 */
export const signesUtiles = (texte = "") => texte.replace(/\s+/g, "") || "a";

/** Un fichier de cette plage (`unicode-range`, vide : tout) contient-il un de ces signes ? Les espaces ne comptent pas. */
export function plageUtile(plage: string, texte: string): boolean {
  const bornes = [...plage.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi)].map((m) => [parseInt(m[1]!, 16), parseInt(m[2] ?? m[1]!, 16)] as const);
  return !bornes.length || [...new Set(signesUtiles(texte))].some((s) => bornes.some(([de, a]) => s.codePointAt(0)! >= de && s.codePointAt(0)! <= a));
}
