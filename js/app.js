import { CRITERIA, scoreItem } from "./scoring.js";
import { filterItems } from "./filters.js";

const SECTION_LABELS = {
  regulation: "Réglementation et obligations",
  market: "Marché et concurrence",
  technology: "Technologies et innovations",
  occitanie: "Actualités locales — Occitanie",
  sources: "Sources et fiabilité"
};

let items = [];
let sources = [];

const dataPromise = Promise.all([
  fetch("./data/informations.json", { cache: "no-store" }).then((response) => response.ok ? response.json() : Promise.reject(new Error("Données indisponibles"))),
  fetch("./data/sources.json", { cache: "no-store" }).then((response) => response.ok ? response.json() : Promise.reject(new Error("Répertoire des sources indisponible")))
]).catch((error) => {
  document.querySelector("#feed-items").innerHTML = `<div class="empty-state"><strong>Données non chargées</strong>${escapeHtml(error.message)}</div>`;
  return [null, null];
});

document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => selectView(tab.dataset.view)));
document.querySelector("#search-input").addEventListener("input", renderFeed);
document.querySelector("#confidence-filter").addEventListener("change", renderFeed);
document.querySelector("#sort-filter").addEventListener("change", renderFeed);
document.querySelector("#export-button").addEventListener("click", exportCsv);

dataPromise.then(([data, sourceData]) => {
  items = Array.isArray(data?.items) ? data.items.filter(isDisplayable) : [];
  sources = Array.isArray(sourceData?.sources) ? sourceData.sources : [];
  document.querySelector("#metric-total").textContent = items.length;
  document.querySelector("#metric-sources").textContent = sources.filter((source) => source.official).length;
  renderSourceChecks(data);
  renderSources();
  renderFeed();
});

function isDisplayable(item) {
  try {
    return Boolean(item.title && item.source && item.url && new URL(item.url).protocol.match(/^https?:$/));
  } catch {
    return false;
  }
}

function selectView(view) {
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.view === view));
  document.querySelector("#synthese-view").hidden = view !== "synthese";
  document.querySelector("#sources-view").hidden = view !== "sources";
  document.querySelector("#feed-view").hidden = !SECTION_LABELS[view];
  if (SECTION_LABELS[view]) {
    document.querySelector("#feed-eyebrow").textContent = "SECTION";
    document.querySelector("#feed-title").textContent = SECTION_LABELS[view];
    renderFeed(view);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderFeed(category) {
  const view = category || document.querySelector(".tab.active")?.dataset.view;
  if (!SECTION_LABELS[view]) return;
  const options = {
    category: view,
    query: document.querySelector("#search-input").value,
    confidence: document.querySelector("#confidence-filter").value,
    sort: document.querySelector("#sort-filter").value
  };
  const selected = filterItems(items, options);
  document.querySelector("#feed-count").textContent = `${selected.length} information${selected.length > 1 ? "s" : ""}`;
  document.querySelector("#feed-items").innerHTML = selected.length
    ? selected.map(renderItem).join("")
    : `<div class="empty-state"><strong>Aucune nouveauté pertinente vérifiée</strong>Aucune entrée vérifiable n’est publiée dans cette section pour la période concernée.</div>`;
}

function renderItem(item) {
  const score = scoreItem(item.scores);
  const details = CRITERIA.map(([key, label]) => {
    const number = bounded(item.scores?.[key]);
    const justification = item.score_justifications?.[key] || "Justification non disponible.";
    return `<span title="${escapeAttribute(justification)}">${label} : ${number}/2</span>`;
  }).join("");
  return `<article class="item-card">
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.summary || "Résumé factuel non disponible.")}</p>
    <p><strong>Dispositif :</strong> ${escapeHtml(item.device || "Non précisé")} · <strong>Publics :</strong> ${escapeHtml(item.audience || "Non précisé")}</p>
    <p><strong>Publication :</strong> ${escapeHtml(item.published_at || "Date non vérifiée")} · <strong>Entrée en vigueur :</strong> ${escapeHtml(item.effective_at || "Non indiquée")}</p>
    <p><strong>Conséquences :</strong> ${escapeHtml(item.consequences || "Non qualifiées")} · <strong>Source :</strong> ${escapeHtml(item.source)}</p>
    <p><a href="${escapeAttribute(item.url)}" target="_blank" rel="noopener noreferrer">Lien direct vers la source ↗</a></p>
    <div class="score-breakdown">${details}<span><strong>Total : ${score.total}/10 — ${escapeHtml(score.level)}</strong></span></div>
  </article>`;
}

function renderSources() {
  document.querySelector("#source-grid").innerHTML = sources.length
    ? sources.map((source) => `<article class="source-card"><strong>${escapeHtml(source.name)}</strong><a href="${escapeAttribute(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.url)} ↗</a><p>${source.official ? "Source institutionnelle ou publique" : "Source professionnelle reconnue"} · ${escapeHtml(source.scope || "Périmètre à préciser")}</p></article>`).join("")
    : `<div class="empty-state"><strong>Répertoire indisponible</strong>Le fichier des sources n’a pas pu être chargé.</div>`;
}

function renderSourceChecks(data) {
  const checks = Array.isArray(data?.source_checks) ? data.source_checks : [];
  const names = checks.map((check) => check.name);
  document.querySelector("#checked-sources").textContent = names.length
    ? `${names.join(", ")} — liens consultés le ${formatDate(data.realized_at)}.`
    : "Aucune source n’a encore été testée.";
  document.querySelector("#access-limit").textContent = data?.limits || "Aucune limite de consultation consignée.";
}

function exportCsv() {
  const selected = filterItems(items, {
    category: document.querySelector(".tab.active")?.dataset.view,
    query: document.querySelector("#search-input").value,
    confidence: document.querySelector("#confidence-filter").value,
    sort: document.querySelector("#sort-filter").value
  });
  const headers = ["Titre", "Résumé", "Domaine", "Organisme", "Dispositif", "Public", "Publication", "Entrée en vigueur", "Conséquences", "Source", "URL", "Auteur /2", "Date /2", "Sources /2", "Cohérence /2", "Intention /2", "Total /10"];
  const rows = selected.map((item) => {
    const total = scoreItem(item.scores).total;
    return [item.title, item.summary, item.category, item.organization, item.device, item.audience, item.published_at, item.effective_at, item.consequences, item.source, item.url, bounded(item.scores?.author), bounded(item.scores?.date), bounded(item.scores?.source), bounded(item.scores?.coherence), bounded(item.scores?.intent), total];
  });
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  link.download = "veille-mensuelle-conexio-telecom-2026-12.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function bounded(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 2 ? number : 0;
}
function formatDate(value) {
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? "date non disponible" : new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(date);
}
function csvCell(value) { return `"${String(value ?? "").replace(/"/g, '""')}"`; }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]); }
function escapeAttribute(value) { return escapeHtml(value); }
