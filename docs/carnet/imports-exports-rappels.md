# Emporter son carnet sur mobile

Ouvre **Plus → Réglages → Importer des documents**. Sur ordinateur, les mêmes commandes sont dans les réglages. Après la première ouverture en ligne et la mise en cache de l’application, ces opérations fonctionnent sur l’appareil.

| Source | À sélectionner | Résultat dans Carnet |
| --- | --- | --- |
| Notion | L’export « Markdown et CSV » en ZIP | Une page par document et une base par CSV. Les colonnes deviennent des propriétés texte, ce qui conserve les zéros initiaux. |
| Obsidian ou Markdown | Le dossier, son ZIP ou des fichiers Markdown | Pages et sous-pages. Les liens relatifs et les liens Obsidian retrouvent leurs cibles entre plusieurs lots. |
| Apple Notes | Des notes exportées en HTML | Les paragraphes, titres et mises en forme compatibles sont convertis en blocs. |
| Day One ou Journal | Un JSON contenant un tableau ou une liste `entries` | Chaque note rejoint son jour d’origine selon `creationDate` ou `date`. Le texte peut venir de `text`, `body` ou `content`. |

Le rapport indique le résultat par fichier. Les documents identiques sont reconnus à leur chemin et à leur contenu, y compris si tu relances l’import depuis un autre onglet. Les notes deviennent visibles après confirmation de l’enregistrement local. Si l’écriture échoue, sélectionne de nouveau le fichier pour reprendre. Les pièces jointes de ces exports sont signalées comme ignorées. La sélection est limitée à 64 Mio après décompression.

Les nouveaux imports conservent le chemin de chaque page, même si tu la renommes dans Carnet. Quand une page parente arrive dans un autre lot, ses sous-pages en attente la rejoignent. Une page déjà placée sous un autre parent y reste. Un lien dont la cible manque garde son texte et devient cliquable à l’import de cette cible. Si plusieurs pages portent le même nom, indique leur chemin pour les distinguer.

**Exporter les pages en Markdown et CSV** produit un ZIP lisible dans un éditeur ou un tableur. Le dossier `Pages` suit l’arborescence du carnet. Le dossier `Bases` contient les CSV à ouvrir dans un tableur. Si tu réimportes le ZIP via **Importer des documents**, les pages Markdown retrouvent leurs titres, leurs sous-pages et les liens entre elles. Les CSV s’importent comme des bases distinctes.

Les nouveaux exports du journal restituent les entrées dans le jour, la semaine ou le mois d’origine. Les heures, les événements et les états des tâches sont conservés. Réimporter un export plus récent du même carnet ajoute les entrées nouvelles et laisse en place celles déjà importées. Les fichiers du journal issus d’anciens exports s’ouvrent comme des pages de lecture.

Pour retrouver aussi les dessins, les photos et les réglages du carnet, utilise la sauvegarde complète **Exporter**. Pour un PDF, choisis le mois, touche **Imprimer le mois ou enregistrer un PDF**, puis sélectionne l’enregistrement en PDF dans le dialogue d’impression.

Si **Réessayer** ne suffit pas à enregistrer tes modifications, garde l’onglet ouvert et choisis **Exporter une copie** près du message d’échec. La sauvegarde chiffrée est aussi accessible depuis **Sauvegardes**. Tant que le carnet enregistré reste lisible, le fichier reprend les notes et les gestes encore en mémoire. Tu peux ensuite l’importer dans Carnet.

L’import d’une sauvegarde fusionne tes notes et tes pages. Le retour à une version remplace le carnet après avoir créé une copie de sécurité. Si l’enregistrement échoue dans les deux cas, le carnet reste dans son état initial et tu peux relancer l’opération.

Si une photo manque ou si son fichier est abîmé, l’export manuel indique le nombre de photos absentes et conserve les données disponibles. La copie automatique attend que les photos soient de nouveau lisibles. Importer une sauvegarde contenant la photo d’origine permet de la retrouver.

**Rappels des tâches datées et horaires** demande l’autorisation d’afficher des notifications sur cet appareil. Carnet vérifie les tâches ouvertes pendant que la page fonctionne. Au retour dans l’application, il peut signaler une échéance des dernières 24 heures si les rappels étaient déjà actifs. Une application fermée ne programme pas d’alarme système.

Sur Android, choisis **Carnet** dans le menu de partage pour ajouter du texte, un lien ou des photos JPEG, PNG ou WebP au jour courant (32 Mio de photos par partage). Si l’écriture échoue, recharge le même onglet pour reprendre le partage reçu. Sur l’écran d’accueil Android, le widget **Aujourd’hui** ouvre directement cette page. Sa construction est décrite dans le [guide Android](twa.md).

## Importer un agenda

Dans **Réglages → Agenda et météo → Importer un agenda**, choisis un fichier `.ics`. Sur le bureau, utilise **Importer**. Un rendez-vous isolé rejoint la page du mois. Pour une série quotidienne, hebdomadaire, mensuelle ou annuelle, tu peux **Garder** ou **Écarter** chaque occurrence au crayon. Sur le web, **Réglages → Écriture → Répétitions** permet aussi de retirer la série en conservant les lignes déjà gardées.

Dans le calendrier du mois, touche le titre ou le compteur « +N » pour ouvrir la journée. Les propositions avec une heure se lisent dans l’ordre des rendez-vous. Si la liste est longue, **Afficher les autres propositions** permet de les consulter avant de décider lesquelles garder.

Si l’organisateur t’envoie un fichier d’annulation pour une série déjà importée, ouvre-le avec **Importer un agenda** (ou **Importer** sur le bureau). Carnet retire la séance indiquée, même si elle avait changé de jour. Si l’avis annule toute la série, ses propositions disparaissent. Les lignes que tu as déjà gardées restent dans ton journal. Si tu réimportes ensuite la série complète, Carnet reprend les dates de ce fichier.

L’import couvre les séries de 30 jours avant la lecture du fichier jusqu’à un an après. Réimporter un export récent prolonge cette fenêtre. Les dates de fin, les exceptions, les occurrences déplacées et les changements d’heure sont pris en compte pour les fuseaux IANA reconnus. Une série horaire ou une modification portant sur toutes les occurrences suivantes est signalée dans le nombre d’événements écartés. Le fichier est lu sur l’appareil, sans abonnement à l’agenda.
