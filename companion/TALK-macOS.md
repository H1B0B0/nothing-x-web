# Tester le bouton TALK des Ear (3) sur Mac

Ce diagnostic expérimental vérifie si macOS signale les appuis que la PWA ne reçoit pas sur le port série Bluetooth. Il fonctionne indépendamment du relais clavier. Il nécessite Python 3, sans paquet supplémentaire.

## Estimer le maintien avec le micro

Cette option expérimentale utilise la coupure du micro en mode talkie-walkie. Elle peut fonctionner même si le Bluetooth ne signale aucun relâchement au Mac. Le programme ouvre uniquement l’entrée Bluetooth Ear (3) après confirmation. Il calcule un niveau toutes les 20 ms en mémoire, sans sauvegarder ni transmettre de son. Ce mode fonctionne sans PacketLogger, sans profil de diagnostic et sans droits administrateur.

[Nothing décrit la coupure des deux micros pendant un appel](https://support.nothing.tech/hc/en-us/articles/38937909284881-What-is-Walkie-Talkie-Mode). Ouvrir le micro localement ne garantit pas que les écouteurs passent dans cet état. La reconnaissance d’un salon Discord comme appel par les Ear (3) reste à vérifier sur votre Mac.

1. Activez **Super Mic** et **Talkie-walkie** avant l’appel. Sélectionnez les **Ear (3)** dans **Réglages Système → Son → Entrée** et comme entrée dans Discord sur le même Mac. Rejoignez un salon vocal privé vide et restez connecté pendant le test. Discord peut transmettre votre voix. Le script ne vérifie pas le statut de l’appel.
2. Depuis le dépôt, exécutez la commande suivante pour un test visuel. Avec l’archive autonome, remplacez `companion/talk_direct.py` par `~/Downloads/TALK-Mac-v4.1.pyz`.

```sh
python3 companion/talk_direct.py --mode micro
```

3. Appuyez sur Entrée et autorisez le micro dans macOS si demandé. Les cinq étapes durent environ 25 secondes. À chaque étape, prenez la position demandée, attendez en silence puis dites « un, deux, trois » près du boîtier au signal **sans changer la position de TALK**. Parlez aussi quand le bouton est relâché. Surveillez le voyant. Si le niveau monte quand vous parlez dès la première étape, le test s’arrête après environ cinq secondes. Vérifiez les réglages ci-dessus avant tout nouvel essai. Si le problème persiste, cette connexion ne présente pas la coupure attendue.
4. Si la calibration passe, maintenez TALK trois secondes sans parler, puis relâchez. Vérifiez que le Terminal affiche un unique maintien proche de 3 000 ms et reste inactif une fois le bouton relâché. Faites aussi un essai en parlant, avec des pauses.
5. Arrêtez avec **Ctrl+C**. Pour envoyer F13 à la place du simple affichage, relancez avec la commande ci-dessous. L’autorisation **Accessibilité** du Terminal est nécessaire. F13 est globale dès que la calibration réussit. Vérifiez d’abord le résultat dans [le testeur local](Test-F13.html) au premier plan.

```sh
python3 companion/talk_direct.py --mode micro --touche F13
```

### Comprendre le bilan local

Chaque ligne résume des blocs de 20 ms. **P90** est le niveau que 90 % des blocs ne dépassent pas. **Zéro** indique la proportion de blocs entièrement nuls. **Suite** donne la plus longue période continue à zéro. Pour demander de l’aide, partagez uniquement les lignes à partir de **Ear (3) · TALK · bilan local** et le comportement du voyant.

Le programme vérifie que le niveau monte pendant la parole sur les deux maintiens et sur aucune des trois étapes relâchées. Il vérifie aussi que le signal distingue les deux états en silence, et que parler ne crée aucun changement de touche. Un pic isolé est toléré si le détecteur ne se déclenche pas. Un niveau nul pendant un maintien ne suffit jamais à inverser la détection. Si seul le fait de parler est repérable, le programme refuse la calibration et F13 reste inactive.

**Si le bilan indique « maintenu 2/2 · relâché 0/3 » et refuse le maintien**, le micro transmet bien un signal pendant les essais parlés avec TALK enfoncé. Vérifiez les lignes de silence. Si elles restent à zéro dans les deux positions, le niveau audio ne permet pas de dater le relâchement. Inutile de répéter la calibration dans les mêmes conditions. Une temporisation après la dernière syllabe ne donnerait qu’une estimation de la fin de la parole.

Pour utiliser simplement la coupure du boîtier dans Discord, choisissez les Ear (3) en entrée et essayez **Activité vocale** dans un salon privé. Vérifiez la coupure en parlant bouton relâché. Ce réglage ne produit aucune touche et une perte du mode talkie-walkie peut laisser passer la voix.

L’estimation exige environ 60 ms de signal pour enfoncer la touche et 80 ms de coupure pour la libérer, auxquels s’ajoute la latence Bluetooth. Un traitement audio, un changement de mode ou un bruit résiduel peuvent causer un faux appui ou un relâchement anticipé. La touche est libérée si le flux s’interrompt, si l’entrée change ou après 10 secondes de maintien continu. La limite arrête le test et se règle avec `--limite` entre 1 et 30 secondes. Ne comptez pas sur ce détecteur pour assurer la confidentialité d’une conversation.

Pour générer l’archive autonome depuis la racine du dépôt, lancez `python3 companion/build_mac.py`. Elle ne contient aucune capture.

## Diagnostic HID et propriétés audio

1. Connectez les Ear (3) au Mac. Dans **Réglages Système → Son → Entrée**, sélectionnez les Ear (3). Si vous avez renommé les écouteurs, conservez « Ear (3) » dans le nom.
2. Activez le Super Mic et le mode talkie-walkie. Démarrez un appel de test avec les Ear (3) comme micro et gardez le Terminal visible. Le bouton peut transmettre votre voix pendant les appuis.
3. Depuis la racine du dépôt, lancez la commande suivante.

```sh
python3 companion/talk_mac.py
```

Si vous avez téléchargé uniquement [talk_mac.py](talk_mac.py), lancez `python3 ~/Downloads/talk_mac.py`. Aucun droit administrateur n’est requis. Si macOS refuse l’accès aux commandes HID, vous pouvez laisser la restriction en place et partager la partie audio du rapport.

4. Suivez les indications du Terminal pendant 13 secondes, sans toucher les autres boutons. Attendez, maintenez TALK, relâchez et répétez une fois. **Ctrl+C** interrompt le test.
5. Copiez le bloc commençant par **Ear (3) · TALK · macOS** et précisez si le voyant et la transmission de la voix ont changé pendant les appuis.

## Lire les résultats

- **HID** indique le nombre d’interfaces Bluetooth des Ear (3) ouvertes et refusées. Zéro interface ouverte signifie que ce test ne peut pas vérifier les appuis HID. Les lignes HID contiennent la page d’usage, le code de commande et la valeur.
- **Audio** indique un changement d’état signalé par Core Audio. Le script interroge ces propriétés environ 20 fois par seconde. Une valeur `?` indique une propriété indisponible. L’activité audio peut aussi correspondre à la lecture audio.
- Deux cycles concordants sont une piste à confirmer. Un changement de gain isolé peut venir d’une application. Aucun changement visible ne permet de conclure sur ce qui se passe à l’intérieur du boîtier.

Le script ne modifie aucun réglage. Il n’ouvre aucun flux audio, n’envoie rien sur le réseau et n’écrit aucun rapport sur disque. Il limite les événements HID aux pages boutons, téléphonie et commandes multimédias des périphériques Bluetooth identifiés comme Ear (3), en excluant les claviers et pavés numériques. Le rapport affiche au maximum 60 événements et ne contient ni adresse Bluetooth ni nom personnalisé.

## Si le micro bascule sans événement visible, essayer PacketLogger

[PacketLogger d’Apple](https://developer.apple.com/bluetooth/) montre les échanges entre le Mac et son contrôleur Bluetooth. Un message répétable à chaque appui et à chaque relâchement serait une piste pour le mappage. Il faudrait encore vérifier qu’une API utilisable au quotidien permet de le recevoir en direct.

**Confidentialité.** Une capture peut contenir de l’audio, des identifiants et les échanges d’autres périphériques. Utilisez votre propre Mac avec vos Ear (3) déjà jumelés. Faites un test de micro en solo. Déconnectez si possible les autres périphériques Bluetooth, surtout les claviers. Ne saisissez aucun mot de passe pendant la capture. Gardez le fichier local et ne le publiez pas dans une issue.

1. Téléchargez [Additional Tools for Xcode](https://developer.apple.com/download/all/?q=Additional%20Tools%20for%20Xcode) pour votre version de macOS. Ouvrez **Hardware → PacketLogger**. Sur les versions récentes de macOS, le [profil Bluetooth pour macOS fourni par Apple](https://developer.apple.com/bug-reporting/profiles-and-logs/) peut être nécessaire. Vérifiez le profil dans Réglages Système et suivez les instructions d’Apple, y compris le redémarrage si demandé.
2. Téléchargez [talk_packetlogger.py](talk_packetlogger.py). Dans le Terminal, lancez la commande suivante avant la capture.

```sh
python3 ~/Downloads/talk_packetlogger.py
```

3. Sélectionnez **hors appel** ou **en appel** dans le Terminal. Démarrez une capture du **Mac** dans PacketLogger puis reconnectez les Ear (3) déjà jumelés. Pour le test hors appel, fermez Discord et les applications utilisant le micro. Pour le test en appel, activez Super Mic et le mode talkie-walkie puis lancez le test micro Discord avec les Ear (3). Vérifiez que PacketLogger affiche du trafic.
4. Appuyez sur Entrée dans le Terminal. Suivez les trois consignes de maintien et de relâchement en silence, sans toucher un autre bouton. Après environ 18 secondes, arrêtez le test micro puis cliquez sur **Stop** dans PacketLogger.
5. Enregistrez en format PacketLogger `.pklg`. Glissez ce fichier depuis le Finder dans le même Terminal puis appuyez sur Entrée. Le script compare les horaires de capture aux consignes conservées en mémoire. Si le script est fermé, recommencez avec une nouvelle capture.
6. Partagez uniquement le bloc **Ear (3) · TALK · PacketLogger**. Supprimez la trace quand vous n’en avez plus besoin et retirez le profil de journalisation temporaire si vous l’avez installé pour ce test.

### Interprétation et limites

Le script utilise uniquement Python 3 et ne communique pas sur le réseau. Il recherche des messages ACL entrants courts et complets (L2CAP de 1 à 128 octets, sans réassemblage). Le script ignore le contenu audio et les commandes sortantes. Il vérifie la présence d’un marqueur de déconnexion dans les notes de PacketLogger. Si la capture signale une déconnexion pendant les gestes ou si toute cette période est vide, le test est déclaré non concluant. Format de référence dans le [lecteur PacketLogger de Wireshark](https://gitlab.com/wireshark/wireshark/-/blob/master/wiretap/packetlogger.c).

- `L1`, `L2` sont des identifiants locaux. La mention `(audio)` indique une liaison Bluetooth classique associée à une connexion audio synchrone observée dans la trace. Elle ne confirme pas le modèle.
- Pour chaque groupe, les six colonnes alternent appui et relâchement. `#1` et `#2` désignent des contenus différents au sein du groupe. Seuls les labels et délais relatifs sont affichés. Un tiret indique une absence de message.
- Le script cherche les événements de 150 ms avant à 1,15 s après chaque consigne. Les messages en dehors de ces fenêtres comptent dans **hors gestes**. Des résultats à 3/3 dans les deux sens et peu de messages hors gestes justifient un deuxième test de confirmation.
- Des messages réguliers peuvent coïncider avec les gestes. Une absence de résultat ne prouve pas l’absence de tout événement Bluetooth. Le script écarte notamment les paquets fragmentés, les gros messages et les communications internes entre le boîtier et les écouteurs qui n’atteignent jamais le Mac.

## Raccourci expérimental hors appel

Dans les tests sur Ear (3), plusieurs appuis hors appel ont coïncidé avec la commande mains libres `AT+BVRA=1`. Elle demande l’activation de l’assistant vocal. Le Mac répond `OK`. Cette réponse ne correspond pas à un relâchement. Aucun signal répétable de relâchement n’a été identifié. En appel, aucun couple appui et relâchement exploitable n’a été observé.

Le mode PacketLogger de [talk_direct.py](talk_direct.py) propose une impulsion ou une bascule entre deux activations. Lever le doigt ne libère pas la touche dans ce mode. Il ne désactive pas Siri. Un autre geste des Ear (3) qui appelle l’assistant pourrait déclencher la même action.

### Test sur Mac

Copiez l’application Apple **PacketLogger.app** dans **Applications** puis quittez-la avec **Cmd+Q**. Conservez le profil Bluetooth pendant le test. Sous macOS, dans le dossier du dépôt, lancez le compteur visuel sans émission de touche.

```sh
python3 companion/talk_direct.py
```

En cas d’arrêt immédiat, consultez le diagnostic entre crochets. Le code de sortie 1 seul ne précise pas la cause. Si une autorisation est proposée, consultez la section ci-dessous avant de répondre.

Reconnectez les Ear (3) après le lancement. Le prototype recherche le nom du modèle et la négociation du profil mains libres sur la même liaison. Attendez la confirmation dans le Terminal puis maintenez TALK une seconde hors appel. Vérifiez qu’une nouvelle demande apparaît à chaque essai. Arrêtez le test avec **Ctrl+C**.

Si le compteur fonctionne, choisissez une touche libre parmi F8, F9, F13, F14 et F15. L’envoi nécessite l’autorisation **Accessibilité** pour le Terminal et agit sur le système entier. Fermez les applications sensibles. Relancez le programme puis reconnectez les Ear (3).

```sh
python3 companion/talk_direct.py --touche F13
```

Par défaut, chaque activation déclenche une pression de 80 ms. Les activations espacées de moins de 600 ms sont filtrées. Pour maintenir F13 entre deux demandes d’assistant, utilisez cette variante.

```sh
python3 companion/talk_direct.py --mode bascule --touche F13
```

La première activation enfonce F13. La deuxième la libère. Une désactivation de l’assistant, un arrêt du flux ou **Ctrl+C** libèrent aussi la touche. La limite automatique est de 10 secondes, réglable de 1 à 30 secondes avec `--limite`.

Le programme utilise le flux local de diagnostic de PacketLogger (`convert -s -f nhdr`). Ce flux peut contenir des données d’autres périphériques. Le programme ne l’enregistre pas et ne le transmet pas. La disponibilité du flux dépend de la version et des autorisations de macOS. Si le flux est refusé, ne lancez pas Python avec sudo. Ce mode reste à valider sur matériel.

### Diagnostiquer un arrêt de PacketLogger

Le compteur classe les messages de démarrage et affiche la version de macOS et de PacketLogger. Il ne recopie ni les paquets ni les messages bruts. Partagez seulement les lignes de diagnostic de TALK Mac.

- **[PROFIL]** ou **[SOURCE]** — vérifiez que le profil de journalisation Bluetooth pour macOS est installé et actif.
- **[OCCUPE]** — quittez PacketLogger avec Cmd+Q et arrêtez les autres captures.
- **[OPTIONS]** — vérifiez la version des outils additionnels pour Xcode et la compatibilité avec `convert -s -f nhdr`.
- **[ADMIN]**, **[ACCES]** ou **[INCONNU]** — le dernier cas signifie que le motif reste indéterminé. Si la capture échoue avant de recevoir du trafic, un second essai peut être proposé. Entrée refuse par défaut.
- **[IDENTIFICATION]** — le flux est ouvert. Déconnectez puis reconnectez les Ear (3) pendant le test pour inclure la négociation du profil mains libres.

Si vous répondez **o**, le programme vérifie à nouveau la signature Apple et lance uniquement le binaire PacketLogger avec `sudo -k` pour ce test. L’autorisation concerne la capture Bluetooth du Mac, qui peut inclure d’autres appareils. macOS peut demander le mot de passe dans le Terminal. Python ne le lit pas et ne doit jamais être lancé avec sudo. La touche reste désactivée sans `--touche`. Arrêtez la capture avec **Ctrl+C**.

Si vous avez déjà confirmé que votre version nécessite les droits administrateur, l’option explicite `--capture-admin` permet de demander cette autorisation dès le premier essai. Elle est incompatible avec `--lecture`.

### Relire une capture existante

La lecture hors ligne n’émet jamais de touche. Elle ne dépend pas des heures des consignes du script guidé. La trace doit inclure la reconnexion des Ear (3).

```sh
python3 companion/talk_direct.py --lecture ~/Downloads/talk.pklg
```

Les temps sont relatifs à la détection du nom du modèle. La détection se limite aux demandes d’activation et de désactivation du profil mains libres. Elle ne permet pas à elle seule d’attribuer un événement au bouton TALK.
