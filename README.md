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

## Collecte mensuelle

Une GitHub Action collecte les flux RSS/Atom publics configurés le premier jour du mois à 06:17 UTC. Elle archive les résultats dans `data/archive/AAAA-MM.json` et met à jour `data/informations.json`, qui alimente cette page GitHub Pages. Elle peut aussi être lancée à la demande dans **Actions → Collecte mensuelle → Run workflow**; le champ facultatif `month` accepte `AAAA-MM` (vide : mois précédent). Le mois en cours est collecté du premier jour jusqu’au jour d’exécution.

La collecte ne contourne ni authentification ni restrictions d’accès. Les sources sans flux public sont signalées en erreur, les réseaux sociaux restent à consulter manuellement. Les flux sont filtrés par mots-clés : une entrée collectée est une piste à vérifier, pas une analyse ni une conclusion. Le collecteur n’attribue aucun score de fiabilité; les cinq critères restent « non évalués » jusqu’à une revue humaine.

L’interface résume les cinq entrées les plus récentes, permet de parcourir les résultats par pages de 12, filtre par état de revue et affiche l’état de chaque source. Les tris par score et par impact sont désactivés tant qu’aucune valeur n’a été qualifiée. Le workflow nécessite que les GitHub Actions et l’écriture du dépôt soient autorisées dans les paramètres du dépôt.

## Structure

- `index.html` : synthèse et onglets.
- `css/style.css` : interface responsive.
- `js/app.js` : navigation, filtres, rendu et export CSV.
- `js/filters.js` : filtres et tris.
- `js/scoring.js` : calcul du barème /10.
- `data/informations.json` : informations vérifiées retenues.
- `data/sources.json` : sources institutionnelles et professionnelles suivies.
