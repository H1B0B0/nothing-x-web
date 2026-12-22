"""Experimental, one-shot macOS shortcut for an Ear (3) assistant request."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from threading import Timer

from talk_packetlogger import records, short_message

LOGGER = Path("/Applications/PacketLogger.app/Contents/Resources/packetlogger")
KEYS = ("F8", "F9", "F13", "F14", "F15")


def rfcomm(body):
    """Recognize only complete, short RFCOMM UIH frames."""
    if len(body) < 4 or (body[1] & 0xEF) != 0xEF or not body[2] & 1:
        return None
    start = 4 if body[1] & 0x10 else 3
    if len(body) != start + (body[2] >> 1) + 1:
        return None
    return body[start:-1]


class EarSession:
    """Require the model and hands-free negotiation on the same connection."""
    def __init__(self):
        self.ears = set()
        self.channels = {}

    def reset(self, handle):
        self.ears.discard(handle)
        self.channels.pop(handle, None)

    def packet(self, packet):
        message = short_message(packet)
        if not message:
            return
        handle, cid, _, body = message
        if cid < 0x40:
            return
        if body.startswith(b"\x09") and b"Nothing Ear (3)" in body:
            self.ears.add(handle)
            return "model"
        command = rfcomm(body)
        if command is None:
            return
        channel = (cid, body[0] >> 2)
        if command.startswith(b"AT+BRSF="):
            self.channels[handle] = channel
            return "hfp"
        if handle not in self.ears or self.channels.get(handle) != channel:
            return
        if command == b"AT+BVRA=1\r":
            return "on"
        if command == b"AT+BVRA=0\r":
            return "off"


def replay(path):
    """File analysis never has a keyboard output or access to the live reader."""
    session = EarSession()
    start = None
    events = []
    with path.open("rb") as stream:
        for stamp, kind, packet in records(stream):
            if kind == "disconnect":
                session = EarSession()
            elif kind == 1 and len(packet) >= 5 and packet[0] in (3, 5) and packet[2] == 0:
                session.reset(int.from_bytes(packet[3:5], "little") & 0xFFF)
            elif kind == 3:
                action = session.packet(packet)
                if action == "model":
                    start = stamp
                elif action in ("on", "off"):
                    events.append((round(stamp - start, 3), int(action == "on")))
    return events


def received(line):
    """Accept only PacketLogger nhdr received ACL packets with a matching handle."""
    if len(line) > 2048:
        return
    match = re.search(rb"\b0x([0-9a-fA-F]{4})\s+RECV\s+([0-9a-fA-F\s]+)$", line)
    if not match:
        return
    try:
        packet = bytes.fromhex(match[2].decode("ascii"))
    except ValueError:
        return
    if len(packet) >= 8 and int(match[1], 16) == int.from_bytes(packet[:2], "little") & 0xFFF:
        return packet


def tap(key, code):
    try:
        key(code, True)
        time.sleep(0.08)
    finally:
        key(code, False)


def watch(lines, press=None, on_ready=None):
    session = EarSession()
    last = -float("inf")
    count = 0
    ready = False
    for line in lines:
        if b"Disconnected from OS X Device" in line:
            break
        packet = received(line)
        if packet is None:
            continue
        action = session.packet(packet)
        if action in ("model", "hfp"):
            handle = int.from_bytes(packet[:2], "little") & 0xFFF
            if handle in session.ears and handle in session.channels:
                if ready:
                    print("Nouvelle connexion. Relancez le test.")
                    break
                ready = True
                if on_ready:
                    on_ready()
                print("Ear (3) identifiés. Maintenez TALK une seconde hors appel.", flush=True)
        if action == "off":
            print("Demande de désactivation de l’assistant reçue.", flush=True)
        if action != "on":
            continue
        now = time.monotonic()
        if now - last < 0.6:
            continue
        last = now
        count += 1
        print(f"Demande d’assistant · {count}", flush=True)
        if press:
            press()
    return count


def live(key_name):
    if sys.platform != "darwin" or os.geteuid() == 0:
        sys.exit("Utilisez le Terminal sur Mac avec un compte standard, sans sudo.")
    if not LOGGER.is_file():
        sys.exit("Copiez PacketLogger.app depuis Hardware dans /Applications puis réessayez.")
    if subprocess.run(["/usr/bin/codesign", "--verify", "-R=anchor apple", str(LOGGER)],
                      capture_output=True).returncode:
        sys.exit("Signature Apple de PacketLogger non vérifiée. Test annulé.")
    press = None
    if key_name:
        from bridge import native_keys
        bindings, key, _ = native_keys()
        code = bindings["Discord/" + key_name]
        if len(code) != 1:
            sys.exit("Touche non prise en charge.")
        def press():
            tap(key, code[0])
        print(f"Une impulsion {key_name} par demande d’assistant, quelle que soit la fenêtre active.")
    else:
        print("Test visuel uniquement. Aucune touche envoyée.")
    print("Reconnectez les Ear (3) au Mac. Attendez la confirmation. Ctrl+C pour arrêter.", flush=True)
    with subprocess.Popen([str(LOGGER), "convert", "-s", "-f", "nhdr"],
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
        def hint():
            print("Si les Ear (3) ne sont pas identifiés, vérifiez la reconnexion et le profil Apple.", flush=True)

        timer = Timer(20, hint)
        timer.start()
        try:
            watch(process.stdout, press, timer.cancel)
        finally:
            timer.cancel()
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    process.kill()
    print(f"Flux PacketLogger arrêté (code {process.returncode}).")
    print("Si le flux est indisponible, vérifiez le profil Apple et les droits de PacketLogger. Aucun sudo.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--lecture", type=Path, help="Fichier .pklg hors ligne, aucune touche envoyée")
    mode.add_argument("--touche", choices=KEYS, help="Impulsion clavier globale de 80 ms en direct")
    args = parser.parse_args()
    try:
        if args.lecture:
            events = replay(args.lecture)
            print("Ear (3) · demandes d’assistant après identification du modèle")
            for elapsed, value in events[:30]:
                print(f"+{elapsed:.3f} s · AT+BVRA={value}")
            print(f"Activations {sum(v for _, v in events)} · désactivations {sum(not v for _, v in events)}")
            if not events:
                print("Aucune commande reconnue. Incluez la reconnexion Bluetooth dans la capture.")
        else:
            live(args.touche)
    except KeyboardInterrupt:
        print("Test arrêté.")
    except (OSError, ValueError) as error:
        sys.exit(f"Diagnostic impossible ({type(error).__name__}). Vérifiez le fichier et PacketLogger.")


if __name__ == "__main__":
    main()
