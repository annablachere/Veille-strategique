#!/usr/bin/env python3
"""Collect only RSS/Atom entries exposed by the configured source websites."""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCES_PATH = ROOT / "data" / "sources.json"
DATA_PATH = ROOT / "data" / "informations.json"
USER_AGENT = "CONEXIO-veille/1.0 (+https://github.com/annablachere/Veille-strategique)"
MAX_BYTES = 2_000_000
MAX_ITEMS = 500
TRACKING_PARAMS = {"fbclid", "gclid", "mc_cid", "mc_eid"}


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
        is_feed = "alternate" in rel and (
            "rss" in content_type or "atom" in content_type or "xml" in content_type
        )
        if href and (is_feed or re.search(r"\.(rss|atom|xml)(?:[?#]|$)", href, re.I)):
            self.links.append(href)


def fetch(url: str) -> tuple[bytes, str]:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/atom+xml, application/rss+xml, application/xml, text/xml, text/html;q=0.9"})
    with urllib.request.urlopen(request, timeout=20) as response:
        content = response.read(MAX_BYTES + 1)
        if len(content) > MAX_BYTES:
            raise ValueError("Réponse supérieure à 2 Mo.")
        return content, response.headers.get_content_type()


def discover_feeds(source_url: str) -> list[str]:
    body, content_type = fetch(source_url)
    if "xml" in content_type or "rss" in content_type or "atom" in content_type:
        return [source_url]
    parser = FeedLinkParser()
    parser.feed(body.decode("utf-8", errors="replace"))
    candidates: list[str] = []
    for link in parser.links:
        absolute = urllib.parse.urljoin(source_url, link)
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


def item_link(element: ET.Element, source_url: str) -> str:
    for child in element:
        if local_name(child) == "link":
            href = child.attrib.get("href", "").strip()
            rel = child.attrib.get("rel", "alternate").lower()
            value = href if href and rel in {"alternate", ""} else (child.text or "").strip()
            if value:
                absolute = urllib.parse.urljoin(source_url, value)
                if urllib.parse.urlparse(absolute).scheme in {"http", "https"}:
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


def strip_markup(text: str) -> str:
    text = re.sub(r"<[^>]*>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def parse_feed(body: bytes, source: dict, feed_url: str, collected_at: str) -> list[dict]:
    root = ET.fromstring(body)
    elements = [element for element in root.iter() if local_name(element) in {"item", "entry"}]
    results = []
    for element in elements:
        title = strip_markup(child_text(element, "title"))
        url = item_link(element, feed_url)
        if not title or not url:
            continue
        author = strip_markup(child_text(element, "author", "creator")) or None
        published = parse_date(child_text(element, "published", "pubdate", "date", "updated"))
        summary = strip_markup(child_text(element, "summary", "description", "encoded", "content"))
        scores = {
            "author": 5 if author else 0,
            "date": 5 if published else 0,
            "source": int(source["source_score"]),
            "claims": 0,
            "intent": 0,
        }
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
            "intent": None,
            "scores": scores,
            "impact": None,
            "priority": None,
            "recommendation": None,
            "assessment_status": "À vérifier · propos et intention non évalués automatiquement",
        })
    return results


def canonical_url(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    query = [(key, value) for key, value in query if not key.lower().startswith("utm_") and key.lower() not in TRACKING_PARAMS]
    return urllib.parse.urlunsplit((parsed.scheme.lower(), parsed.netloc.lower(), parsed.path, urllib.parse.urlencode(query), ""))


def load_json(path: Path, default: dict) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def collect() -> int:
    source_document = load_json(SOURCES_PATH, {"sources": []})
    old_document = load_json(DATA_PATH, {"items": []})
    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    old_items = {canonical_url(item["url"]): item for item in old_document.get("items", []) if item.get("url")}
    source_status = []

    for source in source_document.get("sources", []):
        if source.get("enabled") is False:
            source_status.append({"id": source["id"], "status": "disabled", "items_found": 0, "detail": source.get("reason", "Connecteur non configuré.")})
            continue
        try:
            feeds = discover_feeds(source["url"])
            found = []
            if not feeds:
                raise ValueError("Aucun flux RSS/Atom autodéclaré sur la page source.")
            for feed_url in feeds:
                body, _ = fetch(feed_url)
                found.extend(parse_feed(body, source, feed_url, now))
            for item in found:
                previous = old_items.get(item["id"])
                if previous:
                    item["collected_at"] = previous.get("collected_at", now)
                old_items[item["id"]] = item
            source_status.append({"id": source["id"], "status": "ok", "items_found": len(found), "feeds_checked": len(feeds)})
        except (urllib.error.URLError, TimeoutError, ValueError, ET.ParseError, KeyError, OSError) as error:
            message = str(error.reason) if isinstance(error, urllib.error.URLError) else str(error)
            source_status.append({"id": source["id"], "status": "error", "items_found": 0, "detail": message[:240]})
        time.sleep(0.15)

    items = sorted(old_items.values(), key=lambda item: item.get("published_at") or item.get("collected_at") or "", reverse=True)[:MAX_ITEMS]
    output = {"schema_version": 1, "last_run": now, "updated_at": now, "items": items, "source_status": source_status}
    DATA_PATH.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    error_count = sum(status["status"] == "error" for status in source_status)
    print(f"Collecte terminée : {len(items)} information(s), {error_count} source(s) en erreur.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(collect())
    except Exception as error:
        print(f"Échec de collecte : {error}", file=sys.stderr)
        raise
