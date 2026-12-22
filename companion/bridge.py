"""Opt-in loopback bridge. Only allowlisted shortcuts are supported."""
import argparse
import ctypes
import hmac
import re
import secrets
import subprocess
import sys
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit


windows_bindings = {
    "Discord/F8": [0x77], "Discord/F9": [0x78], "Discord/F13": [0x7C],
    "Discord/F14": [0x7D], "Discord/F15": [0x7E], "Teams": [0x11, 0x20],
}
mac_bindings = {
    "Discord/F8": [100], "Discord/F9": [101], "Discord/F13": [105],
    "Discord/F14": [107], "Discord/F15": [113], "Teams": [58, 49],
}


def native_keys():
    if sys.platform == "win32":
        from ctypes import wintypes
        user = ctypes.WinDLL("user32")
        kernel = ctypes.WinDLL("kernel32")
        user.GetForegroundWindow.restype = wintypes.HWND
        user.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
        kernel.OpenProcess.restype = wintypes.HANDLE
        kernel.QueryFullProcessImageNameW.argtypes = [
            wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)
        ]
        kernel.CloseHandle.argtypes = [wintypes.HANDLE]

        def teams_active():
            pid = wintypes.DWORD()
            user.GetWindowThreadProcessId(user.GetForegroundWindow(), ctypes.byref(pid))
            handle = kernel.OpenProcess(0x1000, False, pid.value)
            if not handle:
                return False
            try:
                size = wintypes.DWORD(1024)
                path = ctypes.create_unicode_buffer(size.value)
                ok = kernel.QueryFullProcessImageNameW(handle, 0, path, ctypes.byref(size))
                return bool(ok and path.value.lower().endswith(("\\ms-teams.exe", "\\teams.exe")))
            finally:
                kernel.CloseHandle(handle)

        def key(code, pressed):
            user.keybd_event(code, 0, 0 if pressed else 2, 0)

        return windows_bindings, key, teams_active

    if sys.platform == "darwin":
        lib = ctypes.CDLL("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices")
        lib.CGEventCreateKeyboardEvent.restype = ctypes.c_void_p
        lib.CGEventPost.argtypes = [ctypes.c_uint32, ctypes.c_void_p]
        lib.CGEventSetFlags.argtypes = [ctypes.c_void_p, ctypes.c_uint64]
        lib.CFRelease.argtypes = [ctypes.c_void_p]
        if not lib.AXIsProcessTrusted():
            sys.exit("Autorisez le terminal dans Confidentialité et sécurité → Accessibilité.")

        def teams_active():
            result = subprocess.run(
                ["osascript", "-e", 'tell application "System Events" to get bundle identifier of first application process whose frontmost is true'],
                capture_output=True, text=True, timeout=0.6, check=False,
            )
            return result.stdout.strip() in ("com.microsoft.teams", "com.microsoft.teams2")

        def key(code, pressed):
            event = lib.CGEventCreateKeyboardEvent(None, code, pressed)
            if not event:
                raise RuntimeError("CGEvent indisponible")
            try:
                if code == 49:
                    lib.CGEventSetFlags(event, 1 << 19)  # Option
                lib.CGEventPost(0, event)
            finally:
                lib.CFRelease(event)

        return mac_bindings, key, teams_active
    sys.exit("Le relais prend en charge Windows et macOS.")


class Shortcut:
    def __init__(self, bindings, key, teams_active):
        self.bindings, self.key, self.teams_active = bindings, key, teams_active
        self.active = None
        self.expiry = self.limit = 0

    def release(self):
        if self.active:
            for code in reversed(self.bindings[self.active]):
                self.key(code, False)
            self.active = None

    def handle(self, target, action):
        if action == "check":
            return True
        if action == "up":
            if target == self.active:
                self.release()
            return True
        if target == "Teams" and not self.teams_active():
            self.release()
            return False
        now = time.monotonic()
        if self.active != target:
            self.release()
            self.active = target
            self.limit = now + 31
            for code in self.bindings[target]:
                self.key(code, True)
        self.expiry = min(now + 1.5, self.limit)
        return True

    def tick(self):
        if time.monotonic() > self.expiry:
            self.release()


def handler(origin, token, shortcut):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def setup(self):
            self.request.settimeout(0.5)
            super().setup()

        def dispatch(self, preflight=False):
            match = re.fullmatch(r"/(Discord/F(?:8|9|13|14|15)|Teams)/(check|down|up)", self.path)
            if (not match or self.headers.get("Origin") != origin or
                    self.headers.get("Host") != "127.0.0.1:39173"):
                return self.send_error(403)
            if not preflight:
                auth = self.headers.get("Authorization", "").encode()
                if not hmac.compare_digest(auth, ("Bearer " + token).encode()):
                    return self.send_error(403)
                try:
                    if not shortcut.handle(*match.groups()):
                        return self.send_error(409)
                except (OSError, RuntimeError, subprocess.TimeoutExpired):
                    shortcut.release()
                    return self.send_error(503)
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "POST")
            self.send_header("Access-Control-Allow-Headers", "Authorization")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()

        def do_OPTIONS(self):
            self.dispatch(True)

        def do_POST(self):
            self.dispatch()
    return Handler


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--origin", required=True)
    origin = parser.parse_args().origin.rstrip("/")
    url = urlsplit(origin)
    if not (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1") and
            url.port and origin == f"http://{url.hostname}:{url.port}"):
        parser.error("Indiquez une origine locale explicite, par exemple http://localhost:5173")
    token = secrets.token_urlsafe(24)
    shortcut = Shortcut(*native_keys())
    with HTTPServer(("127.0.0.1", 39173), handler(origin, token, shortcut)) as server:
        server.timeout = 0.1
        print(f"Origine autorisée {origin}\nCode du relais {token}\nCtrl+C pour quitter")
        try:
            while True:
                server.handle_request()
                shortcut.tick()
        except KeyboardInterrupt:
            pass
        finally:
            shortcut.release()
