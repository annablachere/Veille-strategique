#!/usr/bin/env python3
"""Collect relevant entries from public RSS/Atom feeds without inventing metadata."""

from __future__ import annotations

import json
import html
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCES_FILE = ROOT / "data" / "sources.json"
OUTPUT_FILE = ROOT / "data" / "informations.json"
ARCHIVE_DIR = ROOT / "data" / "archive"
USER_AGENT = "CONEXIO-Telecom-Monthly-Monitor/1.0"
MAX_BYTES = 2_000_000
MAX_ITEMS = 500
RELEVANCE_TERMS = (
    "telecom", "télécom", "operateur", "opérateur", "fibre", "ftth", "ftto",
    "cuivre", "adsl", "reseau", "réseau", "internet", "haut debit", "haut débit",
    "5g", "4g", "frequence", "fréquence", "interconnexion", "itinérance", "roaming",
    "cyber", "securite numerique", "sécurité numérique", "nis2", "dora", "rgpd",
    "donnee personnelle", "donnée personnelle", "prospection", "communications electroniques",
    "communications électroniques", "voip", "sip", "telephonie", "téléphonie",
    "communications unifiees", "communications unifiées", "centrex", "ipbx",
    "sd-wan", "sase", "routeur", "wifi", "wi-fi", "connectivite", "connectivité",
    "infrastructure numerique", "infrastructure numérique", "cybersecurite",
    "cybersécurité", "occitanie", "beziers", "béziers", "montpellier",
    "perpignan", "marche public", "marché public", "appel d'offres",
)


class FeedLinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "link":
            return
        values = {key.lower(): value or "" for key, value in attrs}
        rel = set(values.get("rel", "").lower().split())
        content_type = values.get("type", "").lower()
        href = values.get("href", "")
        is_feed = "alternate" in rel and any(token in content_type for token in ("rss", "atom", "xml"))
        path_looks_like_feed = bool(re.search(r"\.(rss|atom|xml)(?:[?#]|$)", href, re.I))
        if href and (is_feed or path_looks_like_feed):
            self.links.append(href)


def fetch(url: str) -> tuple[bytes, str, str]:
    if urllib.parse.urlparse(url).scheme != "https":
        raise ValueError("Seules les sources HTTPS sont acceptées.")
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/atom+xml, application/rss+xml, application/xml, text/xml, text/html;q=0.9",
        },
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("Réponse supérieure à 2 Mo.")
        return body, response.headers.get_content_type(), response.geturl()


def discover_feeds(source: dict) -> list[str]:
    explicit = source.get("feed_urls", [])
    if explicit:
        return list(dict.fromkeys(explicit))[:3]
    body, content_type, final_url = fetch(source["url"])
    if "xml" in content_type or "rss" in content_type or "atom" in content_type:
        return [final_url]
    parser = FeedLinkParser()
    parser.feed(body.decode("utf-8", errors="replace"))
    candidates: list[str] = []
    for link in parser.links:
        absolute = urllib.parse.urljoin(final_url, link)
        parsed = urllib.parse.urlparse(absolute)
        if parsed.scheme == "https" and parsed.netloc and absolute not in candidates:
            candidates.append(absolute)
    return candidates[:3]


def local_name(element: ET.Element) -> str:
    return element.tag.rsplit("}", 1)[-1].lower()


def child_text(element: ET.Element, *names: str) -> str:
    wanted = {name.lower() for name in names}
    for child in element.iter():
        if child is element or local_name(child) not in wanted:
            continue
        text = " ".join(part.strip() for part in child.itertext() if part.strip())
        if text:
            return text
    return ""


def item_link(element: ET.Element, feed_url: str) -> str:
    for child in element:
        if local_name(child) != "link":
            continue
        href = child.attrib.get("href", "").strip()
        relation = child.attrib.get("rel", "alternate").lower()
        value = href if href and relation in {"alternate", ""} else (child.text or "").strip()
        if not value:
            continue
        absolute = urllib.parse.urljoin(feed_url, value)
        if urllib.parse.urlparse(absolute).scheme in {"https", "http"}:
            return absolute
    return ""


def parse_date(value: str) -> str | None:
    if not value:
        return None
    try:
        try:
            parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        except ValueError:
            parsed = parsedate_to_datetime(value.strip())
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    except (ValueError, TypeError, OverflowError):
        return None


def plain_text(value: str) -> str:
    value = html.unescape(re.sub(r"<[^>]*>", " ", value))
    return re.sub(r"\s+", " ", value).strip()


def normalize(value: str) -> str:
    value = unicodedata.normalize("NFKD", value.casefold())
    return "".join(character for character in value if not unicodedata.combining(character))


def relevant(title: str, summary: str) -> bool:
    text = normalize(f"{title} {summary}")
    return any(normalize(term) in text for term in RELEVANCE_TERMS)


def parse_feed(body: bytes, source: dict, feed_url: str, collected_at: str) -> list[dict]:
    root = ET.fromstring(body)
    elements = [element for element in root.iter() if local_name(element) in {"item", "entry"}]
    results = []
    for element in elements:
        title = plain_text(child_text(element, "title"))
        url = item_link(element, feed_url)
        if not title or not url:
            continue
        author = plain_text(child_text(element, "author", "creator")) or None
        published = parse_date(child_text(element, "published", "pubdate", "date", "updated"))
        summary = plain_text(child_text(element, "summary", "description", "encoded", "content"))
        if not relevant(title, summary):
            continue
        results.append({
            "id": canonical_url(url),
            "collected_at": collected_at,
            "published_at": published,
            "category": source["category"],
            "title": title,
            "author": author,
            "source": source["name"],
            "source_url": source["url"],
            "url": url,
            "summary": summary,
            "device": None,
            "audience": None,
            "effective_at": None,
            "consequences": None,
            "impact": None,
            "scores": {"author": None, "date": None, "source": None, "coherence": None, "intent": None},
            "score_justifications": {},
            "assessment_status": "À évaluer par une personne; collecte automatique non vérificatrice",
        })
    return results


def canonical_url(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    query = [
        (key, value)
        for key, value in urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
        if not key.lower().startswith("utm_") and key.lower() not in {"fbclid", "gclid"}
    ]
    return urllib.parse.urlunsplit((parsed.scheme.lower(), parsed.netloc.lower(), parsed.path, urllib.parse.urlencode(query), ""))


def month_period(month: str | None, today: date) -> tuple[date, date]:
    if month:
        try:
            start = date.fromisoformat(f"{month}-01")
        except ValueError as error:
            raise ValueError("Le mois doit respecter le format AAAA-MM.") from error
        if start.strftime("%Y-%m") != month:
            raise ValueError("Le mois doit respecter le format AAAA-MM.")
        if start > today.replace(day=1):
            raise ValueError("Impossible de collecter un mois futur.")
    else:
        first_this_month = today.replace(day=1)
        previous_last = date.fromordinal(first_this_month.toordinal() - 1)
        start = previous_last.replace(day=1)
    if start.year == today.year and start.month == today.month:
        return start, today
    if start.month == 12:
        next_month = date(start.year + 1, 1, 1)
    else:
        next_month = date(start.year, start.month + 1, 1)
    return start, date.fromordinal(next_month.toordinal() - 1)


def load_json(path: Path, default: dict) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def in_period(value: str | None, start: date, end: date) -> bool:
    if not value:
        return False
    try:
        published = datetime.fromisoformat(value.replace("Z", "+00:00")).date()
        return start <= published <= end
    except ValueError:
        return False


def collect() -> int:
    sources_document = load_json(SOURCES_FILE, {"sources": []})
    requested_month = os.environ.get("REPORT_MONTH", "")
    now = datetime.now(timezone.utc)
    start, end = month_period(requested_month or None, now.date())
    collected_at = now.isoformat(timespec="seconds").replace("+00:00", "Z")
    archive_path = ARCHIVE_DIR / f"{start:%Y-%m}.json"
    previous_archive = load_json(archive_path, {"items": []})
    items_by_url = {
        canonical_url(item["url"]): item
        for item in previous_archive.get("items", [])
        if item.get("url") and in_period(item.get("published_at"), start, end)
    }

    statuses = []
    totals = {"feeds_found": 0, "entries_read": 0, "entries_keyword_matched": 0, "entries_without_date": 0}
    for source in sources_document.get("sources", []):
        if not source.get("automated", False):
            statuses.append({
                "id": source["id"], "name": source["name"], "status": "manual",
                "feeds_found": 0, "items_found": 0,
                "detail": "Revue manuelle uniquement; aucune connexion ni restriction contournée.",
            })
            continue
        try:
            feeds = discover_feeds(source)
            if not feeds:
                raise ValueError("Aucun flux RSS/Atom public autodéclaré sur la page source.")
            found = []
            entries_read = 0
            undated = 0
            for feed_url in feeds:
                body, _, final_feed_url = fetch(feed_url)
                feed_items = parse_feed(body, source, final_feed_url, collected_at)
                entries_read += sum(1 for element in ET.fromstring(body).iter() if local_name(element) in {"item", "entry"})
                for item in feed_items:
                    if not item["published_at"]:
                        undated += 1
                        continue
                    if in_period(item["published_at"], start, end):
                        found.append(item)
            for item in found:
                existing = items_by_url.get(item["id"])
                if existing:
                    item["collected_at"] = existing.get("collected_at", collected_at)
                items_by_url[item["id"]] = item
            statuses.append({
                "id": source["id"], "name": source["name"], "status": "ok",
                "feeds_found": len(feeds), "items_found": len(found),
                "entries_read": entries_read, "entries_without_date": undated,
            })
            totals["feeds_found"] += len(feeds)
            totals["entries_read"] += entries_read
            totals["entries_keyword_matched"] += len(found)
            totals["entries_without_date"] += undated
        except (urllib.error.URLError, TimeoutError, ValueError, ET.ParseError, KeyError, OSError) as error:
            detail = str(error.reason) if isinstance(error, urllib.error.URLError) else str(error)
            statuses.append({
                "id": source.get("id", "unknown"), "name": source.get("name", "Source"),
                "status": "error", "feeds_found": 0, "items_found": 0, "detail": detail[:240],
            })
        time.sleep(0.1)

    items = sorted(items_by_url.values(), key=lambda item: item.get("published_at") or "", reverse=True)[:MAX_ITEMS]
    error_count = sum(status["status"] == "error" for status in statuses)
    enabled_count = sum(bool(source.get("automated", False)) for source in sources_document.get("sources", []))
    ok_count = sum(status["status"] == "ok" for status in statuses)
    collection_status = "failed" if enabled_count and not ok_count else "partial" if error_count else "complete"
    output = {
        "schema_version": 1,
        "period": {"start": start.isoformat(), "end": end.isoformat()},
        "realized_at": now.date().isoformat(),
        "last_run": collected_at,
        "collection_status": collection_status,
        "collection_summary": {
            **totals,
            "sources_checked": enabled_count,
            "sources_ok": ok_count,
            "sources_failed": error_count,
            "items_for_human_review": len(items),
        },
        "items": items,
        "source_checks": statuses,
        "limits": (
            "Collecte limitée aux flux RSS/Atom publics configurés ou autodéclarés. "
            "Le filtrage par mots-clés ne confirme pas la pertinence métier ni l’exactitude des affirmations. "
            "Notes, effets juridiques, opportunités et recommandations nécessitent une vérification humaine. "
            "Les réseaux sociaux et vidéos sont exclus de la collecte automatisée."
        ),
    }
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(output, ensure_ascii=False, indent=2) + "\n"
    archive_path.write_text(serialized, encoding="utf-8")
    OUTPUT_FILE.write_text(serialized, encoding="utf-8")
    print(
        f"Rapport {start:%Y-%m}: {len(items)} entrée(s) à vérifier; "
        f"{ok_count}/{enabled_count} source(s) accessible(s), {error_count} en erreur."
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(collect())
    except Exception as error:
        print(f"Échec de collecte : {error}", file=sys.stderr)
        raise
