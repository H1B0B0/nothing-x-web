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
    """Require a near-digital mute and a stable open microphone in BOTH trials."""
    if len(windows) != 5 or any(len(w) < 40 for w in windows):
        return None
    floor = max(max(w) for w in windows[::2])
    if floor > 4:
        return None
    cutoff = max(5, 4 * floor)
    for window in windows[1::2]:
        # Each held trial must actually open the same gate used during monitoring.
        gate = Gate(cutoff)
        for value in window:
            if gate.change(value) is False:
                return None
        if not gate.held or sum(v >= cutoff for v in window) < 0.95 * len(window):
            return None
    return cutoff


def calibrate(read):
    read(10)  # allow Bluetooth to switch profile
    print("Restez en silence. Suivez les cinq consignes sans parler. Aucune touche envoyée.")
    windows = []
    for i, action in enumerate(("RELÂCHEZ", "MAINTENEZ", "RELÂCHEZ", "MAINTENEZ", "RELÂCHEZ")):
        print(f"{i+1}/5 · {action} TALK", flush=True)
        start = time.monotonic()
        values = []
        while True:
            stamp, value = read()
            if stamp >= start + 1.3:
                values.append(value)
            if stamp >= start + 2.5:
                break
        windows.append(values)
    print("Niveaux min–max (PCM 16 bits) · " + " / ".join(
        f"{min(w)}–{max(w)}" if w else "?" for w in windows))
    cutoff = threshold(windows)
    if cutoff is None:
        raise RuntimeError("Calibration refusée. Coupure et micro ouvert trop proches ou instables. "
                           "Vérifiez Super Mic, le mode talkie-walkie et l’accès au micro.")
    return cutoff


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
    print("TALK Mac v3 · détection expérimentale par le micro des Ear (3).")
    print("Activez Super Mic et le mode talkie-walkie. Aucun son enregistré ou transmis par le test.")
    if output:
        print(f"Après calibration, {output.name} sera globale. Limite de sécurité de {limit} s.")
    else:
        print("Test visuel uniquement. Aucune touche envoyée.")
    input("Relâchez TALK puis appuyez sur Entrée pour ouvrir le micro. Ctrl+C pour annuler. ")

    def valid():
        return mac.property(SYSTEM, "dIn ") == device and mac.property(device, "livn") == 1

    with microphone(mac, device) as read:
        monitor(read, valid, output, limit)
