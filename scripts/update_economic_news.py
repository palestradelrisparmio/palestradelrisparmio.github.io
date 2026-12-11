#!/usr/bin/env python3
"""Publish a small list of recent, explicitly free economy articles."""

import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "news.json"
AGENDA_OUTPUT = ROOT / "agenda.json"
MAX_AGE = timedelta(hours=72)
NOW = datetime.now(timezone.utc)
ROME = ZoneInfo("Europe/Rome")
ISTAT_CALENDAR = "https://www.google.com/calendar/ical/4s57ih6d08n330qrm9ee575nog%40group.calendar.google.com/public/basic.ics"
ISTAT_CALENDAR_PAGE = "https://www.istat.it/attivita-e-servizi-per-tipo-di-utenti/giornalisti/appuntamenti/calendario-delle-diffusioni-e-degli-eventi/"
AGENDA_TERMS = (
    "prezz", "inflaz", "pil", "prodotto interno", "produzione", "occup", "lavor", "salari",
    "reddito", "consum", "fatturat", "commercio", "industri", "import", "export",
    "conti nazionali", "condizioni economiche", "imprese", "famigl", "povert", "pension",
)
SOURCES = (
    {
        "name": "la Repubblica",
        "feed": "https://www.repubblica.it/rss/economia/rss2.0.xml",
        "domain": "repubblica.it",
        "feed_info": "https://www.repubblica.it/static/servizi/rss/index.html",
    },
    {
        "name": "Il Sole 24 Ore",
        "feed": "https://www.ilsole24ore.com/rss/economia.xml",
        "domain": "ilsole24ore.com",
        "feed_info": "https://www.ilsole24ore.com/rss/",
    },
    {
        "name": "Istat",
        "feed": "https://www.istat.it/tema/condizioni-economiche-famiglie/feed",
        "domain": "istat.it",
        "feed_info": "https://www.istat.it/note-legali/",
        "reuse_license": "CC BY 4.0",
    },
)
PAYWALL_TERMS = (
    "contenuto riservato agli abbonati",
    "solo per gli abbonati",
    "continua a leggere con l'abbonamento",
    "abbonati per continuare a leggere",
    "accedi o abbonati per leggere",
)


def fetch(url: str) -> tuple[bytes, str]:
    request = Request(url, headers={"User-Agent": "PalestraDelRisparmioNews/1.0 (+https://palestradelrisparmio.github.io/)"})
    with urlopen(request, timeout=18) as response:
        return response.read(4_000_000), response.geturl()


class StructuredDataParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.in_jsonld = False
        self.jsonld_parts: list[str] = []
        self.jsonld_documents: list[str] = []
        self.visible_parts: list[str] = []
        self.skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "script" and attributes.get("type", "").lower() == "application/ld+json":
            self.in_jsonld = True
            self.jsonld_parts = []
        if tag in ("script", "style", "noscript"):
            self.skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        if tag == "script" and self.in_jsonld:
            self.jsonld_documents.append("".join(self.jsonld_parts))
            self.in_jsonld = False
        if tag in ("script", "style", "noscript") and self.skip_depth:
            self.skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if self.in_jsonld:
            self.jsonld_parts.append(data)
        elif not self.skip_depth:
            self.visible_parts.append(data)


def jsonld_articles(value):
    if isinstance(value, list):
        for item in value:
            yield from jsonld_articles(item)
    elif isinstance(value, dict):
        yield value
        for key in ("@graph", "mainEntity", "mainEntityOfPage"):
            if key in value:
                yield from jsonld_articles(value[key])


def explicitly_free_and_complete(page: bytes) -> bool:
    parser = StructuredDataParser()
    parser.feed(page.decode("utf-8", errors="replace"))
    visible_text = " ".join(parser.visible_parts).lower()
    if any(term in visible_text for term in PAYWALL_TERMS):
        return False

    for raw in parser.jsonld_documents:
        try:
            document = json.loads(raw)
        except (json.JSONDecodeError, TypeError):
            continue
        for article in jsonld_articles(document):
            article_type = article.get("@type", [])
            if isinstance(article_type, str):
                article_type = [article_type]
            if not any("article" in str(kind).lower() for kind in article_type):
                continue
            accessible = article.get("isAccessibleForFree")
            if accessible is not True and str(accessible).lower() != "true":
                continue
            body = re.sub(r"\s+", " ", str(article.get("articleBody", ""))).strip()
            if len(body) >= 900:
                return True
    return False


def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def item_fields(item: ET.Element) -> dict[str, str]:
    fields: dict[str, str] = {}
    for child in item:
        name = local_name(child.tag)
        if name == "link" and not (child.text or "").strip():
            fields[name] = child.attrib.get("href", "")
        else:
            fields.setdefault(name, "".join(child.itertext()).strip())
    return fields


def parse_date(value: str) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
    except ValueError:
        pass
    try:
        parsed = parsedate_to_datetime(value)
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        pass
    return None


def collect() -> list[dict[str, str]]:
    stories = []
    seen = set()
    for source in SOURCES:
        try:
            feed, _ = fetch(source["feed"])
            root = ET.fromstring(feed)
        except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError) as error:
            print(f"Feed unavailable ({source['name']}): {error}", file=sys.stderr)
            continue

        items = [element for element in root.iter() if local_name(element.tag) in ("item", "entry")]
        accepted_for_source = 0
        for element in items:
            fields = item_fields(element)
            title = re.sub(r"\s+", " ", fields.get("title", "")).strip()
            link = fields.get("link", "").strip()
            published = parse_date(fields.get("pubdate") or fields.get("published") or fields.get("updated", ""))
            parsed_url = urlparse(link)
            if not title or len(title) > 180 or not published or NOW - published > MAX_AGE or published > NOW + timedelta(hours=2):
                continue
            host = parsed_url.hostname or ""
            if not link.startswith("https://") or not (host == source["domain"] or host.endswith("." + source["domain"])):
                continue
            if link in seen:
                continue
            seen.add(link)
            try:
                article_page, final_url = fetch(link)
            except (HTTPError, URLError, TimeoutError, OSError):
                continue
            final_host = urlparse(final_url).hostname or ""
            if not (final_host == source["domain"] or final_host.endswith("." + source["domain"])):
                continue
            if not source.get("reuse_license") and not explicitly_free_and_complete(article_page):
                continue

            story = {
                "title": title,
                "url": final_url,
                "source": source["name"],
                "sourceInfo": source["feed_info"],
                "published": published.isoformat(),
            }
            if source.get("reuse_license"):
                story["license"] = source["reuse_license"]
            stories.append(story)
            accepted_for_source += 1
            if accepted_for_source >= 8:
                break

    stories.sort(key=lambda story: story["published"], reverse=True)
    return stories[:9]


def unescape_ical(value: str) -> str:
    return value.replace("\\n", " ").replace("\\N", " ").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\").strip()


def parse_ical_datetime(parameters: str, value: str) -> tuple[datetime | None, bool]:
    all_day = "VALUE=DATE" in parameters.upper() or len(value) == 8
    try:
        if all_day:
            return datetime.strptime(value[:8], "%Y%m%d").replace(tzinfo=ROME), True
        if value.endswith("Z"):
            return datetime.strptime(value, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc).astimezone(ROME), False
        parsed = datetime.strptime(value[:15], "%Y%m%dT%H%M%S")
        tz_match = re.search(r"(?:^|;)TZID=([^;:]+)", parameters, re.IGNORECASE)
        try:
            zone = ZoneInfo(tz_match.group(1)) if tz_match else ROME
        except (KeyError, ValueError):
            zone = ROME
        return parsed.replace(tzinfo=zone).astimezone(ROME), False
    except ValueError:
        return None, False


def collect_agenda() -> list[dict[str, str]] | None:
    try:
        ical, _ = fetch(ISTAT_CALENDAR)
    except (HTTPError, URLError, TimeoutError, OSError) as error:
        print(f"Istat calendar unavailable: {error}", file=sys.stderr)
        return None

    lines = []
    for line in ical.decode("utf-8", errors="replace").splitlines():
        if line.startswith((" ", "\t")) and lines:
            lines[-1] += line[1:]
        else:
            lines.append(line)

    start_day = NOW.astimezone(ROME).date()
    end_day = start_day + timedelta(days=7)
    events = []
    event_fields = None
    for line in lines:
        if line == "BEGIN:VEVENT":
            event_fields = {}
            continue
        if line == "END:VEVENT" and event_fields is not None:
            title = unescape_ical(event_fields.get("SUMMARY", ""))
            starts, all_day = parse_ical_datetime(event_fields.get("DTSTART_PARAMS", ""), event_fields.get("DTSTART", ""))
            lowered = title.casefold()
            if (starts and title and event_fields.get("STATUS", "CONFIRMED").upper() != "CANCELLED"
                    and start_day <= starts.date() <= end_day
                    and any(term in lowered for term in AGENDA_TERMS)):
                events.append({
                    "title": title[:180],
                    "starts": starts.isoformat(),
                    "allDay": all_day,
                    "url": ISTAT_CALENDAR_PAGE,
                    "source": "Istat",
                    "license": "CC BY 4.0",
                })
            event_fields = None
            continue
        if event_fields is None:
            continue
        key, separator, value = line.partition(":")
        if not separator:
            continue
        name, _, parameters = key.partition(";")
        if name == "DTSTART":
            event_fields["DTSTART"] = value
            event_fields["DTSTART_PARAMS"] = parameters
        elif name in ("SUMMARY", "STATUS"):
            event_fields[name] = value

    events.sort(key=lambda event: event["starts"])
    return events[:20]


def update_agenda() -> int:
    fetched_events = collect_agenda()
    feed_unavailable = fetched_events is None
    events = fetched_events or []
    if feed_unavailable and AGENDA_OUTPUT.exists():
        try:
            previous = json.loads(AGENDA_OUTPUT.read_text(encoding="utf-8"))
            cutoff = datetime.now(ROME).date() + timedelta(days=7)
            events = [event for event in previous.get("events", [])
                      if (parsed := parse_date(event.get("starts", "")))
                      and NOW - timedelta(hours=2) <= parsed <= NOW + timedelta(days=8)
                      and parsed.astimezone(ROME).date() <= cutoff]
        except (json.JSONDecodeError, OSError, TypeError):
            events = []
    updated = NOW.isoformat()
    if AGENDA_OUTPUT.exists():
        try:
            previous = json.loads(AGENDA_OUTPUT.read_text(encoding="utf-8"))
            if previous.get("events") == events and previous.get("updated"):
                updated = previous["updated"]
        except (json.JSONDecodeError, OSError, TypeError):
            pass
    AGENDA_OUTPUT.write_text(json.dumps({"updated": updated, "events": events}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    return len(events)


def merge_recent_verified(stories: list[dict[str, str]]) -> list[dict[str, str]]:
    """Keep recent articles already verified free if a feed has a temporary outage."""
    combined = {story["url"]: story for story in stories}
    if OUTPUT.exists():
        try:
            previous = json.loads(OUTPUT.read_text(encoding="utf-8"))
            for story in previous.get("stories", []):
                published = parse_date(story.get("published", ""))
                if not published or NOW - published > MAX_AGE or published > NOW + timedelta(hours=2):
                    continue
                if story.get("source") not in {source["name"] for source in SOURCES}:
                    continue
                combined.setdefault(story.get("url", ""), story)
        except (json.JSONDecodeError, OSError, TypeError):
            pass
    result = list(combined.values())
    result.sort(key=lambda story: story["published"], reverse=True)
    return result[:9]


def main() -> int:
    stories = merge_recent_verified(collect())
    agenda_count = update_agenda()
    updated = NOW.isoformat()
    if OUTPUT.exists():
        try:
            previous = json.loads(OUTPUT.read_text(encoding="utf-8"))
            if previous.get("stories") == stories and previous.get("updated"):
                updated = previous["updated"]
        except (json.JSONDecodeError, OSError):
            pass
    payload = json.dumps({"updated": updated, "stories": stories}, ensure_ascii=False, indent=2) + "\n"
    OUTPUT.write_text(payload, encoding="utf-8", newline="\n")
    print(f"Published {len(stories)} recent articles verified free and complete; {agenda_count} upcoming Istat events.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
