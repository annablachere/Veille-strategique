export const CRITERIA = [
  ["author", "Auteur", "Identité, reconnaissance et compétence vérifiables."],
  ["date", "Date", "Date de publication vérifiée et actualité adaptée."],
  ["source", "Source(s)", "Origine primaire identifiée, reprise distinguée."],
  ["coherence", "Cohérence", "Propos factuel, logique, vérifiable et corroboré."],
  ["intent", "Intention", "Objectif compréhensible et conflits d’intérêts évalués avec preuves."]
];

export function scoreItem(scores = {}) {
  const values = CRITERIA.map(([key]) => bounded(scores[key]));
  if (values.some((value) => value === null)) {
    return { total: null, level: "Non notée" };
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return { total, level: total >= 8 ? "Fiabilité élevée" : total >= 6 ? "Fiabilité moyenne" : "Fiabilité limitée" };
}

function bounded(value) {
  if (value === null || value === undefined || value === "") return null;
  const score = Number(value);
  return Number.isInteger(score) && score >= 0 && score <= 2 ? score : null;
}
