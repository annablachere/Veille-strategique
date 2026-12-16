import test from "node:test";
import assert from "node:assert/strict";
import { scoreItem, reliabilityLevel } from "../js/scoring.js";
import { filterItems } from "../js/filters.js";

test("reliability is calculated from the five bounded criteria", () => {
  const score = scoreItem({ author: 5, date: 5, source: 5, claims: 4, intent: 4 });
  assert.deepEqual(score, { total: 23, percentage: 92 });
});

test("missing and out-of-range criteria cannot inflate reliability", () => {
  assert.deepEqual(scoreItem({ author: 6, date: -1, source: 5 }), { total: 5, percentage: 20 });
  assert.equal(reliabilityLevel(39).label, "Peu fiable · écarter");
  assert.equal(reliabilityLevel(40).label, "Fiabilité limitée");
});

test("filters category, keyword and priority; reliability sort uses calculated score", () => {
  const items = [
    { title: "Réglementation réseau", category: "regulatory", priority: "high", published_at: "2025-01-02", scores: { source: 5, author: 5, date: 5, claims: 0, intent: 0 } },
    { title: "Appel d’offres fibre", category: "commercial", priority: "low", published_at: "2025-01-03", scores: { source: 5, author: 5, date: 5, claims: 0, intent: 0 } },
    { title: "Autre texte réseau", category: "regulatory", priority: "low", published_at: "2025-01-01", scores: { source: 5, author: 0, date: 5, claims: 0, intent: 0 } }
  ];
  assert.equal(filterItems(items, { category: "regulatory", query: "réseau", priority: "high" }).length, 1);
  assert.deepEqual(filterItems(items, { category: "regulatory", sort: "reliability" }).map((item) => item.title), ["Réglementation réseau", "Autre texte réseau"]);
});
