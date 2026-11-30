# Rédiger dans Carnet

Tutoyer et parler de l’action que la personne essaie de faire. Employer des phrases courtes et des mots courants. Parler de « copie sur tes appareils » quand il s’agit de retrouver un carnet ailleurs. Utiliser « version » pour un état antérieur que l’on peut restaurer.

- Nommer les boutons avec un verbe et un objet. Préférer « Exporter le carnet » à « OK » ou « Export ».
- Dire ce qui s’est passé et comment reprendre. « Le carnet n’a pas été enregistré. Réessaie dans quelques instants. »
- Poser les questions d’aide près de l’action concernée. Afficher les erreurs de saisie sous le champ et dans le résumé.
- Formater les dates avec `Intl.DateTimeFormat("fr-FR", { dateStyle: "long" })`. Écrire « 30 novembre 2026 ».
- Formater les nombres avec `Intl.NumberFormat("fr-FR")`. Garder l’espace insécable des milliers et la virgule décimale.
- Nommer les commandes iconographiques d’après leur effet. Pour un interrupteur, garder le même nom et utiliser son état accessible.

Les libellés du carnet, les annonces accessibles, les exemples et les consignes de recette se rédigent dans `src/carnet/textes.ts`. Choisis le groupe du parcours et donne à chaque clé un nom qui décrit son usage. Passe les dates, les quantités et les noms saisis aux fonctions du catalogue. Place les accords du pluriel dans ces fonctions. Les identifiants de stockage, les raccourcis et le texte saisi par la personne gardent leur valeur d’origine.

Dans un module TypeScript, importe le groupe voulu, par exemple `suivis.joursCoches(1, 31)`. Dans les pages HTML et le manifeste, écris `{{commun.aujourdhui}}`. Vite insère le texte échappé avant l’ouverture de la page. Pour un libellé CSS, utilise `content: carnet-texte(commun.oui)` dans la feuille de style du carnet.

`npm test` parcourt les modules du carnet et contrôle les points d’affichage, dont les textes DOM, les noms accessibles, les messages et les fragments HTML. Il vérifie aussi les pages statiques, les textes CSS, le manifeste et les accords des compteurs.

[Guide de rédaction du NHS](https://service-manual.nhs.uk/content)
