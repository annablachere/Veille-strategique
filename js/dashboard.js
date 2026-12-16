import { scoreItem } from "./scoring.js";

export const CATEGORIES = {
  competitive: "Concurrentielle",
  commercial: "Commerciale",
  regulatory: "Réglementaire",
  reputation: "E-réputation"
};

export function renderMetrics(items) {
  const average = items.length
    ? Math.round(items.reduce((sum, item) => sum + scoreItem(item.scores).percentage, 0) / items.length)
    : null;
  const cards = [
    ["Informations collectées", items.length, "Liens d’origine conservés"],
    ["Très fiables", items.filter((item) => scoreItem(item.scores).percentage >= 80).length, "80 % et plus"],
    ["À vérifier", items.filter((item) => scoreItem(item.scores).percentage < 60).length, "Sous 60 %"],
    ["Fiabilité moyenne", average === null ? "—" : `${average} %`, "Calculée sur les critères notés"]
  ];
  return cards.map(([label, value, note]) => `<article class="metric"><div class="metric-label">${label}</div><div class="metric-value">${value}</div><div class="metric-note">${note}</div></article>`).join("");
}

export function renderCategoryChart(items) {
  const max = Math.max(1, ...Object.keys(CATEGORIES).map((key) => items.filter((item) => item.category === key).length));
  return Object.entries(CATEGORIES).map(([key, label]) => {
    const count = items.filter((item) => item.category === key).length;
    return `<div class="chart-row"><span>${label}</span><div class="chart-track"><div class="chart-fill" style="width:${(count / max) * 100}%"></div></div><span class="chart-count">${count}</span></div>`;
  }).join("");
}

export function renderSourceStatus(sources, statuses = []) {
  const stateById = new Map(statuses.map((status) => [status.id, status]));
  return sources.map((source) => {
    const status = stateById.get(source.id);
    const label = source.enabled === false ? "Accès à configurer" : status?.status === "ok"
      ? `${status.items_found} entrée(s)` : status?.status === "error" ? "Erreur de collecte" : "En attente";
    const className = source.enabled === false ? "" : status?.status === "ok" ? "ok" : status?.status === "error" ? "error" : "";
    return `<div class="source-row"><span class="source-name">${escapeHtml(source.name)}</span><span class="source-state ${className}">${escapeHtml(label)}</span></div>`;
  }).join("");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
