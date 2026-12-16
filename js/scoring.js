export const CRITERIA = [
  ["author", "Auteur", "Identité et expertise explicitement attribuées."],
  ["date", "Date", "Date de publication présente et analysable."],
  ["source", "Source", "Origine directe et niveau de vérifiabilité documentaire."],
  ["claims", "Propos", "Précision, cohérence et preuves des affirmations."],
  ["intent", "Intention", "Objectif éditorial et éventuels conflits d’intérêts."]
];

export function scoreItem(scores = {}) {
  const total = CRITERIA.reduce((sum, [key]) => sum + clamp(scores[key]), 0);
  return { total, percentage: Math.round((total / 25) * 100) };
}

function clamp(value) {
  const score = Number(value);
  return Number.isInteger(score) && score >= 0 && score <= 5 ? score : 0;
}

export function reliabilityLevel(percentage) {
  if (percentage >= 80) return { label: "Très fiable", className: "level-high" };
  if (percentage >= 60) return { label: "Fiable · vérifier", className: "level-good" };
  if (percentage >= 40) return { label: "Fiabilité limitée", className: "level-warn" };
  return { label: "Peu fiable · écarter", className: "level-low" };
}
