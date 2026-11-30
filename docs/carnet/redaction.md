# Rédiger dans Carnet

Tutoyer et parler de l’action que la personne essaie de faire. Employer des phrases courtes et des mots courants. Parler de « copie sur tes appareils » quand il s’agit de retrouver un carnet ailleurs. Utiliser « version » pour un état antérieur que l’on peut restaurer.

- Nommer les boutons avec un verbe et un objet. Préférer « Exporter le carnet » à « OK » ou « Export ».
- Dire ce qui s’est passé et comment reprendre. « Le carnet n’a pas été enregistré. Réessaie dans quelques instants. »
- Poser les questions d’aide près de l’action concernée. Afficher les erreurs de saisie sous le champ et dans le résumé.
- Formater les dates avec `Intl.DateTimeFormat("fr-FR", { dateStyle: "long" })`. Écrire « 30 novembre 2026 ».
- Formater les nombres avec `Intl.NumberFormat("fr-FR")`. Garder l’espace insécable des milliers et la virgule décimale.
- Nommer les commandes iconographiques d’après leur effet. Pour un interrupteur, garder le même nom et utiliser son état accessible.

Les textes du manuel et de ses démonstrations sont réunis dans `src/carnet/textes.ts`. Lorsqu’un parcours existant évolue, déplacer les chaînes modifiées dans ce module et conserver les interpolations avec les données du parcours.

[Guide de rédaction du NHS](https://service-manual.nhs.uk/content)
