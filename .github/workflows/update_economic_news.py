#!/usr/bin/env python3
"""Update only the Istat agenda for the homepage ticker.

The external news list was removed from the homepage: this script no
longer fetches newspaper articles. It only reads the public Istat
calendar and writes agenda.json.
"""

import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo


ROOT = Path(__file__).resolve().parents[1]
AGENDA_OUTPUT = ROOT / "agenda.json"
NOW = datetime.now(timezone.utc)
ROME = ZoneInfo("Europe/Rome")
ISTAT_CALENDAR = "https://www.google.com/calendar/ical/4s57ih6d08n330qrm9ee575nog%40group.calendar.google.com/public/basic.ics"
ISTAT_CALENDAR_PAGE = "https://www.istat.it/attivita-e-servizi-per-tipo-di-utenti/giornalisti/appuntamenti/calendario-delle-diffusioni-e-degli-eventi/"
AGENDA_TERMS = (
    "prezz", "inflaz", "pil", "prodotto interno", "produzione", "occup", "lavor", "salari",
    "reddito", "consum", "fatturat", "commercio", "industri", "import", "export",
    "conti nazionali", "condizioni economiche", "imprese", "famigl", "povert", "pension",
)


def fetch(url: str) -> tuple[bytes, str]:
    request = Request(url, headers={"User-Agent": "PalestraDelRisparmioAgenda/1.0 (+https://palestradelrisparmio.github.io/)"})
    with urlopen(request, timeout=18) as response:
        return response.read(4_000_000), response.geturl()


def parse_date(value: str) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
    except ValueError:
        return None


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


def main() -> int:
    agenda_count = update_agenda()
    print(f"Published {agenda_count} upcoming Istat events.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
