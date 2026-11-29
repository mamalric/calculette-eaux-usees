/* Calculette Eaux usées et Eaux vannes : pilotage par une IA, selon la convention commune des
   calculettes B27 "b27-outil 1" (docs/pilotage-ia.md), reprise de la Calculette Eau froide et
   adaptée le 2026-11-29. Ce fichier décrit les outils (nom, rôle, schéma JSON des entrées),
   complète un réseau saisi par un agent (valeurs par défaut, natures déduites), lance le moteur et
   rend un résumé fait pour être lu par un agent : conformité, valeurs clés en unités explicites,
   alertes qui citent le texte de référence, hypothèses. Il reprend aussi les appareils d'un
   réseau de la Calculette Eau froide.
   Aucune dépendance, aucun accès au DOM : le même fichier sert à la page (window.B27_IA, que
   src/eu.js expose en window.B27 et en outils WebMCP), au serveur MCP (src/mcp_serveur.js), à la
   description publiée (b27-outil.json) et aux tests (Node). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const D = (racine && racine.DTU6011P2) || (enNode ? require("./dtu6011p2.js") : null);

  const CONVENTION = "b27-outil 1";
  const OUTIL = {
    id: "calculette-eaux-usees",
    nom: "Calculette Eaux usées et Eaux vannes",
    version: "1",
    url: "https://mamalric.github.io/calculette-eaux-usees/",
    description: "Évacuation gravitaire des eaux usées (EU) et des eaux vannes (EV) dans le bâtiment selon le NF DTU 60.11 P2 (août 2013) : raccordements des appareils, chutes, collecteurs suspendus ou enterrés (séparatifs ou unitaires), ventilation primaire et, en option, secondaire (NF EN 12056-2). Rend, par sortie, le débit et le diamètre transmis au lot VRD.",
    avertissement: "Outil d'aide au dimensionnement à usage professionnel : il ne remplace pas le jugement de l'ingénieur, qui vérifie les hypothèses et signe la note."
  };
  const P = "eaux_usees";

  const arr = (x, d = 3) => x == null || !isFinite(x) ? null : Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));
  const DEF = { utilisation: "collectif", materiau: "pvc", pente: 1, collecteur: "unitaire", embranchement: "sup45", etages: [{ nom: "RDC", altitude: 0 }] };
  const ENUMS = { nature: ["raccordement", "chute", "collecteur"], reseau: ["separatif", "unitaire"], embranchement: ["sup45", "inf45"], ventilation: ["primaire", "secondaire"], pose: ["suspendu", "enterre"] };

  /* ------------------------------------------------------------------ schéma de l'entrée */
  function schema() {
    const apps = D ? D.APPAREILS : [];
    const appProps = Object.fromEntries(apps.map(a => [a.id, { type: "integer", minimum: 0, description: `${a.nom} : ${a.reseau.toUpperCase()}, ${a.du == null ? "sans unité de raccordement au tableau 1" : a.du + " l/s (tableau 1)"}${a.id === "urinoirrigole" ? ", nombre de places" : ""}` }]));
    return {
      type: "object",
      description: "Réseau d'évacuation en arbre qui part de la sortie (vers le lot VRD) : sorties (type sortie), nœuds (jonctions, pieds de chute, piquages), groupes d'appareils (logements, blocs sanitaires ou appareil seul) et tronçons. Un tronçon porte les canalisations d'une même gaine : la part EU et la part EV (WC et urinoirs), séparées dans les raccordements et les chutes ; un collecteur unitaire les réunit. Les coordonnées x et y sont facultatives : la page dispose le synoptique elle-même.",
      required: ["noeuds", "troncons"],
      properties: {
        projet: { type: "string", description: "Nom de l'affaire." },
        parametres: {
          type: "object", description: "Paramètres du projet ; chaque valeur absente prend sa valeur par défaut.",
          properties: {
            utilisation: { type: "string", enum: D ? Object.keys(D.UTILISATIONS) : [], default: "collectif", description: "Type d'utilisation du tableau 4, qui fixe le coefficient de simultanéité K : maison et bureau 0,5 ; collectif, hopital, ecole, restaurant, hotel 0,7 ; public (toilettes ou douches publiques) 1,0 ; laboratoire 1,2. En usage mixte, prendre le plus fort." },
            k: { type: "number", description: "Coefficient K imposé par les documents particuliers du marché (sinon celui du type d'utilisation)." },
            materiau: { type: "string", enum: ["pvc", "fonte"], default: "pvc", description: "Matériau par défaut des canalisations (tableau 2)." },
            pente: { type: "number", default: 1, description: "Pente par défaut des raccordements et des collecteurs, en % (cm/m). 1 % minimum (§ 6.1 et § 6.3) ; tableaux 8 et 9 de 1 à 5 cm/m." },
            collecteur: { type: "string", enum: ENUMS.reseau, default: "unitaire", description: "Réseau par défaut des collecteurs : unitaire EU+EV (tableau 9, remplissage 70 %) ou séparatif (tableau 8, 50 %)." },
            embranchement: { type: "string", enum: ENUMS.embranchement, default: "sup45", description: "Angle des embranchements sur les chutes, par défaut : sup45 à plus de 45°, inf45 à 45° au plus (tableau 7)." },
            etages: { type: "array", description: "Niveaux du bas vers le haut ; l'indice sert de champ etage aux nœuds. Un tronçon entre deux niveaux est une chute.", items: { type: "object", required: ["nom", "altitude"], properties: { nom: { type: "string" }, altitude: { type: "number", description: "Altitude du plancher, en m." } } } }
          }
        },
        noeuds: {
          type: "array",
          items: {
            type: "object", required: ["id", "type"],
            properties: {
              id: { type: "string" }, nom: { type: "string" },
              type: { type: "string", enum: ["sortie", "noeud", "groupe"], description: "sortie : sortie du bâtiment vers le lot VRD (racine) ; noeud : jonction, pied de chute, piquage ; groupe : appareils raccordés." },
              etage: { type: "integer", minimum: 0, default: 0, description: "Indice du niveau dans parametres.etages." },
              appareils: { type: "object", description: "Groupe : nombre de chaque appareil, par identifiant (catalogue).", properties: appProps, additionalProperties: false },
              nombre: { type: "integer", minimum: 1, default: 1, description: "Groupe : nombre de groupes identiques raccordés en ce point." },
              seul: { type: "boolean", description: "Groupe réduit à un appareil seul." },
              filEau: { type: "number", description: "Cote du fil d'eau en ce point, en m (repère libre, NGF par exemple) : elle descend le long des collecteurs, de leur pente, jusqu'à la sortie." },
              x: { type: "number" }, y: { type: "number" }
            }
          }
        },
        troncons: {
          type: "array",
          items: {
            type: "object", required: ["de", "vers", "longueur"],
            properties: {
              id: { type: "string", description: "Identifiant ; T1, T2... par défaut." },
              de: { type: "string", description: "Nœud côté sortie (le tracé part de la sortie ; l'eau coule de vers à de)." },
              vers: { type: "string", description: "Nœud côté appareils." },
              longueur: { type: "number", minimum: 0, description: "Longueur développée en m." },
              nature: { type: "string", enum: ENUMS.nature, description: "Sinon déduite du tracé : chute entre deux niveaux ; sur un niveau, collecteur s'il reçoit une chute, raccordement s'il y mène." },
              reseau: { type: "string", enum: ENUMS.reseau, description: "Collecteur seulement : séparatif ou unitaire (sinon parametres.collecteur). Raccordements et chutes restent séparés (§ 5.1)." },
              pente: { type: "number", description: "Pente en % (raccordements et collecteurs), sinon parametres.pente." },
              materiau: { type: "string", enum: ["pvc", "fonte"] },
              embranchement: { type: "string", enum: ENUMS.embranchement, description: "Chute : angle des embranchements (tableau 7)." },
              ventilation: { type: "string", enum: ENUMS.ventilation, default: "primaire", description: "Chute : ventilation primaire (§ 6.2) ou secondaire en plus (NF EN 12056-2, tableau 12, hors DTU)." },
              regroupement: { type: "string", description: "Chute : nom d'un regroupement de ventilations ; les chutes du même nom sortent en une seule ventilation, au DN immédiatement supérieur (§ 6.2)." },
              coudes: { type: "integer", minimum: 0, description: "Raccordement : coudes à 90°, sans le coude de raccordement (3 au plus, § 6.1)." },
              denivele: { type: "number", minimum: 0, description: "Raccordement : dénivellation à 45° ou plus, en m (1,0 m au plus, § 6.1)." },
              pose: { type: "string", enum: ENUMS.pose, description: "Collecteur : suspendu ou enterré (sans effet sur le calcul)." },
              dnImpose: { type: "number", description: "DN imposé (existant), pris dans les DN du matériau." }
            }
          }
        }
      }
    };
  }

  /* ------------------------------------------------------------------ complétion */
  function completer(entree) {
    const r = copie(entree), erreurs = [], ajouts = [];
    delete r.format;
    const p = r.parametres = Object.assign({}, DEF, r.parametres || {});
    for (const k of Object.keys(DEF)) if (!entree || !entree.parametres || entree.parametres[k] == null) ajouts.push(`parametres.${k} = ${JSON.stringify(DEF[k])} (valeur par défaut)`);
    if (!Array.isArray(p.etages) || !p.etages.length) p.etages = copie(DEF.etages);
    if (D && !D.UTILISATIONS[p.utilisation]) erreurs.push(`parametres.utilisation "${p.utilisation}" inconnue : ${Object.keys(D.UTILISATIONS).join(", ")}.`);
    if (!["pvc", "fonte"].includes(p.materiau)) erreurs.push(`parametres.materiau "${p.materiau}" inconnu : pvc ou fonte (cuivre, PP et PE hors de l'outil).`);
    if (!ENUMS.reseau.includes(p.collecteur)) erreurs.push(`parametres.collecteur "${p.collecteur}" inconnu : separatif ou unitaire.`);
    if (!ENUMS.embranchement.includes(p.embranchement)) erreurs.push(`parametres.embranchement "${p.embranchement}" inconnu : sup45 ou inf45.`);
    if (!(Number(p.pente) > 0)) erreurs.push("parametres.pente doit être un nombre positif, en %.");
    if (!Array.isArray(r.noeuds)) { erreurs.push("noeuds doit être une liste."); r.noeuds = []; }
    if (!Array.isArray(r.troncons)) { erreurs.push("troncons doit être une liste."); r.troncons = []; }
    const ids = new Set();
    r.noeuds.forEach((n, i) => {
      if (n.id == null || n.id === "") { n.id = "N" + (i + 1); ajouts.push(`nœud ${i + 1} sans id : ${n.id}`); }
      n.id = String(n.id);
      if (ids.has(n.id)) erreurs.push(`Deux nœuds portent l'id ${n.id}.`); ids.add(n.id);
      if (!["sortie", "noeud", "groupe"].includes(n.type)) erreurs.push(`Nœud ${n.id} : type "${n.type}" inconnu (sortie, noeud ou groupe).`);
      n.etage = Number.isInteger(Number(n.etage)) ? Number(n.etage) : 0;
      if (n.etage < 0 || n.etage >= p.etages.length) erreurs.push(`Nœud ${n.id} : etage ${n.etage} hors des ${p.etages.length} niveaux de parametres.etages.`);
      n.hauteur = Number(n.hauteur) || 0;
      if (n.nom == null) n.nom = n.type === "sortie" ? "Sortie" : "";
      if (n.filEau != null && n.filEau !== "" && !isFinite(Number(n.filEau))) erreurs.push(`Nœud ${n.id} : filEau doit être un nombre (m).`);
      if (n.type === "groupe") {
        n.appareils = n.appareils || {};
        for (const [k, v] of Object.entries(n.appareils)) {
          if (D && !D.APP[k]) erreurs.push(`Nœud ${n.id} : appareil "${k}" inconnu. Appareils : ${D.APPAREILS.map(a => a.id).join(", ")}.`);
          if (!(Number(v) >= 0)) erreurs.push(`Nœud ${n.id} : nombre de ${k} invalide.`);
        }
        n.nombre = Math.max(1, Math.round(Number(n.nombre) || 1));
        if (!n.nom) n.nom = n.id;
      }
    });
    const tids = new Set();
    r.troncons.forEach((t, i) => {
      if (t.id == null || t.id === "") { let k = i + 1; while (r.troncons.some(u => u.id === "T" + k) || tids.has("T" + k)) k++; t.id = "T" + k; }
      t.id = String(t.id);
      if (tids.has(t.id)) erreurs.push(`Deux tronçons portent l'id ${t.id}.`); tids.add(t.id);
      t.de = String(t.de); t.vers = String(t.vers);
      if (!ids.has(t.de) || !ids.has(t.vers)) erreurs.push(`Tronçon ${t.id} : nœud ${!ids.has(t.de) ? t.de : t.vers} introuvable.`);
      if (!(Number(t.longueur) >= 0)) erreurs.push(`Tronçon ${t.id} : longueur manquante ou invalide (m).`);
      t.longueur = Number(t.longueur) || 0;
      for (const [k, vals] of Object.entries(ENUMS)) if (t[k] != null && t[k] !== "" && !vals.includes(t[k])) erreurs.push(`Tronçon ${t.id} : ${k} "${t[k]}" inconnu (${vals.join(", ")}).`);
      if (t.materiau && !["pvc", "fonte"].includes(t.materiau)) erreurs.push(`Tronçon ${t.id} : matériau "${t.materiau}" inconnu (pvc ou fonte).`);
      if (t.pente != null && t.pente !== "" && !(Number(t.pente) >= 0)) erreurs.push(`Tronçon ${t.id} : pente invalide (%).`);
    });
    if (D && !erreurs.length) {
      const a = D.arbre(r), nat = D.natures(r, a), par = { raccordement: [], chute: [], collecteur: [] };
      for (const [id, x] of Object.entries(nat)) if (x.deduite) par[x.nature].push(id);
      const l = Object.entries(par).filter(([, v]) => v.length).map(([k, v]) => `${k} : ${v.join(", ")}`);
      if (l.length) ajouts.push(`nature déduite du tracé (chute entre deux niveaux ; sur un niveau, collecteur s'il reçoit une chute, raccordement s'il y mène) : ${l.join(" ; ")}`);
    }
    return { reseau: r, erreurs, ajouts };
  }

  /* ------------------------------------------------------------------ résumé pour un agent */
  function resumePart(x) {
    if (!x) return null;
    return { appareils: x.n, somme_du_ls: arr(x.sdu), qww_ls: arr(x.qww), qmax_ls: arr(x.qmax), dn: x.dn, di_min_mm: arr(x.di, 1), regle: x.regle,
      ...(x.v != null ? { v_tableau_ms: x.v } : {}), ...(x.hors ? { hors_tableau: true } : {}), ...(x.impose ? { dn_impose: true } : {}), ...(x.porte ? { porte_au_diametre_amont: true } : {}) };
  }
  function resume(r, res, complement) {
    const p = r.parametres, parId = Object.fromEntries(r.noeuds.map(n => [n.id, n]));
    const nom = id => (parId[id] && parId[id].nom) || id;
    const hautes = res.alertes.filter(a => a.niveau === "haute");
    const erreurs = [...(complement.erreurs || []), ...res.erreurs];
    const sorties = Object.values(res.sorties);
    const conforme = !erreurs.length && !hautes.length && sorties.length > 0;
    const etage = i => ((p.etages || [])[i] || {}).nom || String(i);
    const u = D.UTILISATIONS[p.utilisation] || D.UTILISATIONS.collectif;
    return {
      outil: P,
      texte_reference: `${D.SOURCE}, évacuation des eaux usées et des eaux vannes ; compléments de la ${D.EN12056} signalés là où le DTU s'arrête`,
      conforme,
      verdict: erreurs.length ? `Réseau incomplet ou invalide : ${erreurs.length} erreur${erreurs.length > 1 ? "s" : ""} à corriger.`
        : !sorties.length ? "Aucun appareil relié à une sortie : rien à dimensionner."
        : hautes.length ? `Non conforme : ${hautes.length} alerte${hautes.length > 1 ? "s" : ""} haute${hautes.length > 1 ? "s" : ""} (pente, raccordement, hors tableau ou diamètre imposé).`
        : `Conforme au NF DTU 60.11 P2 (diamètres, pentes et raccordements)${res.alertes.length ? `, avec ${res.alertes.length} point${res.alertes.length > 1 ? "s" : ""} d'attention` : ""}.`,
      coefficient_K: res.k, utilisation: { id: p.utilisation, nom: u.nom },
      sorties: sorties.map(s => ({
        id: s.id, nom: nom(s.id), appareils: s.total.n, somme_du_ls: arr(s.total.sdu), qww_ls: arr(s.total.qww), qmax_ls: arr(s.total.qmax),
        eu: { appareils: s.eu.n, somme_du_ls: arr(s.eu.sdu), qww_ls: arr(s.eu.qww), qmax_ls: arr(s.eu.qmax) },
        ev: { appareils: s.ev.n, somme_du_ls: arr(s.ev.sdu), qww_ls: arr(s.ev.qww), qmax_ls: arr(s.ev.qmax) },
        departs: s.departs.map(id => { const x = res.troncons[id]; return { troncon: id, reseau: x.unitaire ? "unitaire" : "separatif", materiau: x.materiau, pente_pct: arr(x.pente, 2),
          canalisations: Object.entries(x.parts).map(([k, v]) => ({ part: D.PARTS[k], dn: v.dn, qmax_ls: arr(v.qmax) })) }; }),
        fil_eau_m: arr(s.filEau)
      })),
      chutes: Object.values(res.chutes).map(c => ({ id: c.id, troncons: c.troncons, niveaux: c.niveaux.map(etage), materiau: c.materiau, embranchement: c.embranchement,
        ventilation: c.secondaire ? "primaire et secondaire" : "primaire", ...(c.regroupement ? { regroupement: c.regroupement } : {}),
        ...Object.fromEntries(Object.entries(c.parts).map(([k, x]) => [k, { dn: x.dn, appareils: x.n, qmax_ls: arr(x.qmax), regle: x.regle, ventilation_primaire_dn: x.vent.dn, ...(x.vent2 ? { ventilation_secondaire_dn: x.vent2.dn, ventilation_secondaire_dn_en12056: x.vent2.dnEN } : {}) }])) })),
      ventilations_regroupees: res.ventilations.map(v => ({ nom: v.nom, chutes: v.chutes, ventilations: v.membres, dn_plus_grande: v.dnMax, dn_sortie: v.dn, regle: v.regle })),
      troncons: r.troncons.map(t => {
        const x = res.troncons[t.id];
        if (!x) return { id: t.id, de: t.de, vers: t.vers, remarque: "non relié à une sortie" };
        return { id: t.id, de: t.de, vers: t.vers, nature: x.nature, nature_deduite: x.natureDeduite, reseau: x.unitaire ? "unitaire" : "separatif", longueur_m: arr(x.longueur, 2),
          ...(x.pente != null ? { pente_pct: arr(x.pente, 2) } : {}), materiau: x.materiau,
          parts: Object.fromEntries(Object.entries(x.parts).map(([k, v]) => [D.PARTS[k], resumePart(v)])) };
      }),
      groupes: r.noeuds.filter(n => n.type === "groupe").map(n => ({ id: n.id, nom: n.nom, niveau: etage(n.etage), nombre: n.nombre, appareils: n.appareils })),
      raccordements_individuels: D.raccordementsIndividuels(r).map(x => ({ appareil: x.id, nom: x.nom, reseau: x.reseau.toUpperCase(), du_ls: x.du, di_min_mm: x.di, ...(x.dn ? { dn_siphon: x.dn } : {}),
        dn: x.tube ? x.tube.dn : null, ...(x.diLong ? { di_min_plus_1m_mm: x.diLong, dn_plus_1m: x.tubeLong ? x.tubeLong.dn : null } : {}), source: x.source })),
      profils_fil_eau: Object.values(res.profils).map(pr => ({ sortie: pr.sortie, depart: pr.depart, fil_eau_depart_m: arr(pr.feDepart), fil_eau_sortie_m: arr(pr.feSortie), longueur_m: arr(pr.longueur, 1),
        etapes: pr.etapes.map(e => ({ troncon: e.troncon, longueur_m: arr(e.longueur, 2), pente_pct: arr(e.pente, 2), fil_eau_aval_m: arr(e.fe) })) })),
      alertes: res.alertes.map(a => ({ niveau: a.niveau, texte: a.texte, ...(a.cible ? { cible: a.cible } : {}) })),
      erreurs,
      hypotheses: res.hypotheses,
      completions: complement.ajouts || []
    };
  }

  function calculer(entree) {
    if (!D) throw new Error("Moteur du NF DTU 60.11 P2 absent (src/dtu6011p2.js).");
    const c = completer(entree);
    const res = D.calculer(c.reseau);
    return { reseau: c.reseau, resultat: res, resume: resume(c.reseau, res, c) };
  }

  /* L'immeuble de l'annexe A du NF DTU 60.11 P2, sans coordonnées : 3 étages sur un sous-sol,
     12 appartements, 6 par chute, buanderie au sous-sol, collecteurs unitaires à 1,5 cm/m. */
  function exemple() {
    const APPART = { lavabo: 3, baignoire: 1, douche: 1, evier: 1, lavevaisselle: 1, wc: 2 };
    const r = {
      projet: "Exemple, immeuble de l'annexe A du DTU",
      parametres: { utilisation: "collectif", materiau: "pvc", pente: 1.5, collecteur: "unitaire", embranchement: "sup45",
        etages: [{ nom: "Sous-sol", altitude: -3 }, { nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }] },
      noeuds: [
        { id: "S", nom: "Sortie", type: "sortie", etage: 0 },
        { id: "J2", nom: "", type: "noeud", etage: 0 }, { id: "J1", nom: "", type: "noeud", etage: 0 },
        { id: "P1", nom: "Pied de chute 1", type: "noeud", etage: 0, filEau: -3.5 },
        { id: "P2", nom: "Pied de chute 2", type: "noeud", etage: 0 },
        { id: "BU", nom: "Buanderie", type: "groupe", etage: 0, nombre: 1, appareils: { lavelinge: 2, bac: 2 } }
      ],
      troncons: [
        { id: "T1", de: "S", vers: "J2", longueur: 8, pose: "suspendu" }, { id: "T2", de: "J2", vers: "J1", longueur: 5, pose: "suspendu" }, { id: "T3", de: "J1", vers: "P1", longueur: 10, pose: "suspendu" },
        { id: "T4", de: "J1", vers: "BU", longueur: 2 }, { id: "T5", de: "J2", vers: "P2", longueur: 3, pose: "suspendu" }
      ]
    };
    let k = 6, j = 1;
    for (const [c, pied] of [[1, "P1"], [2, "P2"]]) {
      let bas = pied;
      for (let et = 1; et <= 3; et++) {
        const nid = "N" + j++, g = "N" + j++;
        r.noeuds.push({ id: nid, nom: "", type: "noeud", etage: et }, { id: g, nom: "Appartement", type: "groupe", etage: et, nombre: 2, appareils: { ...APPART } });
        r.troncons.push({ id: "T" + k++, de: bas, vers: nid, longueur: 3 }, { id: "T" + k++, de: nid, vers: g, longueur: 3 });
        bas = nid;
      }
    }
    return r;
  }

  /* ------------------------------------------------------------------ reprise d'un réseau Eau froide
     Les mêmes niveaux et les mêmes groupes d'appareils (logements, blocs sanitaires, appareils
     seuls), sans le tracé : une colonne montante et une chute ne suivent pas le même chemin, et
     l'eau y coule dans l'autre sens (décision 6 du 2026-11-29). Le réseau rendu part d'une sortie,
     d'un collecteur et d'une chute qui dessert les groupes de chaque niveau : à redessiner. */
  const CORRESPONDANCES_EF = {
    evier: "evier", lavevaisselle: "lavevaisselle", lavabo: "lavabo", lavemain: "lavemain", bidet: "bidet", baignoire: "baignoire",
    douche: "douche", wc: "wc", wccollectif: "wc", wcrobinet: null, urinoir: "urinoirvanne", urinoirsiph: "urinoir",
    lavelinge: "lavelinge", bac: "bac", poste12: "", poste34: ""
  };
  const AVIS_EF = {
    wcrobinet: "WC à robinet de chasse : pas de ligne au tableau 1 du NF DTU 60.11 P2, à choisir (wc pour 6 ou 7,5 l, wc9 pour 9 l)",
    urinoir: "urinoir à robinet individuel repris en urinoir avec vanne de rinçage (décision 6 du 2026-11-29)",
    urinoirsiph: "urinoir à action siphonique repris en urinoir avec chasse d'eau (0,5 l/s, le plus prudent) : à vérifier",
    lavelinge: "lave-linge repris jusqu'à 6 kg : lavelinge12 au-delà",
    douche: "douche reprise à grille fixe (0,4 l/s) : douchebouchon pour une douche avec bouchon (0,5 l/s)",
    poste12: "poste d'eau non repris : pas d'évacuation propre", poste34: "poste d'eau non repris : pas d'évacuation propre"
  };
  const NOMS_EF = { evier: "Évier", lavevaisselle: "Lave-vaisselle", lavabo: "Lavabo", lavemain: "Lave-mains", bidet: "Bidet", baignoire: "Baignoire (≤ 150 l)", douche: "Douche",
    wc: "WC à réservoir de chasse", wccollectif: "WC à réservoir, usage collectif", wcrobinet: "WC à robinet de chasse", urinoir: "Urinoir à robinet individuel",
    urinoirsiph: "Urinoir à action siphonique", lavelinge: "Lave-linge", bac: "Bac à laver", poste12: "Poste d'eau, robinet ½", poste34: "Poste d'eau, robinet ¾" };

  /* Appareils de la Calculette Eau froide présents dans un réseau, avec leur correspondance. */
  function appareilsEauFroide(ef) {
    const vus = {};
    for (const n of (ef && ef.noeuds) || []) if (n.type === "groupe") for (const [id, v] of Object.entries(n.appareils || {})) if (Number(v) > 0) vus[id] = (vus[id] || 0) + Number(v) * Math.max(1, Number(n.nombre) || 1);
    return Object.entries(vus).map(([id, nb]) => ({ id, nom: NOMS_EF[id] || id, nombre: nb, propose: id in CORRESPONDANCES_EF ? CORRESPONDANCES_EF[id] : null, avis: AVIS_EF[id] || "" }));
  }

  function reprendreEauFroide(ef, correspondances) {
    const erreurs = [], ajouts = [];
    if (!ef || !Array.isArray(ef.noeuds) || !ef.parametres) return { ok: false, erreurs: ["Ce n'est pas un réseau de la Calculette Eau froide (parametres, noeuds et troncons attendus)."] };
    const corr = Object.assign({}, CORRESPONDANCES_EF, correspondances || {});
    const presents = appareilsEauFroide(ef), aChoisir = [], nonRepris = [], appliquees = [];
    for (const x of presents) {
      const c = corr[x.id];
      if (c == null) { aChoisir.push({ appareil: x.id, nom: x.nom, nombre: x.nombre, avis: x.avis }); continue; }
      if (c === "") { nonRepris.push({ appareil: x.id, nom: x.nom, nombre: x.nombre, avis: x.avis }); continue; }
      if (!D.APP[c]) { erreurs.push(`Correspondance de ${x.id} : appareil "${c}" inconnu. Appareils : ${D.APPAREILS.map(a => a.id).join(", ")}.`); continue; }
      appliquees.push({ eau_froide: x.id, eaux_usees: c, nombre: x.nombre, ...(correspondances && correspondances[x.id] != null ? { choisie: true } : { avis: x.avis || "même appareil" }) });
    }
    if (erreurs.length) return { ok: false, erreurs };
    const pe = ef.parametres;
    const etages = Array.isArray(pe.etages) && pe.etages.length ? pe.etages.map(e => ({ nom: e.nom, altitude: Number(e.altitude) || 0 })) : copie(DEF.etages);
    const utilisation = pe.usage === "bureaux" ? "bureau" : "collectif";
    if (pe.usage === "autre") ajouts.push("usage autre en eau froide : type d'utilisation pris en immeuble collectif d'habitation (K = 0,7), à choisir");
    const r = { projet: ef.projet || "", parametres: Object.assign(copie(DEF), { utilisation, etages }), noeuds: [], troncons: [] };
    if (ef.affaire) r.affaire = copie(ef.affaire);
    const groupes = ef.noeuds.filter(n => n.type === "groupe").map(n => {
      const app = {};
      for (const [id, v] of Object.entries(n.appareils || {})) { const c = corr[id]; if (c && Number(v) > 0) app[c] = (app[c] || 0) + Number(v); }
      return { id: "G" + n.id, nom: n.nom || "", type: "groupe", etage: Math.min(etages.length - 1, Math.max(0, Number(n.etage) || 0)), nombre: Math.max(1, Number(n.nombre) || 1), appareils: app, ...(n.seul ? { seul: true } : {}) };
    }).filter(g => Object.keys(g.appareils).length);
    if (!groupes.length) return { ok: false, erreurs: ["Aucun appareil à reprendre (aucun groupe avec un appareil qui s'évacue)."], a_choisir: aChoisir };
    // la sortie quitte le bâtiment au niveau le plus bas (le premier de la liste), sous la chute
    const bas = 0, haut = Math.max(...groupes.map(g => g.etage));
    r.noeuds.push({ id: "S", nom: "Sortie", type: "sortie", etage: bas }, { id: "P", nom: "Pied de chute", type: "noeud", etage: bas });
    r.troncons.push({ id: "T1", de: "S", vers: "P", longueur: 10 });
    const piq = { [bas]: "P" };
    let k = 2;
    for (let et = bas + 1; et <= haut; et++) {
      const id = "C" + et, dz = Math.max(0.1, (etages[et].altitude - etages[et - 1].altitude) || 3);
      r.noeuds.push({ id, nom: "", type: "noeud", etage: et });
      r.troncons.push({ id: "T" + k++, de: piq[et - 1], vers: id, longueur: Math.round(dz * 100) / 100 });
      piq[et] = id;
    }
    for (const g of groupes) { r.noeuds.push(g); r.troncons.push({ id: "T" + k++, de: piq[g.etage], vers: g.id, longueur: 3 }); }
    ajouts.push(`tracé de départ : une sortie, un collecteur de 10 m, une chute sur ${haut - bas + 1} niveau${haut > bas ? "x" : ""} et un raccordement de 3 m par groupe (longueurs par défaut, à redessiner)`);
    ajouts.push(`type d'utilisation : ${D.UTILISATIONS[utilisation].nom.toLowerCase()} (K = ${String(D.UTILISATIONS[utilisation].k).replace(".", ",")}), d'après l'usage ${pe.usage || "habitation"} de l'eau froide`);
    return { ok: true, reseau: r, correspondances: appliquees, a_choisir: aChoisir, non_repris: nonRepris, completions: ajouts,
      remarque: aChoisir.length ? `${aChoisir.length} appareil${aChoisir.length > 1 ? "s" : ""} sans correspondance, non repris : les choisir (paramètre correspondances) et relancer.` : "" };
  }

  /* ------------------------------------------------------------------ catalogue */
  function catalogue() {
    return {
      texte_reference: D.SOURCE,
      appareils: D.APPAREILS.map(a => ({ id: a.id, nom: a.nom, reseau: a.reseau.toUpperCase(), du_ls: a.du, ...(a.di ? { di_min_mm: a.di } : {}), ...(a.diLong ? { di_min_raccordement_plus_1m_mm: a.diLong } : {}), ...(a.dn ? { dn_siphon: a.dn } : {}),
        source: a.du == null ? "tableau 3 (absent du tableau 1)" : a.di == null && !a.dn ? "tableau 1 (absent du tableau 3)" : "tableaux 1 et 3" })),
      utilisations: Object.entries(D.UTILISATIONS).map(([id, u]) => ({ id, nom: u.nom, k: u.k })),
      materiaux: Object.entries(D.MATERIAUX).map(([id, m]) => ({ id, nom: m.nom, tubes: m.tubes.map(t => ({ dn: t.dn, di_min_mm: t.di, source: t.en ? "NF EN 12056-2, tableau 1" : "tableau 2" })) })),
      chutes_tableau7: D.TABLEAU7.map(l => ({ di_min_mm: l.di, qmax_embranchement_sup45_ls: l.q[0], qmax_embranchement_inf45_ls: l.q[1] })),
      collecteurs: { pentes_cm_m: D.PENTES, dn: D.DN_COLL, separatif_tableau8_qmax_ls: D.TABLEAU8.q, unitaire_tableau9_qmax_ls: D.TABLEAU9.q },
      regles: { pente_min_pct: D.PENTE_MIN, raccordement_sans_ventilation: { longueur_max_m: D.RACC_L_MAX, coudes_max: D.RACC_COUDES_MAX, denivele_max_m: D.RACC_H_MAX }, chute_ev_dn_min: D.EV_DN_MIN, chute_plus_de_11_appareils_dn_min: 100 },
      correspondances_eau_froide: CORRESPONDANCES_EF
    };
  }

  /* ------------------------------------------------------------------ outils */
  const sansEntree = { type: "object", properties: {}, additionalProperties: false };
  function outils() {
    return [
      { name: `${P}_catalogue`, title: "Catalogue des appareils, matériaux et tableaux", lieu: "partout", lecture: true,
        description: "Rend les appareils sanitaires (identifiants, réseau EU ou EV, unités de raccordement du tableau 1 et diamètres du tableau 3 du NF DTU 60.11 P2), les types d'utilisation (K), les DN de chaque matériau, les tableaux des chutes et des collecteurs et les correspondances avec la Calculette Eau froide. À lire avant de saisir un réseau.",
        inputSchema: sansEntree, executer: () => catalogue() },
      { name: `${P}_exemple`, title: "Exemple de réseau", lieu: "partout", lecture: true,
        description: "Rend l'immeuble de l'annexe A du NF DTU 60.11 P2 (12 appartements, deux chutes, buanderie, collecteurs unitaires) au format attendu par eaux_usees_calculer : modèle à recopier.",
        inputSchema: sansEntree, executer: () => exemple() },
      { name: `${P}_calculer`, title: "Dimensionner les eaux usées et vannes (NF DTU 60.11 P2)", lieu: "partout", lecture: true,
        description: "Dimensionne l'évacuation gravitaire EU et EV selon le NF DTU 60.11 P2 (août 2013) : débits probables Qww = K √ΣDU et charges Qmax, diamètres des raccordements (tableaux 3, 5, 6), des chutes (tableau 7 ; ventilation secondaire par la NF EN 12056-2, tableau 12), des collecteurs séparatifs ou unitaires (tableaux 8 et 9), ventilation primaire et regroupements (§ 6.2), contrôles du § 6.1 (10 m, 3 coudes, 1 m) et des pentes, fils d'eau. Rend par sortie le débit et le diamètre à transmettre au lot VRD, conforme, verdict, alertes citées et hypothèses. Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } }, executer: a => calculer(a && a.reseau).resume },
      { name: `${P}_reprendre_eau_froide`, title: "Reprendre les appareils d'un réseau Eau froide", lieu: "partout", lecture: true,
        description: "Transforme un réseau de la Calculette Eau froide (volet CVC, fichier .json) en réseau d'évacuation : mêmes niveaux, mêmes logements, blocs sanitaires et appareils seuls, appareils convertis (correspondances listées, celles à choisir signalées), sans le tracé, remplacé par une sortie, un collecteur et une chute à redessiner. Rend le réseau, à passer à eaux_usees_calculer ou eaux_usees_charger. Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau_eau_froide"], properties: {
          reseau_eau_froide: { type: "object", description: "Réseau CVC de la Calculette Eau froide (parametres, noeuds, troncons)." },
          correspondances: { type: "object", additionalProperties: { type: "string" }, description: "Appareil eau froide vers appareil eaux usées, pour remplacer une correspondance proposée ou choisir celle qui manque (par exemple { \"wcrobinet\": \"wc9\" }) ; une chaîne vide n'en reprend aucun." } } },
        executer: a => reprendreEauFroide(a && a.reseau_eau_froide, a && a.correspondances) }
    ];
  }
  function outilsPage() {
    return [
      { name: `${P}_lire`, title: "Lire le réseau de la page", lieu: "page", lecture: true,
        description: "Rend le réseau affiché dans la page (celui que l'utilisateur a saisi) et le résumé de son calcul.", inputSchema: sansEntree },
      { name: `${P}_charger`, title: "Charger un réseau dans la page", lieu: "page", lecture: false,
        description: "Remplace le réseau de la page par celui donné, dispose le synoptique s'il n'a pas de coordonnées, recalcule et rend le résumé. Le réseau remplacé reste récupérable par eaux_usees_restaurer.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } } },
      { name: `${P}_restaurer`, title: "Restaurer le réseau d'avant", lieu: "page", lecture: false,
        description: "Remet dans la page le réseau qu'avait remplacé le dernier eaux_usees_charger.", inputSchema: sansEntree },
      { name: `${P}_note`, title: "Note de calcul", lieu: "page", lecture: true,
        description: "Produit la note de calcul à la charte B27 (page de garde, hypothèses, appareils, synoptique, raccordements, chutes et ventilation, collecteurs, sorties transmises au VRD, conclusion) pour le réseau de la page, à imprimer en PDF depuis le navigateur. Option affaire : champs de la page de garde (projet, lieu, phase, numero, reference, date, indice, moa, moaAdresse, archi, archiAdresse, etabli, verifie). L'indice ne change qu'à une nouvelle diffusion.",
        inputSchema: { type: "object", properties: {
          affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde à reprendre (ils restent enregistrés dans la page)." },
          sortie: { type: "string", enum: ["ouvrir", "telecharger", "html", "resume"], default: "ouvrir", description: "ouvrir : la note s'ouvre dans un nouvel onglet (enregistrée en fichier si le navigateur bloque la fenêtre) ; telecharger : fichier .html ; html : rend le HTML complet ; resume : titre, nom de fichier et sommaire seulement." } } } }
    ];
  }

  // Forme publiée (b27-outil.json, tools/list) : sans la fonction executer.
  const publie = o => ({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema, lieu: o.lieu, annotations: { readOnlyHint: o.lecture, ...(o.lecture ? {} : { destructiveHint: false }), idempotentHint: true, openWorldHint: false } });

  function description() {
    return {
      convention: CONVENTION, ...OUTIL,
      pages: [{ url: OUTIL.url, titre: "Dimensionnement Eaux usées et Eaux vannes", api: "window.B27", webmcp: true }],
      moteurs: [
        { fichier: "src/api_ia.js", global: "B27_IA", node: "require('./src/api_ia.js')", role: "outils, schémas, calcul, résumé et reprise d'un réseau Eau froide" },
        { fichier: "src/dtu6011p2.js", global: "DTU6011P2", node: "require('./src/dtu6011p2.js')", role: "moteur NF DTU 60.11 P2" }
      ],
      mcp: { transport: "stdio", commande: "node src/mcp_serveur.js", versions: ["2026-07-28", "2025-11-25"] },
      outils: [...outils().map(publie), ...outilsPage().map(publie)]
    };
  }

  /* ------------------------------------------------------------------ actions de la page
     À partir de ce que la page fournit : reseau(), resultat(), installer(r, disposer) qui
     remplace le réseau affiché (et le dispose) et rend le nombre de coudes ajoutés, pret(),
     affaire(champs), note() qui rend la NoteB27, cle (stockage local), versionTrace. */
  function actionsPage(page) {
    const AVANT = page.cle + "_avant_ia";
    const courant = c => { const res = page.resultat(); return res ? resume(page.reseau(), res, c || { erreurs: [], ajouts: [] }) : null; };
    const sansXY = r => r.noeuds.some(n => n.x == null || n.y == null || !isFinite(Number(n.x)) || !isFinite(Number(n.y)));
    const garder = () => { try { localStorage.setItem(AVANT, JSON.stringify(page.reseau())); } catch (e) { /* stockage indisponible */ } };
    return {
      lire: () => ({ reseau: copie(page.reseau()), resume: courant() }),
      charger: ({ reseau } = {}) => {
        if (!reseau || typeof reseau !== "object") return { ok: false, erreurs: ["reseau manquant."] };
        const c = completer(reseau);
        if (c.erreurs.length) return { ok: false, erreurs: c.erreurs, completions: c.ajouts };
        const r = c.reseau, disposer = sansXY(r);
        if (!disposer && r.trace == null) r.trace = page.versionTrace;
        garder();
        const coudes = page.installer(r, disposer) || 0;
        return { ok: true, ...(disposer ? { disposition: "automatique" } : {}),
          ...(coudes ? { coudes_ajoutes: coudes, remarque: `${coudes} coude${coudes > 1 ? "s" : ""} ajouté${coudes > 1 ? "s" : ""} au tracé : tronçon${coudes > 1 ? "s" : ""} de longueur nulle, sans effet sur le calcul.` } : {}),
          resume: courant(c) };
      },
      restaurer: () => {
        let r = null;
        try { r = JSON.parse(localStorage.getItem(AVANT) || "null"); } catch (e) { r = null; }
        if (!r || !Array.isArray(r.noeuds)) return { ok: false, erreurs: ["Aucun réseau à restaurer."] };
        garder();   // le réseau remplacé devient à son tour récupérable
        page.installer(r, false);
        return { ok: true, resume: courant() };
      },
      note: (o = {}) => {
        if (!page.pret()) return { ok: false, erreurs: ["Rien à mettre dans la note : chargez d'abord un réseau relié à une sortie."] };
        if (o.affaire && typeof o.affaire === "object") page.affaire(o.affaire);
        const n = page.note(), html = n.html(), sortie = o.sortie || "ouvrir";
        const fichier = ((n.numero ? "NDC " + n.numero + " - " : "") + n.titre + " - IND " + ((n.a && n.a.indice) || "0") + ".html").replace(/[\\/:*?"<>|]+/g, "_");
        if (sortie === "ouvrir") n.ouvrir();
        else if (sortie === "telecharger") {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = fichier;
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
        return { ok: true, sortie, titre: n.titre, fichier, octets: html.length, sommaire: (n.toc || []).map(t => t[2]), ...(sortie === "html" ? { html } : {}) };
      }
    };
  }

  /* ------------------------------------------------------------------ dans la page
     Pose window.B27 (même interface sur toutes les calculettes B27) et déclare les outils en
     WebMCP quand le navigateur le propose (document.modelContext, ou navigator.modelContext des
     premières versions de Chrome et Edge). page : ce que fournit la page (voir actionsPage). */
  function brancherPage(page) {
    const actions = actionsPage(page);
    const propres = outilsPage().map(o => ({ ...o, executer: actions[o.name.replace(`${P}_`, "")] }));
    const liste = [...outils(), ...propres];
    const parNom = Object.fromEntries(liste.map(o => [o.name, o]));
    const appeler = async (nom, entree) => {
      const o = parNom[nom];
      if (!o) throw new Error(`Outil ${nom} inconnu ici. Outils de la page : ${liste.map(x => x.name).join(", ")}.`);
      return o.executer(entree || {});
    };
    racine.B27 = {
      convention: CONVENTION, outil: OUTIL,
      aide: `Calculette pilotable : B27.outils() liste les outils, B27.appeler(nom, entree) en lance un ; raccourcis B27.exemple(), B27.calculer(reseau), B27.charger(reseau), B27.lire(), B27.note(), B27.reprendreEauFroide(reseau). Description complète : B27.decrire() ou ${OUTIL.url}b27-outil.json.`,
      decrire: description,
      outils: () => liste.map(publie),
      appeler,
      catalogue,
      exemple,
      calculer: reseau => calculer(reseau).resume,
      reprendreEauFroide: (ef, corr) => reprendreEauFroide(ef, corr),
      lire: () => actions.lire({}),
      charger: reseau => actions.charger({ reseau }),
      restaurer: () => actions.restaurer({}),
      note: options => actions.note(options || {})
    };
    const mc = (typeof document !== "undefined" && document.modelContext) || (typeof navigator !== "undefined" && navigator.modelContext);
    let declares = 0;
    if (mc && typeof mc.registerTool === "function") for (const o of liste) {
      try {
        mc.registerTool({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema,
          annotations: { readOnlyHint: o.lecture }, execute: async entree => appeler(o.name, entree) });
        declares++;
      } catch (e) { /* outil déjà déclaré, ou interface différente : window.B27 reste disponible */ }
    }
    racine.B27.webmcp = declares;
    return racine.B27;
  }

  const API = { CONVENTION, OUTIL, DEF, schema, completer, resume, calculer, exemple, catalogue, outils, outilsPage, publie, description, actionsPage, brancherPage,
    CORRESPONDANCES_EF, AVIS_EF, NOMS_EF, appareilsEauFroide, reprendreEauFroide };
  if (enNode) module.exports = API;
  else racine.B27_IA = API;
})(typeof window !== "undefined" ? window : this);
