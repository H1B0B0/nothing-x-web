# Tester le bouton TALK des Ear (3) sur Mac

Ce diagnostic expérimental vérifie si macOS signale les appuis que la PWA ne reçoit pas sur le port série Bluetooth. Il fonctionne indépendamment du relais clavier. Il nécessite Python 3, sans paquet supplémentaire.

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
