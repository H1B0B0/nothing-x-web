# Nothing X Web

Check the battery of each earbud and its case, switch between noise cancellation and transparency, and change EQ presets without reaching for your phone.

**[Open Nothing X Web](https://nothing-x.com/)** · [Device profiles](#device-profiles) · [Report an issue](https://github.com/H1B0B0/nothing-x-web/issues/new) · [Self-hosting](docs/deployment.md)

![Ear (3) dashboard showing sample battery levels, noise controls and equalizer presets in demo mode](docs/dashboard.webp)

This independent community project builds on [Ear (web)](https://github.com/radiance-project/ear-web). It is experimental and unaffiliated with Nothing. The current interface is in French.

## Setup guides

Find your model in the [English catalogue](https://nothing-x.com/devices/) or [French catalogue](https://nothing-x.com/fr/devices/). Each guide links directly to the right device profile in the app.

[Mac](https://nothing-x.com/mac/) · [Windows](https://nothing-x.com/windows/) · [Linux](https://nothing-x.com/linux/) · [Android](https://nothing-x.com/android/)

## Connect your device

1. Pair the device in your system’s Bluetooth settings. Use a recent Chrome version on macOS, Windows or Android, or Edge on desktop.
2. Open **Ajouter un appareil** (Add a device). Choose **Détecter par Bluetooth** to identify the model and finish through Fast Pair, or search the illustrated catalogue.
3. Choose **Connecter** and select the same device if the browser asks again. Identification and audio controls use separate Bluetooth services.

The dashboard opens once the device responds. A dash means the device hasn’t reported that value. You can try **Essayer la démo** in a browser before installing the app.

**Multiple devices.** Click **+** above the dashboard or the current audio device’s name to add another device. Select a bubble to switch views. Each audio device keeps its own connection and settings. The watch view shows battery and firmware when available. Disconnecting one device leaves the others connected.

[See the device switcher with simulated devices](docs/devices.webp) · [See the mini window](docs/mini.png)

**Finding a CMF watch.** Open **Ajouter un appareil → Montres CMF → Rechercher à proximité**. Wake the watch and select it in Chrome. The browser asks for permission before sharing a new device. Where supported, previously authorized watches appear with their picture. **À proximité** means the browser recently received an advertisement. **Déjà autorisée** only means the site has permission.

If the watch is missing, check Chrome’s Nearby devices permission on Android and try **Montre introuvable ? → Afficher tous les appareils Bluetooth**. Select only your watch. If another app or phone keeps it connected, temporarily close that app or turn off Bluetooth on the other phone. Keep your existing pairing. The app checks the name or model before reading the battery.

**First pairing on Watch Pro 2 (D398) · experimental.** Only proceed on a personal device with your own watch in pairing mode. A new pairing can replace the existing Nothing X association. If you want to keep it, skip this step. Choose **Associer ma montre → Envoyer la demande** and approve on your watch. The app verifies the exchange and checks the battery level. It leaves the clock and history alone. A watch already bound to another app may decline the request. Do not reset the watch to test this. See [pairing requirements and limitations](docs/research/watch-pairing.md).

**Returning to the watch.** The site stores a Watch Pro 2 pairing encrypted in this browser profile. With automatic reconnection enabled, selecting that watch opens its CMF session. A saved session stays open in the foreground. Hiding the app clears readings and listeners. Returning to the app can reopen the session without restarting any measurements. If the Bluetooth link drops, the visible app can try the same paired watch up to three times.

**Fermer la session** pauses access until you choose **Ouvrir ma session** or reconnect the watch. **Oublier sur cet appareil** removes that local pairing only. Clearing site data or changing browser profiles can also lose it. A browser grant created before this update may lack the first-pairing service. Use **Rechercher à proximité** once to grant access again.

**Automatic reconnection** uses a previously confirmed profile when the browser reports a single authorized, connected audio port. With multiple grants, select the device yourself. You can disable this under **Réglages → Reconnexion automatique**. Browsers do not expose the full system pairing list or the custom name of a serial port.

**Installation** is optional. Choose **Installer** to pin the app to the Dock, taskbar or home screen. After the first successful load, the interface works offline. Bluetooth still needs to be on. On supported desktop browsers, the mini window keeps battery levels and noise controls visible over other apps.

On an installed mobile PWA, pull down from the top of a connected device to refresh its readings while keeping the Bluetooth session open. A full page reload closes browser connections. If automatic reconnection is enabled, the app briefly retries a busy port and checks for delayed grants. It can restore a previously connected watch in the same window when the browser exposes its exact Bluetooth ID through `getDevices()`. A saved Watch Pro 2 pairing can also restore its CMF session. You need to re-enter any manual key. A manual disconnect stays in effect across reloads in that window.

Open **Réglages → État de l’application** to check the build ID and request updates. Updates activate after a complete offline download. An open window keeps its current session until you choose **Recharger l’application**. If an older installation has no version field, close all Nothing X Web windows and browser tabs, then open the installed app online.

### Audio sources and gestures

After the audio device reports that dual connection is on, open **Réglages → Sources Bluetooth**. Supported devices can list their remembered hosts. When a complete list identifies the active primary host, you can connect or disconnect a secondary host after confirmation. The panel reads the list again to confirm the result. Closing it clears the list. This feature is independent of the dashboard switcher for managing multiple accessories.

In **Commandes**, open **Guide des gestes** for the selected control. The CMF Buds Pro 2 (B172/B187) and Clip Pro (B189) have separate **Boîtier** and **Boîtier en appel** settings when those buttons are reported. Noise control gestures can cycle through two or three modes on supported models.

**Gestes par défaut** previews the assignments you can restore for a matching firmware. On supported earbuds you can also copy compatible actions between sides. The app checks the assignments before and after a group change. Fixed actions and phone services can still require Nothing OS.

### Audio status and volume

CMF Speaker S and M report single, stereo or party mode. Headphone Pro can show whether an Auracast source is connected. These controls show status only. Ear (2) and Ear can adjust the intensity of an existing Mimi profile. Compatible Ear (open) and CMF Clip Pro firmware may expose adaptive or enhanced volume respectively. Lower the playback level before enabling enhanced volume. See [model and version limits](docs/research/audio-v7.md).

### Find a connected device

Open **Réglages → Retrouver mon appareil**. The chime can be very loud. Move the headphones or earbuds away from everyone’s ears before confirming. Ear (1) rings both sides together. Other supported earbuds offer separate buttons. The app requests a stop after eight seconds, when the panel closes or when the page becomes hidden. A lost connection can prevent the stop from reaching the device. Keep it away from your ears until the sound has stopped.

**Réglages → Diagnostic audio** watches read responses for five seconds. The optional clipboard report contains the model code, read command numbers, labels and response statuses. A missing reply can also indicate a busy connection. This check never plays sound.

### Headphone settings and voice memos

**Réglages** offers an experimental idle timer on CMF Headphone Pro and Headphone (a). The connected headset selects automatic shutdown or standby. After a compatible reply you can set 30, 60, 120, 180 or 240 minutes. See [timer and audio limits](docs/research/audio-v8.md). Headphone (1) Pro can expose detail enhancement with three levels. Incompatible processing modes limit the available choices.

Opening **Réglages** on Ear (3) requests the case version separately from the earbuds. A compatible response adds the case version and, when reported, its controller version. The web app never installs firmware. The request runs outside the initial connection sequence. Live low-latency, hearing profile and spatial updates are documented in [audio events](docs/research/audio-events.md).

With Ear (3) or Ear (3a), **Réglages → Note vocale locale** records up to 60 seconds after you press **Enregistrer une note**. Chromium may briefly open your default input for permission. Recording requires one identifiable microphone for that model. A device request never starts recording by itself. Hiding the page while recording discards the unfinished note. Download a WebM before closing settings to keep it. The PWA does not upload recordings or sync with Essential Space.

[Ear (note)](https://us.nothing.tech/products/ear-note) uses Nothing’s separate Essential app for setup and recording. Select the B191 profile for the official store links. The optional web check requests only the battery and version. Keep the existing pairing to protect recordings on the case.

### Bass boost

On supported devices, **Égaliseur → Boost Bass** adjusts bass enhancement independently of the EQ preset. Select a number to enable it at that strength or use the switch to turn it off. Ear (3) has five levels. CMF Clip Pro, Headphone (a) and the B195 and B197 revisions have two active levels. On CMF Speaker S and M, the experimental switch in **Réglages** preserves the intensity returned by the speaker. While active, choose one of five levels. A missing or zero intensity disables the switch. The control waits for the device to report its setting. Spatial audio on Headphone (1) and long battery life mode on CMF Clip Pro can block activation.

### EQ profiles and QR images

Tap **Égaliseur personnalisé** in **Réglages** or the mobile **Égaliseur** panel to edit bass, mids and treble on compatible models. Tap it again to return to the last preset confirmed by that device in the current session. If the device connected with custom EQ already on, the first available preset is used until you select another one.

On supported eight-band devices, open **Réglages → Égaliseur avancé → Mes profils et QR codes**. Save up to 20 presets per model locally, import an EQ QR image or download your current curve as a PNG. Import only previews the values. Review the bands and choose **Appliquer** to write them. The QR contains your profile name, band values and the factory Bluetooth model name. Images stay on this device. Compatibility with the Android app still needs testing on physical devices.

Use the pencil beside a saved profile to rename it in place. A rename keeps both curves on Headphone (1) Pro. After **Créer le QR**, choose **Partager le QR** to open the system share sheet if your browser supports sharing PNG files. **Télécharger le PNG** remains available. The recipient can read the profile name, model and EQ values.

**Explorer des profils** compares four original curves against the current band gains. On editable models, load a curve into the editor and review it before applying it. Headphone (1) Pro compares the main curve. Its local library also supports QR profiles with a main curve and four precision bands. Both curves survive editing, undo, local save and re-export. The chart estimates the frequency response. See [EQ editor limits](docs/research/eq-v8.md). Writing them to the headset remains disabled because they share gain compensation.

On CMF Speaker S and M, **Mode nuit** requires a valid timer reply. Enabling it preserves the reported duration. Choose no timer, 30 minutes or whole hours up to 12. The virtual audio control requires night mode and bass boost to be off. Returning to normal clears the timer. Turn off spatial audio and bass enhancement before enabling night mode.

### Activity and heart rate

**On the watch.** To take a measurement now, open Heart Rate on the watch and hold still. See [Nothing’s instructions](https://support.nothing.tech/hc/en-us/articles/26185072407569-How-do-I-monitor-my-heart-rate-with-the-watch). The web app cannot start the optical sensor remotely on a Watch Pro 2.

**From a browser.** Open [nothing-x.com](https://nothing-x.com) in Chrome on Android, macOS or Windows and select the watch. Installation is optional. [Web Bluetooth](https://developer.chrome.com/docs/capabilities/bluetooth) requires a secure context and a device grant. Safari on iOS and Firefox currently lack this API. Pairing in the system Bluetooth menu alone does not grant the site access.

**Direct readings.** The app checks which services the browser makes visible before offering **Lire le pouls** or **Revérifier le direct**. It only requests heart rate after you tap. When a stream is available, a rolling graph shows up to 60 readings. If notifications fail or remain silent for three seconds, the app can ask a readable sensor for a single value. A denied permission ends the attempt. The readings clear when you stop, switch watches, hide the page or go ten seconds without a valid sample. The app never saves or uploads them. Some [Watch Pro 2 firmware](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol/blob/c1e5993fffe40385bdf5e3967abaa0c25293d8f3/README.md#L49-L52) exposes only private CMF health data.

**Watch Pro 2 without a standard heart rate stream.** If the [owner session](#experimental-watch-controls) has not opened yet, choose **Accéder au pouls CMF**. In **Mes mesures**, tap **Écouter le pouls CMF**. Then open **Fréquence cardiaque** on your watch and hold still until you see a number in bpm. The app listens for a new timestamped reading for up to 90 seconds. If the number appears only on your wrist, tap **Synchroniser mes mesures** and confirm the transfer.

**Daily dashboard.** In an [owner session](#experimental-watch-controls), choose **Mes mesures → Synchroniser mes mesures** or **Santé → Lire mon historique**. Review the warning first. A transfer can consume records that another app has yet to receive. New readings accumulate during the session. An empty sync leaves earlier readings visible.

The dashboard dates the latest ordinary reading separately from resting pulse and workouts. Choose a day and move the slider to inspect individual samples. Sleep stages, activity, oxygen, stress, workouts and routes appear when available. Only the latest transfer can include GPS points. Uncheck the GPS box to drop the coordinates and keep the other measurements. Closing the session clears the dashboard.

**Automatic monitoring.** In **Santé**, use **Vérifier** for heart rate, oxygen or stress. Changing a switch reads the setting again, asks the watch to change it, then verifies the result. The watch schedules its own measurements. See [Nothing’s monitoring instructions](https://support.nothing.tech/hc/en-us/articles/26526009550993-How-do-I-set-up-health-monitoring-on-Watch-Pro-2).

**During a Watch Pro 2 workout.** Start the workout on the watch. In **Santé → Pouls en séance · Expérimental**, choose **Suivre la séance** to listen for reports, or **Lire le pouls de la séance** to request a single snapshot. Compatible reports contain heart rate, steps, distance and calories. The time shown is the browser's receipt time. The PWA never starts a workout, enables phone GPS or polls in the background. The watch may require a linked workout before it sends data. Switching sections stops listening. Values clear after ten seconds without data.

**From a file.** Open **Montres CMF → Activité · Fichiers locaux** without a connection or key. Choose **Pouls · Séance TCX** for a single exported workout with timed heart rate samples, including indoor sessions without GPS. A GPX track displays a route without remote map tiles, skipping distances and times between separate segments. For [decoded CMF records](docs/research/README.md#local-activity-and-live-pulse), select the original watch and record type. All three profiles retain the latest daily counter and only show measurements with known units. Closing the panel discards the results.

### Experimental watch controls

A recognised CMF Watch Pro, Watch Pro 2 or Watch 3 Pro exposing the command service can show **Réglages CMF**. Watch Pro 2 can use the experimental pairing flow above. All three models also support manual entry of a 32-digit hexadecimal association key you already own. Bluetooth permission alone cannot supply it. The PWA does not save manually entered keys. Never share a key or include it in a report. Use a trusted build. Hiding the page or switching watches ends the active session. Folding **Réglages CMF** keeps a saved Watch Pro 2 session open. A manual session ends when you fold the panel or after 15 minutes.

**Privacy.** Opening the experimental session does not search for a city or copy phone contacts. A weather search sends the city name to [Open-Meteo](https://open-meteo.com/). Selecting a result sends its rounded coordinates and time zone to that service. It can see your IP address. Review the forecast before sending it to the watch. Weather data by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Self-hosters should check the [API terms](https://open-meteo.com/en/terms) before commercial use.

When the controls appear, use **Montre** for settings and quick actions, **Écran** for compatible watch faces and widgets, **Outils** for personal lists and weather, and **Santé** for measurements. Switching sections discards unsaved edits. Synced measurements stay in memory until the session closes. **Lire sur la montre** reads one setting. The app checks for concurrent edits and verifies changes to compatible alarm lists, favourites, reminders, wrist wake, call reminders and sports order.

| Watch | Additional controls in an owner session |
| --- | --- |
| Watch Pro and Watch Pro 2 | Change alarm weekdays, duplicate or remove compatible alarms, send a local message and use simple Do Not Disturb. |
| Watch Pro 2 and Watch 3 Pro | Edit existing quick replies, manage task reminders and world clocks, set sleep duration, review existing cycle preferences and list compatible faces. |
| Watch Pro 2 | Reorder home screens, replace same-size widgets and toggle loop scrolling. |
| Watch 3 Pro | Set quiet hours, pulse interval and advanced sleep monitoring. Configure the crown, wrist rotation and shake in supported contexts. Read compatible widget layouts, screen resolution and the active and quiet periods for movement and hydration reminders. |

- On any of the three CMF watches, opt in under **Montre → Retrouver cet appareil**. The watch can then request a [four-second chime](docs/research/watch-finder.md) while the PWA is visible. The sound follows your active audio output, which may be your headphones. If the watch asks to connect to the app, check whether the PWA received a request. Its CMF session cannot confirm the phone icon on the watch.
- **Montre → Notification de test** sends a fixed message. Confirm that you can see it before enabling audio battery alerts for the current watch session. These cover crossing 20% and reaching full charge. The browser has no access to notifications from other apps.
- On Watch Pro 2 and Watch 3 Pro, **Outils → Importer un calendrier** previews selected .ics appointments as one-time watch reminders. You can load the file before opening the owner session. **Rappels** exports upcoming one-time reminders. This does not synchronize the watch calendar.
- **Santé** shows trends over 7 or 30 days when history is available. You can export local CSV summaries without GPS. Keep the files private. See [health limits](docs/research/history-v8.md) and [watch controls](docs/research/watch-v8.md).

Availability depends on the records returned by your watch. On supported phones, you can import a single contact you select. Review its name and number before sending it. Entering weight in pounds converts it to kilograms. Sending your age, height, weight and sex replaces the watch profile after confirmation. The local player handles only audio files you open here. Check units, health monitoring and goals on the watch after sending them.

**A read timed out?** Other controls remain available. The app ignores a delayed reply and holds off on the same request until that reply arrives or you reopen the session. A failed history stream needs a fresh session. With automatic reconnection enabled, a paired Watch Pro 2 can reopen it once without repeating the transfer.

**Watch Pro 2 battery missing?** [Bluetooth can report 100% even as the battery drains](https://nothing.community/d/26298-cmf-watch-pro-2-battery-percentage-not-showing-correctly-on-google-pixel-6). During a session the dashboard waits for a [CMF battery report](docs/research/watch-pairing.md#after-pairing) before showing a percentage. Choose **Réessayer la lecture de la batterie** to check again. Refreshing the watch also requests a new CMF reading when the session is idle. With partial access you can still try watch settings and measurement sync. The phone icon on the watch may stay red even while the watch answers the PWA.

**Paired but waiting for measurements?** Keep the saved association and choose **Ouvrir ma session** if needed. Choose **Synchroniser mes mesures** to request history. A watch can finish a transfer with no new records, especially if another app has already synced them. **Détails du transfert** shows which messages arrived. The app never treats the transfer header alone as a pulse measurement.

**Clock warning.** [Some Watch Pro 2 firmware](docs/research/watch-pairing.md#after-pairing) needs a time update in each session. The PWA never sets the time automatically. [Gadgetbridge reports](https://gadgetbridge.org/gadgets/wearables/nothing/#cmf-watch-pro-2) that moving a Watch Pro 2 backwards can cause a factory reset. Skip this step if the watch is ahead, the date or time zone differs, you cannot verify the seconds, or you cannot accept data loss.

If you choose **Comparer les heures**, note the watch time at the instant you tap. Enter those six digits in 24-hour format (HHMMSS). The Watch Pro 2 check requires a lag of 5 seconds to 5 minutes. This margin accounts for rounding and Bluetooth delays and cannot guarantee a safe write. It depends on your observation. Only **Synchroniser l’heure** and a separate confirmation send the current device time.

**Santé → Lire mon historique** asks for a separate confirmation. A transfer may affect what another app can sync later. Keep the page visible. The app groups compatible records by local day and discards results on session close. Missing or unexpected records can make totals incomplete. Supported workout summaries include duration, heart rate and energy. Some records also carry training load or running metrics. GPS records are discarded by default. Check the route option before reading history to enable local GPX export. Downloaded files can reveal locations and times and remain on disk. The summaries are for personal reference only.

These paths have been tested against simulated watches. See the [protocol notes and model limits](docs/research/README.md#experimental-owner-session) before using them on hardware.

### Photo watch faces

Choose **Ajouter un appareil → Montres CMF → Créer un cadran photo** with or without a connected watch. Select the watch, crop a local photo and export a PNG at its display resolution. The clock overlay is a preview. Watch Pro 2 additionally offers an experimental BIN background with a thumbnail. The standalone editor runs offline and keeps the photo local.

Inside a Watch Pro 2 owner session, **Écran → Installer un cadran photo · Essai** can attempt a direct Bluetooth transfer with a free slot and a fresh CMF battery reading of at least 30%. Check free space directly on the watch because the list can omit sideloaded faces. Choose a non-sensitive image. The pixels have no application-layer encryption. Keep the PWA visible until the watch confirms the new face. This flow has only been simulated. Interruptions can leave an incomplete face. No arbitrary binary upload or deletion is offered.

### Watch diagnostics

On a connected CMF watch, choose **Diagnostic Bluetooth → Vérifier les services**. The report lists the command, pairing, watch face and heart rate channels exposed to the browser. The check inspects GATT properties without reading measurements, subscribing or opening a private session. **Copier le bilan** copies the model code, service statuses and standard heart rate flags only. The report excludes device names, addresses, keys and health data. If a service shows **Accès refusé**, use **Choisir une montre** to grant access again.

### Quick controls and Ear (3) calls

On Mac and Windows, use **Mini-fenêtre** to float the controls above your call in browsers with Document Picture-in-Picture. **Menu rapide** also opens inside the app from the PWA title bar or shortcut menu where supported. No additional software is required.

With Ear (3) connected, choose **Appel · suivi micro** to enable Super Mic and walkie-talkie and show an audio activity indicator. If Chrome reports a switch to an Ear (3) default input or hands-free route, the app may offer this action automatically. You can turn suggestions off or enable background alerts in **Réglages**. Browsers can hide device labels until microphone permission is granted. They do not report the start or end of Teams or Discord calls.

**Son détecté** means the browser received sound. **Silence** can occur with TALK held or released. Neither reading confirms whether a call app is muted. Choose **Fin d’appel** to restore your previous settings before disconnecting. Closing the mini window stops the meter and leaves the hardware settings in place to avoid unexpectedly opening your microphone.

[Preview the floating call indicator with simulated input](docs/call.png)

## Device profiles

| Family | Models in the catalogue |
| --- | --- |
| Nothing earbuds | Ear (1), Ear (2), Ear (3), Ear, Ear (a), Ear (3a), Ear (stick), Ear (open), Ear (note) (experimental, read-only) |
| Nothing headphones | Headphone (1), Headphone (a), Headphone (1) Pro |
| CMF audio | Buds, Buds Pro, Buds Pro 2, Buds 2, Buds 2a, Buds 2 Plus, Clip Pro, Neckband Pro, Headphone Pro, Buds Neo (experimental) |
| CMF speakers | Speaker S and Speaker M (experimental) |
| CMF watches | Watch Pro, Watch Pro 2 and Watch 3 Pro (standard Bluetooth data and experimental owner controls) |

[Read the Android interoperability notes](docs/research/README.md) or [compare the capability tables by model](docs/research/coverage.md). The web client uses standard watch battery and device information services when present. Private controls require the optional owner session. First pairing and photo transfer are experimental and limited to Watch Pro 2.

On supported audio models, **Réglages** includes custom EQ, spatial audio, codec preference and an ear tip fit test. Some options appear only after a compatible reply. The hearing profile switch uses a profile already configured in Nothing X.

A profile describes the controls the app can request. Actual support depends on hardware and firmware. Examples include case LED colours on Ear (1), Super Mic and walkie-talkie settings on Ear (3), and case dial gestures on CMF Buds Pro 2. Fast Pair colour detection requires a known product ID. Manual selection shows a representative photo.

Audio controls use [Web Serial over Bluetooth Classic](https://developer.chrome.com/blog/serial-over-bluetooth/). Use [Chrome 138 or later on Android](https://developer.chrome.com/release-notes/138/). Safari and Firefox lack the required audio transport.

## Privacy and troubleshooting

Commands travel directly between your browser and your device. There are no accounts or analytics. Preferences and the last confirmed product profile stay in your browser. The optional Ear (3) meter requests microphone access only when you choose to start it. The browser may briefly open your default input to identify the available microphones. Only an identified Ear (3) input is analysed. The meter runs locally for up to 30 minutes and never records or transmits audio.

If the connection stalls, close other control apps, reconnect in your system’s Bluetooth settings and choose **Resélectionner dans le navigateur**. Include your model, browser, OS, firmware if known, and the connection counters in [a bug report](https://github.com/H1B0B0/nothing-x-web/issues/new). Please leave out personal identifiers and raw Bluetooth captures.

### Share a compatibility result

[Report a test on your own device](https://github.com/H1B0B0/nothing-x-web/issues/new?template=device-compatibility.yml). A working feature is useful too. Describe one feature, how you tested it and what changed on the device. Include the model, firmware if known, browser and OS. The same form is linked from **Diagnostic audio** and **Diagnostic Bluetooth**. It opens without device data. Review any summary before pasting it into a public issue. Omit health values, locations, QR codes and pairing information.

## Development

Use Node.js 24 and npm. The app uses React, TypeScript, Vite and Tailwind CSS.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. To test the installable build, run `npm run build` followed by `npm run preview`.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:compat
npm run test:e2e
```

Use `npm run test:cmf` for the [community protocol checks](docs/research/watch-interop.md). The suite uses local examples and simulated devices. It needs no physical watch, credentials, account or Bluetooth radio. GitHub Actions also exercises the watch interface with a simulated Bluetooth connection in Chrome on Windows and macOS.

For a new model, include the model code and which controls you verified on hardware. See [device profiles](src/device/models.ts), [Fast Pair IDs](src/device/variants.ts), [Bluetooth commands](src/device/settings.ts) and [the connection lifecycle](src/device/useDevice.ts).

## Credits and licence

A huge thank you to the team behind [Ear (web)](https://github.com/radiance-project/ear-web). Their work on the original interface and Bluetooth connection flow gave us a starting point. Their reverse engineering of the protocol, device identifiers, model-specific commands and gestures made it possible to bring these controls to the web.

Special thanks to [@Lisra-git](https://github.com/Lisra-git), who made the [first Ear (web) commit](https://github.com/radiance-project/ear-web/commit/e512d8b079b937c9178109a45cf824ffd5eb7bf9), RapidZapper for the original idea and backend work, [Bendix (@mrbrickstar)](https://github.com/mrbrickstar) for the original frontend, and everyone who contributed to [Ear (web)](https://github.com/radiance-project/ear-web/graphs/contributors). Please check out [their app](https://earweb.bttl.xyz/) and give the project a star if you find it useful.

Thanks to the maintainers and contributors of [Gadgetbridge](https://gadgetbridge.org/gadgets/wearables/nothing/), [CMF Watch Client](https://nothing.community/d/65469), [CMF Companion](https://github.com/StoneHub/CMF-Companion), [CMF Watch Utils](https://cmf.arnv.dev/) and [Joshua Passos’s protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol) for publishing watch formats, test cases and hardware observations.

Code is licensed under [AGPL v3](LICENSE). Product imagery, trademarks, icons and fonts retain their respective rights. See [third-party sources and licences](THIRD_PARTY.md).
