#!/usr/bin/env python3
"""
Rebuild the album list (albums.js) and thumbnails from the photos/ folder.

Folder layout:
    photos/<Section>/<Album>/<photo>.jpg
    e.g. photos/Photography/Travel/sunset.jpg

What it does:
  * every Section folder becomes a menu item (Photography, Art, ...)
  * every Album folder inside it becomes an entry in that menu's dropdown
  * photos larger than MAX_EDGE px are shrunk in place, and location (GPS)
    data is stripped, so the site stays fast and private
  * a small thumbnail of each photo is written to thumbs/ for the grids
  * albums.js is rewritten with every photo's size and title

Ordering: folders and photos are sorted by name. To force an order, prefix
the name with a number, e.g. "1 Photography", "2 Art". The number is hidden
on the site.

Album cover: the first photo, unless a file name starts with "cover".

Run it after adding or removing photos:
    python tools/update_albums.py
(Needs Pillow:  pip install pillow)
"""
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit("Pillow is missing. Install it with:  pip install pillow")

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / "photos"
THUMBS = ROOT / "thumbs"
OUT = ROOT / "albums.js"

EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_EDGE = 2400      # longest side of the full-size photo
THUMB_EDGE = 900     # longest side of grid thumbnails
EXIF_ORIENTATION = 0x0112
EXIF_GPS = 0x8825

# File names straight off a camera/phone (DSC01234, IMG-20251202-WA0087,
# KAY_5540 ...) are not shown as titles. Rename a file to give it a title.
CAMERA_NAME = re.compile(
    r"(?i)^(img|dsc[fn]?|kay|pxl|_?mg|p|photo|image|vid|gopr|dji|screenshot)?"
    r"[\s_-]*\d[\d\s_-]*(wa\d+)?[\s_-]*(\(\d+\))?$"
)
ORDER_PREFIX = re.compile(r"^\d+[\s._-]+")


def natural_key(name):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def display_name(folder_name):
    return ORDER_PREFIX.sub("", folder_name).strip() or folder_name


def slugify(text):
    return re.sub(r"[^a-z0-9]+", "-", display_name(text).lower()).strip("-") or "x"


def title_from(stem):
    if CAMERA_NAME.match(stem.strip()):
        return ""
    return re.sub(r"[_]+", " ", ORDER_PREFIX.sub("", stem)).strip()


def visible_dirs(path):
    return sorted(
        (p for p in path.iterdir() if p.is_dir() and not p.name.startswith((".", "_"))),
        key=lambda p: natural_key(p.name),
    )


def optimise_in_place(path):
    """Shrink oversized photos and drop GPS data. Returns (width, height)."""
    with Image.open(path) as im:
        exif = im.getexif()
        too_big = max(im.size) > MAX_EDGE
        rotated = exif.get(EXIF_ORIENTATION, 1) not in (1, None)
        has_gps = EXIF_GPS in exif
        if not (too_big or rotated or has_gps):
            return im.size
        im = ImageOps.exif_transpose(im)
        im.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
        fmt = "JPEG" if path.suffix.lower() in (".jpg", ".jpeg") else None
        if fmt == "JPEG" and im.mode not in ("RGB", "L"):
            im = im.convert("RGB")
        im.save(path, fmt, quality=88, optimize=True, progressive=True)
        print(f"  optimised  {path.relative_to(ROOT).as_posix()}")
        return im.size


def make_thumb(src, dst):
    if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        im.thumbnail((THUMB_EDGE, THUMB_EDGE), Image.LANCZOS)
        if im.mode != "RGB":
            bg = Image.new("RGB", im.size, "white")
            bg.paste(im, mask=im.convert("RGBA").split()[-1])
            im = bg
        im.save(dst, "JPEG", quality=80, optimize=True, progressive=True)


def main():
    if not PHOTOS.is_dir():
        sys.exit(f"No photos folder found at {PHOTOS}")

    sets, wanted_thumbs, total = [], set(), 0
    for set_dir in visible_dirs(PHOTOS):
        albums = []
        for album_dir in visible_dirs(set_dir):
            files = sorted(
                (f for f in album_dir.iterdir() if f.is_file() and f.suffix.lower() in EXTS),
                key=lambda f: natural_key(f.name),
            )
            photos, cover = [], 0
            for f in files:
                try:
                    w, h = optimise_in_place(f)
                except Exception as exc:  # unreadable/corrupt file: skip it
                    print(f"  skipped    {f.relative_to(ROOT).as_posix()} ({exc})")
                    continue
                thumb = THUMBS / f.relative_to(PHOTOS).with_suffix(".jpg")
                make_thumb(f, thumb)
                wanted_thumbs.add(thumb.resolve())
                if f.stem.lower().startswith("cover") and cover == 0:
                    cover = len(photos)
                photos.append({
                    "src": f.relative_to(ROOT).as_posix(),
                    "thumb": thumb.relative_to(ROOT).as_posix(),
                    "w": w,
                    "h": h,
                    "title": title_from(f.stem),
                })
            if photos:
                albums.append({
                    "name": display_name(album_dir.name),
                    "slug": slugify(album_dir.name),
                    "cover": cover,
                    "photos": photos,
                })
                total += len(photos)
        if albums:
            sets.append({"name": display_name(set_dir.name), "slug": slugify(set_dir.name), "albums": albums})

    # Remove thumbnails whose photo was deleted.
    if THUMBS.is_dir():
        for t in THUMBS.rglob("*"):
            if t.is_file() and t.resolve() not in wanted_thumbs:
                t.unlink()
        for d in sorted((d for d in THUMBS.rglob("*") if d.is_dir()), key=lambda d: -len(d.parts)):
            if not any(d.iterdir()):
                d.rmdir()

    data = {"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "sets": sets}
    OUT.write_text(
        "// Generated by tools/update_albums.py - do not edit by hand.\n"
        "window.ALBUMS = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8",
    )
    for s in sets:
        print(f"{s['name']}: " + ", ".join(f"{a['name']} ({len(a['photos'])})" for a in s["albums"]))
    print(f"Done - {total} photos. Wrote {OUT.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
