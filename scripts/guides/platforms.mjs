export const platforms = {
  mac: {
    name: "Mac",
    en: {
      intro:
        "Connect Nothing and CMF earbuds or headphones to macOS, adjust their sound in Chrome and keep the controls in your Dock.",
      pair: "Open Apple menu → System Settings → Bluetooth. Put your device in pairing mode and click Connect next to its name.",
      browser:
        "Use a recent Google Chrome or Microsoft Edge. If macOS asks for Bluetooth access, check System Settings → Privacy & Security → Bluetooth for your browser.",
      install:
        "Choose Installer in Chrome. Open the installed app, then Control-click its Dock icon and select Options → Keep in Dock.",
      question: "Can I use Safari’s Add to Dock?",
      answer:
        "Safari can open the interface, but it lacks Web Serial over Bluetooth Classic. Install from Chrome instead and use the same Chrome profile that you granted access to.",
      menu: "Open Mini-fenêtre in Chrome to keep the controls above your call. On Ear (3), choose Appel · suivi micro for a local sound indicator. A switch to a hands-free audio device may trigger a suggestion. The web app cannot detect every call or confirm mute from silence.",
    },
    fr: {
      intro:
        "Connectez vos écouteurs ou votre casque Nothing ou CMF à macOS, réglez le son dans Chrome et gardez les commandes dans le Dock.",
      pair: "Ouvrez le menu Pomme → Réglages Système → Bluetooth. Placez l’appareil en mode jumelage et cliquez sur Connecter en face de son nom.",
      browser:
        "Utilisez une version récente de Chrome ou Microsoft Edge. Si macOS demande l’accès Bluetooth, vérifiez l’autorisation du navigateur dans Réglages Système → Confidentialité et sécurité → Bluetooth.",
      install:
        "Cliquez sur Installer dans Chrome. Ouvrez l’application, puis faites un clic secondaire sur son icône dans le Dock et choisissez Options → Garder dans le Dock.",
      question: "Puis-je utiliser Ajouter au Dock depuis Safari ?",
      answer:
        "Safari ouvre l’interface, mais ne prend pas en charge Web Serial sur Bluetooth classique. Installez l’application depuis Chrome avec le profil auquel vous avez accordé l’accès.",
      menu: "Ouvrez la mini-fenêtre dans Chrome pour garder les commandes au-dessus de votre appel. Sur Ear (3), choisissez Appel · suivi micro pour afficher l’activité sonore. Un changement de profil audio peut déclencher une suggestion. La PWA ne détecte pas tous les appels et le silence ne confirme pas une coupure.",
    },
  },
  windows: {
    name: "Windows",
    en: {
      intro:
        "Control Nothing and CMF audio on a Windows PC using Edge or Chrome and pin the installed app to your taskbar.",
      pair: "On Windows 11, open Settings → Bluetooth & devices → Add device → Bluetooth. Put your headset or earbuds in pairing mode and select their name.",
      browser:
        "In a current Edge or Chrome window, select the paired Bluetooth device in the browser prompt. If you have a work PC, site permissions for serial ports may be managed by your organisation.",
      install:
        "Choose Installer or open the Apps menu in Edge to install this site. Find Nothing X Web in Start, right-click the app and choose Pin to taskbar.",
      menu: "Use Mini-fenêtre in Edge or Chrome for floating controls. If the taskbar shortcut menu lists Menu rapide, use it to reopen the controls. On Ear (3), Appel · suivi micro starts walkie-talkie and a local sound indicator. Silence alone does not confirm mute.",
      question: "Why does Windows play music while the controls are offline?",
      answer:
        "Audio output and the control port are separate connections. Close any other Nothing X Web windows, select your device in Add a device and allow the Bluetooth port in Edge or Chrome.",
    },
    fr: {
      intro:
        "Pilotez vos appareils audio Nothing et CMF sur PC avec Edge ou Chrome et épinglez l’application à la barre des tâches.",
      pair: "Sous Windows 11, ouvrez Paramètres → Bluetooth et appareils → Ajouter un appareil → Bluetooth. Mettez votre casque ou vos écouteurs en mode jumelage et sélectionnez leur nom.",
      browser:
        "Dans Edge ou Chrome à jour, sélectionnez l’appareil associé dans la fenêtre du navigateur. Sur un PC professionnel, votre organisation peut gérer les autorisations des ports série.",
      install:
        "Choisissez Installer ou passez par le menu Applications d’Edge. Retrouvez Nothing X Web dans Démarrer, faites un clic droit et choisissez Épingler à la barre des tâches.",
      menu: "Ouvrez la mini-fenêtre avec Edge ou Chrome. Si le menu de la barre des tâches propose Menu rapide, utilisez ce raccourci pour retrouver les commandes. Sur Ear (3), Appel · suivi micro active le talkie-walkie et affiche l’activité sonore. Le silence seul ne confirme pas la coupure.",
      question: "Pourquoi Windows diffuse-t-il la musique sans afficher les réglages ?",
      answer:
        "Le son et les commandes utilisent des connexions distinctes. Fermez les autres fenêtres de Nothing X Web, cliquez sur Ajouter un appareil et autorisez le port Bluetooth dans Edge ou Chrome.",
    },
  },
  linux: {
    name: "Linux",
    en: {
      intro:
        "Use Nothing X Web on Linux to read battery levels and change EQ presets when your browser and Bluetooth stack expose a serial connection.",
      pair: "Start pairing on the headphones or earbuds. In GNOME Settings → Bluetooth or Plasma System Settings → Bluetooth, add the device and confirm that it connects.",
      browser:
        "Try a current desktop Chrome build with Web Serial. Bluetooth Classic RFCOMM availability varies by distribution and browser packaging. Test before installing the app.",
      install:
        "If Chrome offers Installer, install from the address bar. Open Nothing X Web from the desktop app launcher or keep a bookmark in the browser profile you authorised.",
      question: "Why is the device missing from the port chooser?",
      answer:
        "Check that the browser package can access system Bluetooth and supports Web Serial. Some sandboxed packages restrict Bluetooth services. If no compatible port appears, the web app cannot control the device on that setup.",
    },
    fr: {
      intro:
        "Sous Linux, consultez la batterie et changez de profil d’égaliseur si le navigateur et la pile Bluetooth exposent une connexion série.",
      pair: "Mettez le casque ou les écouteurs en mode jumelage. Dans les paramètres Bluetooth de GNOME ou de KDE Plasma, ajoutez l’appareil et vérifiez sa connexion.",
      browser:
        "Essayez une version récente de Chrome avec Web Serial. La prise en charge de Bluetooth classique RFCOMM dépend de la distribution et du paquet du navigateur. Testez avant d’installer.",
      install:
        "Si Chrome le propose, cliquez sur Installer dans la barre d’adresse. Ouvrez ensuite Nothing X Web depuis le lanceur du bureau ou conservez un favori dans le profil autorisé.",
      question: "Pourquoi l’appareil n’apparaît-il pas dans la liste des ports ?",
      answer:
        "Vérifiez que le paquet du navigateur prend en charge Web Serial et peut accéder au Bluetooth du système. Certains paquets isolés limitent cet accès. Sans port compatible, les commandes web restent indisponibles.",
    },
  },
  android: {
    name: "Android",
    en: {
      intro:
        "Check your Nothing or CMF battery levels on a phone, choose an EQ preset in Chrome and add the app to your home screen.",
      pair: "Open Android Bluetooth settings, put your device in pairing mode and select Pair new device. The menu may be under Connected devices or Connections.",
      browser:
        "Use Chrome 138 or later on Android. Open this site directly in Chrome and allow Nearby devices access if Android requests it. In-app browsers may not offer the Bluetooth chooser.",
      install:
        "Open the Chrome menu, tap Add to Home screen and select Install. Reopen the app from its icon with Bluetooth turned on.",
      question: "What if the official Nothing X app is already connected?",
      answer:
        "If the port stays busy, close the other controller temporarily. Keep the device paired in Android settings, then retry in Chrome. Switching to another app can pause a browser session.",
    },
    fr: {
      intro:
        "Vérifiez les batteries de vos appareils Nothing et CMF sur téléphone, changez l’égalisation dans Chrome et ajoutez l’application à l’écran d’accueil.",
      pair: "Ouvrez les paramètres Bluetooth d’Android, activez le jumelage sur votre appareil et choisissez Associer un appareil. Le menu peut se trouver dans Appareils connectés ou Connexions.",
      browser:
        "Utilisez Chrome 138 ou plus récent sur Android. Ouvrez directement le site dans Chrome et autorisez les appareils à proximité si Android le demande. Les navigateurs intégrés peuvent masquer le sélecteur Bluetooth.",
      install:
        "Dans le menu de Chrome, appuyez sur Ajouter à l’écran d’accueil puis Installer. Lancez l’application depuis son icône avec le Bluetooth activé.",
      question: "Et si l’application officielle Nothing X est déjà connectée ?",
      answer:
        "Si le port est occupé, fermez temporairement l’autre application de contrôle. Gardez l’association dans les réglages Android et réessayez dans Chrome. Le passage à une autre application peut suspendre la session du navigateur.",
    },
  },
}
