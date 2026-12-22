# Relais clavier facultatif

Le navigateur seul ne peut pas produire des raccourcis système. Ce petit programme Python 3.10+ utilise les API de Windows ou de macOS sans installer de paquet. Il fonctionne sur l’ordinateur qui exécute Discord ou Teams. Il n’accède ni au micro ni aux données des écouteurs.

1. Lancez la PWA en local. Dans **Push-to-talk**, repérez son origine exacte.
2. Depuis le dépôt, exécutez `python3 companion/bridge.py --origin http://localhost:5173` en remplaçant l’adresse par celle affichée. Sous Windows, utilisez `py -3` si nécessaire. Sur Mac, autorisez le terminal dans **Accessibilité**. La vérification de Teams peut demander un accès à System Events.
3. Choisissez une cible dans la PWA et collez le code à usage de cette session. Gardez-le confidentiel. Le navigateur peut demander une autorisation d’accès au réseau local.
4. Dans [Discord sur ordinateur](https://support.discord.com/hc/en-us/articles/211376518-Voice-Input-Modes-101-Push-to-Talk-Voice-Activated), activez « Appuyer-pour-parler » et affectez la touche choisie dans la PWA (F8, F9, F13, F14 ou F15). Si votre clavier ne la propose pas, lancez l’enregistrement du raccourci et utilisez le bouton visuel de la PWA. La touche est émise à l’échelle du système et peut avoir une autre affectation.
5. Pour [Teams](https://support.microsoft.com/en-au/teams/meetings/mute-and-unmute-your-mic-in-microsoft-teams), activez le raccourci de réactivation temporaire et laissez la réunion au premier plan, hors du chat. Utilisez le signal du boîtier si la calibration fonctionne. Le relais vérifie le processus actif et maintient Ctrl + Espace ou Option + Espace. Les touches de la PWA ne sont locales qu’à sa fenêtre. Les restrictions de Teams continuent de s’appliquer.

Utilisez uniquement une origine locale de confiance. Le relais refuse les autres origines, les requêtes sans code et les commandes hors liste. Une perte de signal libère les touches après environ 1,5 s. Arrêtez le relais avec Ctrl+C après usage. Vérifiez le comportement hors réunion avant de vous y fier. Les raccourcis natifs sont expérimentaux.
