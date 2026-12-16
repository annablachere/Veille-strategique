import { scoreItem } from "./scoring.js";

export function filterItems(items, options = {}) {
  const category = options.category;
  const query = (options.query || "").trim().toLocaleLowerCase("fr");
  const assessment = options.assessment || "";
  const sort = options.sort || "date";
  const score = (item) => scoreItem(item.scores).total;
  return items.filter((item) => {
    if (category && item.category !== category) return false;
    if (assessment === "verified" && item.assessment_status !== "verified") return false;
    if (assessment === "review" && item.assessment_status === "verified") return false;
    if (!query) return true;
    return [item.title, item.summary, item.source, item.device, item.organization]
      .some((value) => String(value || "").toLocaleLowerCase("fr").includes(query));
  }).sort((a, b) => {
    if (sort === "reliability") return (score(b) ?? -1) - (score(a) ?? -1);
    if (sort === "impact") return (b.impact || "").localeCompare(a.impact || "", "fr");
    return Date.parse(b.published_at || "") - Date.parse(a.published_at || "");
  });
}
