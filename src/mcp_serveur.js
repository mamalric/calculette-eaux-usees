#!/usr/bin/env node
/* Calculette Eaux usées et Eaux vannes : serveur MCP local (transport stdio), sans dépendance.
   Repris de la Calculette Eau froide le 2026-11-29. Il expose les outils de src/api_ia.js qui
   tournent partout (catalogue, exemple, calcul, reprise d'un réseau Eau froide) ; la note de
   calcul, elle, se produit dans la page (outil eaux_usees_note en WebMCP ou window.B27.note()).
   La boucle du serveur (MCP 2026-07-28 et 2025-11-25) est la partie commune des outils B27
   (src/pilotage_ia.js).
   Usage :
     node src/mcp_serveur.js                 serveur MCP
     node src/mcp_serveur.js --description   écrit la description publiée (b27-outil.json) */
"use strict";
const IA = require("./api_ia.js");
const INSTRUCTIONS = `${IA.OUTIL.description} Commencer par eaux_usees_catalogue et eaux_usees_exemple pour le format ; eaux_usees_calculer rend, par sortie, le débit et la canalisation à transmettre au lot VRD, et les diamètres de chaque raccordement, chute et collecteur ; eaux_usees_reprendre_eau_froide reprend les appareils d'un réseau de la Calculette Eau froide (sans le tracé) pour éviter de les ressaisir. Chaque résumé dit s'il est conforme, cite le paragraphe du texte dans ses alertes et liste les valeurs prises par défaut (completions) : les rapporter à l'utilisateur. La note de calcul se produit dans la page ${IA.OUTIL.url} (outils WebMCP ou window.B27.note()). ${IA.OUTIL.avertissement}`;
require("./pilotage_ia.js").serveurMCP({ outil: IA.OUTIL, outils: IA.outils(), description: IA.description, etiquette: "eaux-usees", instructions: INSTRUCTIONS });
