---
id: 2026-11-29-calculette-eaux-usees    # AAAA-MM-JJ-slug, écrit une fois, jamais modifié (même si le dossier bouge)
nom: Calculette Eaux usées et Eaux vannes
type: application
statut: actif
pitch: Raccordements, chutes, collecteurs et ventilation des EU et EV selon le NF DTU 60.11 P2, avec note de calcul B27.
cree: 2026-11-29
maj: 2026-11-29
tags: [plomberie, eaux-usees, eaux-vannes, calculette, dtu-60.11]
stack: HTML + CSS + JS vanilla, une seule page, sans build (comme la Calculette Eau froide)
lancer: start.bat (double-clic), ou python -m http.server 8768 --bind 127.0.0.1 puis http://localhost:8768/
site: https://mamalric.github.io/calculette-eaux-usees/
depot: https://github.com/mamalric/calculette-eaux-usees
---

# Calculette Eaux usées et Eaux vannes

## Objectif
Donner aux équipes CVC de B27 une calculette web, publiée sur le Hub B27 (carte "Dimensionnement Eaux usées et Eaux vannes" déjà réservée), pour dimensionner l'évacuation gravitaire des eaux usées et des eaux vannes dans le bâtiment selon le NF DTU 60.11 P2 (août 2013) : raccordements des appareils, chutes, collecteurs et ventilation, avec une note de calcul imprimable à la charte B27 et les données à transmettre au lot VRD. Elle reprend l'interface, le synoptique de saisie, la note et le pilotage par une IA de la Calculette Eau froide.

## État actuel
Version 1 publiée le 2026-11-29 : dépôt public `mamalric/calculette-eaux-usees` (branches `main` et `dev`), site GitHub Pages depuis `main`, carte du Hub B27 "Dimensionnement Eaux usées et Eaux vannes" passée en bêta avec son lien. Codée et vérifiée dans l'application qui tourne (carte du parcours version 1 : seize étapes faites, l'enregistrement en cours). Moteur `src/dtu6011p2.js` sans dépendance, chaque valeur sourcée dans le NF DTU 60.11 P2 ou la NF EN 12056-2 ; il retrouve les débits et diamètres de l'annexe A (2,87, 3,43, 4,47, 4,61 et 6,42 l/s, collecteur C en DN 125). Page `index.html` et `src/eu.js` : synoptique de saisie par niveaux, bibliothèque de vingt appareils EU et EV, panneaux par tronçon, résultats, profil du fil d'eau, sorties transmises au VRD, note de calcul à la charte B27, reprise des appareils d'un réseau Eau froide, pilotage par une IA (`window.B27`, WebMCP, `llms.txt`, `b27-outil.json`, serveur MCP). Tests : `node tests/test_dtu6011p2.js` (20), `node tests/test_ia.js` (10), `node tests/stress.js` (2 001 réseaux tirés au hasard, aucun écart).

## Prochaine étape
Marius essaie la calculette en ligne sur une affaire (bouton Enregistrer compris, seul geste pas encore essayé) et fait ses retours. À trancher avec lui : sortir la partie générique du pilotage par une IA dans les fichiers communs des outils B27, comme le recommande `docs/pilotage-ia.md` maintenant que deux calculettes l'emploient.

## Utilisation
En ligne : https://mamalric.github.io/calculette-eaux-usees/ (aussi depuis le Hub B27). En local, double-clic sur `start.bat` : la page est servie en local sur le port 8768 et s'ouvre dans le navigateur (sans Python, `index.html` s'ouvre directement). Onglet Projet : affaire, type d'utilisation (K), matériau, pente, collecteurs, niveaux ; bouton Exemple pour l'immeuble de l'annexe A. Onglet Synoptique : tracer depuis la sortie, poser les logements ou appareils seuls, régler chaque tronçon dans le panneau. Onglet Résultats : sorties à transmettre au VRD, chutes, tronçons, raccordements, profil du fil d'eau. Bouton Eau froide : reprendre les appareils d'un réseau enregistré par la Calculette Eau froide.
