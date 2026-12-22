"""Guided, offline test of Ear (3) button timing in Apple PacketLogger files."""
import shlex
import struct
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

# Alternate hold and release cues, with quiet intervals for comparison.
CUES = (3, 5, 8.5, 11.5, 14, 15.5)
MAX_BYTES = 128 * 1024 * 1024


def records(stream):
    """PacketLogger headers contain length including timestamp, seconds and µs."""
    order = None
    while True:
        header = stream.read(12)
        if not header:
            return
        if len(header) != 12:
            raise ValueError("En-tête incomplet. Enregistrez la capture après Stop.")
        if order is None:
            order = ">" if header[:2] == b"\0\0" else "<"
        length, seconds, micros = struct.unpack(order + "III", header)
        if not 8 <= length < 65536 or micros >= 1000000:
            raise ValueError("Format non reconnu. Utilisez le format Apple PacketLogger .pklg.")
        if length == 8:
            continue
        data = stream.read(length - 8)
        if len(data) != length - 8:
            raise ValueError("Capture tronquée. Réenregistrez le fichier .pklg.")
        # Retain only the disconnect marker from PacketLogger's private notes.
        kind = data[0]
        if kind == 0xFC and b"Disconnected from OS X Device" in data:
            kind = "disconnect"
        yield seconds + micros / 1e6, kind, data[1:] if kind in (1, 3) else None


def connections(event, links, audio):
    # Join classic ACL and (e)SCO connection completions by local-only address.
    if len(event) < 5 or event[2] != 0:
        return
    handle = int.from_bytes(event[3:5], "little") & 0xFFF
    if event[0] == 5:
        links.pop(handle, None)
        audio.pop(handle, None)
    elif event[0] in (3, 0x2C) and len(event) >= 12:
        table = links if event[11] == 1 else audio
        table[handle] = event[5:11]


def short_message(packet):
    if len(packet) < 8:
        return
    handle, size, length, cid = struct.unpack_from("<HHHH", packet)
    if (handle >> 12) & 3 == 1 or size + 4 != len(packet) or length + 4 != size:
        return
    # Ignore signalling, security channels and bulk traffic.
    if (cid != 4 and cid < 0x40) or not 1 <= length <= 128:
        return
    body = packet[8:]
    category = "ACL"
    if cid == 4:
        category = {0x1B: "ATT notification", 0x1D: "ATT indication"}.get(body[0], "ATT")
    elif body[:2] in (b"\xa1\x01", b"\xa1\x02"):
        category = "HID possible"
    elif len(body) >= 6 and body[1] & 0xEF == 0xEF:
        # Fixed allowlist. Never print AT arguments, identifiers or raw bytes.
        category = "RFCOMM possible"
        for code in (b"AT+VGM", b"AT+VGS", b"AT+CKPD", b"AT+BVRA", b"AT+XAPL"):
            if code in body:
                category = code.decode("ascii")
                if code == b"AT+BVRA":
                    if b"AT+BVRA=1\r" in body:
                        category += "=1"
                    elif b"AT+BVRA=0\r" in body:
                        category += "=0"
                break
    return handle & 0xFFF, cid, category, body


def report(stream, cues):
    links, audio, names = {}, {}, {}
    samples = defaultdict(list)
    counts = Counter()
    start, end = cues[0] - 3, cues[-1] + 2.5
    first, last = float("inf"), float("-inf")
    cue_start, cue_end = cues[0] - 0.15, cues[-1] + 1.15
    discontinued_at = None
    for stamp, kind, packet in records(stream):
        if kind == "disconnect":
            discontinued_at = stamp
            links.clear()
            audio.clear()
            continue
        # Header metadata and notes in a multi-session file do not prove coverage.
        if kind not in (0xFC, 0xFD, 0xFE):
            if discontinued_at is not None:
                if discontinued_at <= cue_end and stamp >= cue_start:
                    raise ValueError("Capture interrompue pendant les consignes. Test non concluant.")
                discontinued_at = None
            first, last = min(first, stamp), max(last, stamp)
            if cue_start <= stamp <= cue_end:
                counts["during"] += 1
        if kind not in (1, 3):
            continue
        counts["hci"] += 1
        if kind == 1:
            connections(packet, links, audio)
            continue
        if not start <= stamp <= end:
            continue
        counts["acl"] += 1
        item = short_message(packet)
        if item is None:
            continue
        handle, cid, category, body = item
        name = names.setdefault(handle, len(names) + 1)
        if links.get(handle) in audio.values():
            name = f"{name} (audio)"
        counts["small"] += 1
        if counts["small"] > 50000:
            raise ValueError("Trop de trafic. Coupez les autres accessoires Bluetooth et réessayez.")
        samples[name, cid, category, len(body)].append((stamp, body))

    if not counts["hci"]:
        raise ValueError("Aucun événement HCI ni paquet ACL entrant. Vérifiez le profil Bluetooth du Mac.")
    if last < cue_start or first > cue_end:
        raise ValueError("Capture hors du créneau du test. Vérifiez le fichier et son heure d’enregistrement.")
    if first > cue_start or last < cue_end:
        raise ValueError("La trace ne couvre pas tous les gestes. Vérifiez le fichier et les heures de capture.")
    if not counts["during"]:
        raise ValueError("Aucun paquet pendant les consignes. Test non concluant.")
    lines = ["Ear (3) · TALK · PacketLogger", f"ACL entrants {counts['acl']} · courts complets {counts['small']}"]
    if first > start or last < end:
        lines.append("Couverture partielle des pauses avant ou après les consignes.")
    if samples and not any("(audio)" in str(key[0]) for key in samples):
        lines.append("Aucun groupe attribué à une liaison audio. Appareil à confirmer.")
    if not samples:
        return "\n".join(lines + ["Aucun message court exploitable dans cette fenêtre."])
    results = []
    for (device, cid, category, size), events in samples.items():
        # Labels express equality within one channel. They carry no packet bytes.
        labels = {}
        hits = [[] for _ in cues]
        idle = 0
        for stamp, body in events:
            idx = next((i for i, t in enumerate(cues) if -0.15 <= stamp - t <= 1.15), None)
            if idx is None:
                idle += 1
                continue
            delta = stamp - cues[idx]
            label = labels.setdefault(body, len(labels) + 1)
            hits[idx].append((label, delta))
        if not any(hits):
            continue
        down, up = sum(map(bool, hits[::2])), sum(map(bool, hits[1::2]))
        info = (f"L{device} · canal {cid:04x} · {category} · {size} octets · "
                f"appuis {down}/3 · relâchements {up}/3 · hors gestes {idle}")
        if len(events) <= 24:
            groups = [", ".join(f"#{label} {dt:+.2f}s" for label, dt in group) or "–" for group in hits]
            info += "\n  " + " | ".join(groups)
        results.append((idle == 0, down + up, -len(events), info))
    lines += [row[-1] for row in sorted(results, reverse=True)[:12]]
    if not results:
        lines.append("Aucun message court autour des consignes.")
    if len(results) > 12:
        lines.append("Affichage limité aux 12 premiers groupes.")
    return "\n".join(lines)


def guide():
    print("Ouvrez PacketLogger, démarrez la capture Mac avant de reconnecter vos Ear (3).")
    outside = input("Hors appel [Entrée] ou en appel [a] ? ").strip().lower() != "a"
    if outside:
        print("Fermez Discord et les applications utilisant le micro. Désactivez le mode talkie-walkie.")
    else:
        print("Lancez un test micro avec les Ear (3). Laissez le mode talkie-walkie activé.")
    input("Quand la capture Mac est active et les écouteurs prêts, appuyez sur Entrée. ")
    print("Gardez le silence et attendez la première consigne.", flush=True)
    start, cues = time.monotonic(), []
    for i, offset in enumerate(CUES):
        time.sleep(max(0, start + offset - time.monotonic()))
        cues.append(time.time())
        print(f"{1+i//2}/3 · " + ("RELÂCHEZ" if i % 2 else "MAINTENEZ TALK"), flush=True)
    time.sleep(2.5)
    if not outside:
        print("Arrêtez le test micro.")
    print("Fin. Cliquez sur Stop dans PacketLogger.")
    print("Enregistrez la trace en .pklg. Gardez cette fenêtre ouverte.")
    while True:
        raw = input("Glissez la nouvelle capture depuis le Finder puis Entrée ").strip()
        try:
            path = Path(shlex.split(raw)[0]).expanduser()
        except (ValueError, IndexError):
            print("Chemin illisible. Glissez le fichier depuis le Finder.")
            continue
        try:
            if not path.is_file() or path.stat().st_size > MAX_BYTES:
                print("Fichier absent ou supérieur à 128 Mio. Vérifiez la capture.")
                continue
            if path.stat().st_mtime < cues[0] - 1:
                print("Ce fichier a été enregistré avant le test. Choisissez la nouvelle capture.")
                continue
            with path.open("rb") as stream:
                text = report(stream, cues)
        except OSError:
            print("Fichier inaccessible. Réessayez ou quittez avec Ctrl+C.")
        except ValueError as exc:
            print(exc, "Réessayez ou quittez avec Ctrl+C.")
        else:
            print("\nCopiez uniquement ce résumé, jamais le fichier .pklg.\n")
            print(text)
            return


if __name__ == "__main__":
    try:
        guide()
    except (KeyboardInterrupt, EOFError):
        sys.exit("Diagnostic annulé.")
