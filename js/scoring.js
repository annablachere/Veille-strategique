export const CRITERIA = [
  ["author", "Auteur", "Identité, reconnaissance et compétence vérifiables."],
  ["date", "Date", "Date de publication vérifiée et actualité adaptée."],
  ["source", "Source(s)", "Origine primaire identifiée, reprise distinguée."],
  ["coherence", "Cohérence", "Propos factuel, logique, vérifiable et corroboré."],
  ["intent", "Intention", "Objectif compréhensible et conflits d’intérêts évalués avec preuves."]
];

export function scoreItem(scores = {}) {
  const total = CRITERIA.reduce((sum, [key]) => sum + bounded(scores[key]), 0);
  return { total, level: total >= 8 ? "Fiabilité élevée" : total >= 6 ? "Fiabilité moyenne" : "Fiabilité limitée" };
}

function bounded(value) {
  const score = Number(value);
  return Number.isInteger(score) && score >= 0 && score <= 2 ? score : 0;
}
