#!/usr/bin/env python3
"""Refresh the public homepage list from the channel's latest uploads."""

import json
import re
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "videos.json"
CHANNEL_VIDEOS = "https://www.youtube.com/@PalestradelRisparmio/videos"
LIMIT = 6


def main() -> int:
    result = subprocess.run(
        [
            "yt-dlp",
            "--flat-playlist",
            "--dump-single-json",
            "--playlist-end",
            str(LIMIT),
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
                "thumbnail": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
                "published": entry.get("upload_date") or "",
            }
        )

    # Keep the homepage list in reverse chronological order when upload dates
    # are available, then enforce the same six video limit as the page.
    videos.sort(key=lambda video: video["published"], reverse=True)
    videos = videos[:LIMIT]

    if not videos:
        raise RuntimeError("YouTube returned no valid public videos; keeping the current list.")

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
