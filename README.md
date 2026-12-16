# Veille stratégique — CONEXIO Telecom

Interface HTML responsive pour une synthèse mensuelle française couvrant les télécommunications professionnelles, la réglementation, le marché, les technologies et l’Occitanie. L’interface ne collecte pas automatiquement les actualités : les entrées doivent être ajoutées après consultation et vérification des sources; le journal de consultation et les limites sont affichés.

## Utilisation

```bash
python3 -m http.server 8000
```

Puis ouvrir `http://localhost:8000`.

## Principes

- Aucune actualité n’est fabriquée.
- Chaque information retenue doit comporter une source directe.
- La fiabilité est exprimée sur 10 avec cinq critères sur 2.
- Les contenus sociaux ou vidéos ne sont publiés que lorsqu’ils sont publiquement accessibles et vérifiables.
- Les opportunités commerciales restent distinguées des faits confirmés.

## Structure

- `index.html` : synthèse et onglets.
- `css/style.css` : interface responsive.
- `js/app.js` : navigation, filtres, rendu et export CSV.
- `js/filters.js` : filtres et tris.
- `js/scoring.js` : calcul du barème /10.
- `data/informations.json` : informations vérifiées retenues.
- `data/sources.json` : sources institutionnelles et professionnelles suivies.
