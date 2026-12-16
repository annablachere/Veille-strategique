import test from "node:test";
import assert from "node:assert/strict";
import { scoreItem } from "../js/scoring.js";
import { filterItems } from "../js/filters.js";

test("score /10 is the sum of five /2 criteria", () => {
  const score = scoreItem({ author: 2, date: 2, source: 2, coherence: 1, intent: 1 });
  assert.equal(score.total, 8);
});

test("missing and out-of-range criteria leave the score unassessed", () => {
  assert.equal(scoreItem({ author: 3, date: -1, source: null }).total, null);
});

test("filters category, keyword and human review status", () => {
  const items = [
    { title:"Décision ARCEP", category:"regulation", source:"ARCEP", published_at:"2026-12-15", assessment_status:"verified", scores:{author:2,date:2,source:2,coherence:2,intent:2} },
    { title:"Témoignage utilisateur", category:"technology", source:"LinkedIn", published_at:"2026-12-14", scores:{author:1,date:1,source:1,coherence:1,intent:0} },
    { title:"Flux non évalué", category:"technology", source:"ANSSI", published_at:"2026-12-13", scores:{author:null,date:null,source:null,coherence:null,intent:null} }
  ];
  assert.equal(filterItems(items, { category:"regulation", assessment:"verified" }).length, 1);
  assert.equal(filterItems(items, { query:"témoignage" }).length, 1);
  assert.deepEqual(filterItems(items, { assessment:"review" }).map((item) => item.title), ["Témoignage utilisateur", "Flux non évalué"]);
});
