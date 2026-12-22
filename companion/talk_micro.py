"""Experimental Ear (3) mute detector. Only 20 ms peak levels leave the callback."""
import ctypes as c
import time
from contextlib import contextmanager
from queue import Empty, Full, Queue

from talk_mac import Mac, Ptr, SYSTEM, U32, bind, fourcc, framework


class Format(c.Structure):
    _fields_ = [("rate", c.c_double)] + [
        (field, U32) for field in ("format", "flags", "packet_bytes", "frames",
                                  "frame_bytes", "channels", "bits", "reserved")
    ]


class Buffer(c.Structure):
    # Only the public prefix of AudioQueueBuffer is needed.
    _fields_ = [("capacity", U32), ("data", Ptr), ("size", U32)]


BufferPtr = c.POINTER(Buffer)
Callback = c.CFUNCTYPE(None, Ptr, Ptr, BufferPtr, Ptr, U32, Ptr)
BLOCK = 320  # 20 ms of mono 16 kHz signed PCM


def peak(buffer):
    if not buffer.data or buffer.size != BLOCK * 2 or buffer.size > buffer.capacity:
        raise ValueError("Bloc micro incomplet.")
    pcm = (c.c_int16 * BLOCK).from_address(buffer.data)
    return max(abs(min(pcm)), max(pcm))


def check(status):
    if status:
        raise RuntimeError(f"Core Audio · erreur {status}. Vérifiez les Ear (3) et l’accès au micro.")


@contextmanager
def microphone(mac, device):
    uid = mac.property(device, "uid ")
    if not uid or mac.property(SYSTEM, "dIn ") != device:
        raise RuntimeError("Choisissez les Ear (3) dans Réglages Système → Son → Entrée.")
    lib = framework("AudioToolbox")
    new = bind(lib, "AudioQueueNewInput", c.c_int32, Ptr, Callback, Ptr, Ptr, Ptr, U32, Ptr)
    select = bind(lib, "AudioQueueSetProperty", c.c_int32, Ptr, U32, Ptr, U32)
    allocate = bind(lib, "AudioQueueAllocateBuffer", c.c_int32, Ptr, U32, Ptr)
    enqueue = bind(lib, "AudioQueueEnqueueBuffer", c.c_int32, Ptr, BufferPtr, U32, Ptr)
    start = bind(lib, "AudioQueueStart", c.c_int32, Ptr, Ptr)
    dispose = bind(lib, "AudioQueueDispose", c.c_int32, Ptr, c.c_ubyte)
    levels = Queue(maxsize=25)
    failure = None

    @Callback
    def receive(_, queue, buffer, _ts, _count, _packets):
        nonlocal failure
        try:
            levels.put_nowait((time.monotonic(), peak(buffer.contents)))
            check(enqueue(queue, buffer, 0, None))
        except Full:
            failure = "Flux micro en retard."
        except (ValueError, RuntimeError) as error:
            failure = str(error)

    # kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked
    fmt = Format(16000, fourcc("lpcm"), 12, 2, 1, 2, 1, 16, 0)
    queue = Ptr()
    check(new(c.byref(fmt), receive, None, None, None, 0, c.byref(queue)))
    try:
        # Bind to this UID before starting, never follow the laptop's default mic.
        name = Ptr(mac.key(None, uid.encode(), 0x08000100))
        if not name:
            raise RuntimeError("Entrée Ear (3) indisponible.")
        try:
            check(select(queue, fourcc("aqcd"), c.byref(name), c.sizeof(name)))
        finally:
            mac.release(name)
        for _ in range(4):
            buffer = BufferPtr()
            check(allocate(queue, BLOCK * 2, c.byref(buffer)))
            check(enqueue(queue, buffer, 0, None))
        check(start(queue, None))

        def read(timeout=0.5):
            if failure:
                raise RuntimeError(failure)
            try:
                stamp, value = levels.get(timeout=timeout)
            except Empty:
                raise RuntimeError(failure or "Aucun flux. Vérifiez Confidentialité et sécurité → Microphone.")
            if failure or time.monotonic() - stamp > 0.4:
                raise RuntimeError("Flux micro interrompu ou en retard.")
            return stamp, value

        yield read
    finally:
        dispose(queue, True)


def threshold(windows):
    """Fit on silence only. Replay both states through the live detector."""
    if len(windows) != 5 or any(len(w) < 40 for w in windows):
        return None
    # Ignore isolated peaks only if they cannot open the actual gate.
    floor = max(percentile(w, 95) for w in windows[::2])
    if floor > 4:
        return None
    cutoff = max(5, 4 * floor)
    for i, window in enumerate(windows):
        held = bool(i % 2)
        gate = Gate(cutoff)
        for value in window:
            if gate.change(value) is not None and gate.held != held:
                return None
        if gate.held != held or (held and sum(v >= cutoff for v in window) < 0.95 * len(window)):
            return None
    return cutoff


def percentile(values, percent):
    return sorted(values)[(len(values) * percent - 1) // 100]


def describe(values):
    run = longest = 0
    for value in values:
        run = 0 if value else run + 1
        longest = max(longest, run)
    return (f"{min(values)}–{max(values)} · P90 {percentile(values, 90)} · "
            f"zéro {values.count(0)/len(values):.0%} · suite {longest*20} ms")


def level_rises(rest, voice):
    return percentile(voice, 90) >= max(64, 4 * percentile(rest, 90))


def check_released(rest, voice):
    # This first trial is already a necessary condition in evaluate().
    # Fail before requesting any holds. Levels alone cannot identify call status.
    if min(len(rest), len(voice)) < 40:
        raise RuntimeError("Mesures incomplètes. Vérifiez la liaison Bluetooth.")
    if not level_rises(rest, voice):
        return
    print("Ear (3) · TALK · bilan local (PCM 16 bits)")
    print(f"1 relâché · silence {describe(rest)}")
    print(f"           · parole  {describe(voice)}")
    raise RuntimeError("Le niveau monte bouton relâché. Aucune touche envoyée. "
                       "Vérifiez que l’appel est actif sur ce Mac, que les Ear (3) servent de micro "
                       "et que le mode talkie-walkie était activé avant l’appel. "
                       "Si tout est correct, la coupure reste à confirmer sur cette liaison.")


def evaluate(quiet, speech):
    if any(len(group) != 5 or any(len(w) < 40 for w in group) for group in (quiet, speech)):
        raise RuntimeError("Mesures incomplètes. Recommencez avec une liaison Bluetooth stable.")
    print("Ear (3) · TALK · bilan local (PCM 16 bits)")
    for i, (rest, voice) in enumerate(zip(quiet, speech)):
        state = "maintenu" if i % 2 else "relâché"
        print(f"{i+1} {state} · silence {describe(rest)}")
        print(f"           · parole  {describe(voice)}")

    # A rise in level during the spoken prompt verifies the direction only.
    # It must never be used as evidence of a hold in a quiet room.
    rises = [level_rises(rest, voice) for rest, voice in zip(quiet, speech)]
    held, released = sum(rises[1::2]), sum(rises[::2])
    print(f"Hausse pendant la parole · maintenu {held}/2 · relâché {released}/3")
    if not any(map(max, quiet + speech)):
        raise RuntimeError("Flux entièrement nul. Vérifiez le micro sélectionné et son autorisation.")
    if released >= 2 and not held:
        raise RuntimeError("Signal plus fort en parlant uniquement bouton relâché. "
                           "Vérifiez le voyant et le mode talkie-walkie. Aucune inversion automatique.")
    if released:
        raise RuntimeError("Signal en parlant bouton relâché. La coupure n’est pas confirmée.")
    if held != 2:
        raise RuntimeError("Hausse du signal non confirmée sur les deux maintiens. "
                           "Parlez près du boîtier et surveillez le voyant.")
    cutoff = threshold(quiet)
    if cutoff is None:
        raise RuntimeError("Signal pendant la parole sur les deux maintiens, mais le silence ne "
                           "permet pas de suivre le doigt. Aucun raccourci activé.")
    # Speech and its pauses must not switch the state inferred from silence.
    gate = Gate(cutoff)
    for i, (rest, voice) in enumerate(zip(quiet, speech)):
        expected = bool(i % 2)
        for level in rest:
            gate.change(level)
        if gate.held != expected or any(gate.change(level) is not None for level in voice):
            raise RuntimeError("Détection instable pendant la parole. Aucun raccourci activé.")
    return cutoff


def sample(read, settle, duration):
    start = time.monotonic()
    values = []
    while True:
        stamp, value = read()
        if stamp >= start + settle:
            values.append(value)
        if stamp >= start + duration:
            return values


def calibrate(read):
    read(10)  # allow Bluetooth to switch profile
    print("Cinq étapes. À chaque étape, restez en silence puis comptez à voix haute "
          "sans changer la position du bouton. Aucune touche envoyée.")
    quiet, speech = [], []
    for i in range(5):
        action = "MAINTENEZ TALK" if i % 2 else "RELÂCHEZ TALK"
        state = "maintenu" if i % 2 else "relâché"
        print(f"{i+1}/5 · {action} · silence", flush=True)
        quiet.append(sample(read, 1.3, 2.5))
        print(f"      TALK toujours {state} · dites « un, deux, trois » près du boîtier", flush=True)
        speech.append(sample(read, 0.4, 2.5))
        if i == 0:
            check_released(quiet[0], speech[0])
    return evaluate(quiet, speech)


class Gate:
    def __init__(self, cutoff):
        self.cutoff = cutoff
        self.held = False
        self.count = 0

    def change(self, value):
        # 60 ms above the threshold to press, 80 ms below it to release.
        if (value >= self.cutoff) == self.held:
            self.count = 0
            return
        self.count += 1
        if self.count >= (4 if self.held else 3):
            self.held = not self.held
            self.count = 0
            return self.held


def monitor(read, valid, output, limit):
    gate = Gate(calibrate(read))
    print("Calibration validée · testez TALK 3 secondes en silence. Ctrl+C pour arrêter.", flush=True)
    since = None
    next_check = 0
    try:
        while True:
            stamp, level = read()
            if stamp >= next_check:
                if not valid():
                    raise RuntimeError("Entrée audio modifiée ou déconnectée.")
                next_check = stamp + 0.2
            if since is not None and stamp - since >= limit:
                raise RuntimeError("Limite de sécurité atteinte. Test arrêté.")
            change = gate.change(level)
            if change is True:
                since = stamp
                if output:
                    output.press()
                else:
                    print("Micro ouvert · maintien estimé", flush=True)
            elif change is False:
                if output:
                    output.release("coupure du micro")
                print(f"Micro coupé · maintien estimé {round((stamp - since)*1000)} ms", flush=True)
                since = None
    finally:
        if output:
            output.release("arrêt du test")


def run(output, limit):
    mac = Mac()
    device = mac.input_device()
    print("TALK Mac v4.1 · détection expérimentale par le micro des Ear (3).")
    print("Activez Super Mic et le mode talkie-walkie avant de rejoindre l’appel sur ce Mac.")
    print("Choisissez les Ear (3) comme micro et rejoignez un salon vocal privé vide. "
          "Gardez l’appel actif pendant le test.")
    print("Le script ne sauvegarde ni ne transmet le son. L’application d’appel peut transmettre votre voix.")
    if output:
        print(f"Après calibration, {output.name} sera globale. Limite de sécurité de {limit} s.")
    else:
        print("Test visuel uniquement. Aucune touche envoyée.")
    input("Une fois en appel, relâchez TALK puis appuyez sur Entrée pour ouvrir le micro. Ctrl+C pour annuler. ")

    def valid():
        return mac.property(SYSTEM, "dIn ") == device and mac.property(device, "livn") == 1

    with microphone(mac, device) as read:
        monitor(read, valid, output, limit)
