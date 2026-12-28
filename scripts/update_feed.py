#!/usr/bin/env python3
"""Rigenera feed.xml (RSS 2.0) dalle pagine del sito.

Regola (punto 3, opzione A): entrano solo le nuove pagine di contenuto o
di strumento con datePublished (guide, checklist, simulatori, giochi, hub
e dashboard). Non entrano le pagine di servizio (vedi ESCLUSE), gli
aggiornamenti di pagine esistenti, i video YouTube.
- La sitemap e' l'elenco autorevole: una pagina non in sitemap non entra.
- Gli item esistenti sono preservati per guid (titolo, descrizione e
  pubDate non vengono riscritti): le descrizioni scritte a mano restano.
- Se una pagina sparisce dalla sitemap il suo item resta; se datePublished
  cambia non si crea un nuovo item (il guid e' la chiave).
Solo stdlib, nessun accesso esterno, nessuna credenziale.
"""
import re
import sys
from datetime import datetime
from email.utils import format_datetime, parsedate_to_datetime
from pathlib import Path
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = "https://palestradelrisparmio.github.io"
ROME = ZoneInfo("Europe/Rome")
MAX_ITEMS = 30
PUB_HOUR = 9  # convenzione esistente: tutti gli item sono alle 09:00
# Pagine di servizio: hanno datePublished ma non sono novita da annunciare.
ESCLUSE = {"index.html", "articoli.html", "attrezzi.html", "risorse.html",
           "chi-siamo.html", "privacy-cookie.html", "note-legali.html",
           "glossario.html", "archivio-cosa-cambia.html",
           "metodo-editoriale.html"}
TITLE_RE = re.compile(r"<title>(.*?)</title>", re.S | re.I)
META_RE = re.compile(r'<meta\s+name="description"\s+content="(.*?)"',
                     re.S | re.I)
DATE_RE = re.compile(r'"datePublished"\s*:\s*"([^"]+)"')
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
SUFFIX = " | Palestra del Risparmio"
HEADER = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Palestra del Risparmio — Aggiornamenti</title>
    <link>https://palestradelrisparmio.github.io/</link>
    <description>Educazione finanziaria per principianti: guide per organizzare il budget, creare un fondo di emergenza e orientarsi tra risparmio e investimenti.</description>
    <language>it-IT</language>
    <lastBuildDate>{build}</lastBuildDate>
"""
ITEM = """    <item>
      <title>{title}</title>
      <link>{link}</link>
      <guid>{guid}</guid>
      <description>{description}</description>
      <pubDate>{pubdate}</pubDate>
    </item>
"""
FOOTER = """  </channel>
</rss>
"""


def url_to_path(url):
    """https://palestradelrisparmio.github.io/x.html -> x.html (relativo)."""
    rel = url[len(BASE_URL):].lstrip("/")
    if rel == "":
        return "index.html"
    return rel + "index.html" if rel.endswith("/") else rel


def read_page(path):
    """Titolo, meta description e datePublished di una pagina, o None."""
    html = (ROOT / path).read_text(encoding="utf-8")
    head = re.search(r"<head.*?</head>", html, re.S | re.I)
    head = head.group(0) if head else html
    title, meta, date = TITLE_RE.search(head), META_RE.search(head), \
        DATE_RE.search(html)
    if not title or not meta or not date:
        print(f"salto {path}: manca titolo, meta description o datePublished")
        return None
    pub = date.group(1)
    try:
        day = datetime.strptime(pub, "%Y-%m-%d").date()
    except ValueError:
        print(f"salto {path}: datePublished non valido ({pub!r})")
        return None
    title = title.group(1).strip()
    if title.endswith(SUFFIX):
        title = title[: -len(SUFFIX)]
    pubdate = format_datetime(datetime(day.year, day.month, day.day,
                                       PUB_HOUR, tzinfo=ROME))
    return {"title": title, "description": meta.group(1).strip(),
            "pubdate": pubdate}


def read_feed(path):
    """Item esistenti, con i valori preservati alla lettera."""
    items = []
    if not path.exists():
        return items
    for el in ET.parse(path).getroot().iter("item"):
        item = {c.tag: (c.text or "").strip() for c in el}
        item["pubdate"] = item.pop("pubDate")
        item["_date"] = parsedate_to_datetime(item["pubdate"])
        items.append(item)
    return items


def main():
    feed_path = ROOT / "feed.xml"
    sitemap = ET.parse(ROOT / "sitemap.xml").getroot()
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls = [loc.text.strip() for loc in sitemap.findall(".//sm:loc", ns)]
    urls = [u for u in urls if u.startswith(BASE_URL + "/")
            or u.rstrip("/") == BASE_URL]
    items = read_feed(feed_path)
    known = {it["guid"] for it in items}
    added = []
    for url in urls:
        path = url_to_path(url)
        if path in ESCLUSE or url in known:
            continue
        page = read_page(path)
        if page is None:
            continue
        items.append({"title": page["title"], "link": url, "guid": url,
                      "description": page["description"],
                      "pubdate": page["pubdate"],
                      "_date": parsedate_to_datetime(page["pubdate"])})
        added.append(url)
    # Sort stabile per pubDate decrescente: a parita di data resta l'ordine
    # attuale del feed per gli item vecchi e l'ordine di sitemap per i nuovi.
    items.sort(key=lambda it: it["_date"], reverse=True)
    items = items[:MAX_ITEMS]
    text = HEADER.format(build=format_datetime(datetime.now(ROME)))
    text += "".join(ITEM.format(title=escape(it["title"]),
                                link=escape(it["link"]),
                                guid=escape(it["guid"]),
                                description=escape(it["description"]),
                                pubdate=it["pubdate"]) for it in items)
    text += FOOTER
    if feed_path.exists() and feed_path.read_text(encoding="utf-8") == text:
        print("feed.xml invariato: nessun commit.")
        return 0
    feed_path.write_text(text, encoding="utf-8")
    print(f"feed.xml aggiornato: {len(items)} item"
          + (f", {len(added)} nuovi" if added else ""))
    for url in added:
        print(f"  + {url}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
