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
let sourceChecks = [];
let visibleCount = 12;
let currentCategory = "";

const dataPromise = Promise.all([
  fetch("./data/informations.json", { cache: "no-store" }).then((response) => response.ok ? response.json() : Promise.reject(new Error("Données indisponibles"))),
  fetch("./data/sources.json", { cache: "no-store" }).then((response) => response.ok ? response.json() : Promise.reject(new Error("Répertoire des sources indisponible")))
]).catch((error) => {
  document.querySelector("#feed-items").innerHTML = `<div class="empty-state"><strong>Données non chargées</strong>${escapeHtml(error.message)}</div>`;
  return [null, null];
});

document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => selectView(tab.dataset.view)));
document.querySelector("#export-button").addEventListener("click", exportCsv);
document.querySelector("#show-more").addEventListener("click", () => {
  visibleCount += 12;
  renderFeed();
});
document.querySelector("#browse-all").addEventListener("click", () => {
  selectView(items[0]?.category || "regulation");
});
document.querySelector("#search-input").addEventListener("input", () => {
  visibleCount = 12;
  renderFeed();
});
document.querySelector("#assessment-filter").addEventListener("change", () => {
  visibleCount = 12;
  renderFeed();
});
document.querySelector("#sort-filter").addEventListener("change", () => {
  visibleCount = 12;
  renderFeed();
});

dataPromise.then(([data, sourceData]) => {
  items = Array.isArray(data?.items) ? data.items.filter(isDisplayable) : [];
  sources = Array.isArray(sourceData?.sources) ? sourceData.sources : [];
  sourceChecks = Array.isArray(data?.source_checks) ? data.source_checks : [];
  document.querySelector("#metric-total").textContent = items.length;
  document.querySelector("#metric-sources").textContent = sources.filter((source) => source.official).length;
  document.querySelector("#metric-review").textContent = items.filter((item) => item.assessment_status !== "verified").length;
  document.querySelector("#metric-verified").textContent = items.filter((item) => item.assessment_status === "verified").length;
  renderCategorySummary();
  updateSortOptions();
  renderCollectionStatus(data);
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
  currentCategory = SECTION_LABELS[view] ? view : "";
  visibleCount = 12;
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.view === view));
  document.querySelector("#synthese-view").hidden = view !== "synthese";
  document.querySelector("#sources-view").hidden = view !== "sources";
  document.querySelector("#feed-view").hidden = !SECTION_LABELS[view] || view === "sources";
  if (SECTION_LABELS[view] && view !== "sources") {
    document.querySelector("#feed-eyebrow").textContent = "SECTION";
    document.querySelector("#feed-title").textContent = SECTION_LABELS[view];
    renderFeed(view);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderFeed(category) {
  const view = category || currentCategory || document.querySelector(".tab.active")?.dataset.view;
  if (!SECTION_LABELS[view] || view === "sources") return;
  currentCategory = view;
  const options = {
    category: view,
    query: document.querySelector("#search-input").value,
    assessment: document.querySelector("#assessment-filter").value,
    sort: document.querySelector("#sort-filter").value
  };
  const selected = filterItems(items, options);
  document.querySelector("#feed-count").textContent = `${selected.length} information${selected.length > 1 ? "s" : ""}`;
  document.querySelector("#feed-items").innerHTML = selected.length
    ? selected.slice(0, visibleCount).map(renderItem).join("")
    : `<div class="empty-state"><strong>Aucune nouveauté pertinente vérifiée</strong>Aucune entrée vérifiable n’est publiée dans cette section pour la période concernée.</div>`;
  const remaining = Math.max(0, selected.length - visibleCount);
  document.querySelector("#pagination-label").textContent = selected.length
    ? `${Math.min(visibleCount, selected.length)} affichée(s) sur ${selected.length}`
    : "";
  document.querySelector("#show-more").hidden = remaining === 0;
  document.querySelector("#show-more").textContent = `Charger les ${Math.min(remaining, 12)} suivantes`;
}

function renderCategorySummary() {
  const labels = {
    regulation: "Réglementation",
    market: "Marché",
    technology: "Technologies",
    occitanie: "Occitanie",
    sources: "Sources sociales"
  };
  document.querySelector("#category-summary").innerHTML = Object.entries(labels)
    .map(([key, label]) => {
      const count = items.filter((item) => item.category === key).length;
      return `<button type="button" class="category-pill" data-category="${key}"><span>${label}</span><strong>${count}</strong></button>`;
    }).join("");
  document.querySelectorAll(".category-pill").forEach((button) => {
    button.addEventListener("click", () => selectView(button.dataset.category));
  });
}

function updateSortOptions() {
  const reliability = document.querySelector("#sort-filter option[value='reliability']");
  const impact = document.querySelector("#sort-filter option[value='impact']");
  const hasScores = items.some((item) => scoreItem(item.scores).total !== null);
  const hasImpact = items.some((item) => item.impact);
  reliability.disabled = !hasScores;
  reliability.textContent = hasScores ? "Fiabilité" : "Fiabilité (non évaluée)";
  impact.disabled = !hasImpact;
  impact.textContent = hasImpact ? "Impact" : "Impact (non qualifié)";
}

function renderItem(item) {
  const score = scoreItem(item.scores);
  const details = CRITERIA.map(([key, label]) => {
    const number = bounded(item.scores?.[key]);
    const justification = item.score_justifications?.[key] || "Justification non disponible.";
    return `<span title="${escapeAttribute(justification)}">${label} : ${number === null ? "Non évalué" : `${number}/2`}</span>`;
  }).join("");
  return `<article class="item-card">
    <div class="item-heading"><div><span class="item-category">${escapeHtml(categoryName(item.category))}</span><h3>${escapeHtml(item.title)}</h3></div><span class="review-badge">À vérifier</span></div>
    <p class="item-summary">${escapeHtml(item.summary || "Résumé factuel non disponible.")}</p>
    <div class="item-footer"><span><strong>${escapeHtml(item.source)}</strong> · ${escapeHtml(item.published_at ? formatDate(item.published_at) : "Date non vérifiée")}</span><a href="${escapeAttribute(item.url)}" target="_blank" rel="noopener noreferrer">Source originale ↗</a></div>
    <details class="item-details"><summary>Fiche, impacts et fiabilité</summary>
      <p><strong>Auteur :</strong> ${escapeHtml(item.author || "Non indiqué dans le flux")} · <strong>Collectée :</strong> ${escapeHtml(item.collected_at ? formatDate(item.collected_at) : "Date non disponible")}</p>
      <p><strong>Dispositif :</strong> ${escapeHtml(item.device || "Non précisé")} · <strong>Publics :</strong> ${escapeHtml(item.audience || "Non précisé")} · <strong>Entrée en vigueur :</strong> ${escapeHtml(item.effective_at || "Non indiquée")}</p>
      <p><strong>Conséquences :</strong> ${escapeHtml(item.consequences || "Non qualifiées")} · <strong>Évaluation :</strong> ${escapeHtml(item.assessment_status || "À vérifier")}</p>
      <div class="score-breakdown">${details}<span><strong>Total : ${score.total === null ? "Non évalué" : `${score.total}/10`} — ${escapeHtml(score.level)}</strong></span></div>
    </details>
  </article>`;
}

function categoryName(category) {
  return ({
    regulation: "Réglementation",
    market: "Marché",
    technology: "Technologie",
    occitanie: "Occitanie",
    sources: "Source sociale"
  })[category] || "Veille";
}

function renderSources() {
  document.querySelector("#source-grid").innerHTML = sources.length
    ? sources.map((source) => {
      const state = sourceChecks.find((check) => check.id === source.id);
      const stateLabel = !source.automated ? "Revue manuelle" : state?.status === "ok"
        ? `Flux accessible · ${state.items_found} entrée(s)` : state?.status === "error"
          ? "Flux indisponible" : "Non vérifiée";
      const stateClass = state?.status === "ok" ? "source-ok" : state?.status === "error" ? "source-error" : "source-manual";
      return `<article class="source-card"><div class="source-card-heading"><strong>${escapeHtml(source.name)}</strong><span class="source-state ${stateClass}">${escapeHtml(stateLabel)}</span></div><a href="${escapeAttribute(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.url)} ↗</a><p>${source.official ? "Source institutionnelle ou publique" : "Publication sociale à contrôler manuellement"} · ${escapeHtml(source.scope || "Périmètre à préciser")}</p>${state?.detail ? `<p class="source-error-detail">${escapeHtml(state.detail)}</p>` : ""}</article>`;
    }).join("")
    : `<div class="empty-state"><strong>Répertoire indisponible</strong>Le fichier des sources n’a pas pu être chargé.</div>`;
}

function renderSourceChecks(data) {
  const checks = Array.isArray(data?.source_checks) ? data.source_checks : [];
  const checked = checks.filter((check) => check.status !== "manual");
  const ok = checked.filter((check) => check.status === "ok").length;
  const failed = checked.filter((check) => check.status === "error" || check.status === "failed").length;
  const manual = checks.filter((check) => check.status === "manual");
  document.querySelector("#checked-sources").textContent = checked.length
    ? `${checked.length} source(s) automatisée(s) vérifiée(s) le ${formatDate(data.realized_at)} : ${ok} accessible(s), ${failed} en erreur. ${manual.length} connecteur(s) social(aux) laissé(s) en revue manuelle.`
    : "Aucune source n’a encore été testée.";
  const issues = checks.filter((check) => check.status === "error" || check.status === "failed");
  const issueList = issues.map((check) => `${check.name} : ${check.detail || "flux indisponible"}`).join(" · ");
  document.querySelector("#access-limit").textContent = [data?.limits, issueList].filter(Boolean).join(" Détails : ");
}

function renderCollectionStatus(data) {
  const status = data?.collection_status || "pending";
  const summary = data?.collection_summary;
  const start = data?.period?.start;
  const end = data?.period?.end;
  document.querySelector("#period-label").textContent = start && end
    ? `${formatDate(start)} – ${formatDate(end)} · rapport mensuel`
    : "Période mensuelle non définie";
  document.querySelector("#report-period").textContent = start && end
    ? `Période couverte : ${formatDate(start)} – ${formatDate(end)} · collectée le ${formatDate(data.realized_at)}`
    : "Période mensuelle en attente de collecte";
  const titles = {
    complete: "Collecte mensuelle terminée",
    partial: "Collecte mensuelle partielle",
    failed: "Collecte mensuelle en échec",
    no_verified_update: "Aucune collecte automatique effectuée",
    pending: "Collecte mensuelle en attente"
  };
  document.querySelector("#collection-title").textContent = titles[status] || "État de collecte non reconnu";
  if (items.length) {
    document.querySelector("#empty-panel").hidden = true;
    document.querySelector("#summary-items").hidden = false;
    document.querySelector("#summary-items-list").innerHTML = items.slice(0, 5).map(renderItem).join("");
    document.querySelector("#browse-all").textContent = `Parcourir toutes les entrées (${items.length})`;
    document.querySelector("#collection-message").textContent =
      `${items.length} entrée(s) de flux correspondant aux mots-clés du périmètre; elles restent à vérifier humainement. Une collecte ${status === "complete" ? "complète" : "partielle"} ne garantit ni l’exactitude des affirmations ni leur portée pour CONEXIO Telecom.`;
    return;
  }
  document.querySelector("#empty-panel").hidden = false;
  document.querySelector("#summary-items").hidden = true;
  document.querySelector("#empty-message").textContent = summary
    ? `${summary.sources_ok}/${summary.sources_checked} sources ont fourni un flux accessible; ${summary.sources_failed} source(s) sont en erreur. Aucune entrée correspondant aux mots-clés n’a été retenue pour la période.`
    : (data?.limits || "La prochaine exécution renseignera cette synthèse si des flux publics contiennent des publications pertinentes.");
  document.querySelector("#collection-message").textContent = summary
    ? `${summary.entries_read} publication(s) lue(s), ${summary.entries_keyword_matched} correspondance(s) de mots-clés; aucune note ni analyse n’est générée automatiquement.`
    : "La collecte mensuelle n’a pas encore été exécutée.";
}

function exportCsv() {
  const activeView = document.querySelector(".tab.active")?.dataset.view;
  const category = Object.hasOwn(SECTION_LABELS, activeView) ? activeView : undefined;
  const selected = filterItems(items, {
    category,
    query: document.querySelector("#search-input").value,
    assessment: document.querySelector("#assessment-filter").value,
    sort: document.querySelector("#sort-filter").value
  });
  const headers = ["Titre", "Résumé", "Domaine", "Organisme", "Dispositif", "Public", "Publication", "Entrée en vigueur", "Conséquences", "Source", "URL", "Statut d'évaluation", "Auteur /2", "Date /2", "Sources /2", "Cohérence /2", "Intention /2", "Total /10"];
  const rows = selected.map((item) => {
    const total = scoreItem(item.scores).total;
    return [item.title, item.summary, item.category, item.organization, item.device, item.audience, item.published_at, item.effective_at, item.consequences, item.source, item.url, item.assessment_status || "À vérifier", bounded(item.scores?.author) ?? "", bounded(item.scores?.date) ?? "", bounded(item.scores?.source) ?? "", bounded(item.scores?.coherence) ?? "", bounded(item.scores?.intent) ?? "", total ?? ""];
  });
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  link.download = "veille-mensuelle-conexio-telecom-2026-12.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function bounded(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 2 ? number : null;
}
function formatDate(value) {
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? "date non disponible" : new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(date);
}
function csvCell(value) { return `"${String(value ?? "").replace(/"/g, '""')}"`; }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]); }
function escapeAttribute(value) { return escapeHtml(value); }
