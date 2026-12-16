# Veille stratégique — CONEXIO Telecom

Interface de veille en français, publiée avec GitHub Pages et alimentée chaque jour par une GitHub Action. Les entrées affichées viennent de flux RSS/Atom découverts sur les sites déclarés dans `data/sources.json`. Aucun article, auteur, date ou lien n'est généré pour compléter le tableau de bord.

## Utilisation

- Ouvrir le site publié sur GitHub Pages (URL indiquée dans **Settings → Pages** après le premier déploiement).
- Pour l'exécuter localement : `python3 -m http.server 8000`, puis ouvrir `http://localhost:8000`.
- Pour collecter manuellement : `python3 scripts/collect.py`.
- Les données collectées et les états des sources sont conservés dans `data/informations.json`.

La collecte planifiée s'exécute chaque jour à 06:17 UTC et peut aussi être lancée dans **Actions → Veille quotidienne → Run workflow**. Elle récupère les flux RSS/Atom autodéclarés par les pages configurées, évite les doublons par URL, conserve les erreurs par source et limite l'historique aux 500 entrées les plus récentes. Elle ne contourne pas les paywalls ni les connexions requises.

## Fiabilité et limites

Le taux affiché est calculé dans le navigateur à partir des cinq notes sur 5. L'importeur attribue des notes uniquement sur des éléments mécaniques vérifiables : auteur présent dans le flux, date analysable et source préclassée. Il met à 0 « propos » et « intention » car il ne vérifie pas les affirmations et ne déduit pas le but d'une publication. Ce taux est un indicateur documentaire, pas une validation des faits ni de leur applicabilité à CONEXIO Telecom.

Les éléments sous 60 % sont signalés pour vérification; ceux sous 40 % sont exclus du compteur de fiabilité et signalés comme non utilisables pour les conclusions. Les impacts, priorités et recommandations ne sont pas inférés automatiquement. Ils restent « non qualifiés » jusqu'à une analyse humaine. Les avis et mentions e-réputation nécessitant un compte ou une API autorisée ne sont pas collectés automatiquement.

Si une page ne publie pas de flux détectable, son état d'erreur est visible dans le tableau de bord. Pour ajouter une source, renseigner dans `data/sources.json` son URL officielle, sa catégorie et la note documentaire de source, après vérification humaine de son domaine. Ne pas ajouter de flux indirect qui masquerait l'URL de publication d'origine.

## Structure

- `index.html`, `css/`, `js/` : interface HTML responsive, recherche, filtres, tri, scoring et export CSV.
- `data/sources.json` : répertoire des pages sources à vérifier et des connecteurs manuels non configurés.
- `data/informations.json` : données collectées et état de la dernière collecte (initialement vide).
- `scripts/collect.py` : collecteur RSS/Atom en bibliothèque standard Python.
- `.github/workflows/veille-quotidienne.yml` : collecte quotidienne, publication de la page et déploiement Pages.

Les informations collectées sont des extraits de flux; consulter systématiquement la source originale avant toute décision. La disponibilité des flux dépend des sites tiers.
