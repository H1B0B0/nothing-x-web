# Nothing X Menu

Optional macOS 13+ menu bar app for [Nothing X Web](https://nothing-x.com/). The PWA handles Bluetooth. The menu displays the selected device’s batteries and offers noise control, Super Mic and walkie-talkie when available. It can’t change the microphone setting inside Teams or Discord.

## Installation

1. Download the [source archive](https://github.com/H1B0B0/nothing-x-web/archive/refs/heads/main.zip) and unzip it in Downloads.
2. In Terminal, run the command below. It builds the Swift sources for your Mac, signs the bundle locally and opens it from your user Applications folder. This requires Apple's command line tools. If missing, run `xcode-select --install`, finish the Apple installer and retry. No administrator access or package manager is required by the script.

```sh
sh ~/Downloads/nothing-x-web-main/mac/install.sh
```

3. Click the headphones icon in the menu bar, then **Copier le code d’association**. Keep the code private.
4. In the installed Chrome app, open **Réglages → Barre des menus Mac**, paste the code and select **Associer**. Allow local network access in Chrome if prompted. Keep the app open, even when minimized. Close duplicate browser tabs. The companion serves one window at a time.
5. For automatic startup, add **Nothing X Menu** to Login Items in System Settings. To update, quit the menu, move the previous app out of `~/Applications` and repeat the installation.

## Ear (3) during a call

Select Ear (3) as the Mac input and in the call app. Enable Super Mic and walkie-talkie before joining. In the menu, choose **Suivre l’activité en appel (30 min)** and grant the native app microphone access if you want sound detection. Audio monitoring can change the Bluetooth audio profile. Stop it from the same menu.

| Icon | What it means |
| --- | --- |
| Headphones | No sound monitoring or no compatible active device |
| Crossed microphone | macOS reports a muted Ear (3) input where supported |
| Waveform | Audio detected at the Ear (3) input |
| Microphone | Silence, which can occur with TALK held or released |
| Question mark | Waiting for fresh measurements |

The physical button and the mute status inside call apps are not exposed by these signals. A call ending is not reliably detectable. Stop monitoring when done. The meter stops after 30 minutes, on device or input change, when the link closes, on sleep or when walkie-talkie is disabled in the web app. Renamed devices without “Ear (3)” in the name may be unavailable.

## Local connection

The companion listens only on `127.0.0.1:49735`. It accepts WebSocket requests from `https://nothing-x.com` and the local test build at `http://127.0.0.1:49372`. Both sides prove knowledge of the pairing code using fresh challenges and HMAC-SHA256. The code stays in the Mac app’s user preferences and the browser’s local storage. **Renouveler le code** revokes existing codes. Use **Dissocier ce navigateur** to forget the link in the web app.

Only a session number, model, charge levels and supported audio settings go to the menu. The native meter uses AVFoundation power readings locally. It never saves or transmits audio or meter readings. The web app has no microphone permission.
