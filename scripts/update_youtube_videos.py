#!/usr/bin/env python3
"""Refresh the public homepage list from the channel's latest uploads.

Fix for the GitHub Actions failure:
  yt-dlp --dump-single-json ... https://www.youtube.com/@PalestradelRisparmio/videos
  returned non-zero exit status 1

Cause: YouTube often blocks / rate-limits the shared IP addresses of
GitHub Actions runners ("Sign in to confirm you're not a bot", etc.),
so yt-dlp fails there even though the channel URL is correct and the
same command works from another machine.

Fix applied here, in order:
  1. Try yt-dlp (with retries, and with the Android player client,
     which is much less likely to hit the web-player bot check).
  2. If yt-dlp fails, fall back to the public YouTube RSS feed for the
     channel (channel_id UCo2ZlTY7hLo_i0f5W2icBlQ). The RSS feed needs
     no JavaScript, no cookies and no login, and it returns the latest
     videos with id, title and publication date.
  3. If both sources fail, keep the current videos.json and exit 0:
     a stale homepage list is far better than a failed workflow run.
"""

import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "videos.json"
CHANNEL_VIDEOS = "https://www.youtube.com/@PalestradelRisparmio/videos"
CHANNEL_ID = "UCo2ZlTY7hLo_i0f5W2icBlQ"
RSS_URL = f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL_ID}"
LIMIT = 6
FETCH_LIMIT = 18
THUMBNAIL_DIR = ROOT / "images" / "youtube"

# Homepage curation (2026-12-14): the channel also publishes the odd
# off-topic video and re-uploads the channel trailer. Keep the homepage
# list on finance topics only, with at most one trailer.
EXCLUDED_VIDEO_IDS = {
    "GMr0cUFYZWs",  # off-topic: chatbot / legami con l'AI, non finanza
}
EXCLUDED_TITLE_KEYWORDS = ("chatbot",)


def _normalise_title(title: str) -> str:
    """Lower-case title without hashtags and collapsed whitespace, so
    re-uploads of the same video (e.g. the channel trailer, with or
    without hashtags) dedupe to the same key."""
    title = re.sub(r"#\w+", "", title or "")
    return re.sub(r"\s+", " ", title).strip().lower()


def filter_homepage_videos(videos: list[dict]) -> list[dict]:
    """Drop off-topic videos and keep only the newest upload of each
    title. Runs before the LIMIT slice so the homepage still gets six
    videos whenever the feed has enough finance videos."""
    seen_titles: set[str] = set()
    kept: list[dict] = []
    for video in videos:
        if video["id"] in EXCLUDED_VIDEO_IDS:
            print(f"Skipping off-topic video {video['id']}: {video.get('title')}", file=sys.stderr)
            continue
        if any(word in (video.get("title") or "").lower() for word in EXCLUDED_TITLE_KEYWORDS):
            print(f"Skipping off-topic video {video['id']}: {video.get('title')}", file=sys.stderr)
            continue
        key = _normalise_title(video.get("title") or "")
        if key in seen_titles:
            print(f"Skipping duplicate title {video['id']}: {video.get('title')}", file=sys.stderr)
            continue
        seen_titles.add(key)
        kept.append(video)
    return kept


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


def _video_entry(video_id: str, title: str, published: str) -> dict | None:
    if not video_id or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
        return None
    return {
        "id": video_id,
        "title": title or "Video di Palestra del Risparmio",
        "url": f"https://www.youtube.com/watch?v={video_id}",
        "thumbnail": "",
        # Normalise "2026-12-11T10:23:34+00:00" -> "20261211" so sorting
        # matches the yt-dlp upload_date format used before.
        "published": re.sub(r"\D", "", published or "")[:8],
    }


def fetch_via_ytdlp() -> list[dict]:
    """First source: yt-dlp, retried once, Android player client."""
    last_error: Exception | None = None
    arg_sets: list[list[str]] = [
        [],
        ["--extractor-args", "youtube:player_client=android,web"],
    ]
    for attempt, extra_args in enumerate(arg_sets, start=1):
        try:
            result = subprocess.run(
                [
                    "yt-dlp",
                    "--dump-single-json",
                    "--playlist-end",
                    str(FETCH_LIMIT),
                    *extra_args,
                    "--no-warnings",
                    CHANNEL_VIDEOS,
                ],
                check=True,
                capture_output=True,
                text=True,
                encoding="utf-8",
                timeout=180,
            )
        except Exception as error:  # noqa: BLE001 - retried, then falls back
            last_error = error
            print(f"yt-dlp attempt {attempt} failed: {error}", file=sys.stderr)
            if attempt == 1:
                time.sleep(10)
            continue
        channel = json.loads(result.stdout)
        videos = [
            entry
            for raw in (channel.get("entries") or [])
            if (entry := _video_entry(raw.get("id"), raw.get("title"), raw.get("upload_date") or "")) is not None
        ]
        if videos:
            return videos
        last_error = RuntimeError("yt-dlp returned no valid public videos")
    raise RuntimeError(f"yt-dlp failed: {last_error}")


def fetch_via_rss() -> list[dict]:
    """Fallback source: public YouTube RSS feed, no login / JS needed."""
    request = urllib.request.Request(
        RSS_URL,
        headers={"User-Agent": "PalestraDelRisparmioVideoUpdater/1.0"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        feed = ET.fromstring(response.read())
    ns = {"atom": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
    videos: list[dict] = []
    for item in feed.findall("atom:entry", ns):
        video_id = (item.findtext("yt:videoId", namespaces=ns) or "").strip()
        title = (item.findtext("atom:title", namespaces=ns) or "").strip()
        published = (item.findtext("atom:published", namespaces=ns) or "").strip()
        entry = _video_entry(video_id, title, published)
        if entry is not None:
            videos.append(entry)
    if not videos:
        raise RuntimeError("YouTube RSS feed returned no valid public videos")
    return videos


def main() -> int:
    try:
        videos = fetch_via_ytdlp()
        print(f"Fetched {len(videos)} videos via yt-dlp.")
    except Exception as error:  # noqa: BLE001 - RSS is the intended fallback
        print(f"yt-dlp failed, falling back to the YouTube RSS feed: {error}", file=sys.stderr)
        try:
            videos = fetch_via_rss()
            print(f"Fetched {len(videos)} videos via RSS.")
        except Exception as rss_error:  # noqa: BLE001 - keep old list, do not fail the run
            print(
                f"Could not update YouTube videos from either source "
                f"(yt-dlp: {error}; RSS: {rss_error}); keeping the current list.",
                file=sys.stderr,
            )
            return 0

    # Keep the homepage list in reverse chronological order when upload dates
    # are available, drop off-topic videos and duplicate titles, then
    # enforce the same six video limit as the page.
    videos.sort(key=lambda video: video["published"], reverse=True)
    videos = filter_homepage_videos(videos)
    videos = videos[:LIMIT]

    if not videos:
        print("No valid public videos found; keeping the current list.", file=sys.stderr)
        return 0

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
    raise SystemExit(main())
