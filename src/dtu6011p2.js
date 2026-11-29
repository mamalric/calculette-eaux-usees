/* Calculette Eaux usées et Eaux vannes : moteur du NF DTU 60.11 P2 (août 2013), évacuation
   gravitaire des eaux usées et des eaux vannes dans les bâtiments.
   Aucune dépendance, aucun accès au DOM : le même fichier sert à la page (script classique) et
   aux tests (Node, via module.exports).
   Valeurs relevées dans le texte de la bibliothèque (NF-DTU-60.11-P2_2013_AESR-1), tableaux lus
   sur les pages du PDF le 2026-11-29 : la source est rappelée sur chacune. Ce que le DTU ne donne
   pas vient de la NF EN 12056-2 (novembre 2000), qu'il cite en référence normative (§ 2), et
   c'est dit à chaque fois.

   Modèle : un réseau en arbre qui part de la sortie du bâtiment (vers le lot VRD). Un trait
   dessiné porte les canalisations d'une même gaine : la part EU (eaux usées) et la part EV (eaux
   vannes : WC et urinoirs), toujours séparées dans les raccordements et les chutes (§ 5.1,
   système IV de la NF EN 12056-2) ; un collecteur unitaire les réunit en une seule. Le tracé va
   de la sortie vers les appareils (de : côté sortie, vers : côté appareils) ; l'eau coule dans
   l'autre sens. */
(function (racine) {
  "use strict";

  const SOURCE = "NF DTU 60.11 P2 (août 2013)";
  const EN12056 = "NF EN 12056-2 (novembre 2000)";

  /* Appareils. du : unité de raccordement en l/s (tableau 1) ; di : diamètre intérieur minimal du
     raccordement individuel en mm (tableau 3) ; dn : DN minimal pour les grilles de sol (tableau 3,
     "selon DN du siphon") ; reseau : eu ou ev (§ 3.2 : les eaux vannes contiennent les matières
     fécales, l'urine et le papier toilette ; NF EN 12056-2, § 4.2, système IV : toilettes et
     urinoirs sur la colonne des eaux vannes) ; famille : rapprochement des intitulés du tableau 6.
     Correspondances à noter, le tableau 3 ne reprenant pas tous les intitulés du tableau 1 :
     - baignoire : 33 mm avec une conduite de raccordement de 1 m au plus, 38 mm au-delà ;
     - urinoir avec vanne de rinçage : rapproché de l'"urinoir simple" du tableau 3 (25 mm),
       cohérent avec le tableau 5 (25 mm jusqu'à 0,40 l/s) ; hypothèse signalée ;
     - bac à laver, urinoir rigole : absents du tableau 3, diamètre lu au tableau 5 ;
     - groupe de sécurité : présent au tableau 3 (25 mm), absent du tableau 1 : pas compté dans
       les débits (hypothèse signalée) ;
     - urinoir rigole : 0,2 l/s par personne ; chaque place compte pour un appareil. */
  const APPAREILS = [
    { id: "evier",         nom: "Évier",                          court: "Év",    du: 0.5, di: 33, reseau: "eu" },
    { id: "lavevaisselle", nom: "Lave-vaisselle",                 court: "LV",    du: 0.5, di: 33, reseau: "eu" },
    { id: "lavabo",        nom: "Lavabo",                         court: "Lav",   du: 0.3, di: 25, reseau: "eu" },
    { id: "lavemain",      nom: "Lave-mains",                     court: "LM",    du: 0.3, di: 25, reseau: "eu" },
    { id: "bidet",         nom: "Bidet",                          court: "Bid",   du: 0.3, di: 25, reseau: "eu" },
    { id: "douche",        nom: "Douche à grille fixe",           court: "Dch",   du: 0.4, di: 33, reseau: "eu", famille: "douche" },
    { id: "douchebouchon", nom: "Douche avec bouchon",            court: "DchB",  du: 0.5, di: 33, reseau: "eu", famille: "douche" },
    { id: "baignoire",     nom: "Baignoire",                      court: "Bai",   du: 0.5, di: 33, diLong: 38, reseau: "eu" },
    { id: "lavelinge",     nom: "Lave-linge jusqu'à 6 kg",        court: "LL",    du: 0.5, di: 33, reseau: "eu", famille: "lavelinge" },
    { id: "lavelinge12",   nom: "Lave-linge jusqu'à 12 kg",       court: "LL12",  du: 1.0, di: 43, reseau: "eu", famille: "lavelinge" },
    { id: "bac",           nom: "Bac à laver",                    court: "Bac",   du: 0.8, di: null, reseau: "eu" },
    { id: "grille50",      nom: "Grille de sol DN 50",            court: "GS50",  du: 0.6, dn: 50, reseau: "eu" },
    { id: "grille70",      nom: "Grille de sol DN 70",            court: "GS70",  du: 1.0, dn: 70, reseau: "eu" },
    { id: "grille100",     nom: "Grille de sol DN 100",           court: "GS100", du: 1.3, dn: 100, reseau: "eu" },
    { id: "groupesecu",    nom: "Groupe de sécurité",             court: "GrS",   du: null, di: 25, reseau: "eu" },
    { id: "wc",            nom: "WC 6 l ou 7,5 l",                court: "WC",    du: 2.0, di: 73, reseau: "ev", wc: true },
    { id: "wc9",           nom: "WC 9 l",                         court: "WC9",   du: 2.5, di: 83, reseau: "ev", wc: true },
    { id: "urinoir",       nom: "Urinoir avec chasse d'eau",      court: "Ur",    du: 0.5, di: 33, reseau: "ev" },
    { id: "urinoirvanne",  nom: "Urinoir avec vanne de rinçage",  court: "UrV",   du: 0.3, di: 25, reseau: "ev", diHyp: true },
    { id: "urinoirrigole", nom: "Urinoir rigole, par place",      court: "UrR",   du: 0.2, di: null, reseau: "ev" }
  ];
  const APP = Object.fromEntries(APPAREILS.map(a => [a.id, a]));

  /* Coefficient de simultanéité K par type d'utilisation (tableau 4). Les documents particuliers
     du marché peuvent préciser un type d'utilisation (note du tableau 4). groupe : mot employé
     pour un groupe d'appareils dans la page et la note. */
  const UTILISATIONS = {
    maison:      { nom: "Maison individuelle",               k: 0.5, groupe: "logement" },
    bureau:      { nom: "Bureaux",                           k: 0.5, groupe: "bloc sanitaire" },
    collectif:   { nom: "Immeuble collectif d'habitation",   k: 0.7, groupe: "logement" },
    hopital:     { nom: "Hôpital",                           k: 0.7, groupe: "local" },
    ecole:       { nom: "École",                             k: 0.7, groupe: "bloc sanitaire" },
    restaurant:  { nom: "Restaurant",                        k: 0.7, groupe: "local" },
    hotel:       { nom: "Hôtel",                             k: 0.7, groupe: "chambre" },
    public:      { nom: "Toilettes ou douches publiques",    k: 1.0, groupe: "bloc sanitaire" },
    laboratoire: { nom: "Laboratoire",                       k: 1.2, groupe: "local" }
  };
  const LIGNE_K = { 0.5: "utilisation irrégulière", 0.7: "utilisation régulière", 1.0: "utilisation fréquente", 1.2: "utilisation spéciale" };

  /* Matériaux : DN et diamètres intérieurs minimaux du tableau 2 (fonte et PVC). Au-delà, le
     tableau 2 s'arrête (DN 110 en PVC, DN 100 en fonte) : DN 125 à 300 et diamètres intérieurs
     minimaux de la NF EN 12056-2, tableau 1 (en: true). Le cuivre, le PP et le PE sont hors de
     l'outil (décision du 2026-11-29). */
  const EN_DI = { 30: 26, 40: 34, 50: 44, 56: 49, 60: 56, 70: 68, 80: 75, 90: 79, 100: 96, 125: 113, 150: 146, 200: 184, 225: 207, 250: 230, 300: 290 };
  const SUITE_EN = [125, 150, 200, 225, 250, 300].map(dn => ({ dn, di: EN_DI[dn], en: true }));
  const MATERIAUX = {
    pvc: { nom: "PVC", tubes: [{ dn: 32, di: 26 }, { dn: 40, di: 34 }, { dn: 50, di: 44 }, { dn: 63, di: 57 }, { dn: 75, di: 69 }, { dn: 80, di: 74 },
      { dn: 90, di: 84 }, { dn: 100, di: 94 }, { dn: 110, di: 103.6 }, ...SUITE_EN] },
    fonte: { nom: "Fonte", tubes: [{ dn: 50, di: 50 }, { dn: 75, di: 75 }, { dn: 100, di: 100 }, ...SUITE_EN] }
  };

  /* Tableau 5 : diamètre intérieur des conduites de raccordement selon Qmax. Notes : a) sans
     toilette ; b) sans toilette à chasse directe. La ligne 2,00 l/s (48 mm) est plus petite que la
     ligne 1,50 l/s (56 mm), alors que la NF EN 12056-2 (tableau 4, système IV) donne DN 70 à
     2,00 l/s : l'outil ne retient jamais moins que les lignes précédentes, avec une alerte
     (décision 7 du 2026-11-29). */
  const TABLEAU5 = [
    { q: 0.40, di: 25 }, { q: 0.50, di: 33 }, { q: 1.00, di: 43 }, { q: 1.50, di: 56 },
    { q: 2.00, di: 48, sansWC: true }, { q: 2.25, di: 73, sansChasseDirecte: true }, { q: 2.50, di: 83 }
  ];
  /* Tableau 6 : diamètres intérieurs minimaux de quelques groupes d'appareils. */
  const TABLEAU6 = [
    { nom: "lavabo + bidet", app: { lavabo: 1, bidet: 1 }, di: 25 },
    { nom: "double lavabo", app: { lavabo: 2 }, di: 25 },
    { nom: "lavabo + douche", app: { lavabo: 1, douche: 1 }, di: 43 },
    { nom: "lavabo + bidet + douche", app: { lavabo: 1, bidet: 1, douche: 1 }, di: 43 },
    { nom: "machine à laver le linge + lavabo", app: { lavelinge: 1, lavabo: 1 }, di: 43 },
    { nom: "lave-vaisselle + évier", app: { lavevaisselle: 1, evier: 1 }, di: 43 }
  ];
  /* Tableau 7 : diamètre intérieur minimal de la colonne de chute selon Qmax, embranchement à
     plus de 45° (q[0]) ou à 45° au plus (q[1]). dnEN : DN de la même ligne dans la NF EN 12056-2
     (tableau 11, mêmes charges), retenu quand le tableau 2 ne va pas jusque-là. */
  const TABLEAU7 = [
    { di: 56, q: [0.5, 0.7], dnEN: 60 }, { di: 68, q: [1.5, 2.0], dnEN: 70 }, { di: 73, q: [2.0, 2.6], dnEN: 80 },
    { di: 83, q: [2.7, 3.5], dnEN: 90 }, { di: 93, q: [4.0, 5.2], dnEN: 100 }, { di: 117, q: [5.8, 7.6], dnEN: 125 },
    { di: 150, q: [9.5, 12.4], dnEN: 150 }, { di: 191, q: [16.0, 21.0], dnEN: 200 }
  ];
  /* NF EN 12056-2, tableau 12 : colonne de chute avec ventilation secondaire (hors DTU, option
     décidée le 2026-11-29), mêmes lignes de DN que le tableau 11 ; vent : DN de la ventilation
     secondaire. */
  const TABLEAU12 = [
    { q: [0.7, 0.9], vent: 50 }, { q: [2.0, 2.6], vent: 50 }, { q: [2.6, 3.4], vent: 50 }, { q: [3.5, 4.6], vent: 50 },
    { q: [5.6, 7.3], vent: 50 }, { q: [7.6, 10.0], vent: 70 }, { q: [12.4, 18.3], vent: 80 }, { q: [21.0, 27.3], vent: 100 }
  ];
  /* Tableaux 8 (collecteurs séparatifs EU ou EV, remplissage 50 %) et 9 (collecteurs unitaires
     EU+EV, remplissage 70 %) : charge hydraulique admissible Qmax (l/s) et vitesse (m/s) par pente
     (cm/m, lignes) et par DN (colonnes). Valeurs relues sur la page 10 du PDF à 200 dpi. */
  const PENTES = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  const DN_COLL = [100, 125, 150, 200, 225, 250, 300];
  const TABLEAU8 = {
    q: [[2.5, 4.1, 7.7, 14.2, 22.5, 26.9, 48.3], [3.1, 5.0, 9.4, 17.4, 27.6, 32.9, 59.2], [3.5, 5.7, 10.9, 20.1, 31.9, 38.1, 68.4],
        [4.0, 6.4, 12.2, 22.5, 35.7, 42.6, 76.6], [4.4, 7.1, 13.3, 24.7, 39.2, 46.7, 83.9], [4.7, 7.6, 14.4, 26.6, 42.3, 50.4, 90.7],
        [5.0, 8.2, 15.4, 28.5, 45.2, 53.9, 96.9], [5.3, 8.7, 16.3, 30.2, 48.0, 57.2, 102.8], [5.6, 9.1, 17.2, 31.9, 50.6, 60.3, 108.4]],
    v: [[0.7, 0.8, 0.9, 1.1, 1.2, 1.2, 1.4], [0.8, 1.0, 1.1, 1.3, 1.5, 1.5, 1.8], [1.0, 1.1, 1.3, 1.5, 1.7, 1.8, 2.0],
        [1.1, 1.2, 1.5, 1.7, 1.9, 2.0, 2.3], [1.2, 1.4, 1.6, 1.9, 2.1, 2.2, 2.5], [1.3, 1.5, 1.7, 2.0, 2.2, 2.3, 2.7],
        [1.4, 1.6, 1.8, 2.1, 2.4, 2.5, 2.9], [1.5, 1.7, 2.0, 2.3, 2.5, 2.7, 3.1], [1.6, 1.8, 2.1, 2.4, 2.7, 2.8, 3.2]]
  };
  const TABLEAU9 = {
    q: [[4.2, 6.8, 12.8, 23.7, 37.6, 44.9, 80.6], [5.1, 8.3, 15.7, 29.1, 46.2, 55.0, 98.8], [5.9, 9.6, 18.2, 33.6, 53.3, 63.6, 114.2],
        [6.7, 10.8, 20.3, 37.6, 59.7, 71.1, 127.7], [7.3, 11.8, 22.3, 41.2, 65.4, 77.9, 140.0], [7.9, 12.8, 24.1, 44.5, 70.6, 84.2, 151.2],
        [8.4, 13.7, 25.8, 47.6, 75.5, 90.0, 161.7], [8.9, 14.5, 27.3, 50.5, 80.1, 95.5, 171.5], [9.4, 15.3, 28.8, 53.3, 84.5, 100.7, 180.8]],
    v: [[0.8, 0.9, 1.0, 1.2, 1.3, 1.4, 1.6], [1.0, 1.1, 1.3, 1.5, 1.6, 1.7, 2.0], [1.1, 1.2, 1.5, 1.7, 1.9, 2.0, 2.3],
        [1.2, 1.4, 1.6, 1.9, 2.1, 2.2, 2.6], [1.3, 1.5, 1.8, 2.1, 2.3, 2.4, 2.8], [1.5, 1.6, 1.9, 2.2, 2.5, 2.6, 3.0],
        [1.6, 1.8, 2.1, 2.4, 2.7, 2.8, 3.2], [1.7, 1.9, 2.2, 2.5, 2.8, 3.0, 3.4], [1.7, 2.0, 2.3, 2.7, 3.0, 3.1, 3.6]]
  };

  const PENTE_MIN = 1;                 // % : raccordements (§ 6.1) et collecteurs (§ 6.3)
  const RACC_L_MAX = 10;               // m : conduite de raccordement sans ventilation (§ 6.1, figure 1)
  const RACC_COUDES_MAX = 3;           // coudes à 90°, sans le coude de raccordement (§ 6.1)
  const RACC_H_MAX = 1.0;              // m : dénivellation, inclinaison de 45° ou plus (§ 6.1)
  const EV_DN_MIN = 100;               // DN minimal des chutes d'eaux vannes (§ 5.4)
  const CHUTE_APP_MAX = 11;            // au-delà, DN 100 au moins, soit di 90 mm (§ 5.4)
  const CHUTE_DN_APP = 100;
  const NATURES = { raccordement: "Raccordement", chute: "Chute", collecteur: "Collecteur" };
  const PARTS = { eu: "EU", ev: "EV", un: "EU+EV" };

  const fini = x => x != null && isFinite(x);
  const debit = (sdu, k) => sdu > 0 ? k * Math.sqrt(sdu) : 0;   // § 5.3.2.1 : Qww = K √ΣDU

  function coefficient(p) {
    if (fini(Number(p.k)) && Number(p.k) > 0 && p.k !== "") return Number(p.k);
    return (UTILISATIONS[p.utilisation] || UTILISATIONS.collectif).k;
  }
  function altitude(reseau, n) {
    const et = (reseau.parametres.etages || [])[n.etage || 0];
    return (et ? Number(et.altitude) || 0 : 0) + (Number(n.hauteur) || 0);
  }

  /* Plus petit tube du matériau qui a au moins le diamètre intérieur diMin et le DN dnMin. */
  function tubePour(mat, diMin, dnMin) {
    const M = MATERIAUX[mat] || MATERIAUX.pvc;
    return M.tubes.find(t => t.di + 1e-9 >= (diMin || 0) && t.dn >= (dnMin || 0)) || null;
  }
  function tubeDN(mat, dn) { return (MATERIAUX[mat] || MATERIAUX.pvc).tubes.find(t => t.dn >= dn) || null; }
  const libTube = t => t ? `DN ${String(t.dn).replace(".", ",")}` : "hors tableau";

  /* Arbre : fils de chaque nœud en partant des sorties (une sortie par bâtiment ou par regard). */
  function arbre(reseau) {
    const parId = Object.fromEntries(reseau.noeuds.map(n => [n.id, n]));
    const fils = {}, tronconVers = {}, erreurs = [];
    for (const n of reseau.noeuds) fils[n.id] = [];
    for (const t of reseau.troncons) {
      if (!parId[t.de] || !parId[t.vers]) { erreurs.push(`Tronçon ${t.id} : extrémité manquante.`); continue; }
      if (tronconVers[t.vers]) { erreurs.push(`${parId[t.vers].nom || t.vers} est relié deux fois : le réseau doit être ramifié.`); continue; }
      tronconVers[t.vers] = t;
      fils[t.de].push(t);
    }
    const sorties = reseau.noeuds.filter(n => n.type === "sortie");
    const atteints = new Set(), racine = {}, ordre = [];
    for (const s of sorties) {
      const pile = [s.id];
      while (pile.length) {
        const id = pile.pop();
        if (atteints.has(id)) { erreurs.push("Le réseau contient une boucle."); continue; }
        atteints.add(id); ordre.push(id); racine[id] = s.id;
        for (const t of fils[id]) pile.push(t.vers);
      }
    }
    if (!sorties.length) erreurs.push("Il manque la sortie du réseau (vers le lot VRD).");
    for (const n of reseau.noeuds) if (!atteints.has(n.id) && n.type !== "sortie")
      erreurs.push(`${n.nom || n.id} n'est pas relié à une sortie.`);
    return { parId, fils, tronconVers, sorties, racine, ordre, atteints, erreurs };
  }

  /* Nature de chaque tronçon : celle qu'on lui a donnée, sinon déduite du tracé. Un tronçon qui
     change de niveau est une chute ; sur un même niveau, un tronçon qui reçoit une chute est un
     collecteur, un tronçon qui mène à une chute est un raccordement ; sans chute ni avant ni
     après, un tronçon qui ne dessert qu'un groupe d'appareils est un raccordement, sinon un
     collecteur. */
  function natures(reseau, a) {
    const out = {};
    const chuteDonnee = t => t.nature ? t.nature === "chute" : (a.parId[t.de].etage || 0) !== (a.parId[t.vers].etage || 0);
    // chute en amont (du côté des appareils) de chaque nœud ; groupes en amont
    const chuteAmont = {}, nbGroupes = {};
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const id = a.ordre[i];
      chuteAmont[id] = false; nbGroupes[id] = a.parId[id].type === "groupe" ? 1 : 0;
      for (const t of a.fils[id]) { chuteAmont[id] = chuteAmont[id] || chuteDonnee(t) || chuteAmont[t.vers]; nbGroupes[id] += nbGroupes[t.vers]; }
    }
    // chute en aval (du côté de la sortie)
    const chuteAval = {};
    for (const id of a.ordre) {
      const t = a.tronconVers[id];
      chuteAval[id] = t ? (chuteDonnee(t) || chuteAval[t.de]) : false;
    }
    for (const t of reseau.troncons) {
      if (!a.atteints.has(t.vers) || a.tronconVers[t.vers] !== t) continue;
      let n;
      if (NATURES[t.nature]) n = t.nature;
      else if (chuteDonnee(t)) n = "chute";
      else if (chuteAmont[t.vers]) n = "collecteur";
      else if (chuteAval[t.de]) n = "raccordement";
      else n = nbGroupes[t.vers] <= 1 ? "raccordement" : "collecteur";
      out[t.id] = { nature: n, deduite: !NATURES[t.nature] };
    }
    return out;
  }

  /* Bilan des appareils d'un ensemble de groupes, par réseau : nombre d'appareils, somme des
     unités de raccordement, plus grande unité, appareils par identifiant, présence d'un WC,
     appareils sans unité (groupe de sécurité). */
  function partVide() { return { n: 0, sdu: 0, duMax: 0, compte: {}, wc: false, sansDU: 0 }; }
  function bilanGroupes(groupes) {
    const parts = { eu: partVide(), ev: partVide() };
    for (const g of groupes) {
      const k = Math.max(1, Math.round(Number(g.nombre) || 1));
      for (const [id, v] of Object.entries(g.appareils || {})) {
        const a = APP[id], nb = Math.max(0, Math.round(Number(v) || 0)) * k;
        if (!a || !nb) continue;
        const P = parts[a.reseau];
        P.n += nb; P.compte[id] = (P.compte[id] || 0) + nb;
        if (a.du == null) { P.sansDU += nb; continue; }
        P.sdu += a.du * nb; P.duMax = Math.max(P.duMax, a.du);
        if (a.wc) P.wc = true;
      }
    }
    return parts;
  }
  function reunir(a, b) {
    const P = partVide();
    for (const x of [a, b]) {
      P.n += x.n; P.sdu += x.sdu; P.duMax = Math.max(P.duMax, x.duMax); P.wc = P.wc || x.wc; P.sansDU += x.sansDU;
      for (const [id, nb] of Object.entries(x.compte)) P.compte[id] = (P.compte[id] || 0) + nb;
    }
    return P;
  }
  /* Débits d'une part (§ 5.3.2.1) : Qww = K √ΣDU ; Qmax = le plus grand de Qww et de l'unité de
     raccordement la plus grande. */
  function debits(P, k) {
    const qww = debit(P.sdu, k);
    return Object.assign(P, { qww, qmax: Math.max(qww, P.duMax) });
  }

  /* Raccordement (§ 5.3) : tableau 3 pour un appareil seul, tableau 6 pour un groupe qu'il cite,
     tableau 5 sinon, jamais moins que le tableau 3 de chaque appareil (le branchement est au
     moins égal aux siphons qu'il reçoit, § 5.3.1 et § 6.1). Au-delà de 2,50 l/s, le tableau 5
     s'arrête : la conduite est dimensionnée comme un collecteur séparatif (tableau 8). */
  function diametreRaccordement(P, o) {
    let diInd = 0, dnInd = 0, sansDi = false;
    for (const id of Object.keys(P.compte)) {
      const a = APP[id];
      if (a.dn) dnInd = Math.max(dnInd, a.dn);
      else if (a.di) diInd = Math.max(diInd, a.diLong && o.longueurRacc > 1 ? a.diLong : a.di);
      else sansDi = true;
    }
    const r = { diInd, dnInd, notes: [] };
    if (P.n === 1 && !sansDi) {
      const id = Object.keys(P.compte)[0], a = APP[id];
      return Object.assign(r, { diReq: diInd, dnMin: dnInd, regle: a.dn ? "tableau 3, DN du siphon" : a.diLong && o.longueurRacc > 1 ? "tableau 3, raccordement de plus de 1 m" : "tableau 3" });
    }
    const fam = {};
    for (const [id, nb] of Object.entries(P.compte)) { const f = APP[id].famille || id; fam[f] = (fam[f] || 0) + nb; }
    const t6 = TABLEAU6.find(g => Object.keys(g.app).length === Object.keys(fam).length && Object.entries(g.app).every(([f, nb]) => fam[f] === nb));
    if (t6) return Object.assign(r, { diReq: Math.max(t6.di, diInd), dnMin: dnInd, regle: `tableau 6 (${t6.nom})` });
    let maxPrec = 0;
    for (const l of TABLEAU5) {
      const exclue = (l.sansWC && P.wc);
      if (!exclue && l.q + 1e-9 >= P.qmax) {
        const di = Math.max(l.di, maxPrec);
        if (l.di < maxPrec) r.coquille = true;
        return Object.assign(r, { diReq: Math.max(di, diInd), dnMin: dnInd, regle: `tableau 5 (${fmt(l.q, 2)} l/s${l.sansWC ? ", sans toilette" : ""})${r.coquille ? ", ligne précédente retenue" : ""}` });
      }
      maxPrec = Math.max(maxPrec, l.di);
    }
    // au-delà du tableau 5
    const c = diametreCollecteur(P.qmax, o.pente, false);
    r.horsT5 = true;
    const tube = tubeDN(o.mat, DN_COLL[c.j]);
    return Object.assign(r, { diReq: Math.max(tube ? tube.di : 0, diInd), dnMin: Math.max(dnInd, c.hors ? 0 : DN_COLL[c.j]), regle: `au-delà du tableau 5 : tableau 8 (pente ${fmt(c.pLigne, 1)} cm/m)`, horsTable: c.hors });
  }

  /* Colonne de chute (§ 5.4) : tableau 7 selon l'embranchement, ou NF EN 12056-2 tableau 12 avec
     une ventilation secondaire ; DN 100 au moins pour les eaux vannes et au-delà de 11 appareils. */
  function diametreChute(P, o) {
    const k = o.embranchement === "inf45" ? 1 : 0;
    const T = o.secondaire ? TABLEAU12 : TABLEAU7;
    let i = T.findIndex(l => l.q[k] + 1e-9 >= P.qmax);
    const hors = i < 0;
    if (hors) i = T.length - 1;
    const ligne = TABLEAU7[i];
    let dnMin = 0;
    const motifs = [];
    if (o.ev) { dnMin = EV_DN_MIN; motifs.push("eaux vannes : DN 100 au moins (§ 5.4)"); }
    if (P.n > CHUTE_APP_MAX) { dnMin = Math.max(dnMin, CHUTE_DN_APP); motifs.push(`plus de ${CHUTE_APP_MAX} appareils : DN 100 au moins (§ 5.4)`); }
    const M = MATERIAUX[o.mat] || MATERIAUX.pvc;
    const maxDTU = Math.max(...M.tubes.filter(t => !t.en).map(t => t.di));
    let tube, viaEN = false;
    if (ligne.di <= maxDTU) tube = M.tubes.find(t => !t.en && t.di + 1e-9 >= ligne.di && t.dn >= dnMin) || M.tubes.find(t => t.dn >= dnMin);
    else { tube = M.tubes.find(t => t.dn >= Math.max(ligne.dnEN, dnMin)); viaEN = true; }
    const emb = k ? "embranchement de 45° au plus" : "embranchement à plus de 45°";
    const regle = (o.secondaire ? `NF EN 12056-2, tableau 12 (ventilation secondaire, ${emb})` : `tableau 7 (${emb}, di ${ligne.di} mm)`) +
      (viaEN ? `, DN de la NF EN 12056-2 (tableau 11)` : "") + (motifs.length ? " ; " + motifs.join(" ; ") : "");
    return { tube, diReq: ligne.di, ligne: i, hors, regle, viaEN, vent2: o.secondaire ? TABLEAU12[i].vent : null };
  }

  /* Collecteur (§ 5.5) : plus petit DN du tableau 8 (séparatif, 50 %) ou 9 (unitaire, 70 %) qui
     admet Qmax à la pente donnée ; une pente entre deux lignes est lue à la ligne inférieure. */
  function lignePente(pente) {
    let ip = 0;
    for (let i = 0; i < PENTES.length; i++) if (PENTES[i] <= pente + 1e-9) ip = i;
    return ip;
  }
  function diametreCollecteur(qmax, pente, unitaire) {
    const T = unitaire ? TABLEAU9 : TABLEAU8, ip = lignePente(pente);
    let j = T.q[ip].findIndex(q => q + 1e-9 >= qmax);
    const hors = j < 0;
    if (hors) j = DN_COLL.length - 1;
    return { j, ip, pLigne: PENTES[ip], hors, v: T.v[ip][j], qAdm: T.q[ip][j] };
  }
  function vitesseTable(dn, pente, unitaire) {
    const j = DN_COLL.indexOf(dn), T = unitaire ? TABLEAU9 : TABLEAU8;
    return j < 0 ? null : T.v[lignePente(pente)][j];
  }

  /* ------------------------------------------------------------------
     Réseau : { projet, parametres, noeuds: [...], troncons: [...] }.
     noeud : { id, nom, type: "sortie" | "noeud" | "groupe", etage, hauteur, appareils: {id: n},
               nombre, seul, filEau }
     troncon : { id, de (côté sortie), vers (côté appareils), longueur, nature?, reseau?
                 ("separatif" | "unitaire", collecteurs seulement), pente?, materiau?,
                 embranchement? ("sup45" | "inf45"), ventilation? ("primaire" | "secondaire"),
                 regroupement?, coudes?, denivele?, pose? ("suspendu" | "enterre"), dnImpose? }
     parametres : { utilisation, k?, materiau, pente, collecteur ("unitaire" | "separatif"),
                    embranchement, etages: [{ nom, altitude }] }
     ------------------------------------------------------------------ */
  function calculer(reseau) {
    const p = reseau.parametres;
    const a = arbre(reseau);
    const res = { troncons: {}, noeuds: {}, chutes: {}, ventilations: [], sorties: {}, profils: {}, alertes: [], hypotheses: [], erreurs: a.erreurs.slice(), k: coefficient(p), natures: {} };
    if (!a.sorties.length) return res;
    const K = res.k;
    const alerte = (niveau, texte, cible) => res.alertes.push({ niveau, texte, cible });
    const hyp = new Set();
    const nat = res.natures = natures(reseau, a);
    const matDe = t => MATERIAUX[t.materiau] ? t.materiau : MATERIAUX[p.materiau] ? p.materiau : "pvc";
    const penteDe = t => fini(Number(t.pente)) && t.pente !== "" && t.pente != null ? Number(t.pente) : (Number(p.pente) || PENTE_MIN);

    // Groupes en amont de chaque nœud, des appareils vers la sortie.
    const amont = {};
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const id = a.ordre[i], n = a.parId[id];
      amont[id] = n.type === "groupe" ? [n] : [];
      for (const t of a.fils[id]) amont[id] = amont[id].concat(amont[t.vers]);
    }
    // Réseau de chaque tronçon : séparatif ou unitaire. Seul un collecteur peut être unitaire ; à
    // l'aval d'un tronçon unitaire, tout reste unitaire.
    const unitaire = {};
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const t = a.tronconVers[a.ordre[i]];
      if (!t || !nat[t.id]) continue;
      const n = nat[t.id].nature;
      const voulu = n === "collecteur" ? (t.reseau || p.collecteur || "unitaire") === "unitaire" : false;
      if (n !== "collecteur" && t.reseau === "unitaire") alerte("haute", `Tronçon ${t.id} : un ${n} ne peut pas être unitaire ; EU et EV restent séparées dans les raccordements et les chutes (§ 5.1, système IV de la NF EN 12056-2). Calculé en séparatif.`, t.id);
      const amontUn = a.fils[t.vers].some(f => unitaire[f.id]);
      if (amontUn && !voulu) alerte("haute", `Tronçon ${t.id} : séparatif en aval d'un collecteur unitaire ; EU et EV ne se séparent plus une fois réunies. Calculé en unitaire.`, t.id);
      unitaire[t.id] = voulu || amontUn;
    }

    // Longueur des raccordements de chaque groupe, de la boîte jusqu'à la chute ou au collecteur
    const racc = {};
    for (const n of reseau.noeuds) {
      if (n.type !== "groupe" || !a.atteints.has(n.id)) continue;
      let id = n.id, L = 0, coudes = 0, H = 0, troncons = [];
      while (a.tronconVers[id] && nat[a.tronconVers[id].id] && nat[a.tronconVers[id].id].nature === "raccordement") {
        const t = a.tronconVers[id];
        L += Math.max(0, Number(t.longueur) || 0); coudes += Math.max(0, Math.round(Number(t.coudes) || 0)); H += Math.max(0, Number(t.denivele) || 0);
        troncons.push(t.id); id = t.de;
      }
      racc[n.id] = { L, coudes, H, troncons };
    }
    const longueurRaccDe = t => Math.max(0, ...amont[t.vers].map(g => (racc[g.id] || {}).L || 0));

    // 1. Débits et diamètres de chaque tronçon, part par part
    let horsT5 = false, coquille = false, viaEN = false, entrePentes = false, auDela5 = false, coll = false, bacOuRigole = false, unitesRacc = false;
    for (const id of a.ordre) {
      const t = a.tronconVers[id];
      if (!t || !nat[t.id]) continue;
      const nature = nat[t.id].nature, mat = matDe(t), pente = penteDe(t), un = unitaire[t.id];
      // Groupes identiques (nombre) : chacun a sa conduite de raccordement, dimensionnée pour un
      // seul ; ils comptent tous en aval (chutes, collecteurs).
      const parUnite = nature === "raccordement" && amont[t.vers].some(g => (Number(g.nombre) || 1) > 1);
      if (parUnite) unitesRacc = true;
      const b = bilanGroupes(parUnite ? amont[t.vers].map(g => Object.assign({}, g, { nombre: 1 })) : amont[t.vers]);
      const r = { id: t.id, nature, natureDeduite: nat[t.id].deduite, unitaire: un, materiau: mat, longueur: Math.max(0, Number(t.longueur) || 0),
        pente: nature === "chute" ? null : pente, parts: {} };
      const parts = un ? { un: reunir(b.eu, b.ev) } : { eu: b.eu, ev: b.ev };
      for (const [cle, P] of Object.entries(parts)) {
        if (!P.n) continue;
        debits(P, K);
        if (P.compte.bac || P.compte.urinoirrigole) bacOuRigole = true;
        let d;
        if (nature === "raccordement") {
          const x = diametreRaccordement(P, { mat, pente, longueurRacc: longueurRaccDe(t) });
          if (x.coquille) { coquille = true; alerte("moyenne", `Tronçon ${t.id}, ${PARTS[cle]} : ${fmt(P.qmax, 2)} l/s sans toilette ; le tableau 5 donne 48 mm à 2,00 l/s, moins que 56 mm à 1,50 l/s : 56 mm retenus (coquille probable, la NF EN 12056-2 donne DN 70).`, t.id); }
          if (x.horsT5) { horsT5 = true; alerte("moyenne", `Tronçon ${t.id}, ${PARTS[cle]} : raccordement de ${fmt(P.qmax, 2)} l/s, au-delà du tableau 5 (2,50 l/s) : dimensionné comme un collecteur séparatif (tableau 8).`, t.id); }
          const tube = tubePour(mat, x.diReq, x.dnMin);
          d = { tube, diReq: x.diReq, regle: x.regle, hors: !tube || x.horsTable };
        } else if (nature === "chute") {
          const x = diametreChute(P, { mat, embranchement: t.embranchement || p.embranchement || "sup45", secondaire: t.ventilation === "secondaire", ev: cle === "ev" });
          if (x.viaEN) viaEN = true;
          if (x.hors) alerte("haute", `Tronçon ${t.id}, chute ${PARTS[cle]} : ${fmt(P.qmax, 2)} l/s, au-delà du ${t.ventilation === "secondaire" ? "tableau 12 de la NF EN 12056-2" : "tableau 7"} : diamètre à étudier hors tableau.`, t.id);
          d = { tube: x.tube, diReq: x.diReq, regle: x.regle, hors: x.hors, ligne: x.ligne, vent2: x.vent2 };
        } else {
          coll = true;
          const x = diametreCollecteur(P.qmax, pente, un || cle === "un");
          if (PENTES.indexOf(x.pLigne) >= 0 && Math.abs(x.pLigne - pente) > 1e-9 && pente >= 1 && pente <= 5) entrePentes = true;
          if (pente > 5 + 1e-9) auDela5 = true;
          if (x.hors) alerte("haute", `Tronçon ${t.id}, collecteur ${PARTS[cle]} : ${fmt(P.qmax, 2)} l/s, au-delà du DN 300 du tableau ${un ? 9 : 8} à ${fmt(x.pLigne, 1)} cm/m : diamètre à étudier hors tableau.`, t.id);
          const tube = tubeDN(mat, DN_COLL[x.j]);
          d = { tube, diReq: tube ? tube.di : null, regle: `tableau ${un ? 9 : 8} (${un ? "unitaire, 70 %" : "séparatif, 50 %"}, ${fmt(x.pLigne, 1)} cm/m, ${fmt(x.qAdm, 1)} l/s admis)`, hors: x.hors, v: x.v };
        }
        if (P.sansDU) hyp.add("groupe de sécurité");
        r.parts[cle] = Object.assign(P, d, { dn: d.tube ? d.tube.dn : null, di: d.tube ? d.tube.di : null });
      }
      if (nature !== "chute" && pente + 1e-9 < PENTE_MIN && Object.keys(r.parts).length)
        alerte("haute", `Tronçon ${t.id} : pente de ${fmt(pente, 2)} %, sous le minimum de 1 % des ${nature === "collecteur" ? "collecteurs (§ 6.3)" : "conduites de raccordement (§ 6.1)"}.`, t.id);
      res.troncons[t.id] = r;
    }

    // 2. Diamètre imposé
    for (const t of reseau.troncons) {
      const r = res.troncons[t.id];
      if (!r || !(Number(t.dnImpose) > 0)) continue;
      const tube = (MATERIAUX[r.materiau] || MATERIAUX.pvc).tubes.find(x => x.dn === Number(t.dnImpose));
      if (!tube) continue;
      for (const [cle, P] of Object.entries(r.parts)) {
        if (P.dn && tube.dn < P.dn) alerte("haute", `Tronçon ${t.id}, ${PARTS[cle]} : DN ${tube.dn} imposé, plus petit que le DN ${P.dn} requis (${P.regle}).`, t.id);
        Object.assign(P, { tube, dn: tube.dn, di: tube.di, impose: true, regle: P.regle + " ; DN imposé" });
        if (r.nature === "collecteur") P.v = vitesseTable(tube.dn, r.pente, r.unitaire);
      }
    }

    // 3. Le diamètre ne diminue pas dans le sens de l'écoulement (NF EN 12056-2, § 5.5) ; un
    //    collecteur est au moins du diamètre de la chute qu'il reçoit (§ 5.5 du DTU).
    let portes = 0;
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const t = a.tronconVers[a.ordre[i]], r = t && res.troncons[t.id];
      if (!r) continue;
      for (const [cle, P] of Object.entries(r.parts)) {
        if (!P.dn) continue;
        let maxAm = 0, deChute = false;
        for (const f of a.fils[t.vers]) {
          const rf = res.troncons[f.id];
          if (!rf) continue;
          for (const [cf, Pf] of Object.entries(rf.parts)) {
            if (!Pf.dn || !(cle === "un" || cf === cle)) continue;
            if (Pf.dn > maxAm) { maxAm = Pf.dn; deChute = rf.nature === "chute"; }
          }
        }
        if (P.dn >= maxAm) continue;
        if (P.impose) { alerte("haute", `Tronçon ${t.id}, ${PARTS[cle]} : DN ${P.dn} imposé, plus petit que le DN ${maxAm} en amont (le diamètre ne diminue pas dans le sens de l'écoulement, NF EN 12056-2, § 5.5).`, t.id); continue; }
        const tube = tubeDN(r.materiau, maxAm);
        if (!tube) continue;
        Object.assign(P, { tube, dn: tube.dn, di: tube.di, porte: true,
          regle: P.regle + (r.nature === "collecteur" && deChute ? " ; porté au diamètre de la chute (§ 5.5)" : " ; porté au diamètre amont (NF EN 12056-2, § 5.5)") });
        if (r.nature === "collecteur") P.v = vitesseTable(tube.dn, r.pente, r.unitaire);
        portes++;
      }
    }

    // 4. Chutes : diamètre constant sur toute la hauteur (§ 6.2) ; ventilation primaire dans le
    //    même diamètre jusqu'à l'air libre (§ 6.2) ; regroupements.
    const groupeChute = {};
    for (const id of a.ordre) {
      const t = a.tronconVers[id], r = t && res.troncons[t.id];
      if (!r || r.nature !== "chute") continue;
      const pt = a.tronconVers[t.de], pr = pt && res.troncons[pt.id];
      groupeChute[t.id] = pr && pr.nature === "chute" ? groupeChute[pt.id] : t.id;
    }
    for (const [tid, g] of Object.entries(groupeChute)) {
      if (!res.chutes[g]) res.chutes[g] = { id: g, troncons: [], parts: {} };
      res.chutes[g].troncons.push(tid);
    }
    for (const c of Object.values(res.chutes)) {
      const segs = c.troncons.map(id => res.troncons[id]), ts = c.troncons.map(id => reseau.troncons.find(x => x.id === id));
      const bas = res.troncons[c.id], tBas = ts.find(x => x.id === c.id);
      c.materiau = bas.materiau;
      c.secondaire = ts.some(x => x.ventilation === "secondaire");
      c.embranchement = (tBas && tBas.embranchement) || p.embranchement || "sup45";
      c.regroupement = (ts.find(x => x.regroupement && String(x.regroupement).trim()) || {}).regroupement || "";
      c.niveaux = new Set();
      for (const id of c.troncons) { const t = ts.find(x => x.id === id); c.niveaux.add(a.parId[t.de].etage || 0); c.niveaux.add(a.parId[t.vers].etage || 0); }
      c.niveaux = [...c.niveaux].sort((x, y) => x - y);
      for (const cle of ["eu", "ev"]) {
        const ps = segs.map(s => s.parts[cle]).filter(P => P && P.dn);
        if (!ps.length) continue;
        const max = ps.reduce((m, P) => P.dn > m.dn ? P : m, ps[0]);
        for (const P of ps) if (P.dn < max.dn && !P.impose) Object.assign(P, { tube: max.tube, dn: max.dn, di: max.di, regle: P.regle + " ; diamètre constant sur la hauteur (§ 6.2)" });
        const Pb = bas.parts[cle] || max;
        c.parts[cle] = { dn: max.dn, di: max.di, tube: max.tube, n: Pb.n, sdu: Pb.sdu, qww: Pb.qww, qmax: Pb.qmax, regle: max.regle, vent: { dn: max.dn, regle: "prolongée dans son diamètre jusqu'à l'air libre (§ 6.2)" } };
        if (c.secondaire) {
          const lig = Math.max(...ps.map(P => P.ligne || 0)), dnV = TABLEAU12[lig].vent, tv = tubePour(c.materiau, EN_DI[dnV], 0);
          c.parts[cle].vent2 = { dnEN: dnV, dn: tv ? tv.dn : null, regle: `NF EN 12056-2, tableau 12 : ventilation secondaire DN ${dnV} (di ${EN_DI[dnV]} mm, tableau 1)` };
        }
      }
    }
    // Regroupement de ventilations : au-dessus du dernier branchement, sortie au diamètre
    // immédiatement supérieur à la plus grande des ventilations regroupées (§ 6.2).
    const regs = {};
    for (const c of Object.values(res.chutes)) if (c.regroupement) (regs[c.regroupement] = regs[c.regroupement] || []).push(c);
    for (const [nom, cs] of Object.entries(regs)) {
      let max = 0, mat = cs[0].materiau;
      const membres = [];
      for (const c of cs) for (const [cle, x] of Object.entries(c.parts)) { membres.push(`${c.id} ${PARTS[cle]}`); if (x.vent.dn > max) { max = x.vent.dn; mat = c.materiau; } }
      const tube = (MATERIAUX[mat] || MATERIAUX.pvc).tubes.find(t => t.dn > max) || null;
      res.ventilations.push({ nom, chutes: cs.map(c => c.id), membres, dnMax: max, dn: tube ? tube.dn : null, materiau: mat, regle: "diamètre immédiatement supérieur à la plus grande des ventilations regroupées (§ 6.2)" });
      if (membres.length < 2) alerte("moyenne", `Regroupement de ventilations "${nom}" : une seule ventilation, rien à regrouper.`);
    }

    // 5. Conduites de raccordement sans ventilation : 10 m, 3 coudes, 1 m de dénivellation (§ 6.1)
    for (const n of reseau.noeuds) {
      const x = racc[n.id];
      if (!x || !x.troncons.length) continue;
      const qui = `${n.nom || n.id} : conduite de raccordement`;
      if (x.L > RACC_L_MAX + 1e-9) alerte("haute", `${qui} de ${fmt(x.L, 1)} m, au-delà des 10 m d'une conduite sans ventilation (§ 6.1) : la ventiler (NF EN 12056-2, § 6.4.2) ou rapprocher la chute.`, n.id);
      if (x.coudes > RACC_COUDES_MAX) alerte("haute", `${qui} à ${x.coudes} coudes à 90°, au-delà des 3 admis sans le coude de raccordement (§ 6.1).`, n.id);
      if (x.H > RACC_H_MAX + 1e-9) alerte("haute", `${qui} : dénivellation de ${fmt(x.H, 2)} m, au-delà de 1,0 m (§ 6.1).`, n.id);
    }
    for (const n of reseau.noeuds) {
      if (n.type !== "groupe" || !a.atteints.has(n.id)) continue;
      const b = bilanGroupes([n]);
      if (!b.eu.n && !b.ev.n) alerte("moyenne", `${n.nom || n.id} : aucun appareil.`, n.id);
    }

    // 6. Fils d'eau : une cote donnée sur un nœud descend le long des collecteurs, de la pente de
    //    chacun, jusqu'à la sortie ; à une jonction, la plus basse l'emporte.
    const fe = {}, deQui = {};
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const id = a.ordre[i], n = a.parId[id];
      let cand = null, par = null;
      for (const t of a.fils[id]) {
        const r = res.troncons[t.id];
        if (!r || r.nature !== "collecteur" || fe[t.vers] == null) continue;
        const v = fe[t.vers] - r.longueur * r.pente / 100;
        if (cand == null || v < cand) { cand = v; par = t; }
      }
      const donne = n.filEau !== "" && n.filEau != null && fini(Number(n.filEau)) ? Number(n.filEau) : null;
      if (donne != null) {
        fe[id] = donne;
        if (cand != null && cand < donne - 0.005) alerte("moyenne", `${n.nom || n.id} : le collecteur ${par.id} arrive à ${fmt(cand, 2)} m, sous la cote de fil d'eau donnée (${fmt(donne, 2)} m).`, id);
      } else if (cand != null) { fe[id] = cand; deQui[id] = par; }
    }
    for (const id of a.ordre) if (fe[id] != null) res.noeuds[id] = Object.assign(res.noeuds[id] || {}, { filEau: fe[id], donne: !deQui[id] });

    // 7. Sorties : ce qui part vers le lot VRD
    for (const s of a.sorties) {
      const b = bilanGroupes(amont[s.id]);
      if (!b.eu.n && !b.ev.n) continue;
      const tout = debits(reunir(b.eu, b.ev), K);
      debits(b.eu, K); debits(b.ev, K);
      const departs = a.fils[s.id].map(t => res.troncons[t.id]).filter(Boolean);
      res.sorties[s.id] = { id: s.id, eu: b.eu, ev: b.ev, total: tout, departs: departs.map(r => r.id), filEau: fe[s.id] != null ? fe[s.id] : null };
      // Profil du fil d'eau jusqu'à la sortie
      if (deQui[s.id]) {
        const etapes = [];
        let id = s.id;
        while (deQui[id]) {
          const t = deQui[id], r = res.troncons[t.id];
          etapes.unshift({ troncon: t.id, de: t.de, vers: t.vers, longueur: r.longueur, pente: r.pente, chute: r.longueur * r.pente / 100, fe: fe[id], feAmont: fe[t.vers] });
          id = t.vers;
        }
        res.profils[s.id] = { sortie: s.id, depart: id, feDepart: fe[id], feSortie: fe[s.id], etapes, longueur: etapes.reduce((x, e) => x + e.longueur, 0) };
      }
    }
    if (!Object.keys(res.sorties).length && reseau.noeuds.some(n => n.type === "groupe")) res.erreurs.push("Aucun appareil n'est relié à une sortie.");

    // Hypothèses
    const u = UTILISATIONS[p.utilisation] || UTILISATIONS.collectif;
    res.hypotheses.push(fini(Number(p.k)) && Number(p.k) > 0 && p.k !== ""
      ? `Coefficient de simultanéité imposé : K = ${fmt(K, 2)} (les documents particuliers du marché peuvent préciser un type d'utilisation, note du tableau 4).`
      : `Coefficient de simultanéité K = ${fmt(K, 1)} (tableau 4, ${LIGNE_K[u.k] || ""} : ${u.nom.toLowerCase()}) ; en usage mixte, le plus fort des types d'utilisation présents.`);
    res.hypotheses.push("Un logement ou groupe d'appareils se raccorde par une conduite par réseau (EU, EV), dimensionnée pour tous ses appareils ; pour des raccordements séparés, découper le groupe. Raccordements individuels de chaque appareil : tableau 3.");
    if (unitesRacc) res.hypotheses.push("Groupes identiques (champ Nombre) : chacun se raccorde par sa propre conduite, dimensionnée pour un seul ; tous comptent dans les chutes et les collecteurs.");
    if (coll) res.hypotheses.push("Les tableaux 8 et 9 commencent au DN 100 : un collecteur est au moins en DN 100. Charge admissible lue sans interpolation.");
    if (entrePentes) res.hypotheses.push("Pente comprise entre deux lignes des tableaux 8 et 9 : la charge admissible est lue à la ligne de pente inférieure.");
    if (auDela5) res.hypotheses.push("Pente au-delà de 5 cm/m : les tableaux 8 et 9 s'arrêtent à 5 cm/m, la charge admissible y est lue (côté sûr).");
    if (viaEN) res.hypotheses.push("Au-delà du tableau 2 (DN 110 en PVC, DN 100 en fonte), DN et diamètres intérieurs minimaux de la NF EN 12056-2 (tableau 1) ; pour une chute, DN de la NF EN 12056-2 (tableau 11) à la même charge que la ligne du tableau 7.");
    if (horsT5) res.hypotheses.push("Au-delà de 2,50 l/s, le tableau 5 s'arrête : la conduite de raccordement est dimensionnée comme un collecteur séparatif (tableau 8, remplissage 50 %).");
    if (coquille) res.hypotheses.push("Tableau 5 : la ligne 2,00 l/s donne 48 mm (sans toilette), moins que la ligne 1,50 l/s (56 mm) ; le calcul ne retient jamais moins que les lignes précédentes.");
    if (hyp.has("groupe de sécurité")) res.hypotheses.push("Groupe de sécurité : absent du tableau 1, il n'est pas compté dans les débits ; son raccordement suit le tableau 3 (25 mm).");
    if (bacOuRigole) res.hypotheses.push("Bac à laver et urinoir rigole : absents du tableau 3, diamètre lu au tableau 5 selon le débit ; chaque place d'urinoir rigole compte pour un appareil (0,2 l/s par personne, tableau 1).");
    if (reseau.noeuds.some(n => n.type === "groupe" && Number((n.appareils || {}).urinoirvanne) > 0)) res.hypotheses.push("Urinoir avec vanne de rinçage : rapproché de l'urinoir simple du tableau 3 (25 mm), cohérent avec le tableau 5 (25 mm jusqu'à 0,40 l/s).");
    if (portes) res.hypotheses.push(`Le diamètre ne diminue pas dans le sens de l'écoulement (NF EN 12056-2, § 5.5) et un collecteur est au moins du diamètre de la chute qu'il reçoit (§ 5.5) : ${portes} canalisation${portes > 1 ? "s portées" : " portée"} au diamètre amont.`);
    if (Object.keys(res.chutes).length) res.hypotheses.push("Chutes : diamètre constant sur toute la hauteur et ventilation primaire prolongée dans ce diamètre jusqu'à l'air libre, au-dessus des locaux habités (§ 6.2).");
    const avecSecondaire = Object.values(res.chutes).filter(c => c.secondaire).map(c => c.id);
    if (avecSecondaire.length) res.hypotheses.push(`Ventilation secondaire (chute${avecSecondaire.length > 1 ? "s" : ""} ${avecSecondaire.join(", ")}) : hors du NF DTU 60.11 P2, qui ne la traite pas ; chute et colonne de ventilation dimensionnées selon la NF EN 12056-2 (tableau 12), à faire valider.`);
    return res;
  }

  /* Raccordements individuels de chaque appareil présent (tableau 3), par matériau. */
  function raccordementsIndividuels(reseau) {
    const p = reseau.parametres, mat = MATERIAUX[p.materiau] ? p.materiau : "pvc", vus = new Set();
    for (const n of reseau.noeuds) if (n.type === "groupe") for (const [id, v] of Object.entries(n.appareils || {})) if (Number(v) > 0 && APP[id]) vus.add(id);
    return APPAREILS.filter(a => vus.has(a.id)).map(a => {
      const tube = a.dn ? tubePour(mat, 0, a.dn) : a.di ? tubePour(mat, a.di, 0) : null, tubeLong = a.diLong ? tubePour(mat, a.diLong, 0) : null;
      return { id: a.id, nom: a.nom, reseau: a.reseau, du: a.du, di: a.di, dn: a.dn, diLong: a.diLong || null, tube, tubeLong,
        source: a.dn ? "tableau 3 : selon le DN du siphon" : a.di ? (a.diHyp ? "tableau 3, urinoir simple (rapprochement)" : "tableau 3") : "absent du tableau 3 : tableau 5 selon le débit" };
    });
  }

  function fmt(x, d) {
    if (x == null || !isFinite(x)) return "-";
    return Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  const API = { SOURCE, EN12056, APPAREILS, APP, UTILISATIONS, MATERIAUX, EN_DI, TABLEAU5, TABLEAU6, TABLEAU7, TABLEAU8, TABLEAU9, TABLEAU12, PENTES, DN_COLL,
    PENTE_MIN, RACC_L_MAX, RACC_COUDES_MAX, RACC_H_MAX, EV_DN_MIN, CHUTE_APP_MAX, NATURES, PARTS,
    coefficient, debit, tubePour, tubeDN, libTube, arbre, natures, bilanGroupes, reunir, debits, diametreRaccordement, diametreChute, diametreCollecteur,
    lignePente, vitesseTable, calculer, raccordementsIndividuels, altitude, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.DTU6011P2 = API;
})(this);
