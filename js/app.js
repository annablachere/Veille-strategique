import { CRITERIA, reliabilityLevel, scoreItem } from "./scoring.js";
import { filterItems } from "./filters.js";
import { CATEGORIES, renderCategoryChart, renderMetrics, renderSourceStatus } from "./dashboard.js";

const viewElements = {
  dashboard: document.querySelector("#dashboard-view"),
  feed: document.querySelector("#feed-view"),
  scoring: document.querySelector("#scoring-view")
};
const labels = { competitive: "Veille concurrentielle", commercial: "Veille commerciale", regulatory: "Veille réglementaire", reputation: "Veille e-réputation" };
let items = [];
let sources = [];
let collection = {};
let currentView = "dashboard";

document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => selectView(tab.dataset.view)));
document.querySelector("#search-input").addEventListener("input", renderFeed);
document.querySelector("#priority-filter").addEventListener("change", renderFeed);
document.querySelector("#sort-filter").addEventListener("change", renderFeed);
document.querySelector("#export-button").addEventListener("click", exportCsv);

loadData();

async function loadData() {
  try {
    const [dataResponse, sourcesResponse] = await Promise.all([
      fetch("./data/informations.json", { cache: "no-store" }),
      fetch("./data/sources.json", { cache: "no-store" })
    ]);
    if (!dataResponse.ok || !sourcesResponse.ok) throw new Error("Les fichiers de données ne sont pas disponibles.");
    const data = await dataResponse.json();
    const sourceData = await sourcesResponse.json();
    items = Array.isArray(data.items) ? data.items.filter(isDisplayable) : [];
    sources = Array.isArray(sourceData.sources) ? sourceData.sources : [];
    collection = data;
    renderAll();
  } catch (error) {
    document.querySelector("#update-label").textContent = "Données indisponibles";
    document.querySelector("#collection-alert").hidden = false;
    document.querySelector("#collection-alert").textContent = `${error.message} Hébergez cette interface sur un serveur HTTP pour charger les fichiers JSON.`;
    document.querySelector("#latest-items").innerHTML = empty("Les données de veille n’ont pas pu être chargées.");
  }
}

function isDisplayable(item) {
  try {
    const url = new URL(item.url);
    return ["http:", "https:"].includes(url.protocol) && item.title && item.source && item.category && item.scores;
  } catch {
    return false;
  }
}

function renderAll() {
  renderDashboard();
  renderRubric();
  renderFeed();
  renderVerification();
  document.querySelector("#update-label").textContent = collection.last_run
    ? `Collecte · ${formatDate(collection.last_run)}`
    : "Collecte planifiée · en attente du premier passage";
  document.querySelector("#updated-at").textContent = collection.updated_at
    ? `Données actualisées le ${formatDate(collection.updated_at)}`
    : "Aucune collecte effectuée";
  const failures = (collection.source_status || []).filter((status) => status.status === "error");
  const alert = document.querySelector("#collection-alert");
  if (failures.length) {
    alert.hidden = false;
    alert.textContent = `${failures.length} source(s) n’ont pas pu être collectées. Le détail est indiqué dans l’état des sources; aucune donnée manquante n’a été inventée.`;
  } else {
    alert.hidden = true;
  }
}

function renderDashboard() {
  document.querySelector("#metrics").innerHTML = renderMetrics(items);
  document.querySelector("#category-chart").innerHTML = renderCategoryChart(items);
  document.querySelector("#source-status").innerHTML = sources.length
    ? renderSourceStatus(sources, collection.source_status)
    : empty("Aucune source configurée.");
  const latest = [...items].sort((a, b) => dateValue(b) - dateValue(a)).slice(0, 5);
  document.querySelector("#latest-count").textContent = `${latest.length} / ${items.length}`;
  document.querySelector("#latest-items").innerHTML = latest.length ? latest.map(renderItem).join("") : empty("Aucune publication collectée pour le moment.", "Les actualités apparaîtront après une collecte réussie. Chaque entrée devra conserver son lien source.");
}

function renderFeed() {
  const view = currentView;
  if (!CATEGORIES[view]) return;
  const query = document.querySelector("#search-input").value;
  const priority = document.querySelector("#priority-filter").value;
  const sort = document.querySelector("#sort-filter").value;
  const selected = filterItems(items, { category: view, query, priority, sort });
  document.querySelector("#feed-eyebrow").textContent = labels[view].toLocaleUpperCase("fr");
  document.querySelector("#feed-title").textContent = labels[view];
  document.querySelector("#feed-count").textContent = `${selected.length} information(s)`;
  document.querySelector("#feed-items").innerHTML = selected.length ? selected.map(renderItem).join("") : empty("Aucune information dans cette rubrique.", "La page n’affiche que les entrées collectées avec une source et un lien vérifiable.");
}

function renderItem(item) {
  const { percentage } = scoreItem(item.scores);
  const level = reliabilityLevel(percentage);
  const published = item.published_at ? formatDate(item.published_at) : "Date non vérifiable";
  const author = item.author || "Auteur non vérifiable";
  const category = CATEGORIES[item.category] || "Catégorie non renseignée";
  const impact = item.impact ? capitalize(item.impact) : "Non qualifié";
  const priority = item.priority ? capitalize(item.priority) : "Non qualifiée";
  const recommendation = item.recommendation || "Aucune recommandation automatique";
  const scoreDetails = CRITERIA.map(([key, label]) => `<span class="score-chip">${label} : ${safeScore(item.scores[key])}/5</span>`).join("");
  const warning = percentage < 60 ? `<span class="tag warning">${percentage < 40 ? "À écarter des conclusions" : "Vérification obligatoire"}</span>` : "";
  const summary = item.summary || "Aucun résumé fourni par la source.";
  return `<article class="item-card ${percentage < 60 ? "flagged" : ""}">
    <div class="item-top"><div><div class="item-tags"><span class="tag category">${escapeHtml(category)}</span>${warning}<span class="tag">Priorité : ${escapeHtml(priority)}</span></div><h3 class="item-title">${escapeHtml(item.title)}</h3></div><div class="reliability"><strong class="${level.className}">${percentage} %</strong><small>${escapeHtml(level.label)}</small></div></div>
    <p class="item-summary">${escapeHtml(summary)}</p>
    <div class="item-meta">
      <span><b>Auteur :</b> ${escapeHtml(author)}</span>
      <span><b>Source :</b> ${escapeHtml(item.source)}</span>
      <span><b>Publication :</b> ${escapeHtml(published)}</span>
      <span><b>Collectée :</b> ${escapeHtml(item.collected_at ? formatDate(item.collected_at) : "Date non disponible")}</span>
      <span><b>Impact :</b> ${escapeHtml(impact)}</span>
      <span><b>Recommandation :</b> ${escapeHtml(recommendation)}</span>
      <span><b>Publication originale :</b> <a href="${escapeAttribute(item.url)}" target="_blank" rel="noopener noreferrer">Ouvrir la source ↗</a></span>
      <span><b>Score documentaire :</b> ${scoreItem(item.scores).total}/25</span>
      <span><b>Évaluation :</b> ${escapeHtml(item.assessment_status || "À vérifier")}</span>
    </div>
    <details class="score-details"><summary>Détail des cinq critères</summary><div class="score-grid">${scoreDetails}</div><p class="editorial-note">Les propos et l’intention ne sont pas évalués automatiquement. Ce score ne certifie pas l’exactitude ni l’applicabilité de l’information.</p></details>
  </article>`;
}

function renderRubric() {
  document.querySelector("#rubric").innerHTML = CRITERIA.map(([, label, detail]) => `<div class="rubric-item"><strong>${label} · /5</strong><span>${detail}</span></div>`).join("");
}

function renderVerification() {
  const flagged = items.filter((item) => scoreItem(item.scores).percentage < 60).sort((a, b) => scoreItem(a.scores).percentage - scoreItem(b.scores).percentage);
  document.querySelector("#verification-items").innerHTML = flagged.length ? flagged.map(renderItem).join("") : empty("Aucune information à vérifier.", "Les informations sous 60 % seront listées ici.");
}

function selectView(view) {
  currentView = view;
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.view === view));
  viewElements.dashboard.hidden = view !== "dashboard";
  viewElements.feed.hidden = !CATEGORIES[view];
  viewElements.scoring.hidden = view !== "scoring";
  if (CATEGORIES[view]) renderFeed();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function exportCsv() {
  const category = CATEGORIES[currentView] ? currentView : null;
  const rows = filterItems(items, { category, query: CATEGORIES[currentView] ? document.querySelector("#search-input").value : "", priority: CATEGORIES[currentView] ? document.querySelector("#priority-filter").value : "", sort: CATEGORIES[currentView] ? document.querySelector("#sort-filter").value : "date" });
  const headers = ["Date de collecte", "Date de publication", "Type de veille", "Titre", "Auteur", "Source", "URL", "Propos", "Intention", "Score auteur", "Score date", "Score source", "Score propos", "Score intention", "Score total /25", "Fiabilité %", "Impact", "Priorité", "Recommandation"];
  const records = rows.map((item) => {
    const scored = scoreItem(item.scores);
    return [item.collected_at || "", item.published_at || "", CATEGORIES[item.category] || "", item.title, item.author || "Auteur non vérifiable", item.source, item.url, item.summary || "", item.intent || "Non évaluée automatiquement", item.scores.author, item.scores.date, item.scores.source, item.scores.claims, item.scores.intent, scored.total, scored.percentage, item.impact || "Non qualifié", item.priority || "Non qualifiée", item.recommendation || "Aucune recommandation automatique"];
  });
  const csv = [headers, ...records].map((row) => row.map(csvCell).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "veille-conexio-telecom.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function csvCell(value) { return `"${String(value ?? "").replace(/"/g, '""')}"`; }
function safeScore(value) { const score = Number(value); return Number.isInteger(score) && score >= 0 && score <= 5 ? score : 0; }
function dateValue(item) { const parsed = Date.parse(item.published_at || ""); return Number.isNaN(parsed) ? 0 : parsed; }
function formatDate(value) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Date non vérifiable" : new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" }).format(parsed);
}
function capitalize(value) { return `${value.charAt(0).toLocaleUpperCase("fr")}${value.slice(1)}`; }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
function escapeAttribute(value) { return escapeHtml(value); }
function empty(title, detail = "") { return `<div class="empty-state"><strong>${escapeHtml(title)}</strong>${escapeHtml(detail)}</div>`; }
