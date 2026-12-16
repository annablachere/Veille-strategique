import json
import tempfile
import unittest
from pathlib import Path

from scripts.collect import FeedLinkParser, canonical_url, parse_date, parse_feed


class CollectTests(unittest.TestCase):
    def test_extracts_declared_feed_links(self):
        parser = FeedLinkParser()
        parser.feed(
            '<link rel="alternate" type="application/rss+xml" href="/news.xml">'
            '<link rel="stylesheet" href="/style.css">'
            '<link rel="alternate" type="application/atom+xml" href="http://bad.example/feed">'
        )
        self.assertEqual(parser.links, ["/news.xml", "http://bad.example/feed"])

    def test_parses_rss_without_inventing_missing_metadata(self):
        xml = b"""<rss><channel><item><title>Publication de test</title>
        <link>https://official.example/article</link><description>Resume factuel.</description>
        <pubDate>Tue, 16 Dec 2025 10:00:00 +0100</pubDate></item></channel></rss>"""
        source = {"category": "regulatory", "source_score": 5, "name": "Source officielle", "url": "https://official.example/"}
        item = parse_feed(xml, source, source["url"], "2025-12-17T00:00:00Z")[0]
        self.assertEqual(item["author"], None)
        self.assertEqual(item["published_at"], "2025-12-16T09:00:00Z")
        self.assertEqual(item["scores"], {"author": 0, "date": 5, "source": 5, "claims": 0, "intent": 0})
        self.assertEqual(item["url"], "https://official.example/article")
        self.assertIsNone(item["impact"])

    def test_parses_atom_alternate_link_and_date(self):
        xml = """<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom</title>
        <link rel="self" href="https://feed.example/self"/>
        <link rel="alternate" href="https://official.example/item"/>
        <author><name>Équipe officielle</name></author><updated>2025-12-16T10:00:00Z</updated></entry></feed>"""
        xml = xml.encode("utf-8")
        source = {"category": "commercial", "source_score": 5, "name": "Source", "url": "https://official.example/"}
        item = parse_feed(xml, source, source["url"], "2025-12-17T00:00:00Z")[0]
        self.assertEqual(item["url"], "https://official.example/item")
        self.assertEqual(item["author"], "Équipe officielle")
        self.assertEqual(item["scores"]["author"], 5)

    def test_canonical_url_removes_tracking_and_fragment(self):
        self.assertEqual(
            canonical_url("HTTPS://Example.com/a?utm_source=news&id=1#section"),
            "https://example.com/a?id=1",
        )

    def test_invalid_date_is_not_fabricated(self):
        self.assertIsNone(parse_date("date inconnue"))


if __name__ == "__main__":
    unittest.main()
