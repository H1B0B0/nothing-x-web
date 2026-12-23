"""Static ARM A32 cross-checks for the pinned 3.10.7 ARMv7 Flutter build.

The constants below are offsets for one ELF image, not addresses on the user's
device. Read only the image that passed native.py's digest check. Match a
narrow instruction sequence, never run the app or communicate with a device.
"""
from collections import defaultdict
import sys

TEXT_START = 0x1D08000
TEXT_LENGTH = 0x23C9298
# Shared targets observed next to known battery, EQ, ANC and microphone numbers.
AUDIO_CALLS = {0x1F84E28, 0x2001804}

# Labels from cross-checking CmfCommand and the independent Watch Pro 2 notes.
# Only user-facing command pairs are retained. The labels are hypotheses until
# checked against a legitimate session for the selected watch revision.
WATCH = {
    (0x005C, 2): "Battery status query",
    (0x0095, 1): "Activity profile",
    (0x005D, 1): "Find watch",
    (0x005E, 1): "Activity goals",
    (0x005F, 1): "Time format",
    (0x0065, 1): "App notification",
    (0xFFFF, 0x9055): "Watch face selection and ordering",
    (0xFFFF, 0x905C): "Media information",
    (0xFFFF, 0x9066): "Call reminder",
    (0xFFFF, 0x9067): "Length unit",
    (0xFFFF, 0x9068): "Temperature unit",
    (0xFFFF, 0x906B): "Weather",
    (0xFFFF, 0x906D): "Home screen widgets",
    (0xFFFF, 0x9071): "Cycle preferences",
    (0xFFFF, 0x9072): "Task reminders",
    (0xFFFF, 0x9079): "Activity score",
    (0xFFFF, 0x908C): "Health monitoring interval",
    (0xFFFF, 0x9092): "Crown and gesture assignments",
    (0xFFFF, 0x9096): "Advanced sleep monitoring",
    (0xFFFF, 0x90A2): "Scheduled Do Not Disturb",
    (0xFFFF, 0x90C5): "Quick gesture switch",
    (0xFFFF, 0x90E0): "Stand reminder v2",
    (0xFFFF, 0x90E1): "Water reminder v2",
    (0xFFFF, 0x906E): "Quick reply result",
    (0xFFFF, 0x9093): "Calendar events",
    (0xFFFF, 0x9073): "Quick replies",
    (0xFFFF, 0x9074): "Sleep target",
    (0xFFFF, 0x9083): "World clock daylight saving time",
}
for family, label in [(0x60, "Stand reminder"), (0x61, "Water reminder"),
                      (0x62, "Raise to wake"), (0x63, "Alarm"),
                      (0x99, "Do not disturb"), (0x9B, "Heart rate monitoring"),
                      (0xD5, "Contacts"), (0xDC, "Sports")]:
    WATCH[family, 1] = label + " · set"
    WATCH[family, 2] = label + " · query"


def immediate(w):
    # MOVW or MOV with an unrotated byte immediate.
    if w & 0xFFF00000 == 0xE3000000:
        return (w & 0xFFF) | ((w >> 4) & 0xF000)
    if w & 0xFFFF0F00 == 0xE3A00000:
        return w & 0xFF
    return None


def header(block):
    """Recognise a straight-line F5 constructor with five 64-bit Dart integers."""
    regs, fields = {}, {}
    base = None
    for w in block:
        rd, rn = (w >> 12) & 15, (w >> 16) & 15
        value = immediate(w)
        if value is not None:
            regs[rd] = value
        elif w & 0xFFFF0000 == 0xE50B0000:
            # STR Rd, [fp, #-offset] spills a local, e.g. the notification
            # constructor at 0x3f8d3b4. It does not change Rd or the header.
            continue
        elif w & 0xFFF00000 == 0xE5800000:  # STR with positive immediate offset
            offset = w & 4095
            if offset == 3 and regs.get(rd) == 245:
                base = rn
            if base != rn or rd not in regs:
                return
            fields[offset] = regs[rd]
            if offset == 47:
                if all(fields.get(k) == 0 for k in (7, 11, 15, 23, 31, 39, 47)) and (
                    fields.get(27) == fields.get(35) == 1
                ):
                    return fields.get(19), fields.get(43)
                return
        else:
            return


def audio_call(words, pos):
    for i in range(pos + 1, min(pos + 14, len(words))):
        w = words[i]
        if w >> 24 == 0xEB:  # BL with a signed, PC-relative word offset
            delta = ((w & 0xFFFFFF) ^ 0x800000) - 0x800000
            return TEXT_START + 4 * (i + 2 + delta)
        if w & 0x0E000000 == 0x0A000000:
            break


def index(app):
    if sys.byteorder != "little" or app[:6] != b"\x7fELF\x01\x01":
        raise ValueError("Expected the pinned little-endian ARM32 image on a little-endian host")
    words = memoryview(app)[TEXT_START:TEXT_START + TEXT_LENGTH].cast("I")
    watch, audio = defaultdict(list), defaultdict(list)
    for i, word in enumerate(words):
        if word & 0xFFFF0FFF == 0xE3A000F5:
            pair = header(words[i:i+24])
            if pair in WATCH:
                watch[pair].append(hex(TEXT_START + i * 4))
        elif word & 0xFFF00000 == 0xE3000000:
            op = immediate(word)
            if (0xC000 <= op < 0xC080 or 0xF000 <= op < 0xF080) and audio_call(words, i) in AUDIO_CALLS:
                audio[f"0x{op:04X}"].append(hex(TEXT_START + i * 4))
    return dict(audioSites=audio, watchSites={
        f"{f:04X} {c:04X}": dict(label=WATCH[f, c], offsets=sites)
        for (f, c), sites in watch.items()
    })
