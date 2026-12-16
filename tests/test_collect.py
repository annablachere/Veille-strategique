import unittest
from datetime import date

from scripts.collect import month_period, parse_date, parse_feed, relevant


class CollectTests(unittest.TestCase):
    def test_scheduled_run_targets_previous_calendar_month(self):
        start, end = month_period(None, date(2026, 12, 1))
        self.assertEqual((start.isoformat(), end.isoformat()), ("2026-11-01", "2026-11-30"))

    def test_manual_run_can_collect_month_to_date(self):
        start, end = month_period("2026-12", date(2026, 12, 16))
        self.assertEqual((start.isoformat(), end.isoformat()), ("2026-12-01", "2026-12-16"))

    def test_future_or_invalid_month_is_rejected(self):
        with self.assertRaises(ValueError):
            month_period("2027-01", date(2026, 12, 16))
        with self.assertRaises(ValueError):
            month_period("2026-13", date(2026, 12, 16))

    def test_date_parser_does_not_invent_missing_values(self):
        self.assertIsNone(parse_date(""))
        self.assertEqual(parse_date("Tue, 16 Dec 2025 10:00:00 +0100"), "2025-12-16T09:00:00Z")

    def test_relevance_matches_accented_telecom_terms(self):
        self.assertTrue(relevant("Décision sur la fibre", "Accès au réseau"))
        self.assertFalse(relevant("Nouvelle campagne culturelle", "Un événement régional"))

    def test_feed_html_entities_are_decoded_for_display(self):
        body = b"""<rss><channel><item><title>R&amp;D fibre</title>
        <link>https://official.example/fibre</link>
        <description>Evolution fibre professionnelle &amp; reseau.</description>
        <pubDate>Tue, 16 Dec 2025 10:00:00 +0100</pubDate></item></channel></rss>"""
        source = {"category": "technology", "name": "Source publique", "url": "https://official.example/"}
        entry = parse_feed(body, source, source["url"], "2025-12-17T00:00:00Z")[0]
        self.assertEqual(entry["title"], "R&D fibre")

    def test_feed_parser_keeps_primary_link_and_leaves_scoring_unassessed(self):
        body = """<rss><channel><item>
        <title>Evolution fibre professionnelle</title>
        <link>https://official.example/fibre</link>
        <description>Une évolution du réseau fibre optique.</description>
        <pubDate>Tue, 16 Dec 2025 10:00:00 +0100</pubDate>
        </item><item><title>Arts en ville</title><link>https://official.example/arts</link>
        <description>Exposition régionale.</description><pubDate>Tue, 16 Dec 2025 10:00:00 +0100</pubDate></item>
        </channel></rss>""".encode("utf-8")
        source = {
            "category": "technology",
            "name": "Source publique",
            "url": "https://official.example/",
        }
        entries = parse_feed(body, source, source["url"], "2025-12-17T00:00:00Z")
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["url"], "https://official.example/fibre")
        self.assertEqual(entries[0]["scores"], {
            "author": None, "date": None, "source": None, "coherence": None, "intent": None,
        })


if __name__ == "__main__":
    unittest.main()
