# Synchroniser ses appareils

Dans le navigateur, ouvrir **Sauvegardes → Synchroniser ce carnet** depuis un carnet personnel. Saisir le code de création du relais, choisir une phrase et conserver le code du carnet avec sa clé de récupération. Carnet demande de recopier deux groupes de la clé avant l’activation. Les entrées déjà présentes sur chaque appareil sont fusionnées.

Sur un deuxième navigateur du même site, choisir **Rejoindre un carnet**. Dans l’application de bureau, choisir **Relier cet appareil…** et saisir aussi l’origine HTTPS du site. La phrase ou la clé de récupération ouvre le coffre. Le client conserve la clé du carnet dans le profil local pour les échanges suivants. Utiliser **Déconnecter cet appareil** pour arrêter ses échanges et conserver sa copie. La déconnexion locale laisse valides les clés déjà détenues par cet appareil.

Le navigateur vérifie le relais chaque minute au premier plan, à la reconnexion et au retour dans l’onglet. Le bureau vérifie chaque minute pendant que l’application est ouverte. **Synchroniser maintenant** lance une vérification immédiate. Les entrées hors ligne restent dans le journal local. Conserver des sauvegardes indépendantes pour pouvoir revenir sur une suppression synchronisée.

Depuis le jour ou une collection, **Partager cette page** crée une copie en lecture seule des lignes et du décor de la page. Toute personne possédant le lien complet peut lire cette copie figée. La clé de lecture est dans le fragment du lien. Le destinataire ouvre une page autonome qui ne reçoit aucune clé du carnet. Les vues de bases intégrées ne deviennent pas des bases interactives chez le lecteur.

## Héberger le relais personnel

Le processus utilise Node avec `node:sqlite` (testé avec Node 26). Il écoute sur la boucle locale et crée un fichier SQLite dans le dossier indiqué. Exemple pour un nouvel hébergement personnel :

```sh
umask 077
mkdir -p "$HOME/.local/share/carnet-relay"
export CARNET_RELAY_CREATE="$(openssl rand -hex 32)"
npm run carnet:relais -- "$HOME/.local/share/carnet-relay/relay.sqlite3"
```

Conserver le code de création dans les secrets du service et le fournir aux personnes autorisées à créer un carnet. Il est indépendant des phrases et des clés de récupération. Le serveur lit le port dans `PORT` (8787 par défaut). Servir le répertoire `dist/` de `npm run build` et transmettre les requêtes `/sync/*` au relais sous **la même origine HTTPS**. Exemple de configuration Caddy pour un domaine déjà configuré :

```caddyfile
carnet.example.org {
    handle /sync/* {
        reverse_proxy 127.0.0.1:8787
    }
    handle {
        root * /srv/carnet/dist
        file_server
    }
}
```

Le relais accepte au plus 64 Mio par objet et 512 Mio par carnet, corbeille incluse. Une nouvelle version remplace la précédente de son flux dans la liste active. Les objets retirés restent récupérables par leur chemin et le jeton d’administration pendant 30 jours. Sauvegarder la base via l’outil de sauvegarde SQLite.

## Ce qui circule

Chaque appareil possède un flux aléatoire. Une publication crée une enveloppe immuable sous `archive/<flux>/<numéro>` avec création conditionnelle. Chaque enveloppe contient un fichier `.carnet` complet, photos comprises. Le contexte authentifié est `carnet/archive/v1/<chemin>` sous la nature Snapshot de carnet-sync. Le client vérifie et fusionne les nouvelles têtes avant de publier. Les numéros connus permettent de signaler la disparition d’un flux ou son retour en arrière. Un accusé de réception perdu ou un profil cloné est repris en fusionnant la dernière tête et, si nécessaire, en changeant de flux.

Le coffre de première génération utilise Argon2id P1 et des clés distinctes pour le contenu, le relais et la récupération. Le relais conserve les vérificateurs des jetons, les enveloppes, leurs tailles et les horaires. La copie dans Claude reste une option séparée. **Chiffrer ou déverrouiller la copie** demande une phrase qui reste en mémoire pour la session.

Ce transport convient à un relais personnel. La publication retransmet tout le carnet à chaque changement. Le protocole incrémental, l’appairage QR, le changement de phrase et la révocation cryptographique d’un appareil sont décrits dans [la spécification P6](sync.md). Les clients P13 utilisent la génération 1 du coffre. Des mesures sur téléphone restent à effectuer avant une ouverture publique.

## Essayer le journal incrémental

Réserver un carnet de test déjà relié et effectuer une dernière synchronisation P13 sur chaque appareil. Dans le navigateur, ouvrir `carnet.html?sync=journal`. Sur le bureau, lancer `carnet-desktop --sync-journal` sur la base reliée. Effectuer les échanges suivants avec ces deux modes expérimentaux. P13 reste le transport par défaut. Les écritures dans les archives P13 et dans le journal P6 suivent des circuits indépendants pendant cet essai.

## Basculer un carnet vers le journal

Mettre à jour le relais et les appareils, puis exporter une sauvegarde indépendante. Depuis une base de bureau reliée au carnet, lancer `carnet-desktop --sync-migrate` et fournir la clé de récupération sur l’entrée standard. Cette commande fige les archives P13 pour tous les appareils du carnet. La répéter après une réponse perdue est sans effet supplémentaire.

À la prochaine synchronisation, les clients à jour fusionnent les dernières archives P13 avec leurs écritures locales, puis commencent à échanger par le journal. Le navigateur reprend la lecture après un rechargement. Les archives restent consultables pendant la migration et leurs photos sont reprises avec les pages. Un client ancien reçoit un refus s’il tente de publier une archive. Ses écritures attendent dans sa copie locale jusqu’à sa mise à jour.

Le navigateur et le bureau publient des instantanés chiffrés quand le journal atteint 256 lots ou 1 Mio depuis le dernier instantané vérifié. Un carnet utilisé sur le web effectue cet entretien pendant les échanges au premier plan. Depuis une base reliée et synchronisée, `carnet-desktop --sync-snapshot` demande une publication immédiate. Les clients retirent les anciennes entrées couvertes par deux instantanés vérifiés d’au moins sept jours. Un appareil neuf ou resté hors ligne peut repartir de ces instantanés tout en conservant ses écritures locales.

## Renouveler la clé du carnet

Sur un carnet déjà basculé vers P6, ouvrir **Sauvegardes → Appareils reliés → Retirer un appareil…** dans le navigateur. Saisir la clé de récupération et choisir une nouvelle phrase. **Couper les anciens accès** lance le renouvellement. Tous les anciens accès sont coupés et les copies locales déjà présentes restent lisibles. Dans **Appareils reliés**, **Reprendre la rotation** permet de finir avec la clé de récupération après une interruption.

Le bureau propose les mêmes actions dans **Appareils reliés**. En ligne de commande, lancer `carnet-desktop --sync-rotate` et fournir sur l’entrée standard la clé de récupération, puis la nouvelle phrase sur une deuxième ligne. Le relais compare les dernières écritures avant de couper les anciens accès. Une fois la coupure effective, il attend la publication du nouvel instantané.

Après une interruption, lancer `carnet-desktop --sync-resume-rotation` avec la clé de récupération sur l’entrée standard. Les autres bureaux rouvrent le coffre avec `carnet-desktop --sync-unlock` et la nouvelle phrase, puis synchronisent normalement. `--sync-unlock-recover` accepte la clé de récupération.

Pour retrouver l’accès après un changement de clé, choisir **Rouvrir le coffre** dans **Appareils reliés**. Saisir la nouvelle phrase ou choisir **Utiliser la clé de récupération**. Carnet vérifie l’instantané, fusionne les écritures hors ligne et reprend la synchronisation dans un nouveau flux. Un navigateur neuf peut rejoindre directement le carnet avec le code et la nouvelle phrase.

## CI locale

Construire le binaire du bureau avec `cargo +1.99.0 build --locked -p carnet-desktop`, puis lancer `npm run carnet:test:appareils`. Le parcours démarre un vrai relais temporaire et des profils Chrome sans fenêtre visible. Il vérifie la fusion après coupure, les données de base, les traits et photos, l’accès refusé sans jeton, la récupération par le binaire natif et la lecture d’une seule page depuis un troisième profil. Il couvre aussi la reprise de la migration P13, les échanges P6 entre web et bureau et l’entretien des instantanés depuis le navigateur seul. Les bases temporaires sont supprimées à la fin.
