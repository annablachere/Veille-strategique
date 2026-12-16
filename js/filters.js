import { scoreItem } from "./scoring.js";

export function filterItems(items, { category, query = "", priority = "", sort = "date" } = {}) {
  const needle = query.trim().toLocaleLowerCase("fr");
  const filtered = items.filter((item) => {
    if (category && item.category !== category) return false;
    if (priority === "unqualified" && item.priority) return false;
    if (priority && priority !== "unqualified" && item.priority !== priority) return false;
    if (!needle) return true;
    return [item.title, item.summary, item.author, item.source, item.category]
      .some((value) => String(value || "").toLocaleLowerCase("fr").includes(needle));
  });

  return filtered.sort((a, b) => {
    if (sort === "reliability") return scoreItem(b.scores).percentage - scoreItem(a.scores).percentage || dateValue(b) - dateValue(a);
    if (sort === "priority") return priorityValue(b.priority) - priorityValue(a.priority) || dateValue(b) - dateValue(a);
    return dateValue(b) - dateValue(a);
  });
}

function dateValue(item) {
  const parsed = Date.parse(item.published_at || "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

function priorityValue(priority) {
  return ({ critical: 4, high: 3, medium: 2, low: 1 })[priority] || 0;
}
