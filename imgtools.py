"""The two image jobs the aerial photos need, on any computer.

  recompress(raw, dst)   shrink one downloaded photo to a small JPEG
  sheets(manifest)       pack 400x300 photos into 5x5 contact sheets

On a Mac these use what ships with macOS (sips and sheets.swift), so nothing needs installing. Anywhere else,
or if those are missing, they use Pillow:  pip install pillow
"""
import json, os, shutil, subprocess, sys

W, H, COLS, ROWS = 400, 300, 5, 5      # fixed 5x5 so the page can crop every sheet the same way
HERE = os.path.dirname(os.path.abspath(__file__))


def _pillow():
    try:
        from PIL import Image
        return Image
    except ImportError:
        return None


def _need_pillow():
    sys.exit("Aerial photos need an image tool. This computer has neither the macOS tools nor Pillow. "
             "Install Pillow with:  pip install pillow   and run this again.")


def recompress(raw, dst, quality=30):
    """Write raw (a JPEG as downloaded) to dst as a smaller JPEG."""
    if sys.platform == "darwin" and shutil.which("sips"):
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", str(quality), raw, "--out", dst],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if os.path.exists(dst):
            return
    Image = _pillow() or _need_pillow()
    with Image.open(raw) as im:
        im.convert("RGB").save(dst, "JPEG", quality=quality, optimize=True)


def sheets(manifest):
    """manifest: [{"out": "path.jpg", "files": ["a.jpg", ...]}]. A photo that can't be read leaves its tile black."""
    if sys.platform == "darwin" and shutil.which("swift"):
        mp = os.path.join(os.path.dirname(manifest[0]["out"]), "manifest.json")
        json.dump(manifest, open(mp, "w"))
        subprocess.run(["swift", os.path.join(HERE, "sheets.swift"), mp], check=True)
        return
    Image = _pillow() or _need_pillow()
    for sheet in manifest:
        page = Image.new("RGB", (W * COLS, H * ROWS))
        for i, f in enumerate(sheet["files"][:COLS * ROWS]):
            try:
                with Image.open(f) as im:
                    im = im.convert("RGB")
                    if im.size != (W, H):
                        im = im.resize((W, H))
                    page.paste(im, ((i % COLS) * W, (i // COLS) * H))
            except OSError:
                continue
        page.save(sheet["out"], "JPEG", quality=45, optimize=True)
    print(f"sheets: {len(manifest)}")
