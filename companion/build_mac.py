"""Package the optional macOS diagnostics from an explicit source allowlist."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def build():
    source = Path(__file__).resolve().parent
    with ZipFile("TALK-Mac-v4.1.pyz", "w", compression=ZIP_DEFLATED) as archive:
        for name in ("talk_direct.py", "talk_mac.py", "talk_micro.py", "talk_packetlogger.py", "bridge.py"):
            archive.write(source / name, name)
        archive.write(source.parent / "LICENSE", "LICENSE")
        archive.writestr("__main__.py", "from talk_direct import main\nmain()\n")


if __name__ == "__main__":
    build()
