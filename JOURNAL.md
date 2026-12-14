# Journal

<!-- Dernière entrée en haut. Une entrée par session de travail ou par décision. Date au format AAAA-MM-JJ. -->

## 2026-12-14 (passage jour / nuit animé)

- Demande de Marius : l'animation de la Bible technique, ajoutée à la charte et recopiée par `copier.py --tout`. Publié à sa demande.

## 2026-12-14 (charte séparée des réglages propres)

- Demande de Marius, pour qu'un changement de la charte touche toutes les applications d'une commande : `src/style.css`, `src/charte.js` et `src/reseau.css` sont des copies identiques de `_modele/_outils/charte/`, à ne plus modifier ici. Les règles propres sont dans la feuille de l'outil, ses icônes dans `src/icones.js`. Le choix clair ou sombre est commun à tous les outils.
- Apparence inchangée (style calculé de chaque élément comparé avant et après).

## 2026-12-14 (boutons en icônes, publiés)

- Demande de Marius pour toute la série : Ouvrir, Enregistrer, Synthèse et Note de calcul réduits à leur icône (nom au survol), plus de rotation au survol, icône processeur et IA à quatre états pour le pilotage quand la page est reliée.
- Tests passés ; publiés sur sa demande.

## 2026-12-14 (partie commune du pilotage par une IA)

- Correction : le serveur MCP annonçait `cacheScope` "global", valeur que Claude Code refuse, et aucun outil ne se chargeait. Passé à "public".
- La copie commune `src/pilotage_ia.js` porte aussi le pilotage de la page ouverte, construit pour les Gaines de ventilation ; il reste inactif ici (ni bouton ni connexion).
- Tests passés ; commité et mis en ligne à la demande de Marius.

## 2026-11-29, pilotage par une IA mis en commun
- À la demande de Marius, la partie générique du pilotage par une IA sort des calculettes : copie maîtresse `_modele/_outils/pilotage-ia/pilotage_ia.js` (avec son `LISEZMOI.md` et `copier.py`), copie identique `src/pilotage_ia.js` chargée par la page avant `src/api_ia.js` et par Node.
- Ici : `src/api_ia.js` garde schéma, completer, résumé, exemple, catalogue, reprise de l'Eau froide, outils et description, et confie lire, charger, restaurer, note, `window.B27` et WebMCP à la partie commune ; `src/mcp_serveur.js` ne garde que ses instructions ; `index.html` charge `src/pilotage_ia.js` ; `b27-outil.json` et `llms.txt` mis à jour. Un test compare la copie à la copie maîtresse : 11 tests du pilotage et 20 du moteur passés. Vérifié dans le navigateur : chargement, restauration, note, reprise de l'Eau froide présente, sans erreur dans la console. Travail fait depuis la session de la Calculette Eaux pluviales.

## 2026-11-29, publication
- À la demande de Marius : dépôt public `mamalric/calculette-eaux-usees` créé, branches `main` et `dev` poussées, GitHub Pages activé depuis `main` quelques minutes après la création du dépôt (précaution notée dans le journal Eau froide après la suspension du compte du 28/11 : ne pas tout faire d'un seul coup).
- Ajouté pour la publication : favicons PNG 32, ICO et Apple 180 tirés de `favicon.svg`, image d'aperçu `apercu.jpg` 1200 x 630 au modèle de l'Eau froide (rendues par Edge sans interface puis réduites par Pillow, script resté hors du projet), balises d'aperçu et d'icônes dans `index.html`, `README.md` court, `.nojekyll`, adresse définitive dans `llms.txt`.
- Les rendus des deux urinoirs viennent des modèles 3D fournis par Marius pour l'Eau froide, dont la licence était notée à vérifier ; ils sont déjà en ligne sur le site Eau froide.
- Hub B27 : carte "Dimensionnement Eaux usées et Eaux vannes" passée de "à venir" à bêta, avec le lien du site et un pitch à jour ; catalogue contrôlé par `tests/verifier_catalogue.py` (conforme) et carte regardée dans le Hub servi en local.

## 2026-11-29, code et vérification
- Carte version 1 validée par Marius, avec ses neuf décisions et l'`id` `2026-11-29-calculette-eaux-usees`.
- Moteur `src/dtu6011p2.js` : tableaux 1 à 9 du NF DTU 60.11 P2 et tableaux 1, 11 et 12 de la NF EN 12056-2, chacun cité ; chaque tronçon porte une part EU et une part EV (les deux tuyaux de la gaine), ou une part unitaire EU+EV pour un collecteur unitaire ; nature déduite du tracé (chute entre deux niveaux, collecteur sous une chute, raccordement au-dessus) ; groupes identiques raccordés chacun par sa conduite ; pas de réduction de diamètre vers l'aval, chute de diamètre constant, ventilation primaire, regroupements, ventilation secondaire signalée hors DTU dans les hypothèses ; limites des raccordements ; fils d'eau ; sorties à transmettre au VRD. Tests : annexe A retrouvée, 20 tests, et un stress test de 2 001 réseaux tirés au hasard recalculés à part (44 438 tronçons, aucun écart).
- Repris de la Calculette Eau froide et adaptés, sans toucher à ce projet : charte (`style.css` haut inchangé, `charte.js`), synoptique, appareils et rendus, note B27, bilan (devenu le profil du fil d'eau), module IA, serveur MCP, tests IA, lanceur. Page `index.html` et `src/eu.js` écrits pour les eaux usées.
- Corrigé pendant la vérification dans le navigateur : la disposition automatique faisait croiser une chute et le collecteur (une branche qui monte passe maintenant au-dessus du trait commun, et les départs d'un même nœud se suivent sur la voie par des coudes de longueur nulle) ; la reprise de l'Eau froide posait la sortie au premier niveau équipé (elle est au niveau le plus bas) ; un fichier ouvert sans coordonnées aplatissait les niveaux (il est maintenant disposé) ; le détail du tronçon disparaissait du panneau après un réglage ; les cotes de fil d'eau s'affichaient sur les coudes.
- Vérifié dans l'application (serveur local, panneau navigateur) : exemple de l'annexe A, tracé à la main d'un collecteur, d'une chute et d'un raccordement, logement et bibliothèque d'appareils, ventilation secondaire, collecteur séparatif sous un unitaire (alerte), regroupement de ventilations (DN 110), alertes de pente, deuxième sortie, reprise d'un réseau Eau froide, ouverture d'un fichier, synthèse, copie pour le VRD, note de calcul (synoptique et profil), thème sombre, largeur de téléphone. Pas essayé : le bouton Enregistrer (téléchargement d'un fichier), et WebMCP dans un vrai navigateur (aucun ne le propose encore, testé sur un navigateur simulé).
- Carte : seize étapes passées à "fait", l'enregistrement "en cours".
- Reste à faire : essai par Marius sur une affaire ; à sa demande seulement, dépôt GitHub sous `mamalric`, publication, carte du Hub ; décision sur la mise en commun du pilotage par une IA entre les calculettes.

## 2026-11-29
- Création du projet à partir du modèle `application` (`CLAUDE.md` du modèle, `.gitignore` de la Calculette Eau froide, dossiers `docs`, `src`, `tests`). Demande de Marius : calculette "Dimensionnement Eaux usées et Eaux vannes" bâtie sur la Calculette Eau froide (charte, synoptique, appareils, note B27, moteur testé sous Node, pilotage par une IA en "b27-outil 1" avec le préfixe `eaux_usees_`), sans jamais modifier le projet Eau froide.
- Lu dans la Calculette Eau froide : `FICHE.md`, haut du `JOURNAL.md`, `CARTE.json` (version 5), format du réseau enregistré (`calculette-eau-froide-cvc 1` : niveaux, nœuds source, nœud et groupe avec appareils et nombre, tronçons).
- Textes lus (skill normes-batipedia) : NF DTU 60.11 P2 (août 2013) en entier, tableaux 1 à 9, figure 1 et annexe A lus sur les pages du PDF ; NF DTU 60.1 P1-1-2 (décembre 2012) § 4.1 à 4.3 (séparatif EU et EP, colonnes séparées, ventilation, clapet équilibreur sous avis technique) et § 5.4 (pente de 1 %) ; NF EN 12056-2 (novembre 2000) tableaux 1 (DN et diamètres intérieurs jusqu'au DN 300), 4 et 5 (raccordements, système IV), 10, 11 et 12 (chutes en ventilation primaire et secondaire). Les cinq textes utiles (avec NF DTU 60.33 P1-1 et NF DTU 60.2 P1-1) sont en vigueur sur leur fiche Batipédia le 2026-11-29, rien à télécharger (question de Marius).
- Constats tirés des textes : le DTU ne calcule que les chutes séparées EU et EV (§ 5.1, système IV), la chute unique en est exclue ; "unitaire" n'y vise que les collecteurs EU+EV (tableau 9, 70 %) ; le tableau 5 donne 48 mm à 2,00 l/s, moins que 56 mm à 1,50 l/s (coquille probable, la NF EN 12056-2 donne DN 70) ; le tableau 2 s'arrête au DN 110 en PVC et au DN 100 en fonte ; la ventilation secondaire n'est pas dans le DTU, seulement dans la NF EN 12056-2 (tableau 12) ; le groupe de sécurité a un diamètre (tableau 3) mais pas d'unité de raccordement (tableau 1).
- Carte version 1 en brouillon, avec neuf questions ouvertes, à faire valider avant la première ligne de code. `id` proposé : `2026-11-29-calculette-eaux-usees`, non écrit tant que Marius ne l'a pas validé.
- Reste à faire : validation de la carte et de l'`id`, puis copie et adaptation des fichiers de la Calculette Eau froide et écriture du moteur.
