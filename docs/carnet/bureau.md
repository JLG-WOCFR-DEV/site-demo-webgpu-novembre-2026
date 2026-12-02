# Carnet sur le bureau

Depuis la racine du dépôt, `tools/desktop/macos.sh` construit et signe localement `target/Carnet.app`. Ouvrir cette application depuis le Finder. Sur un poste équipé de Rust 1.99 et des dépendances de GPUI, `cargo +1.99.0 run --locked -p carnet-desktop` lance directement le journal. Les paquets système de compilation Linux figurent dans `tools/desktop/Dockerfile`.

Pour la recette incrémentale P6, relier d'abord deux carnets de test au même relais, puis lancer un tour sur chaque
base avec `cargo +1.99.0 run --locked -p carnet-desktop -- --sync-journal`. La commande utilise la base indiquée
par `CARNET_DESKTOP_DB` ou la base habituelle. Les essais reproductibles du relais vérifient la reprise et les
médias avec des bases temporaires via `npm run carnet:test:appareils`. La fenêtre utilise le journal P6
après la bascule du carnet sur le relais. [Protocole P6](sync.md)

## Écrire et retrouver son carnet

La fenêtre démarre sur le jour courant. Choisir Tâche, Note ou Événement, saisir le texte et valider avec Entrée. Les flèches changent de jour. Cliquer sur le texte d’une entrée pour le modifier. Dans la barre latérale, ouvrir Humeur, Suivis ou une base personnelle dans sa propre fenêtre. Les fenêtres d’un même processus partagent immédiatement les écritures. Une base personnelle accepte des lignes et de nouvelles colonnes de texte, de nombres et de cases à cocher.

Le journal et les médias sont enregistrés après validation. La base SQLite contient les mises à jour yrs et les photos. Son emplacement par défaut est `~/Library/Application Support/Carnet/journal.sqlite3` sur macOS, `%LOCALAPPDATA%\Carnet\journal.sqlite3` sur Windows et `$XDG_DATA_HOME/Carnet/journal.sqlite3` sur Linux (par défaut `~/.local/share`). La variable `CARNET_DESKTOP_DB` permet de choisir un autre fichier.

| Action | macOS | Windows et Linux |
| --- | --- | --- |
| Nouvelle fenêtre | ⌘ N | Ctrl N |
| Importer | ⌘ O | Ctrl O |
| Exporter le carnet | ⌘ ⇧ S | Ctrl Maj S |
| Quitter | ⌘ Q | Ctrl Q |

Déposer une photo PNG, JPEG, GIF ou WebP sur la fenêtre pour l’attacher au jour affiché. Un fichier Markdown devient une note et un calendrier iCalendar ajoute ses rendez-vous à leurs dates. Les séries apparaissent au crayon. Chaque occurrence affiche son heure et les commandes **Garder** et **Écarter**. Le bilan distingue les séries, les rendez-vous isolés et les événements écartés. Réimporter le même rendez-vous conserve une seule entrée.

Pour passer d’un appareil à l’autre, exporter un fichier `.carnet` puis l’importer dans Carnet sur l’autre appareil. Les documents fusionnent par identifiant. Le navigateur et le bureau savent aussi échanger une sauvegarde chiffrée avec la même phrase secrète. Sur le bureau, choisir **Exporter chiffré…**. Le chiffrement porte sur le fichier exporté. Les versions, les pages et les décors que le bureau ne propose pas d’éditer restent présents dans la sauvegarde. Pour recevoir les changements automatiquement, choisir **Relier cet appareil…**. [Synchronisation entre appareils](appareils.md)

Le bureau signale les photos manquantes à l’export et à l’ouverture d’une sauvegarde partielle, chiffrée ou non. Les notes et les pages restent importables. Une sauvegarde qui contient la photo d’origine, ou la synchronisation avec un appareil qui l’a envoyée, peut réparer un fichier local abîmé.

## Appairer un appareil

Sur un bureau déjà relié, **Relier un autre appareil…** affiche un QR et un lien à copier valables cinq minutes.
Sur le nouvel appareil, ouvre le QR dans le navigateur ou colle le lien dans **Relier cet appareil…** sur le
bureau. Compare les huit chiffres des deux côtés et confirme sur chaque appareil. Le bureau propose aussi
**Utiliser une phrase ou une clé de récupération…**.

Les commandes `--sync-pair-offer` et `--sync-pair-join` utilisent la même procédure. La première affiche le lien.
La seconde le lit sur l’entrée standard. Chaque commande affiche ensuite son code et attend celui de l’autre
appareil sur l’entrée standard, avec l’espace entre les deux groupes de chiffres.

**Appareils reliés…** affiche les noms reçus avec le carnet et la date de leur dernière écriture. Pour
renommer le bureau, change **Nom de cet appareil** et enregistre. `--sync-name` lit le nom sur l’entrée
standard. Le nom est transmis au prochain échange et conservé lors d’une rotation des clés.

Pour retirer les anciens accès à un carnet P6, ouvre **Appareils reliés… → Renouveler la clé…**. Saisis
la clé de récupération et choisis une nouvelle phrase. Le renouvellement coupe les anciens accès de
tous les appareils. Les copies locales déjà présentes restent lisibles. Donne la nouvelle phrase
aux personnes qui doivent retrouver l’accès au carnet.
Après une interruption, le panneau propose **Reprendre la rotation…** avec la clé de récupération. Sur
un autre bureau, **Rouvrir le coffre…** accepte la nouvelle phrase ou la clé de récupération et
reprend la synchronisation avec les écritures locales. [Rotation P6](sync.md#34-rotation-retrait-dun-appareil)

## Choix de la pile graphique

GPUI Kit 0.9.1 de Longbridge fournit les champs de saisie, boutons, fenêtres et composants de tableau de gpui-component 0.9.1, ainsi que les rôles AccessKit. Le moteur publié est gpui-pre 0.3.12 (révision Zed `d2a4fb6ded7c470be25d1541281da3882495b65b`). Les trois crates sont sous Apache-2.0. Carnet utilise les versions épinglées dans Cargo.lock, sans correctif local de GPUI. Le thème lit les couleurs et les tailles de carnet-theme, générées depuis design/tokens.json. [GPUI Kit](https://github.com/longbridge/gpui-kit)

Le kit homonyme gpuikit 0.9.0 d’Ian Butler propose aussi des contrôles et des composants d’édition, sous MIT ou Apache-2.0. Il s’appuie sur la famille gpui-unofficial 1.18. Le choix de Longbridge permet d’utiliser les contrôles avec leur sémantique AccessKit et le même moteur pour l’essai web. [gpuikit](https://github.com/iamnbutler/gpuikit)

## Vérifications locales

Depuis la racine du dépôt, sur macOS avec Rust 1.99, MinGW-w64, la cible Rust Windows GNU, Node et un moteur de conteneurs Linux local :

```sh
tools/desktop/macos.sh
target/debug/carnet-desktop --smoke
cargo +1.99.0 test --locked -p carnet-desktop
node --experimental-strip-types --import ./tools/node-raw.mjs tools/desktop/cross.mjs
CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc cargo +1.99.0 build --locked -p carnet-desktop --target x86_64-pc-windows-gnu
tar -cf - Cargo.toml Cargo.lock crates tools/desktop/Dockerfile | docker build -f tools/desktop/Dockerfile -
```

Le test natif macOS ouvre des fenêtres masquées avec une base temporaire, enregistre une tâche,
édite l’humeur et dessine les deux vues. AppKit demande les éléments accessibles et le test vérifie
les libellés de saisie, de cellule et des trois formulaires du coffre dans les arbres AccessKit.
Il vérifie aussi le retour du focus après annulation. Le test SQLite vérifie une annulation, des
écritures de deux connexions et le redémarrage après compactage. Le parcours croisé utilise le vrai
moteur wasm, le binaire natif et deux bases temporaires. Il vérifie les identifiants, les doublons,
les traits et leurs pressions, les octets d’une photo, l’import Markdown/iCalendar, l’intégrité du
fichier et le chiffrement dans les deux sens.

### Recettes sur matériel

- **VoiceOver sur macOS ou NVDA sur Windows.** Lancer le lecteur puis ouvrir Carnet. Rejoindre « Nouvelle tâche », saisir une tâche avec un accent et valider. Retrouver son texte et sa commande d’état. Ouvrir Humeur, rejoindre la cellule du jour, entrer 4 et revenir à la première fenêtre. Vérifier le nom des commandes, le suivi du focus et la valeur relue après réouverture.
- **Wacom sur macOS ou Surface sous Windows.** Sur le même jour, tracer un trait léger puis appuyé. Rouvrir le carnet et importer son export dans le navigateur. Vérifier que la variation de largeur est visible aux mêmes endroits. La pression provient d’AppKit ou de Windows Ink et le maillage de presse-rs. À la souris, la pression par défaut est de 0,5.

Ces parcours avec lecteur d’écran et tablette physique restent à effectuer. Le binaire Windows est compilé depuis macOS et le binaire Linux dans un conteneur local. Le parcours en fenêtres natives a été exécuté sur macOS.

## Essai du Tableau sur le Web

Le prototype charge une base P10 de 1 000 lignes dans une fenêtre GPUI avec une liste virtualisée. La coque web de production et le prototype se construisent séparément. Pour reproduire la mesure, installer la chaîne nightly-2026-10-18 avec rust-src, wasm-bindgen-cli 0.2.130 et Binaryen, puis lancer :

```sh
tools/desktop/table-web.sh
node --experimental-strip-types --import ./tools/node-raw.mjs tools/desktop/table-check.mjs
```

Le premier script mesure le fichier wasm après optimisation pour la taille et compression gzip -9 sans métadonnées. Le second lance Chrome sans fenêtre visible et vérifie l’écriture d’une cellule dans carnet-core.

**Décision du 30 novembre 2026.** Le wasm optimisé pèse 3 976 118 octets gzip, avant le JavaScript (26 089 octets) et la police du prototype (263 837 octets). Le module seul dépasse le budget de 1 500 000 octets. L’édition d’une cellule a été vérifiée dans Chrome sur Mac avec les 1 000 lignes de la base. Le tableau DOM reste en production. La fluidité sur téléphone, la coexistence mémoire avec presse-rs et les parcours Gboard, TalkBack et NVDA du prototype n’ont pas été mesurés.
