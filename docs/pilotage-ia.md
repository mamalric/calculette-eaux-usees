# Rendre une calculette B27 pilotable par une IA

Convention `b27-outil 1`, prototypée sur les Calculettes Eau froide le 2026-11-29 et reprise le même jour dans la Calculette Eaux usées et Eaux vannes (préfixe `eaux_usees_`). But : un agent à qui l'on donne le lien d'une calculette sait la piloter seul, c'est-à-dire calculer, contrôler la conformité et produire la note, sans cliquer dans l'interface et sans qu'on lui réexplique l'outil.

## Recommandation

- Appliquer la même convention à toutes les calculettes B27 : un module d'outils commun à la page et à Node, `window.B27` dans la page, les mêmes outils déclarés en WebMCP quand le navigateur le propose, `llms.txt` et `b27-outil.json` à la racine du site, un serveur MCP local pour Claude Code.
- Commencer par ce qui sert dès aujourd'hui à tous les agents : le module d'outils (résumé lisible, conformité, alertes citées) et `llms.txt`. Un agent qui ne fait que lire une page y trouve le mode d'emploi, un agent qui pilote un navigateur appelle `window.B27`, un agent qui exécute du code charge les moteurs dans Node.
- WebMCP reste un brouillon de groupe communautaire du W3C, pas une norme : on déclare les outils quand `document.modelContext` existe, sans jamais en dépendre.
- Le serveur MCP sert aux agents locaux (Claude Code) : calcul et conformité sans navigateur. La note, elle, se produit dans la page, qui seule sait dessiner le synoptique.
- Le calcul ne change pas : la convention ajoute une couche de description et de résumé au moteur existant, qui reste la seule source des résultats.
- Quand une deuxième calculette adopte la convention, sortir la partie générique (branchement de la page, boucle du serveur MCP, actions lire, charger, restaurer et note) dans les fichiers communs des outils B27, ce qui touche la charte commune et demande l'accord de Marius. La Calculette Eaux usées est cette deuxième calculette : la partie générique y est encore une copie adaptée, en attendant cette décision.

## État des techniques au 2026-11-29

- MCP, version 2026-07-28 : protocole sans état. La poignée de main `initialize` disparaît au profit de `server/discover`, et chaque requête porte la version du protocole et les capacités du client dans `params._meta`. Un serveur peut garder l'ancienne poignée de main pour les clients actuels. En stdio, un message JSON par ligne, rien d'autre sur la sortie standard. Sources : https://modelcontextprotocol.io/specification/2026-07-28/changelog.md, https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md, https://modelcontextprotocol.io/specification/2026-07-28/server/discover.
- WebMCP : brouillon du Web Machine Learning Community Group du W3C (rapport du 24 novembre 2026). La page déclare ses outils par `document.modelContext.registerTool({ name, description, inputSchema, execute, annotations })` et les retire en interrompant le signal passé à l'enregistrement. Des articles parlent de `navigator.modelContext` dans les premières versions de Chrome et Edge, non vérifié : la convention teste les deux. Source : https://webmachinelearning.github.io/webmcp/.
- llms.txt : fichier Markdown à la racine du site, avec un titre, un résumé en citation, des précisions, puis des sections de liens commentés. Source : https://llmstxt.org/.

## La convention

1. Un module `src/api_ia.js`, sans dépendance ni accès au DOM, chargé par la page (script classique) et par Node (`require`). Il décrit les outils, complète un réseau saisi par un agent, lance le moteur et rend le résumé.
2. Des noms d'outils préfixés par la calculette, puis un verbe : `catalogue`, `exemple`, `calculer`, `lire`, `charger`, `restaurer`, `note` (ici `eaux_usees_calculer`, `eaux_usees_note`, `eaux_usees_reprendre_eau_froide`...). Le préfixe évite les collisions quand un agent a plusieurs calculettes sous la main.
3. Une entrée décrite par un schéma JSON, avec les unités et le paragraphe du texte dans chaque description de champ. Les valeurs absentes prennent leur valeur par défaut et sont listées dans `completions`. Une valeur inconnue (appareil, matériau) est refusée avec la liste des valeurs admises.
4. Un résumé fait pour un agent : `conforme`, `verdict` en une phrase, valeurs en unités explicites dans le nom du champ (`qmax_ls`, `somme_du_ls`, `pente_pct`, `fil_eau_m`), ce que chaque sortie transmet au lot VRD, `alertes` qui citent le paragraphe, `hypotheses`, `erreurs`, `completions`.
5. Dans la page, `window.B27` avec la même interface sur toutes les calculettes : `outils()`, `appeler(nom, entree)`, `decrire()`, `exemple()`, `calculer(reseau)`, `charger(reseau)`, `lire()`, `restaurer()`, `note(options)`. Les mêmes outils sont déclarés en WebMCP quand le navigateur le propose.
6. Un réseau reçu sans coordonnées est disposé par la page (méthode `disposer` du synoptique), pour que la note ait un synoptique lisible.
7. `charger` garde le réseau remplacé, que `restaurer` remet : l'agent ne fait jamais perdre une saisie.
8. À la racine du site : `llms.txt` (mode d'emploi) et `b27-outil.json` (description complète, tirée du module par `node src/mcp_serveur.js --description`), annoncés dans l'en-tête des pages (`link rel="alternate"` et `link rel="describedby"`) et par une ligne en pied de page.
9. Un serveur MCP `src/mcp_serveur.js`, sans dépendance, en stdio, qui expose les outils qui tournent hors de la page.
10. Un test Node (`tests/test_ia.js`) qui vérifie les exemples, les erreurs, la description publiée, le serveur MCP dans les deux versions du protocole et la déclaration WebMCP sur un navigateur simulé.

## Garde-fous

- Rien n'est envoyé à un serveur : le calcul tourne dans le navigateur de l'utilisateur ou dans Node.
- Le résumé ne cache rien : un agent qui rend un résultat doit rendre avec lui le verdict, les alertes et les valeurs prises par défaut (règle écrite dans `llms.txt` et dans les instructions du serveur MCP).
- Les hypothèses restent celles de l'ingénieur, qui les valide et signe la note. L'indice de la note ne change qu'à une nouvelle diffusion.

## Brancher le serveur MCP dans Claude Code

```
claude mcp add eaux-usees -- node "<dossier du dépôt>/src/mcp_serveur.js"
```

## Limites connues

- La disposition automatique reste simple : au-delà de deux bouts de ligne par nœud, les suivants passent par un coude posé sur le trait commun, qui ajoute un tronçon de longueur nulle (sans effet sur les débits, les diamètres et les fils d'eau) dans le synoptique et les tableaux de la note. Une branche qui monte à un niveau supérieur passe au-dessus du trait commun, pour que sa chute ne le croise pas.
- La note ne se produit que dans la page : le serveur MCP n'a pas de synoptique à dessiner.
- La déclaration WebMCP est vérifiée sur un navigateur simulé : aucun navigateur à notre disposition ne propose encore `document.modelContext`.
