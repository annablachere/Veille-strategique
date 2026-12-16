import test from "node:test";
import assert from "node:assert/strict";
import { scoreItem } from "../js/scoring.js";
import { filterItems } from "../js/filters.js";

test("score /10 is the sum of five /2 criteria", () => {
  const score = scoreItem({ author: 2, date: 2, source: 2, coherence: 1, intent: 1 });
  assert.equal(score.total, 8);
});

test("missing and out-of-range criteria remain at zero", () => {
  assert.equal(scoreItem({ author: 3, date: -1, source: null }).total, 0);
});

test("filters category, keyword and confidence", () => {
  const items = [
    { title:"Décision ARCEP", category:"regulation", source:"ARCEP", published_at:"2026-12-15", scores:{author:2,date:2,source:2,coherence:2,intent:2} },
    { title:"Témoignage utilisateur", category:"technology", source:"LinkedIn", published_at:"2026-12-14", scores:{author:1,date:1,source:1,coherence:1,intent:0} }
  ];
  assert.equal(filterItems(items, { category:"regulation", confidence:"high" }).length, 1);
  assert.equal(filterItems(items, { query:"témoignage" }).length, 1);
});
