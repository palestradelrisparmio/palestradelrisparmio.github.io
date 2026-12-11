#!/usr/bin/env python3
"""Refresh the public homepage list from the channel's latest uploads."""

import json
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "videos.json"
CHANNEL_VIDEOS = "https://www.youtube.com/@PalestradelRisparmio/videos"
LIMIT = 6
FETCH_LIMIT = 18
THUMBNAIL_DIR = ROOT / "images" / "youtube"


def thumbnail_dimensions(data: bytes) -> tuple[int, int] | None:
    """Read JPEG dimensions without adding an image library dependency."""
    if not data.startswith(b"\xff\xd8"):
        return None
    index = 2
    while index + 9 < len(data):
        if data[index] != 0xFF:
            index += 1
            continue
        marker = data[index + 1]
        index += 2
        if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
            continue
        if index + 2 > len(data):
            break
        segment_length = int.from_bytes(data[index:index + 2], "big")
        if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            height = int.from_bytes(data[index + 3:index + 5], "big")
            width = int.from_bytes(data[index + 5:index + 7], "big")
            return width, height
        index += segment_length
    return None


def save_thumbnail(video_id: str) -> str:
    THUMBNAIL_DIR.mkdir(parents=True, exist_ok=True)
    output = THUMBNAIL_DIR / f"{video_id}.jpg"
    for quality in ("maxresdefault", "sddefault", "hqdefault"):
        request = urllib.request.Request(
            f"https://i.ytimg.com/vi/{video_id}/{quality}.jpg",
            headers={"User-Agent": "PalestraDelRisparmioVideoUpdater/1.0"},
        )
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                data = response.read(2_000_001)
        except (urllib.error.URLError, TimeoutError):
            continue
        dimensions = thumbnail_dimensions(data)
        if dimensions and dimensions[0] >= 320 and dimensions[1] >= 180:
            output.write_bytes(data)
            return f"/images/youtube/{video_id}.jpg"
    raise RuntimeError(f"Could not retrieve a valid thumbnail for {video_id}; keeping the previous list.")


def main() -> int:
    result = subprocess.run(
        [
            "yt-dlp",
            "--dump-single-json",
            "--playlist-end",
            str(FETCH_LIMIT),
            CHANNEL_VIDEOS,
        ],
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    channel = json.loads(result.stdout)
    videos = []
    for entry in channel.get("entries") or []:
        video_id = entry.get("id")
        if not video_id or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
            continue
        videos.append(
            {
                "id": video_id,
                "title": entry.get("title") or "Video di Palestra del Risparmio",
                "url": f"https://www.youtube.com/watch?v={video_id}",
                "thumbnail": "",
                "published": entry.get("upload_date") or "",
            }
        )

    # Keep the homepage list in reverse chronological order when upload dates
    # are available, then enforce the same six video limit as the page.
    videos.sort(key=lambda video: video["published"], reverse=True)
    videos = videos[:LIMIT]

    if not videos:
        raise RuntimeError("YouTube returned no valid public videos; keeping the current list.")

    for video in videos:
        video["thumbnail"] = save_thumbnail(video["id"])

    payload = json.dumps({"videos": videos}, ensure_ascii=False, indent=2) + "\n"
    old_payload = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
    if payload != old_payload:
        OUTPUT.write_text(payload, encoding="utf-8", newline="\n")
        print(f"Updated homepage list with {len(videos)} channel videos.")
    else:
        print("No new videos; homepage list is already current.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:  # noqa: BLE001 - surfaced in the workflow log
        print(f"Could not update YouTube videos: {error}", file=sys.stderr)
        raise
