# Nothing X Web

Contrôlez vos écouteurs et casques Nothing et CMF dans une PWA indépendante. Le tableau de bord affiche les batteries, règle le bruit et l’égaliseur, et permet d’essayer le bouton TALK des Ear (3) comme raccourci pour Discord ou Teams.

![Accueil sans appareil connecté](docs/accueil.webp)

<details>
<summary>Voir le tableau de bord en mode démo</summary>

![Tableau de bord des Ear (3) blancs en mode démo](docs/dashboard.webp)

</details>

**Version expérimentale.** Les tests automatisés utilisent des trames et des appareils simulés. Le fonctionnement sur les différents modèles et firmwares reste à vérifier. Cette application n’est ni affiliée à Nothing ni approuvée par la marque.

## Démarrage

Avec Node.js 24 et npm, depuis le dossier du projet, exécutez les commandes suivantes.

```sh
npm ci
npm run dev
```

Ouvrez l’adresse locale indiquée par Vite, généralement [localhost:5173](http://localhost:5173). Pour essayer le cache hors ligne et l’installation de la PWA, lancez le build de production.

```sh
npm run build
npm run preview
```

1. **Ajouter un appareil** — L’accueil s’ouvre sans appareil connecté. Jumelez vos écouteurs ou votre casque dans les réglages Bluetooth du système, cliquez sur **Ajouter un appareil**, choisissez le modèle exact puis cliquez sur **Connecter**. Sélectionnez son port Bluetooth. La sélection du profil est manuelle.
2. **Vérifier la connexion** — Le tableau de bord apparaît quand l’appareil renvoie une batterie ou une version de firmware exploitable. Après une déconnexion, les mesures s’effacent. Dans le navigateur, avant installation, vous pouvez aussi choisir **Essayer la démo** depuis l’accueil. Les mesures sont alors simulées et la démo s’arrête au rechargement.
3. **Contrôler** — Les réglages s’activent après réception de l’état correspondant. Les modifications sont envoyées à l’appareil puis relues. Un tiret indique une valeur absente. Ouvrez le boîtier si sa batterie n’apparaît pas. Si nécessaire, fermez les autres clients de contrôle et reconnectez l’appareil.
4. **Installer** — Ouvrez [nothing-x.com](https://nothing-x.com/) et cliquez sur **Installer**. Confirmez dans le navigateur ou suivez les indications si la fenêtre ne s’ouvre pas. Après installation, la PWA démarre sans appareil simulé. **Réglages → État de l’application** permet de vérifier la disponibilité hors ligne après une première visite en ligne.

| Système | Accès rapide |
| --- | --- |
| macOS avec Chrome | Clic droit sur l’icône ouverte dans le Dock → Options → Garder dans le Dock |
| Windows avec Chrome ou Edge | Clic droit sur l’icône ouverte → Épingler à la barre des tâches |
| Android avec Chrome | Menu ⋮ → Ajouter à l’écran d’accueil → Installer |

Les raccourcis du manifeste dépendent du système. Sur les navigateurs compatibles, ils réutilisent la fenêtre ouverte pour préserver la connexion Bluetooth. La PWA ne crée pas d’icône dans la zone de notification.

Le contrôle audio utilise [Web Serial sur Bluetooth Classic RFCOMM](https://developer.chrome.com/blog/serial-over-bluetooth/) sur une origine sécurisée ou localhost. Chrome prend en charge ce transport depuis la version 117 sur ordinateur et [la version 138 sur Android](https://developer.chrome.com/release-notes/138/). Sur Mac, utilisez Chrome ou Edge. Safari et Firefox ne proposent pas cette connexion. L’interface de démonstration reste accessible sans matériel.

### Réactivité des réglages

Le navigateur communique directement avec les écouteurs. Chaque réponse portant la commande et l’identifiant attendus libère la file. Un délai de secours évite le blocage si le firmware ne répond pas. Les actions de l’utilisateur passent avant les lectures d’arrière-plan.

Pour le bruit et l’égaliseur, un anneau marque le choix en attente de confirmation. Si vous cliquez plusieurs fois, seul le dernier choix encore en attente d’envoi pour ce réglage est conservé. L’application relit la valeur sur l’appareil et réessaie une fois si nécessaire. Si la vérification échoue, elle affiche la dernière valeur reçue et un avertissement. Ouvrez **Réglages → Délais Bluetooth** pour voir le temps écoulé de l’ouverture du port à la première réponse valide, puis du clic à l’envoi et à la confirmation du dernier réglage audio. Ces mesures locales disparaissent à la déconnexion. Elles ne mesurent pas le délai acoustique des écouteurs.

## Déploiement avec Dokploy

Le [Dockerfile](Dockerfile) compile la PWA avec Node.js 24 sous l’utilisateur `node`. L’image finale part de `scratch` et contient le binaire [Static Web Server](https://static-web-server.net/), sa [configuration](docker/sws.toml), les licences et la PWA. Elle ne contient ni shell, ni Node.js, ni le relais clavier. Les deux images sources sont épinglées par digest.

Dans Dokploy, créez une application à partir du dépôt GitHub et sélectionnez le [type de build Dockerfile](https://docs.dokploy.com/docs/core/applications/build-type).

| Champ | Valeur |
| --- | --- |
| Branche | `main` |
| Build Path | `/` |
| Dockerfile Path | `Dockerfile` |
| Docker Context Path | `.` |
| Docker Build Stage | Laisser vide pour utiliser la dernière étape |
| Domaine | Racine `/` d’un domaine dédié avec HTTPS |
| Container Port | `8080` en HTTP interne, TLS terminé par Traefik |
| Contrôle de santé HTTP | `GET /health` renvoie `200 OK` |

Aucun volume, secret de build ou accès au Bluetooth du serveur n’est nécessaire. Le navigateur du visiteur communique avec les écouteurs. Le relais clavier actuel accepte uniquement une PWA lancée sur localhost ou 127.0.0.1. La version hébergée conserve le retour visuel de TALK.

Le processus s’exécute avec l’UID et le GID `65532`. L’image fonctionne aussi avec un moteur Docker [rootless](https://docs.docker.com/engine/security/rootless/). Ce dernier se configure sur l’hôte, indépendamment du Dockerfile.

### Référencement

L’adresse canonique est [https://nothing-x.com/](https://nothing-x.com/). Le [sitemap](https://nothing-x.com/sitemap.xml) contient uniquement l’accueil. Les raccourcis ouvrent des panneaux dans la même page. Pour un autre domaine, adaptez les URL dans `index.html`, `public/manifest.webmanifest`, `public/robots.txt` et `public/sitemap.xml`.

### Vérification locale de l’image

Depuis la racine du dépôt avec Docker et BuildKit, lancez le conteneur avec les restrictions suivantes.

```sh
docker build -t nothing-x-web:local .
docker run --rm --name nothing-x-web --read-only --cap-drop=ALL --security-opt=no-new-privileges -p 127.0.0.1:4210:8080 nothing-x-web:local
```

Ouvrez [127.0.0.1:4210](http://127.0.0.1:4210/). Dans un second terminal, après installation des dépendances de test, lancez `TEST_DOCKER=1 npm run test:e2e` sous Linux ou macOS. Sous PowerShell, définissez `$env:TEST_DOCKER = "1"` puis exécutez `npm run test:e2e`.

## Mini-fenêtre

Dans un navigateur compatible avec [Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture), cliquez sur l’icône à côté du thème. La fenêtre flottante partage l’état du tableau de bord. Gardez celui-ci ouvert.

![Contrôles de la mini-fenêtre](docs/mini.png)

## Profils audio

Les profils identifient les commandes que la PWA peut essayer. Les options réelles dépendent du firmware. Aucun profil n’est certifié sur matériel dans cette version.

| Appareils | Fonctions prévues |
| --- | --- |
| Ear (1) | Batteries, bruit sur deux niveaux, EQ, gestes, couleurs des cinq états de la LED du boîtier |
| Ear (2), Ear, Ear (a) | Batteries, bruit adaptatif, EQ, gestes, double connexion |
| Ear (3) | Fonctions précédentes, Super Mic, mode talkie-walkie, appui long du boîtier et détection expérimentale de TALK |
| CMF Buds, Buds Pro, Buds 2, Buds 2a, Buds 2 Plus | Batteries, bruit et EQ selon modèle, gestes des écouteurs |
| CMF Buds Pro 2 | Batteries, bruit, EQ et commandes de la molette du boîtier |
| CMF Clip Pro | Batteries, EQ et molette du boîtier |
| Ear (stick), Ear (open), Ear (3a) | Batteries et EQ, bruit activé uniquement sur le profil Ear (3a) |
| CMF Neckband Pro, CMF Headphone Pro, Headphone (1), Headphone (a), Headphone (1) Pro | Batterie unique, bruit et préréglages audio |

Le panneau Réglages propose aussi la faible latence, la détection intra-auriculaire, la double connexion et la version du firmware selon l’appareil. Les courbes de l’égaliseur illustrent les préréglages. Elles ne mesurent pas la réponse en fréquence. Le paramétrage avancé des bandes, les mises à jour du firmware et la parité complète avec Nothing X restent hors de cette première version.

**Montres CMF** — Ouvrez **Ajouter un appareil** ou cliquez sur le nom de l’appareil, puis sur **Montres CMF**. Ce test ponctuel utilise Web Bluetooth pour lire uniquement la batterie et le firmware standard (services GATT 0x180F et 0x180A). Une montre qui n’expose que des services propriétaires peut ne renvoyer aucune mesure. Aucune synchronisation de santé ou écriture sur la montre.

## Voyant micro des Ear (3)

![Silence sur le micro des Ear (3)](docs/micro-silent.png) ![Son détecté sur le micro des Ear (3)](docs/micro-active.png)

Le boîtier gère le talkie-walkie. Le voyant affiche le niveau audio local sans touche clavier ni programme supplémentaire. Les captures ci-dessus utilisent une entrée simulée.

1. Connectez les Ear (3) à la PWA. Activez **Talkie-walkie** sur la carte principale avant l’appel. Si besoin, la PWA active d’abord le Super Mic et attend la confirmation des écouteurs. Pour conserver ce choix, ouvrez **Push-to-talk → Activer à la connexion**. Cette option s’applique aux Ear (3) connectés depuis ce navigateur et ne donne aucun accès au micro.
2. Sélectionnez les Ear (3) comme entrée dans le navigateur et dans l’application d’appel. Cliquez sur **Voyant micro** puis autorisez le micro. Si l’entrée du navigateur ne porte pas le nom « Ear (3) », la PWA ferme aussitôt le flux. Un appel Bluetooth peut réduire la qualité de lecture audio.
3. **Micro actif** indique un son au-dessus du seuil local. **Silence** peut correspondre à un micro coupé ou à une pause pendant un appui. Le voyant ne lit ni le bouton physique ni l’état de Discord ou Teams. Il ne garantit pas la confidentialité de l’appel.
4. Cliquez sur **Détacher le voyant** pour le garder au-dessus des autres fenêtres dans un [navigateur compatible](https://developer.chrome.com/docs/web-platform/document-picture-in-picture). Déplacez-le où vous voulez. La PWA doit rester ouverte. Le titre de la page suit aussi le niveau du micro. Une fois installée, la PWA peut afficher son propre voyant dans la [barre de titre de sa fenêtre](https://developer.mozilla.org/en-US/docs/Web/API/Window_Controls_Overlay_API). Cette barre est distincte du menu système macOS et de la zone de notification Windows.
5. Le carré **Arrêter** ferme le flux du navigateur. Fermer uniquement la fenêtre flottante conserve le voyant dans la PWA. La désactivation du talkie-walkie, la perte de la connexion ou le changement de périphérique arrêtent la mesure.

## Du bouton TALK au raccourci

![Choix de la touche de sortie dans le panneau TALK](docs/talk.png)

[Nothing documente le basculement du Super Mic](https://support.nothing.tech/hc/en-us/articles/38937982288913-What-can-the-TALK-button-on-the-Ear-3-charging-case-be-used-for). En [mode talkie-walkie](https://support.nothing.tech/hc/en-us/articles/53636581553809-What-is-Walkie-talkie-mode), le bouton contrôle le micro pendant un appel. Le firmware peut effectuer ce basculement sans envoyer les événements d’appui et de relâchement au navigateur.

1. Connectez les **Ear (3)**, ouvrez **Push-to-talk** et activez le Super Mic si disponible.
2. Pendant un appel de test avec les Ear (3) comme micro, cliquez sur **Détecter les appuis**. Maintenez TALK une seconde, relâchez, puis répétez une fois dans les 12 secondes sans toucher les autres commandes. L’application cherche deux cycles identiques parmi les notifications courtes inconnues. Ce test peut échouer ou identifier un autre événement.
3. Si la paire est reconnue, activez **Utiliser ce signal pour TALK**. Vérifiez que le voyant suit le bouton et qu’il ne réagit pas aux autres gestes. L’association est oubliée à la déconnexion. S’il n’y a aucun signal, le bouton rouge permet de tester l’interface manuellement.
4. Choisissez **Discord** et une touche, par exemple F9. Configurez la même touche dans Discord. Pour **Teams**, activez le raccourci de réactivation temporaire et laissez la réunion au premier plan.
5. Pour envoyer de vraies touches à ces applications, suivez le [guide du relais local](companion/README.md). La PWA seule affiche les appuis. Le relais optionnel fonctionne sur le même ordinateur et maintient le raccourci jusqu’au relâchement, au maximum 30 secondes par appui. Les limitations d’arrière-plan du navigateur peuvent interrompre le signal.

Le bouton de test indique l’état de l’appui. Il ne confirme pas que votre correspondant vous entend. Faites un essai hors réunion. En démo, la barre d’espace permet également de simuler le bouton quand le focus est sur le fond du tableau de bord.

### Maintien expérimental sur Mac

Activez le mode talkie-walkie avant de rejoindre un appel de test privé sur le Mac avec les Ear (3) comme entrée. Pendant l’appel, `python3 companion/talk_direct.py --mode micro` teste si la coupure du micro permet d’estimer la durée des appuis. Le son reste en mémoire sur le Mac. L’ajout de `--touche F13` active la touche globale après calibration. Consultez le [guide de test et ses limites](companion/TALK-macOS.md) avant le premier essai.

### Diagnostic local de TALK

Depuis la PWA ou [le serveur Vite local](http://localhost:5173/#talk), ouvrez **Push-to-talk** et lancez **Détecter les appuis**. Le relais clavier est inutile pour ce test. Gardez la page au premier plan. La détection s’arrête après quatre signaux candidats ou douze secondes.

- **Messages reçus** compte toutes les trames décodées, y compris la réponse à une demande de batterie ou de firmware envoyée pour vérifier la liaison.
- **Notifications** compte les événements spontanés, y compris ceux qui sont sans rapport avec TALK.
- **Signaux possibles** compte uniquement les notifications courtes inconnues. Deux cycles identiques sont nécessaires pour proposer une association manuelle.

À la fin, ouvrez **Voir le rapport local** puis **Copier le diagnostic** pour le partager volontairement. Indiquez le navigateur, le système, si un appel était en cours et si le voyant du boîtier a réagi. Les numéros comme `#1` et `#2` permettent de reconnaître un message répété pendant un même test. Le rapport résume au maximum 48 trames avec leur délai relatif, leur code et leur longueur. Il ne contient ni son, ni adresse Bluetooth, ni contenu brut des messages. Le rapport reste en mémoire jusqu’au prochain essai ou à la déconnexion.

Si le rapport confirme une réponse de batterie ou de firmware mais aucune notification pendant les appuis, essayez le [diagnostic local sur Mac](companion/TALK-macOS.md). Il observe les commandes HID et les changements d’état audio exposés par macOS, indépendamment de Web Serial.

## Développement

React, TypeScript, Vite et Tailwind CSS. La typographie Geist, les couleurs des widgets et les formes s’inspirent de [Nothing OS 5.0](https://us.nothing.tech/nothing-os). La grille de points des titres est dessinée en SVG.

- `src/device` contient les profils, les trames, la session Web Serial et la démo.
- `src/ui` regroupe le tableau de bord, les panneaux, la montre et la mini-fenêtre.
- `src/talk` détecte les appuis et communique avec le programme facultatif dans `companion`.
- `scripts/offline.mjs` produit le service worker à partir des fichiers du build.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
python3 -m unittest discover -s companion
```

Les tests Playwright utilisent le Chromium installé dans /usr/bin/chromium si disponible. La variable CHROMIUM_PATH permet d’en choisir un autre.

### Confidentialité et sécurité

Pas de compte ni de télémétrie. Seul le voyant micro optionnel de la PWA demande un accès audio, après un clic explicite. Le navigateur analyse le niveau en mémoire, sans sauvegarde, lecture ni transmission du son par la PWA. Les préférences sont stockées dans le navigateur. Les trames, les signaux appris et le code du relais restent en mémoire. Le cache hors ligne se limite à une liste d’assets statiques. Le relais écoute sur 127.0.0.1 et vérifie l’origine, le code de session et une liste de raccourcis autorisés. Ne communiquez jamais ce code.

L’image Docker applique les en-têtes de sécurité et la compression. Si vous hébergez directement le dossier `dist`, reprenez les règles de `docker/sws.toml` sur votre serveur HTTPS. Vérifiez les droits de diffusion des visuels de produit.

## Remerciements et licence

Ce projet indépendant est né grâce à [Ear (web)](https://github.com/radiance-project/ear-web). Merci à [@Lisra-git](https://github.com/Lisra-git), auteur du [premier commit](https://github.com/radiance-project/ear-web/commit/e512d8b079b937c9178109a45cf824ffd5eb7bf9), à RapidZapper pour l’idée et la partie Bluetooth, à [Bendix (@mrbrickstar)](https://github.com/mrbrickstar) pour l’interface d’origine et aux contributeurs de [Radiance](https://github.com/radiance-project). Leur travail a permis de comprendre comment communiquer avec les appareils.

Code sous [AGPL v3](LICENSE). Les photos officielles, marques, icônes et polices conservent leurs droits respectifs. Voir [les sources et licences](THIRD_PARTY.md).
