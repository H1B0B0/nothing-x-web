# Find this device from a CMF watch

On Watch Pro (D395) and Watch Pro 2 (D398), open an existing owner session, then select **Montre → Retrouver cet appareil → Activer**. Keep the page visible. Use the watch's find-phone control to play a brief sound on the browser's current audio output, which may be headphones. The browser does not change system volume.

The [Gadgetbridge command table](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfCommand.java) and [shared watch handler](https://codeberg.org/Freeyourgadget/Gadgetbridge/src/branch/master/app/src/main/java/nodomain/freeyourgadget/gadgetbridge/service/devices/cmfwatchpro/CmfWatchProSupport.java) identify `005B 0001`. The [Watch Pro 2 protocol notes](https://github.com/joshuapassos/CMF-Watch-Pro-2-BLE-Protocol) corroborate that event. Nothing X 3.10.7 has a `findPhoneReceived` log site at ARMv7 offset `0x3f61694`. No model-specific evidence establishes this incoming format for Watch 3 Pro (D399), so its listener stays disabled.

Only a single byte `01` starts a chime and `00` stops it. The listener sends no command or acknowledgement. It runs alongside history and music events. Each chime lasts at most four seconds and has a peak gain of 0.035. Another chime requires a stop event and at least ten seconds between starts. The local stop button disarms the listener. Hiding the page or closing the session releases the audio context and clears consent.

Automated checks use simulated watches. Physical watch behavior and audio routing still need confirmation.
