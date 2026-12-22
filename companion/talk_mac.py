"""Read-only, local Ear (3) probe for macOS. No audio streams or network."""
import ctypes as c
import re
import sys
import time
from contextlib import ExitStack

Ptr, U32, Index = c.c_void_p, c.c_uint32, c.c_long
Callback = c.CFUNCTYPE(None, Ptr, c.c_int32, Ptr, Ptr)
SYSTEM = 1  # kAudioObjectSystemObject


def fourcc(code):
    return int.from_bytes(code.encode("ascii"), "big")


def ear3(name):
    return bool(re.search(r"\bear\s*\(\s*3\s*\)(?!\w)", name, re.I))


def framework(name):
    return c.CDLL(f"/System/Library/Frameworks/{name}.framework/{name}")


def bind(lib, symbol, result, *args):
    fn = getattr(lib, symbol)
    fn.restype, fn.argtypes = result, args
    return fn


class Mac:
    def __init__(self):
        cf = framework("CoreFoundation")
        self.release = bind(cf, "CFRelease", None, Ptr)
        self.types = bind(cf, "CFGetTypeID", Index, Ptr)
        self.string_type = bind(cf, "CFStringGetTypeID", Index)()
        self.string = bind(cf, "CFStringGetCString", c.c_bool, Ptr, Ptr, Index, U32)
        self.key = bind(cf, "CFStringCreateWithCString", Ptr, Ptr, c.c_char_p, U32)
        self.count = bind(cf, "CFSetGetCount", Index, Ptr)
        self.values = bind(cf, "CFSetGetValues", None, Ptr, Ptr)
        self.loop = bind(cf, "CFRunLoopGetCurrent", Ptr)()
        self.mode = Ptr.in_dll(cf, "kCFRunLoopDefaultMode")
        self.run = bind(cf, "CFRunLoopRunInMode", c.c_int, Ptr, c.c_double, c.c_bool)
        audio = framework("CoreAudio")
        self.size = bind(audio, "AudioObjectGetPropertyDataSize", c.c_int, U32, Ptr, U32, Ptr, Ptr)
        self.read = bind(audio, "AudioObjectGetPropertyData", c.c_int, U32, Ptr, U32, Ptr, Ptr, Ptr)

    def wait(self):
        # With no HID source the run loop can return immediately.
        end = time.monotonic() + 0.05
        self.run(self.mode, 0.05, False)
        remaining = end - time.monotonic()
        if remaining > 0:
            time.sleep(remaining)

    def text(self, value):
        buf = c.create_string_buffer(512)
        if value and self.types(value) == self.string_type and self.string(value, buf, len(buf), 0x08000100):
            return buf.value.decode("utf-8", "replace")
        return ""

    def property(self, device, key, scope="glob", element=0):
        # AudioObjectPropertyAddress = selector, scope, element.
        address = (U32 * 3)(fourcc(key), fourcc(scope), element)
        n = U32()
        if self.size(device, address, 0, None, c.byref(n)) or not 0 < n.value <= 65536:
            return None
        kind = {"lnam": Ptr, "uid ": Ptr, "volm": c.c_float}.get(key, U32)
        buf = (kind * (n.value // c.sizeof(kind)))()
        if c.sizeof(buf) != n.value or self.read(device, address, 0, None, c.byref(n), buf):
            return None
        if key in ("dev#", "stm#"):
            return buf[:n.value // 4]
        if key in ("lnam", "uid ") and buf[0]:
            try:
                return self.text(buf[0])
            finally:
                self.release(buf[0])
        return buf[0]

    def input_device(self):
        matches = [
            dev for dev in self.property(SYSTEM, "dev#") or []
            if self.property(dev, "tran") in (fourcc("blue"), fourcc("blea"))
            and self.property(dev, "stm#", "inpt")
            and ear3(self.property(dev, "lnam") or "")
        ]
        if len(matches) != 1:
            sys.exit("Sélectionnez une seule entrée Bluetooth Ear (3) dans Réglages Système → Son → Entrée. "
                     "Si vous avez renommé les écouteurs, conservez « Ear (3) » dans le nom.")
        return matches[0]

    def snapshot(self, dev):
        default = self.property(SYSTEM, "dIn ")
        result = {
            "entrée par défaut": int(default == dev) if default else None,
            "disponible": self.property(dev, "livn"),
            "activité audio": self.property(dev, "gone"),
            "source": self.property(dev, "ssrc", "inpt"),
        }
        for key, label in (("mute", "muet"), ("volm", "gain")):
            value = self.property(dev, key, "inpt")
            if value is None:
                value = self.property(dev, key, "inpt", 1)
            result[label] = round(value, 3) if key == "volm" and value is not None else value
        return result

    def listen(self, stack, emit):
        # Enumerate descriptors, but never open the manager or subscribe globally.
        io = framework("IOKit")
        manager = bind(io, "IOHIDManagerCreate", Ptr, Ptr, U32)(None, 0)
        if not manager:
            return "indisponible"
        stack.callback(self.release, manager)
        bind(io, "IOHIDManagerSetDeviceMatching", None, Ptr, Ptr)(manager, None)
        devices = bind(io, "IOHIDManagerCopyDevices", Ptr, Ptr)(manager)
        if not devices:
            return "énumération indisponible"
        stack.callback(self.release, devices)
        refs = (Ptr * self.count(devices))()
        self.values(devices, refs)
        get = bind(io, "IOHIDDeviceGetProperty", Ptr, Ptr, Ptr)
        product = self.key(None, b"Product", 0x08000100)
        transport = self.key(None, b"Transport", 0x08000100)
        stack.callback(self.release, product)
        stack.callback(self.release, transport)
        conforms = bind(io, "IOHIDDeviceConformsTo", c.c_bool, Ptr, U32, U32)
        element = bind(io, "IOHIDValueGetElement", Ptr, Ptr)
        page = bind(io, "IOHIDElementGetUsagePage", U32, Ptr)
        usage = bind(io, "IOHIDElementGetUsage", U32, Ptr)
        number = bind(io, "IOHIDValueGetIntegerValue", Index, Ptr)

        @Callback
        def receive(_ctx, error, _sender, value):
            if error or not value:
                return
            item = element(value)
            if item and page(item) in (0x09, 0x0B, 0x0C):  # Button, Telephony, Consumer
                emit(f"HID {page(item):02x}/{usage(item):04x} · {number(value)}")

        # Keep the C callback alive until the last device is unscheduled and closed.
        self.receive = receive
        opened = blocked = 0
        for dev in refs:
            if not self.text(get(dev, transport)).lower().startswith("bluetooth"):
                continue
            if not ear3(self.text(get(dev, product))) or conforms(dev, 1, 6) or conforms(dev, 1, 7):
                continue
            if bind(io, "IOHIDDeviceOpen", c.c_int, Ptr, U32)(dev, 0):
                blocked += 1
                continue
            opened += 1
            stack.callback(bind(io, "IOHIDDeviceClose", c.c_int, Ptr, U32), dev, 0)
            bind(io, "IOHIDDeviceRegisterInputValueCallback", None, Ptr, Callback, Ptr)(dev, receive, None)
            schedule = bind(io, "IOHIDDeviceScheduleWithRunLoop", None, Ptr, Ptr, Ptr)
            unschedule = bind(io, "IOHIDDeviceUnscheduleFromRunLoop", None, Ptr, Ptr, Ptr)
            schedule(dev, self.loop, self.mode)
            stack.callback(unschedule, dev, self.loop, self.mode)
        return f"interfaces Ear (3) ouvertes {opened} · refusées {blocked}"


def describe(values):
    return " · ".join(f"{key} {'?' if value is None else value}" for key, value in values.items())


def measure(mac, clock=time.monotonic):
    dev = mac.input_device()
    rows = []
    total = 0

    def emit(message):
        nonlocal total
        total += 1
        if total <= 60:
            rows.append(f"{clock() - start:05.2f} s · {message}")

    with ExitStack() as stack:
        start = clock()
        hid = mac.listen(stack, emit)
        previous = mac.snapshot(dev)
        initial = describe(previous)
        if not previous["entrée par défaut"]:
            print("Attention, les Ear (3) ne sont pas l’entrée par défaut du Mac.", file=sys.stderr)
        start = clock()
        for duration, prompt in [(3, "Attendez…"), (2, "Maintenez TALK"), (3, "Relâchez"),
                                 (2, "Maintenez TALK"), (3, "Relâchez")]:
            print(prompt, flush=True, file=sys.stderr)
            end = clock() + duration
            while clock() < end:
                mac.wait()
                current = mac.snapshot(dev)
                changes = {k: v for k, v in current.items() if previous[k] != v}
                if changes:
                    emit("Audio · " + describe(changes))
                previous = current
    return "\n".join(["Ear (3) · TALK · macOS", "HID · " + hid, initial,
                      "Consignes · maintien 3–5 s et 8–10 s", *rows, f"Événements · {total}"])


if __name__ == "__main__":
    if sys.platform != "darwin":
        sys.exit("Ce diagnostic nécessite macOS.")
    print("Choisissez les Ear (3) comme micro dans un appel de test, puis suivez les consignes.", file=sys.stderr)
    try:
        report = measure(Mac())
        print(report)
    except KeyboardInterrupt:
        sys.exit("Test annulé.")
