"""Raccourcis macOS expérimentaux pour les Ear (3)."""
import argparse
import os
import platform
import plistlib
from pathlib import Path
import re
import signal
import subprocess
import sys
import time
from threading import RLock, Thread, Timer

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


class KeyOutput:
    """A second activation can end a hold even if no assistant-off ever arrives."""

    def __init__(self, key, code, name, mode="impulsion", limit=10):
        self.key = key
        self.code = code
        self.name = name
        self.mode = mode
        self.limit = limit
        self.lock = RLock()
        self.timer = None

    def press(self):
        if self.mode == "impulsion":
            tap(self.key, self.code)
            return
        with self.lock:
            if self.timer is not None:
                if self.mode == "bascule":
                    self.release("second appui")
                return

            def expire():
                with self.lock:
                    if self.timer is timer:
                        self.release("limite de sécurité")

            timer = Timer(self.limit, expire)
            timer.daemon = True
            self.timer = timer
            try:
                self.key(self.code, True)
                timer.start()
            except BaseException:
                self.release("interruption")
                raise
            hint = "micro ouvert" if self.mode == "micro" else "nouvel appui pour relâcher"
            print(f"{self.name} maintenue · {hint}", flush=True)

    def release(self, reason="arrêt du flux"):
        with self.lock:
            if self.timer is None:
                return
            self.timer.cancel()
            self.key(self.code, False)
            self.timer = None
            print(f"{self.name} relâchée · {reason}", flush=True)


def watch(lines, press=None, on_ready=None, release=None):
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
            if release:
                release("assistant désactivé")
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


# Only translate recognized status messages. Neither stream is ever echoed:
# PacketLogger can include device names, Bluetooth addresses or raw packets.
DIAGNOSTICS = {
    "PROFIL": (rb"bluetooth profile required|(?:logging|diagnostic|bluetooth) profile|profile (?:is )?(?:required|missing|not installed)",
               "Vérifiez le profil Bluetooth pour macOS dans Réglages Système."),
    "OPTIONS": (rb"usage:|(?:invalid|unknown|unrecognized|illegal|unsupported) (?:argument|command|format|option|flag|subcommand)",
                "La commande convert -s -f nhdr est peut-être incompatible avec cette version."),
    "OCCUPE": (rb"already (?:running|in use|connected|capturing)|device busy|resource busy",
               "Quittez PacketLogger avec Cmd+Q puis relancez le test."),
    "ADMIN": (rb"\broot\b|\bsudo\b|(?:admin(?:istrator|istrative)?|elevated|superuser) (?:rights|privileges)|insufficient privileges|must be (?:an )?admin",
              "L’outil de capture signale un problème de droits administrateur."),
    "ACCES": (rb"not (?:permitted|authorized|allowed)|permission denied|access denied|insufficient permissions",
              "Accès à la capture refusé. Vérifiez les autorisations de PacketLogger."),
    "SOURCE": (rb"disconnected from os x device|unable to connect|failed to connect|no controller",
               "La source Bluetooth du Mac est indisponible. Vérifiez le profil et la capture Mac."),
}


class Diagnostics:
    def __init__(self):
        self.reasons = set()
        self.traffic = False
        self.ready = False

    def inspect(self, line):
        for name, (pattern, _) in DIAGNOSTICS.items():
            if re.search(pattern, line, re.I):
                self.reasons.add(name)

    def errors(self, stream):
        for line in stream:
            self.inspect(line)

    def lines(self, stream):
        for line in stream:
            if re.search(rb"\b(?:RECV|SEND)\b", line):
                if not self.traffic:
                    self.traffic = True
                    print("Trafic Bluetooth reçu.", flush=True)
            elif not self.traffic:
                self.inspect(line)
            yield line

    def explain(self, status):
        print(f"Flux PacketLogger arrêté (code {status}).")
        if self.ready:
            return
        if self.traffic:
            print("[IDENTIFICATION] Trafic reçu. Reconnectez les Ear (3) après le lancement.")
        elif self.reasons:
            for name in DIAGNOSTICS:
                if name in self.reasons:
                    print(f"[{name}] {DIAGNOSTICS[name][1]}")
        else:
            print("[INCONNU] Aucun paquet reconnu. Aucun motif exploitable fourni par PacketLogger.")

    def can_retry(self, status):
        return (not self.traffic and not self.ready and status > 0
                and self.reasons <= {"ADMIN", "ACCES"} and ("ADMIN" in self.reasons or status == 1))


def versions():
    version = "?"
    try:
        with (LOGGER.parents[1] / "Info.plist").open("rb") as stream:
            value = plistlib.load(stream).get("CFBundleShortVersionString", "")
            if isinstance(value, str) and re.fullmatch(r"[0-9.]{1,24}", value):
                version = value
    except (OSError, ValueError, plistlib.InvalidFileException):
        pass
    print(f"TALK Mac v4.1 · macOS {platform.mac_ver()[0]} · PacketLogger {version}")


def capture(output, admin=False):
    if not LOGGER.is_file():
        sys.exit("Copiez PacketLogger.app depuis Hardware dans /Applications puis réessayez.")
    if subprocess.run(["/usr/bin/codesign", "--verify", "-R=anchor apple", str(LOGGER)],
                      capture_output=True).returncode:
        sys.exit("Signature Apple de PacketLogger non vérifiée. Test annulé.")
    command = [str(LOGGER), "convert", "-s", "-f", "nhdr"]
    if admin:
        # Fixed Apple executable and arguments only. sudo reads directly from
        # the controlling terminal; -k avoids using or renewing cached credentials.
        command = ["/usr/bin/sudo", "-k", "--", *command]
        print("Autorisation macOS pour PacketLogger uniquement. Ctrl+C pour annuler.", flush=True)
    diagnostics = Diagnostics()
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          stdin=subprocess.DEVNULL) as process:
        reader = Thread(target=diagnostics.errors, args=(process.stderr,), daemon=True)
        reader.start()

        def hint():
            print("Toujours en attente. Vérifiez la reconnexion des Ear (3) et le profil Apple.", flush=True)

        def ready():
            timer.cancel()
            diagnostics.ready = True

        timer = Timer(20, hint)
        timer.start()
        try:
            try:
                watch(diagnostics.lines(process.stdout), output.press if output else None,
                      ready, output.release if output else None)
            finally:
                if output:
                    output.release()
            # Do not overwrite an exit code by terminating at the first EOF.
            try:
                process.wait(timeout=1)
            except subprocess.TimeoutExpired:
                pass
        finally:
            timer.cancel()
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
            reader.join(timeout=1)
    diagnostics.explain(process.returncode)
    return process.returncode, diagnostics


def live(key_name, admin=False, mode="impulsion", limit=10):
    if sys.platform != "darwin" or os.geteuid() == 0:
        sys.exit("Utilisez le Terminal sur Mac avec un compte standard, sans sudo devant Python.")
    if mode != "micro":
        versions()
    output = None
    if key_name:
        from bridge import native_keys
        bindings, key, _ = native_keys()
        code = bindings["Discord/" + key_name]
        if len(code) != 1:
            sys.exit("Touche non prise en charge.")

        output = KeyOutput(key, code[0], key_name, mode, limit)
    if mode == "micro":
        from talk_micro import run
        return run(output, limit)
    if key_name:
        if mode == "bascule":
            print(f"Bascule globale {key_name} · premier appui pour maintenir, second pour relâcher.")
            print(f"Lever le doigt ne libère pas la touche. Limite de sécurité de {limit} s.")
        else:
            print(f"Une impulsion {key_name} par demande d’assistant, quelle que soit la fenêtre active.")
    else:
        print("Test visuel uniquement. Aucune touche envoyée.")
    print("Reconnectez les Ear (3) après le démarrage du flux. Ctrl+C pour arrêter.", flush=True)
    status, diagnostics = capture(output, admin)
    if not admin and diagnostics.can_retry(status):
        print("La capture en direct peut nécessiter les droits administrateur.")
        print("Seul PacketLogger signé par Apple sera lancé via sudo. Python reste en mode utilisateur.")
        if sys.stdin.isatty():
            answer = input("Réessayer ainsi pour ce test ? [o/N] ").strip().lower()
            if answer in ("o", "oui"):
                status, _ = capture(output, admin=True)
    if status > 0:
        sys.exit(status)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--lecture", type=Path, help="Fichier .pklg hors ligne, aucune touche envoyée")
    mode.add_argument("--touche", choices=KEYS, help="Touche globale à envoyer en direct")
    parser.add_argument("--mode", choices=("impulsion", "bascule", "micro"), default="impulsion",
                        help="Impulsion de 80 ms, bascule ou suivi expérimental du micro")
    parser.add_argument("--limite", type=int, default=None, metavar="SECONDES",
                        help="Durée maximale en bascule ou micro, de 1 à 30 s (10 par défaut)")
    parser.add_argument("--capture-admin", action="store_true",
                        help="Autoriser sudo uniquement pour la capture Apple signée")
    args = parser.parse_args()
    if args.mode == "micro" and (args.capture_admin or args.lecture):
        parser.error("Le mode micro fonctionne sans PacketLogger, sans capture et sans sudo.")
    if args.mode == "bascule" and not args.touche:
        parser.error("Le mode bascule nécessite --touche.")
    if args.limite is not None and (args.mode == "impulsion" or not 1 <= args.limite <= 30):
        parser.error("--limite nécessite le mode bascule ou micro et une durée de 1 à 30 secondes.")
    if args.lecture and args.capture_admin:
        parser.error("La lecture hors ligne ne nécessite aucune autorisation de capture.")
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
            def stop(_signal, _frame):
                raise KeyboardInterrupt

            if sys.platform == "darwin":
                signal.signal(signal.SIGTERM, stop)
                signal.signal(signal.SIGHUP, stop)
            live(args.touche, args.capture_admin, args.mode, args.limite or 10)
    except (EOFError, KeyboardInterrupt):
        print("Test arrêté.")
    except RuntimeError as error:
        sys.exit(f"Test arrêté · {error}")
    except (OSError, ValueError) as error:
        sys.exit(f"Diagnostic impossible ({type(error).__name__}). Vérifiez le fichier et PacketLogger.")


if __name__ == "__main__":
    main()
