import { scoreItem } from "./scoring.js";

export function filterItems(items, options = {}) {
  const category = options.category;
  const query = (options.query || "").trim().toLocaleLowerCase("fr");
  const confidence = options.confidence || "";
  const sort = options.sort || "date";
  const score = (item) => scoreItem(item.scores).total;
  return items.filter((item) => {
    if (category && item.category !== category) return false;
    if (confidence && score(item) === null) return false;
    if (confidence === "high" && score(item) < 8) return false;
    if (confidence === "medium" && (score(item) < 6 || score(item) >= 8)) return false;
    if (confidence === "low" && score(item) >= 6) return false;
    if (!query) return true;
    return [item.title, item.summary, item.source, item.device, item.organization]
      .some((value) => String(value || "").toLocaleLowerCase("fr").includes(query));
  }).sort((a, b) => {
    if (sort === "reliability") return (score(b) ?? -1) - (score(a) ?? -1);
    if (sort === "impact") return (b.impact || "").localeCompare(a.impact || "", "fr");
    return Date.parse(b.published_at || "") - Date.parse(a.published_at || "");
  });
}
