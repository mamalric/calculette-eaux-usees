# Calculette Eaux usées et Eaux vannes

Calculette web autonome, sans serveur ni build : `index.html` dimensionne l'évacuation gravitaire des eaux usées et des eaux vannes dans le bâtiment selon le NF DTU 60.11 P2 (raccordements, chutes et ventilation, collecteurs jusqu'à la sortie), saisie sur un synoptique par niveaux, avec la note de calcul à la charte B27 et, par sortie, le débit et la canalisation transmis au VRD.

Tests : `node tests/test_dtu6011p2.js`, `node tests/test_ia.js` et `node tests/stress.js`. Pilotage par une IA : `llms.txt` et `docs/pilotage-ia.md`. La fiche du projet est `FICHE.md`.
