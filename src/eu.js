/* Calculette Eaux usées et Eaux vannes : la page. Relie le synoptique (src/synoptique.js), le
   moteur (src/dtu6011p2.js), le module de pilotage par une IA (src/api_ia.js) et les panneaux.
   Reprise de la page CVC de la Calculette Eau froide (src/cvc.js) et adaptée le 2026-11-29. Le
   calcul se refait à chaque modification. */
(function () {
  "use strict";
  const D = window.DTU6011P2, IA = window.B27_IA, fmt = D.fmt;
  const CLE = "calculette_eu";
  const $ = id => document.getElementById(id);
  const message = CHARTE.message;
  const H = Synoptique.HAUTEUR_NIVEAU;
  const yNiv = i => -(i * H + H / 2);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const nombre = v => v === "" || v == null ? null : Number(v);

  /* ---------------- modèle */
  function vierge() {
    return {
      projet: "",
      parametres: Object.assign(JSON.parse(JSON.stringify(IA.DEF)), { etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] }),
      noeuds: [{ id: "S", nom: "Sortie", type: "sortie", etage: 0, hauteur: 0, x: 0, y: yNiv(0) }],
      troncons: [], trace: Synoptique.VERSION_TRACE
    };
  }
  // Appareils d'un groupe neuf, selon le mot employé pour le type d'utilisation
  const DEFAUTS = {
    "logement": { evier: 1, lavevaisselle: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1 },
    "bloc sanitaire": { lavabo: 2, wc: 2 },
    "local": { lavabo: 1, wc: 1 },
    "chambre": { lavabo: 1, douche: 1, wc: 1 }
  };
  const util = () => D.UTILISATIONS[reseau.parametres.utilisation] || D.UTILISATIONS.collectif;
  const LIB = () => {
    const g = util().groupe, G = g[0].toUpperCase() + g.slice(1);
    return { un: g, Un: G, bouton: "En " + g, titre: G + " ou groupe d'appareils", local: g === "logement" ? "Logement ou local" : G };
  };
  function libelles() {
    const l = LIB();
    syn.o.nomGroupe = l.un;
    const b = document.querySelector('.outils [data-action="groupe"]');
    if (b) { b.querySelector(".lib").textContent = l.bouton; b.dataset.titre = `Transforme le nœud en bout de ligne sélectionné en ${l.un} (groupe d'appareils)`; }
  }

  let reseau = charger() || vierge();
  let resultat = null;
  function charger() { try { const s = localStorage.getItem(CLE); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function memoriser() { try { localStorage.setItem(CLE, JSON.stringify(reseau)); } catch (e) { /* stockage indisponible */ } }

  const sorties = () => reseau.noeuds.filter(n => n.type === "sortie");
  function zones() {
    if (sorties().length < 2) return [];
    return sorties().map(s => {
      const ids = [], pile = [s.id], vus = new Set();
      while (pile.length) { const id = pile.pop(); if (vus.has(id)) continue; vus.add(id); ids.push(id); for (const t of reseau.troncons) if (t.de === id) pile.push(t.vers); }
      return { nom: s.nom || "Sortie", id: s.id, ids };
    });
  }
  const nomNoeud = id => { const n = reseau.noeuds.find(x => x.id === id); return n ? (n.nom || n.id) : id; };
  const nomEtage = i => ((reseau.parametres.etages || [])[i] || {}).nom || "";
  const NAT_LETTRE = { raccordement: "R", chute: "C", collecteur: "Col" };
  const partsTxt = (r, sep) => Object.entries(r.parts).map(([k, P]) => `${k === "un" ? "U" : D.PARTS[k]} ${P.dn ? P.dn : "?"}`).join(sep || " · ");

  /* ---------------- synoptique */
  const syn = new Synoptique($("synoptique"), {
    reseau: () => reseau,
    modifie: () => { recalculer(); },
    selection: () => { panneau(); recalculer(false); },
    barre: document.querySelector(".outils"),
    coloration: () => colorer(),
    aide: $("aideMode"),
    nomGroupe: "logement",
    typeRacine: "sortie",
    lettreSource: "S",
    textes: { du: "de la sortie", reste: "La sortie reste telle quelle.", seul: "La seule sortie ne se supprime pas.", ce: "cette sortie", depend: "qui s'y raccordent" },
    zones: () => zones(),
    pictogramme: n => APPAREILS_SVG.TRACES[Object.keys(n.appareils || {}).find(k => Number(n.appareils[k]) > 0)] || "",
    message,
    resume: n => {
      const parts = [];
      for (const a of D.APPAREILS) { const nb = Number((n.appareils || {})[a.id]) || 0; if (nb) parts.push((nb > 1 ? nb + " " : "") + a.court); }
      return parts.join(" ") || "aucun appareil";
    },
    nouveauGroupe: n => {
      if (n.seul) { Object.assign(n, { nom: D.APP.wc.nom, nombre: 1, appareils: { wc: 1 } }); return; }
      const nb = reseau.noeuds.filter(x => x.type === "groupe" && !x.seul).length;
      Object.assign(n, { nom: LIB().Un + " " + nb, nombre: n.nombre || 1, appareils: n.appareils || { ...(DEFAUTS[util().groupe] || DEFAUTS.logement) } });
    },
    nouveauTroncon: (t, a, b) => {
      const dz = Math.abs(D.altitude(reseau, a) - D.altitude(reseau, b));
      t.longueur = dz > 0 ? Math.round(dz * 10) / 10 : 3;
    },
    etiquette: t => {
      const r = resultat && resultat.troncons[t.id];
      if (!r || !Object.keys(r.parts).length) return { lignes: [t.id], niveau: null };
      const niveau = alerteDe(t.id) || "ok";
      const l1 = `${t.id} ${NAT_LETTRE[r.nature]}${r.pente != null ? "  " + fmt(r.pente, 1) + " %" : ""}`;
      return { lignes: [l1, partsTxt(r)], niveau };
    },
    etatNoeud: n => {
      if (!resultat) return null;
      if (n.type === "sortie") {
        const s = resultat.sorties[n.id];
        if (!s) return null;
        const fe = resultat.noeuds[n.id] && resultat.noeuds[n.id].filEau;
        return { niveau: alerteDe(n.id), texte: `${fmt(s.total.qmax, 2)} l/s${fe != null ? ", fe " + fmt(fe, 2) + " m" : ""}` };
      }
      // fil d'eau sur les nœuds nommés (pieds de chute) ou cotés, pas sur les coudes
      if (n.type === "noeud" && (n.nom || n.filEau != null) && resultat.noeuds[n.id] && resultat.noeuds[n.id].filEau != null) return { niveau: alerteDe(n.id), texte: `fe ${fmt(resultat.noeuds[n.id].filEau, 2)} m` };
      if (n.type === "groupe") { const a = alerteDe(n.id); return a ? { niveau: a, texte: "" } : null; }
      return null;
    }
  });

  const chutesTriees = r => Object.values(r.chutes).sort((a, b) => a.id.localeCompare(b.id, "fr", { numeric: true }));
  function alerteDe(id) {
    if (!resultat) return null;
    const a = resultat.alertes.filter(x => x.cible === id);
    if (a.some(x => x.niveau === "haute")) return "haute";
    if (a.length) return "moyenne";
    return null;
  }
  // Chute (groupe de tronçons) d'un tronçon
  function chuteDe(id) { return resultat ? Object.values(resultat.chutes).find(c => c.troncons.includes(id)) : null; }

  /* ---------------- calcul et affichage */
  function recalculer(sauver = true) {
    resultat = D.calculer(reseau);
    libelles();
    syn.dessiner();
    majVueSorties();
    resultats();
    resultatSelection();
    if (sauver) memoriser();
  }
  function majVueSorties() {
    const zs = zones(), s = $("choixBat"), v = s.value;
    $("vueBat").hidden = !zs.length;
    s.innerHTML = `<option value="">Tout le réseau</option>` + zs.map(b => `<option value="${esc(b.id)}">${esc(b.nom)}</option>`).join("");
    if (zs.some(b => b.id === v)) s.value = v;
  }
  $("choixBat").addEventListener("change", e => { const b = zones().find(x => x.id === e.target.value); syn.cadrer(b ? b.ids : undefined); });

  function chiffre(val, lib) { return `<div class="chiffre"><div class="val">${val}</div><div class="lib">${lib}</div></div>`; }
  const APP_N = k => `${k} appareil${k > 1 ? "s" : ""}`;
  // Départs d'une sortie : réseau, DN et pente de chaque canalisation
  function departsTxt(s) {
    return s.departs.map(id => {
      const r = resultat.troncons[id];
      return `${id} ${r.unitaire ? "unitaire" : "séparatif"} ${Object.entries(r.parts).map(([k, P]) => `${D.PARTS[k]} DN ${P.dn || "?"}`).join(", ")} à ${fmt(r.pente, 1)} %, ${D.MATERIAUX[r.materiau].nom}`;
    }).join(" ; ");
  }
  function lignesSorties() {
    return Object.values(resultat.sorties).map(s => [nomNoeud(s.id), `${s.total.n} (EU ${s.eu.n}, EV ${s.ev.n})`, fmt(s.total.sdu, 1), fmt(s.total.qww, 2), fmt(s.total.qmax, 2), departsTxt(s), s.filEau != null ? fmt(s.filEau, 2) : "-"]);
  }

  function resultats() {
    const r = resultat, ss = Object.values(r.sorties);
    const nbChutes = Object.keys(r.chutes).length;
    $("chiffres").innerHTML = ss.length > 1
      ? ss.slice(0, 3).map(s => chiffre(`${fmt(s.total.qmax, 2)} l/s`, `${esc(nomNoeud(s.id))}, ${APP_N(s.total.n)}`)).join("") + chiffre(String(nbChutes), "chutes")
      : ss.length ? (s => chiffre(`${fmt(s.total.qmax, 2)} l/s`, "débit à la sortie (Qmax)") + chiffre(String(s.total.n), "appareils raccordés") +
          chiffre(esc(s.departs.map(id => Object.values(r.troncons[id].parts).map(P => "DN " + (P.dn || "?")).join(" + ")).join(", ")), "canalisation de sortie") +
          chiffre(String(nbChutes), nbChutes > 1 ? "chutes" : "chute"))(ss[0])
      : chiffre("-", "débit à la sortie") + chiffre("-", "appareils raccordés");
    const al = [...r.erreurs.map(t => ({ niveau: "haute", texte: t })), ...r.alertes];
    $("alertes").innerHTML = al.length ? al.map(a => `<li class="${a.niveau}">${esc(a.texte)}</li>`).join("")
      : (reseau.troncons.length ? `<li class="ok">Aucune alerte : diamètres dans les tableaux, pentes et raccordements dans les limites du NF DTU 60.11 P2.</li>` : "");
    const ls = lignesSorties();
    $("tabSorties").innerHTML = ls.length ? `<thead><tr><th>Sortie</th><th>Appareils</th><th>Σ DU (l/s)</th><th>Qww (l/s)</th><th>Qmax (l/s)</th><th class="g">Départ vers le VRD</th><th>Fil d'eau (m)</th></tr></thead><tbody>` +
      ls.map(l => `<tr>${l.map((v, j) => `<td${j === 0 || j === 5 ? ' class="g"' : ""}>${esc(v)}</td>`).join("")}</tr>`).join("") + "</tbody>" : "";
    $("transmission").innerHTML = ss.length
      ? `À transmettre au chargé d'affaires VRD : ${ss.map(s => `${esc(nomNoeud(s.id))}, <b>${fmt(s.total.qmax, 2)} l/s</b> (Qww ${fmt(s.total.qww, 2)} l/s, ${APP_N(s.total.n)}), ${esc(departsTxt(s))}${s.filEau != null ? `, fil d'eau ${fmt(s.filEau, 2)} m` : ""}`).join(" ; ")}.`
      : "Le débit à la sortie apparaît dès qu'un appareil est relié à une sortie.";

    // Chutes et ventilation
    const cs = chutesTriees(r);
    let hc = `<thead><tr><th>Chute</th><th class="g">Niveaux</th><th>Réseau</th><th>App.</th><th>Qmax (l/s)</th><th>DN</th><th class="g">Règle</th><th>Ventilation primaire</th><th>Ventilation secondaire</th><th class="g">Regroupement</th></tr></thead><tbody>`;
    for (const c of cs) for (const [k, x] of Object.entries(c.parts)) {
      hc += `<tr class="clic" data-t="${esc(c.id)}"><td>${esc(c.id)}</td><td class="g">${esc(c.niveaux.map(nomEtage).join(", "))}</td><td>${D.PARTS[k]}</td><td>${x.n}</td><td>${fmt(x.qmax, 2)}</td><td><b>${x.dn || "-"}</b></td><td class="g">${esc(x.regle)}</td>
        <td>DN ${x.vent.dn}</td><td>${x.vent2 ? "DN " + x.vent2.dn : "-"}</td><td class="g">${esc(c.regroupement || "")}</td></tr>`;
    }
    $("tabChutes").innerHTML = cs.length ? hc + "</tbody>" : `<tbody><tr><td class="vide">Aucune chute : un tronçon qui change de niveau en est une.</td></tr></tbody>`;
    $("blocRegroupements").hidden = !r.ventilations.length;
    $("tabRegroupements").innerHTML = r.ventilations.length ? `<thead><tr><th>Regroupement</th><th class="g">Ventilations regroupées</th><th>Plus grande</th><th>Sortie en toiture</th><th class="g">Règle</th></tr></thead><tbody>` +
      r.ventilations.map(v => `<tr><td>${esc(v.nom)}</td><td class="g">${esc(v.membres.join(", "))}</td><td>DN ${v.dnMax}</td><td><b>${v.dn ? "DN " + v.dn : "hors tableau"}</b></td><td class="g">${esc(v.regle)}</td></tr>`).join("") + "</tbody>" : "";

    // Tronçons, une ligne par canalisation
    let h = `<thead><tr><th>Tronçon</th><th class="g">De, vers</th><th>Nature</th><th>Réseau</th><th>L (m)</th><th>Pente (%)</th><th>Part</th><th>App.</th><th>Σ DU</th><th>Qww (l/s)</th><th>Qmax (l/s)</th><th>Matériau</th><th>DN</th><th class="g">Règle</th><th>v tableau (m/s)</th></tr></thead><tbody>`;
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id], choisi = syn.sel && syn.sel.type === "troncon" && syn.sel.id === t.id;
      if (!x) { h += `<tr class="clic" data-t="${t.id}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.vers))} vers ${esc(nomNoeud(t.de))}</td><td colspan="13" class="g vide">non relié à une sortie</td></tr>`; continue; }
      const parts = Object.entries(x.parts);
      if (!parts.length) { h += `<tr class="clic ${choisi ? "choisi" : ""}" data-t="${t.id}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.vers))} vers ${esc(nomNoeud(t.de))}</td><td>${D.NATURES[x.nature]}</td><td colspan="12" class="g vide">aucun appareil en amont</td></tr>`; continue; }
      parts.forEach(([k, P], i) => {
        const cl = alerteDe(t.id) || "";
        h += `<tr class="clic ${choisi ? "choisi" : ""}" data-t="${t.id}">` + (i === 0 ? `<td rowspan="${parts.length}">${esc(t.id)}</td><td rowspan="${parts.length}" class="g">${esc(nomNoeud(t.vers))} vers ${esc(nomNoeud(t.de))}</td><td rowspan="${parts.length}">${D.NATURES[x.nature]}${x.natureDeduite ? "" : " *"}</td><td rowspan="${parts.length}">${x.unitaire ? "unitaire" : "séparatif"}</td><td rowspan="${parts.length}">${fmt(x.longueur, 1)}</td><td rowspan="${parts.length}">${x.pente != null ? fmt(x.pente, 1) : "-"}</td>` : "") +
          `<td>${D.PARTS[k]}</td><td>${P.n}</td><td>${fmt(P.sdu, 1)}</td><td>${fmt(P.qww, 2)}</td><td><b>${fmt(P.qmax, 2)}</b></td><td class="g">${D.MATERIAUX[x.materiau].nom}</td><td class="${cl}"><b>${P.dn || "-"}</b></td><td class="g">${esc(P.regle)}</td><td>${P.v != null ? fmt(P.v, 1) : "-"}</td></tr>`;
      });
    }
    $("tabTroncons").innerHTML = reseau.troncons.length ? h + "</tbody>" : `<tbody><tr><td class="vide">Aucun tronçon : tracez le réseau sur le synoptique.</td></tr></tbody>`;

    // Raccordements individuels
    const ri = D.raccordementsIndividuels(reseau), mat = D.MATERIAUX[reseau.parametres.materiau] || D.MATERIAUX.pvc;
    $("tabRacc").innerHTML = ri.length ? `<thead><tr><th class="g">Appareil</th><th>Réseau</th><th>DU (l/s)</th><th>di min (mm)</th><th>DN ${esc(mat.nom)}</th><th class="g">Source</th></tr></thead><tbody>` +
      ri.map(x => `<tr><td class="g"><span class="app-inline">${APPAREILS_SVG.svg(x.id, 18)}</span>${esc(x.nom)}</td><td>${x.reseau.toUpperCase()}</td><td>${x.du == null ? "-" : fmt(x.du, 1)}</td>
        <td>${x.di ? x.di + (x.diLong ? ` (${x.diLong} au-delà de 1 m)` : "") : x.dn ? "DN " + x.dn + " du siphon" : "-"}</td><td><b>${x.tube ? x.tube.dn : "-"}</b>${x.tubeLong ? ` (${x.tubeLong.dn})` : ""}</td><td class="g">${esc(x.source)}</td></tr>`).join("") + "</tbody>"
      : `<tbody><tr><td class="vide">Aucun appareil.</td></tr></tbody>`;

    const pr = Object.values(r.profils)[0] || null;
    $("bilan").innerHTML = BILAN.html(pr, { nom: nomNoeud, ico: CHARTE.ico });
    $("hypotheses").innerHTML = r.hypotheses.map(t => `<li>${esc(t)}</li>`).join("");
    resumer(ss, al);
  }

  /* ---------------- couleurs du synoptique */
  let affichage = "reseau";
  try { affichage = localStorage.getItem("calculette_eu_affichage") || "reseau"; } catch (e) { /* rien */ }
  $("affichage").value = affichage;
  if ($("affichage").value !== affichage) { affichage = "reseau"; $("affichage").value = affichage; }
  $("affichage").addEventListener("change", () => {
    affichage = $("affichage").value;
    try { localStorage.setItem("calculette_eu_affichage", affichage); } catch (e) { /* rien */ }
    syn.dessiner();
  });
  const COUL_RESEAU = { "EU": "#2b7bba", "EV": "#a0522d", "EU et EV séparées": "#7a4fa3", "EU+EV unitaire": "#2f6b3a" };
  function colorer() {
    const leg = $("legendeSyn");
    if (!resultat) { leg.innerHTML = ""; return null; }
    const vt = {};
    let c;
    if (affichage === "reseau") {
      for (const t of reseau.troncons) {
        const r = resultat.troncons[t.id]; if (!r || !Object.keys(r.parts).length) continue;
        vt[t.id] = r.unitaire ? "EU+EV unitaire" : r.parts.eu && r.parts.ev ? "EU et EV séparées" : r.parts.eu ? "EU" : "EV";
      }
      const out = {}; for (const [id, v] of Object.entries(vt)) out[id] = COUL_RESEAU[v];
      c = { couleurs: out, legende: Object.keys(COUL_RESEAU).filter(k => Object.values(vt).includes(k)).map(k => [COUL_RESEAU[k], k]) };
    } else if (affichage === "nature") {
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r) vt[t.id] = D.NATURES[r.nature]; }
      c = Synoptique.categories(vt, (a, b) => ["Raccordement", "Chute", "Collecteur"].indexOf(a) - ["Raccordement", "Chute", "Collecteur"].indexOf(b));
    } else if (affichage === "diametre") {
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; const dns = r ? Object.values(r.parts).map(P => P.dn || 0) : []; if (dns.length) vt[t.id] = "DN " + Math.max(...dns); }
      c = Synoptique.gradue(vt, (a, b) => Number(a.slice(3)) - Number(b.slice(3)));
    } else {
      for (const t of reseau.troncons) vt[t.id] = (D.MATERIAUX[t.materiau || reseau.parametres.materiau] || {}).nom;
      c = Synoptique.categories(vt);
    }
    leg.innerHTML = c.legende.map(([coul, lib]) => `<span class="item-leg"><span class="pastille-leg" style="background:${coul}"></span>${esc(String(lib))}</span>`).join("") || `<span class="vide">Pas encore de résultat à afficher.</span>`;
    return { troncons: c.couleurs, noeuds: {} };
  }
  $("bVoirProfil").addEventListener("click", () => CHARTE.montrerOnglet("reseau"));
  for (const tab of ["tabTroncons", "tabChutes", "bilan"]) $(tab).addEventListener("click", e => {
    const tr = e.target.closest("tr[data-t]");
    if (tr) { syn.selectionner({ type: "troncon", id: tr.dataset.t }); CHARTE.montrerOnglet("reseau"); }
  });

  /* ---------------- panneau de sélection */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
  }
  // Choix en boutons segmentés : [valeur, libellé] ; data-t ou data-n pour le champ
  function segments(attr, cle, val, choix) {
    return `<div class="segments" role="group">${choix.map(([v, l]) => `<button type="button" ${attr}="${cle}" data-val="${esc(v)}" aria-pressed="${String((val ?? "") === v)}">${esc(l)}</button>`).join("")}</div>`;
  }
  function blocTroncon(t) {
    const r = resultat && resultat.troncons[t.id], nature = r ? r.nature : "raccordement", p = reseau.parametres;
    const mat = t.materiau || p.materiau, deduite = r && r.natureDeduite;
    let dns = `<option value="">Automatique</option>`;
    for (const x of (D.MATERIAUX[mat] || D.MATERIAUX.pvc).tubes) dns += `<option value="${x.dn}" ${Number(t.dnImpose) === x.dn ? "selected" : ""}>DN ${x.dn} (di ${fmt(x.di, 1)})</option>`;
    let h = `<section class="sel-bloc"><h3>Tronçon ${esc(t.id)} <span class="sel-de">${esc(nomNoeud(t.vers))} vers ${esc(nomNoeud(t.de))}</span></h3><div class="grid2">` +
      champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-t="longueur" value="${t.longueur ?? ""}">`) +
      champ("Nature", `<select data-t="nature"><option value="">Déduite : ${r ? D.NATURES[r.nature].toLowerCase() : "-"}</option>${Object.entries(D.NATURES).map(([k, v]) => `<option value="${k}" ${t.nature === k ? "selected" : ""}>${v}</option>`).join("")}</select>`, "nature") +
      champ("Matériau", segments("data-t", "materiau", t.materiau || "", [["", `Par défaut (${D.MATERIAUX[p.materiau].nom})`], ["pvc", "PVC"], ["fonte", "Fonte"]]), null, true);
    if (nature === "raccordement") h +=
      champ("Pente (%)", `<input type="number" min="0" step="0.5" data-t="pente" value="${t.pente ?? ""}" placeholder="${fmt(p.pente, 1)} (projet)">`, "pente") +
      champ("Coudes à 90°", `<input type="number" min="0" step="1" data-t="coudes" value="${t.coudes ?? ""}" placeholder="0">`, "coudes") +
      champ("Dénivellation H (m)", `<input type="number" min="0" step="0.1" data-t="denivele" value="${t.denivele ?? ""}" placeholder="0">`, "denivele");
    else if (nature === "chute") {
      const c = chuteDe(t.id);
      h += champ("Embranchements", segments("data-c", "embranchement", t.embranchement || "", [["", "Par défaut"], ["sup45", "> 45°"], ["inf45", "≤ 45°"]]), "embranchement", true) +
        champ("Ventilation", segments("data-c", "ventilation", t.ventilation === "secondaire" ? "secondaire" : "", [["", "Primaire"], ["secondaire", "Primaire et secondaire"]]), "ventilation", true) +
        champ("Regroupement des ventilations", `<input type="text" data-c="regroupement" value="${esc(t.regroupement || "")}" placeholder="aucun">`, "regroupement") +
        (c ? `<p class="hint pleine" style="margin:0">Chute ${esc(c.id)} : ${c.troncons.length} tronçon${c.troncons.length > 1 ? "s" : ""} (${esc(c.troncons.join(", "))}) ; ces trois réglages valent pour toute la chute.</p>` : "");
    } else h +=
      champ("Réseau", segments("data-t", "reseau", t.reseau || "", [["", `Par défaut (${p.collecteur === "separatif" ? "séparatif" : "unitaire"})`], ["separatif", "Séparatif"], ["unitaire", "Unitaire"]]), "collecteur", true) +
      champ("Pente (%)", `<input type="number" min="0" step="0.5" data-t="pente" value="${t.pente ?? ""}" placeholder="${fmt(p.pente, 1)} (projet)">`, "pente") +
      champ("Pose", segments("data-t", "pose", t.pose || "", [["", "Suspendu"], ["enterre", "Enterré"]]));
    h += champ("DN imposé", `<select data-t="dnImpose">${dns}</select>`, "dnimpose");
    return h + `</div>${deduite === false ? `<p class="hint">Nature imposée ; "Déduite" la rend au tracé.</p>` : ""}<div id="selRes"></div></section>`;
  }

  function panneau() {
    const el = $("panneau"), sel = syn.sel;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du synoptique pour le modifier.</p>
        <p class="vide">Pour saisir : outil Tracer, puis partez de la sortie et tracez de nœud en nœud, à angle droit : un collecteur jusqu'au pied de chute, la chute à travers les niveaux, puis un raccordement vers chaque ${LIB().un} ; un clic sur un tronçon y pose un piquage. Un nœud en bout de ligne devient un ${LIB().un} par le bouton "${LIB().bouton}", ou un appareil seul (un WC, une grille de sol) par le bouton "Appareil seul". Chaque trait porte la part EU et la part EV de sa gaine. Glisser le bord haut d'un niveau l'agrandit. Suppr efface l'élément, Échap arrête un tracé.</p>`;
      return;
    }
    const ALERTES = `<ul class="alertes sel-alertes" id="selAlertes"></ul>`;
    if (sel.type === "troncon") {
      const t = reseau.troncons.find(x => x.id === sel.id);
      if (!t) { syn.sel = null; return panneau(); }
      el.innerHTML = ALERTES + blocTroncon(t) + `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer le tronçon</button>`;
      lierTroncon(el, t);
    } else {
      const n = reseau.noeuds.find(x => x.id === sel.id);
      if (!n) { syn.sel = null; return panneau(); }
      let h = ALERTES + `<section class="sel-bloc"><h3>${n.type === "sortie" ? "Sortie vers le VRD" : n.type === "groupe" ? (n.seul ? "Appareil seul" : LIB().titre) : "Nœud"} <span class="sel-de">${esc(nomEtage(n.etage))}</span></h3><div class="grid2">` +
        champ("Nom", `<input type="text" data-n="nom" value="${esc(n.nom || "")}">`, null, true);
      if (n.type !== "sortie") h += champ("Type", `<select data-n="type"><option value="groupe" ${n.type === "groupe" ? "selected" : ""}>Appareils</option><option value="noeud" ${n.type === "noeud" ? "selected" : ""}>Nœud</option></select>`);
      if (n.type === "groupe" && !n.seul) h += champ("Nombre", `<input type="number" min="1" step="1" data-n="nombre" value="${n.nombre || 1}">`, "nombre");
      if (n.type !== "groupe") {
        const x = resultat && resultat.noeuds[n.id];
        h += champ("Fil d'eau (m)", `<input type="number" step="0.01" data-n="filEau" value="${n.filEau ?? ""}" placeholder="${x && x.filEau != null && !x.donne ? fmt(x.filEau, 2) + " (calculé)" : "non donné"}">`, "fileau");
      }
      h += `</div>`;
      if (n.type === "sortie") h += `<p class="hint">Point où le réseau quitte le bâtiment : ce qui y arrive est transmis au lot VRD. Le bouton "Sortie" en ajoute une autre, pour un autre bâtiment ou un autre regard.</p>`;
      if (n.type === "groupe" && n.seul) {
        const a = D.APPAREILS.find(x => Number((n.appareils || {})[x.id]) > 0);
        h += `</section><section class="sel-bloc"><h3>Appareil</h3>` + (a ? `<div class="app-ligne"><span class="app-ico">${APPAREILS_SVG.svg(a.id, 26)}</span><span class="app-nom">${esc(a.nom)}<br><span class="hint">${a.reseau.toUpperCase()}, ${a.du == null ? "sans DU" : fmt(a.du, 1) + " l/s"}</span></span></div>` : `<p class="hint">Aucun appareil choisi.</p>`) +
          `<button type="button" class="btn sec petit app-ajout" data-bibli data-ico="echange">Changer d'appareil</button>`;
      } else if (n.type === "groupe") {
        const app = n.appareils || {};
        const presents = D.APPAREILS.filter(a => Number(app[a.id]) > 0);
        const total = presents.reduce((s, a) => s + Number(app[a.id]), 0);
        h += `</section><section class="sel-bloc"><h3>Appareils <span class="sel-de">${total} ${n.nombre > 1 ? "par unité" : "en tout"}</span></h3>` +
          (presents.length ? `<div class="app-liste">` + presents.map(a =>
            `<div class="app-ligne"><span class="app-ico">${APPAREILS_SVG.svg(a.id, 22)}</span><span class="app-nom" title="${a.reseau.toUpperCase()}, ${a.du == null ? "sans DU" : fmt(a.du, 1) + " l/s"}">${esc(a.nom)} <span class="badge-res ${a.reseau}">${a.reseau.toUpperCase()}</span></span><span class="compteur">` +
            `<button type="button" data-pas="-1" data-id="${a.id}" aria-label="Un ${esc(a.nom)} de moins" data-ico="moins" data-ico-taille="14"></button>` +
            `<input type="number" min="0" step="1" data-app="${a.id}" value="${Number(app[a.id])}" aria-label="${esc(a.nom)}">` +
            `<button type="button" data-pas="1" data-id="${a.id}" aria-label="Un ${esc(a.nom)} de plus" data-ico="plus" data-ico-taille="14"></button></span></div>`).join("") + `</div>`
            : `<p class="hint" style="margin:0">Aucun appareil pour l'instant.</p>`) +
          `<button type="button" class="btn sec petit app-ajout" data-bibli data-ico="plus">Ajouter un appareil</button>`;
      }
      h += `</section>`;
      const t = reseau.troncons.find(x => x.vers === n.id);
      if (t) h += blocTroncon(t);
      if (n.type !== "sortie" || sorties().length > 1) h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (k === "nombre") n.nombre = Math.max(1, Math.round(Number(inp.value) || 1));
        else if (k === "filEau") { if (inp.value === "") delete n.filEau; else n.filEau = Number(inp.value); }
        else if (k === "type") { if (!syn.transformer(n.id, inp.value)) inp.value = n.type; return; }
        else n[k] = inp.value;
        recalculer();
      }));
      el.querySelectorAll("[data-app]").forEach(inp => inp.addEventListener("input", () => {
        n.appareils = n.appareils || {};
        n.appareils[inp.dataset.app] = Math.max(0, Math.round(Number(inp.value) || 0));
        recalculer();
      }));
      el.querySelectorAll("[data-app]").forEach(inp => inp.addEventListener("change", () => { if (!n.appareils[inp.dataset.app]) panneauGarde(); }));
      el.querySelectorAll("[data-pas]").forEach(b => b.addEventListener("click", () => {
        n.appareils = n.appareils || {};
        const id = b.dataset.id;
        n.appareils[id] = Math.max(0, (Number(n.appareils[id]) || 0) + Number(b.dataset.pas));
        recalculer(); panneauGarde();
        const nb = $("panneau").querySelector(`[data-pas="${b.dataset.pas}"][data-id="${id}"]`) || $("panneau").querySelector(`[data-id="${id}"]`);
        if (nb) nb.focus();
      }));
      const bBibli = el.querySelector("[data-bibli]");
      if (bBibli) bBibli.addEventListener("click", () => ouvrirBibli(n));
      if (t) lierTroncon(el, t);
    }
    const b = el.querySelector("[data-action=supprimer]");
    if (b) b.addEventListener("click", () => syn.supprimer(sel));
    CHARTE.poserIcones(el); CHARTE.poserAides(el);
    resultatSelection();
  }
  function panneauGarde() { const el = $("panneau"), y = el.scrollTop; panneau(); el.scrollTop = y; }

  function lierTroncon(el, t) {
    const regler = (k, v) => { if (v === "" || v == null) delete t[k]; else t[k] = v; };
    el.querySelectorAll("button[data-t]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.t; regler(k, b.dataset.val);
      if (k === "materiau") delete t.dnImpose;
      recalculer(); panneauGarde();
    }));
    // réglages de chute : pour tous les tronçons de la chute
    const surChute = (k, v) => { const c = chuteDe(t.id), ids = c ? c.troncons : [t.id]; for (const id of ids) { const x = reseau.troncons.find(y => y.id === id); if (!x) continue; if (v === "" || v == null) delete x[k]; else x[k] = v; } };
    el.querySelectorAll("button[data-c]").forEach(b => b.addEventListener("click", () => { surChute(b.dataset.c, b.dataset.val); recalculer(); panneauGarde(); }));
    el.querySelectorAll("input[data-c]").forEach(inp => inp.addEventListener("input", () => { surChute(inp.dataset.c, inp.value.trim()); recalculer(); }));
    el.querySelectorAll("input[data-t], select[data-t]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.t;
      if (k === "longueur") t.longueur = Math.max(0, Number(inp.value) || 0);
      else if (k === "dnImpose") regler(k, inp.value ? Number(inp.value) : "");
      else if (k === "nature") { regler(k, inp.value); recalculer(); panneauGarde(); return; }
      else regler(k, inp.value === "" ? "" : Math.max(0, Number(inp.value) || 0));
      recalculer();
    }));
  }

  function resultatSelection() {
    if (!syn.sel) return;
    const t = syn.sel.type === "troncon" ? reseau.troncons.find(x => x.id === syn.sel.id) : reseau.troncons.find(x => x.vers === syn.sel.id);
    const ul = $("selAlertes");
    if (ul && resultat) {
      const ids = new Set([syn.sel.id, t && t.id, t && t.vers].filter(Boolean));
      const al = resultat.alertes.filter(a => ids.has(a.cible));
      ul.innerHTML = al.map(a => `<li class="${a.niveau}">${esc(a.texte)}</li>`).join("");
      ul.hidden = !al.length;
    }
    const div = $("selRes");
    if (!div) return;
    const x = t && resultat.troncons[t.id];
    if (!x || !Object.keys(x.parts).length) { div.innerHTML = `<p class="vide">Pas encore d'appareil en amont.</p>`; return; }
    const c = x.nature === "chute" ? chuteDe(t.id) : null;
    div.innerHTML = Object.entries(x.parts).map(([k, P]) => {
      const lignes = [
        ["Appareils en amont", `${P.n}`], ["Σ DU", `${fmt(P.sdu, 2)} l/s`], ["Qww = K √Σ DU", `${fmt(P.qww, 2)} l/s (K = ${fmt(resultat.k, 1)})`],
        ["Qmax", `<b>${fmt(P.qmax, 2)} l/s</b>`], ["Diamètre", `<b>DN ${P.dn || "?"}</b> ${esc(D.MATERIAUX[x.materiau].nom)} (di ${fmt(P.di, 1)} mm)`], ["Règle", esc(P.regle)]];
      if (P.v != null) lignes.push(["Vitesse du tableau", `${fmt(P.v, 1)} m/s`]);
      if (c && c.parts[k]) lignes.push(["Ventilation", `primaire DN ${c.parts[k].vent.dn}${c.parts[k].vent2 ? ", secondaire DN " + c.parts[k].vent2.dn : ""}`]);
      return `<h4 class="sel-part">${k === "un" ? "Unitaire EU+EV" : D.PARTS[k]}</h4><dl class="det">${lignes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
    }).join("");
  }

  /* ---------------- bibliothèque des appareils (fenêtre) */
  let bibliNoeud = null;
  function ouvrirBibli(n) {
    bibliNoeud = n;
    for (const c of $("dlgAppareilsTitre").childNodes) if (c.nodeType === 3 && c.textContent.trim()) c.textContent = n.seul ? "Choisir " : "Appareils de ";
    $("bibliAide").textContent = (n.seul ? "Un clic sur un appareil le choisit et ferme la fenêtre." : "Un clic sur un appareil l'ajoute ; le petit bouton moins en retire un. Le calcul suit en direct.") +
      " Unités de raccordement (DU) du tableau 1 du NF DTU 60.11 P2 ; EU : eaux usées, EV : eaux vannes.";
    rendreBibli();
    $("dlgAppareils").showModal();
  }
  function rendreBibli() {
    const n = bibliNoeud, app = n.appareils || {};
    $("bibliCible").textContent = n.seul ? "l'appareil" : n.nom || n.id;
    $("bibliCorps").innerHTML = APPAREILS_SVG.FAMILLES.map(([fam, ids]) => `<section class="stats-groupe"><h3>${esc(fam)}</h3><div class="bibli-grille">` +
      ids.map(id => D.APP[id]).filter(Boolean).map(a => {
        const v = Number(app[a.id]) || 0;
        return `<div class="app-carte${v ? " pris" : ""}">
          <button type="button" class="app-choix" data-plus-bibli="${a.id}" title="Ajouter : ${esc(a.nom)}">
            <span class="app-ico">${APPAREILS_SVG.rendu(a.id, 120, 100)}</span><span class="app-carte-nom">${esc(a.nom)}</span>
            <span class="app-carte-det">${a.reseau.toUpperCase()}, ${a.du == null ? "sans DU" : fmt(a.du, 1) + " l/s"}</span></button>
          ${v ? `<span class="app-nb" aria-label="${v} dans ce groupe">${v}</span><button type="button" class="app-moins" data-moins-bibli="${a.id}" aria-label="Un ${esc(a.nom)} de moins" title="En retirer un">${CHARTE.ico("moins", 12)}</button>` : ""}
        </div>`;
      }).join("") + `</div></section>`).join("");
  }
  function pasBibli(id, pas) {
    const n = bibliNoeud;
    n.appareils = n.appareils || {};
    n.appareils[id] = Math.max(0, (Number(n.appareils[id]) || 0) + pas);
    recalculer(); rendreBibli(); panneauGarde();
    const b = $("bibliCorps").querySelector(`[data-plus-bibli="${id}"]`); if (b) b.focus();
  }
  $("bibliCorps").addEventListener("click", e => {
    const p = e.target.closest("[data-plus-bibli]"), m = e.target.closest("[data-moins-bibli]");
    const n = bibliNoeud;
    if (p && n && n.seul) {
      const avant = D.APPAREILS.find(x => Number((n.appareils || {})[x.id]) > 0), a = D.APP[p.dataset.plusBibli];
      if (!n.nom || (avant && n.nom === avant.nom)) n.nom = a.nom;
      n.appareils = { [a.id]: 1 };
      $("dlgAppareils").close(); recalculer(); panneauGarde(); return;
    }
    if (p) pasBibli(p.dataset.plusBibli, 1); else if (m) pasBibli(m.dataset.moinsBibli, -1);
  });
  $("btnBibliFermer").addEventListener("click", () => $("dlgAppareils").close());
  $("btnBibliFin").addEventListener("click", () => $("dlgAppareils").close());

  /* ---------------- paramètres et niveaux */
  $("pUtilisation").innerHTML = Object.entries(D.UTILISATIONS).map(([k, u]) => `<option value="${k}">${esc(u.nom)} (K = ${fmt(u.k, 1)})</option>`).join("");
  function presse(id, val) { $(id).querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.val || b.dataset.mat) === val))); }
  function parametres() {
    const p = reseau.parametres;
    $("pUtilisation").value = p.utilisation; $("pK").value = p.k ?? ""; $("pPente").value = p.pente;
    presse("pMateriau", p.materiau); presse("pCollecteur", p.collecteur); presse("pEmbranchement", p.embranchement);
    aideK(); niveaux();
  }
  function aideK() {
    const p = reseau.parametres;
    $("aideK").textContent = `Qww = K √Σ DU avec K = ${fmt(D.coefficient(p), 2)}${nombre(p.k) > 0 ? " (imposé)" : " (tableau 4)"}. En usage mixte, prendre le type d'utilisation au K le plus fort.`;
  }
  $("pUtilisation").addEventListener("change", e => { reseau.parametres.utilisation = e.target.value; aideK(); recalculer(); panneau(); });
  $("pK").addEventListener("input", e => { if (e.target.value === "") delete reseau.parametres.k; else reseau.parametres.k = Number(e.target.value); aideK(); recalculer(); });
  $("pPente").addEventListener("input", e => { reseau.parametres.pente = Math.max(0, Number(e.target.value) || 0); recalculer(); panneau(); });
  for (const [id, k] of [["pMateriau", "materiau"], ["pCollecteur", "collecteur"], ["pEmbranchement", "embranchement"]]) $(id).addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    reseau.parametres[k] = b.dataset.val || b.dataset.mat; presse(id, reseau.parametres[k]); recalculer(); panneau();
  });
  function niveaux() {
    const et = reseau.parametres.etages;
    $("listeEtages").innerHTML = et.map((e, i) => `<tr><td><input type="text" data-e="${i}" data-k="nom" value="${esc(e.nom)}" aria-label="Nom du niveau"></td>
      <td><input type="number" step="0.1" data-e="${i}" data-k="altitude" value="${e.altitude}" aria-label="Altitude"></td></tr>`).reverse().join("");
    $("listeEtages").querySelectorAll("input").forEach(inp => inp.addEventListener("input", () => {
      const e = et[Number(inp.dataset.e)];
      e[inp.dataset.k] = inp.dataset.k === "altitude" ? Number(inp.value) || 0 : inp.value;
      recalculer();
    }));
  }
  $("bAjoutEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages, der = et[et.length - 1];
    et.push({ nom: "R+" + et.length, altitude: Math.round(((der ? der.altitude : 0) + 3) * 10) / 10 });
    niveaux(); recalculer(); syn.cadrer();
  });
  $("bRetireEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages;
    if (et.length <= 1) return;
    const i = et.length - 1;
    if (reseau.noeuds.some(n => n.etage === i)) { message("Ce niveau porte encore des éléments : les déplacer d'abord."); return; }
    et.pop(); niveaux(); recalculer(); syn.cadrer();
  });

  /* ---------------- appareil seul et sorties */
  document.querySelector('.outils [data-action="seul"]').addEventListener("click", () => {
    if (!syn.possibles().seul.ok) return;
    const n = reseau.noeuds.find(x => x.id === syn.sel.id);
    n.seul = true;
    if (!syn.transformer(n.id, "groupe")) { delete n.seul; return; }
    ouvrirBibli(n);
  });
  document.querySelector('.outils [data-action="sortie"]').addEventListener("click", () => {
    const ss = sorties();
    if (ss.length === 1 && (ss[0].nom || "Sortie") === "Sortie") ss[0].nom = "Sortie A";
    let x = 0;
    for (const n of reseau.noeuds) x = Math.max(x, syn.emprise(n).x1);
    const lettre = String.fromCharCode(65 + Math.min(25, ss.length));
    const n = { id: syn.nouvelId("N", reseau.noeuds), nom: "Sortie " + lettre, type: "sortie", etage: 0, hauteur: 0, x: Math.round((x + 160) / 10) * 10, y: syn.yNiveau(0) };
    reseau.noeuds.push(n);
    syn.sel = { type: "noeud", id: n.id };
    recalculer(); panneau(); syn.cadrer();
    message(`${n.nom} ajoutée à droite du réseau : tracez depuis elle le réseau qu'elle reçoit.`);
  });

  /* ---------------- fichiers, exemple, reprise de l'eau froide */
  $("bCadrer").addEventListener("click", () => { $("choixBat").value = ""; syn.cadrer(); });
  function remplacer(r) {
    reseau = r; syn.normaliser(); syn.sel = null; { const s = sorties()[0]; if (s) syn.sel = { type: "noeud", id: s.id }; }
    initAffaire(); parametres(); recalculer(); panneau();
    if (!$("onglet-reseau").hidden) syn.cadrer(); else cadre = false;
  }
  function installer(r, disposer) { reseau = r; const k = disposer ? syn.disposer() : 0; remplacer(r); return k; }
  $("bNouveau").addEventListener("click", () => { if (confirm("Effacer le réseau en cours ?")) remplacer(vierge()); });
  $("bExemple").addEventListener("click", () => {
    if (reseau.troncons.length && !confirm("Remplacer le réseau en cours par l'exemple ?")) return;
    installer(IA.completer(IA.exemple()).reseau, true);
    message("Exemple chargé : l'immeuble de l'annexe A du NF DTU 60.11 P2.");
  });
  $("bEnregistrer").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ format: "calculette-eaux-usees 1", ...reseau }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (reseau.projet || "reseau").replace(/[\\/:*?"<>|]+/g, "_") + " - eaux usées.json";
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("bOuvrir").addEventListener("click", () => $("fichier").click());
  $("fichier").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const r = JSON.parse(await f.text());
      if (!r.parametres || !Array.isArray(r.noeuds) || !Array.isArray(r.troncons)) throw new Error();
      if (String(r.format || "").startsWith("calculette-eau-froide")) { message("C'est un réseau de la Calculette Eau froide : bouton Eau froide pour en reprendre les appareils."); return; }
      delete r.format;
      // réseau sans coordonnées (écrit à la main ou par une IA) : disposé sur le synoptique
      if (r.noeuds.some(n => !Number.isFinite(Number(n.x)) || !Number.isFinite(Number(n.y)) || n.x == null || n.y == null)) { installer(r, true); message("Réseau sans coordonnées : disposé automatiquement sur le synoptique."); }
      else remplacer(r);
    } catch (err) { message("Ce fichier n'est pas un réseau de la calculette."); }
  });

  let efLu = null;
  $("bReprise").addEventListener("click", () => { efLu = null; $("repriseCorps").innerHTML = ""; $("btnRepriseOk").disabled = true; $("dlgReprise").showModal(); });
  $("btnRepriseFermer").addEventListener("click", () => $("dlgReprise").close());
  $("bRepriseFichier").addEventListener("click", () => $("fichierEF").click());
  $("fichierEF").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const r = JSON.parse(await f.text());
      if (!r.parametres || !Array.isArray(r.noeuds)) throw new Error();
      efLu = r; rendreReprise(f.name);
    } catch (err) { $("repriseCorps").innerHTML = `<p class="note err">Ce fichier n'est pas un réseau de la Calculette Eau froide.</p>`; $("btnRepriseOk").disabled = true; }
  });
  function rendreReprise(nomFichier) {
    const apps = IA.appareilsEauFroide(efLu), nbG = efLu.noeuds.filter(n => n.type === "groupe").length;
    const options = v => `<option value="" ${v === "" ? "selected" : ""}>Non repris</option>` + D.APPAREILS.map(a => `<option value="${a.id}" ${v === a.id ? "selected" : ""}>${esc(a.nom)} (${a.reseau.toUpperCase()})</option>`).join("");
    $("repriseCorps").innerHTML = `<p style="margin:0 0 10px"><b>${esc(nomFichier)}</b> : ${esc(efLu.projet || "sans nom")}, ${efLu.parametres.etages ? efLu.parametres.etages.length : 1} niveaux, ${nbG} groupes d'appareils.</p>` +
      `<div class="tableau"><table class="res"><thead><tr><th class="g">Appareil de l'eau froide</th><th>Nombre</th><th class="g">Repris en</th><th class="g">Remarque</th></tr></thead><tbody>` +
      apps.map(x => `<tr${x.propose == null ? ' class="a-choisir"' : ""}><td class="g">${esc(x.nom)}</td><td>${x.nombre}</td><td class="g"><select data-ef="${esc(x.id)}">${x.propose == null ? `<option value="" selected>À choisir</option>` : ""}${options(x.propose == null ? null : x.propose)}</select></td><td class="g">${esc(x.avis)}</td></tr>`).join("") +
      `</tbody></table></div><p class="hint">Les correspondances proposées suivent la décision du 2026-11-29 ; un appareil "À choisir" ou "Non repris" n'est pas repris.</p>`;
    $("btnRepriseOk").disabled = false;
  }
  $("btnRepriseOk").addEventListener("click", () => {
    if (!efLu) return;
    const corr = {};
    $("repriseCorps").querySelectorAll("select[data-ef]").forEach(s => { corr[s.dataset.ef] = s.value; });
    const x = IA.reprendreEauFroide(efLu, corr);
    if (!x.ok) { message(x.erreurs.join(" ")); return; }
    if (reseau.troncons.length && !confirm("Remplacer le réseau en cours par celui repris de l'eau froide ?")) return;
    $("dlgReprise").close();
    installer(x.reseau, true);
    CHARTE.montrerOnglet("reseau");
    message(`Repris : ${x.reseau.noeuds.filter(n => n.type === "groupe").length} groupes d'appareils sur ${x.reseau.parametres.etages.length} niveaux. Chute et collecteur de départ à redessiner (longueurs par défaut).`);
  });

  $("bCopierVRD").addEventListener("click", async () => {
    const ss = Object.values(resultat.sorties);
    if (!ss.length) { message("Pas encore de débit à la sortie."); return; }
    const texte = `${reseau.projet ? reseau.projet + " : " : ""}évacuation des eaux usées et des eaux vannes, NF DTU 60.11 P2 (août 2013), K = ${fmt(resultat.k, 1)}.\n` +
      ss.map(s => `- ${nomNoeud(s.id)} : Qmax ${fmt(s.total.qmax, 2)} l/s (Qww ${fmt(s.total.qww, 2)} l/s), ${APP_N(s.total.n)} (EU ${s.eu.n}, EV ${s.ev.n}) ; départ ${departsTxt(s)}${s.filEau != null ? ` ; fil d'eau ${fmt(s.filEau, 2)} m` : ""}`).join("\n");
    try { await navigator.clipboard.writeText(texte); message("Débits et diamètres de sortie copiés : à transmettre au chargé d'affaires VRD."); }
    catch (e) { prompt("Copier ce texte :", texte); }
  });

  /* ---------------- note de calcul */
  const NB = window.NOTE_B27;
  function initAffaire() {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    if (!reseau.affaire.projet && reseau.projet) reseau.affaire.projet = reseau.projet;
    const change = k => { if (k === "projet") reseau.projet = reseau.affaire.projet; memoriser(); };
    NB.formulaireAffaire($("formAffaire"), reseau.affaire, change, ["projet", "lieu", "etabli", "indice"]);
    NB.formulaireAffaire($("formNote"), reseau.affaire, change, ["phase", "numero", "reference", "date", "moa", "moaAdresse", "archi", "archiAdresse", "verifie"]);
  }
  function noteEU() {
    const r = resultat, p = reseau.parametres, a = reseau.affaire, ss = Object.values(r.sorties);
    const n = new NoteB27(a, "Évacuation des eaux usées et des eaux vannes", "eaux usées et vannes");
    const mat = D.MATERIAUX[p.materiau] || D.MATERIAUX.pvc, u = util();
    n.titre1("Objet");
    n.para("La présente note dimensionne l'évacuation gravitaire des eaux usées et des eaux vannes de l'opération, des appareils jusqu'à la sortie du bâtiment : raccordements, chutes, collecteurs et ventilation. Elle donne, par sortie, le débit et la canalisation transmis au lot VRD pour le dimensionnement des branchements et du réseau extérieur.");
    if (ss.length) {
      const s = ss[0], cles = ss.length > 1 ? ss.slice(0, 3).map(x => [fmt(x.total.qmax, 2), "l/s", "Qmax, " + nomNoeud(x.id)]) : [[fmt(s.total.qmax, 2), "l/s", "débit à la sortie (Qmax)"], [String(s.total.n), "", "appareils raccordés"]];
      cles.push([String(Object.keys(r.chutes).length), "", "chutes"]);
      if (ss.length === 1) cles.push([s.departs.map(id => Object.values(r.troncons[id].parts).map(P => "DN " + P.dn).join(" + ")).join(", "), "", "canalisation de sortie"]);
      n.chiffresCles(cles.slice(0, 4));
    }
    n.titre1("Hypothèses et méthode");
    n.titre2("Texte de référence");
    n.para("NF DTU 60.11 P2 (août 2013), règles de calcul des installations de plomberie sanitaire, évacuation des eaux usées et des eaux vannes. Il s'applique à l'évacuation gravitaire dans les bâtiments, à colonnes de chute séparées (§ 1 et § 5.1, système IV de la NF EN 12056-2) ; il ne traite pas de l'assainissement. Là où il s'arrête, la NF EN 12056-2 (novembre 2000), qu'il cite en référence normative, complète : c'est dit à chaque fois.");
    n.titre2("Données d'entrée");
    n.tableau(["Donnée", "Valeur", "Origine"], [
      ["Type d'utilisation", u.nom, "programme (tableau 4)"],
      ["Coefficient de simultanéité K", fmt(r.k, 2), nombre(p.k) > 0 ? "imposé par les documents du marché" : "tableau 4"],
      ["Matériau par défaut", mat.nom, "choix du projet (tableau 2)"],
      ["Pente par défaut des raccordements et collecteurs", fmt(p.pente, 1) + " %", "choix du projet, 1 % au moins (§ 6.1, § 6.3)"],
      ["Collecteurs par défaut", p.collecteur === "separatif" ? "séparatifs EU et EV (tableau 8)" : "unitaires EU+EV (tableau 9)", "choix du projet (§ 5.5)"],
      ["Embranchements sur les chutes", p.embranchement === "inf45" ? "à 45° au plus" : "à plus de 45°", "choix du projet (tableau 7)"]
    ], { largeurs: [40, 30, 30] });
    n.tableau(["Niveau", "Altitude du plancher (m)"], p.etages.map(e => [e.nom, fmt(e.altitude, 2)]).reverse(), { droite: [1], largeurs: [50, 50] });
    n.titre2("Méthode");
    n.puces([
      "Unités de raccordement DU des appareils selon le tableau 1 (§ 5.2.1) ; eaux vannes : WC et urinoirs, sur leur propre réseau (§ 3.2 et § 5.1).",
      "Débit probable Qww = K × √ΣDU, avec le coefficient de simultanéité K du tableau 4 ; charge Qmax = le plus grand de Qww et de l'unité de raccordement la plus forte (§ 5.3.2.1).",
      "Raccordements : tableau 3 pour un appareil seul, tableau 6 pour les groupes qu'il cite, tableau 5 sinon ; jamais moins que le siphon reçu (§ 5.3, § 6.1). Sans ventilation : 10 m, 3 coudes à 90° et 1,0 m de dénivellation au plus, pente de 1 % au moins (§ 6.1).",
      "Chutes : tableau 7 selon l'angle des embranchements ; DN 100 au moins pour les eaux vannes et au-delà de 11 appareils (§ 5.4) ; diamètre constant sur toute la hauteur, prolongé en ventilation primaire jusqu'à l'air libre ; regroupement des ventilations au diamètre immédiatement supérieur (§ 6.2). En option, ventilation secondaire selon la NF EN 12056-2 (tableau 12).",
      "Collecteurs : débit selon le § 5.3.2, charge admissible du tableau 8 (séparatifs, remplissage 50 %) ou 9 (unitaires, 70 %) selon la pente, pente de 1 % au moins ; jamais plus petits que la chute reçue (§ 5.5, § 6.3).",
      "Diamètres intérieurs minimaux et DN par matériau : tableau 2 ; DN des canalisations en sortie transmis au lot VRD."
    ]);
    const hyp = r.hypotheses.map(NB.remis);
    if (hyp.length) { n.titre2("Hypothèses de calcul"); n.puces(hyp); }

    n.titre1("Appareils raccordés", true);
    {
      const groupes = reseau.noeuds.filter(x => x.type === "groupe").sort((x, y) => (y.etage || 0) - (x.etage || 0));
      const types = D.APPAREILS.filter(x => groupes.some(g => Number((g.appareils || {})[x.id]) > 0));
      const ident = groupes.some(g => (Number(g.nombre) || 1) > 1);
      const tete = [LIB().local, "Niveau", ...(ident ? ["Identiques"] : []), ...types.map(x => x.court), "Σ DU EU", "Σ DU EV"];
      const k0 = 2 + (ident ? 1 : 0);
      const lignes = groupes.map(g => {
        const app = g.appareils || {}, b = D.bilanGroupes([{ appareils: app }]);
        return [g.nom, nomEtage(g.etage), ...(ident ? [String(Number(g.nombre) || 1)] : []), ...types.map(x => Number(app[x.id]) > 0 ? String(app[x.id]) : ""), fmt(b.eu.sdu, 1), fmt(b.ev.sdu, 1)];
      });
      const fixes = [16, 9, ...(ident ? [9] : [])], fin = [8, 8];
      const reste = 100 - fixes.reduce((s, x) => s + x, 0) - fin.reduce((s, x) => s + x, 0);
      n.tableau(tete, lignes, { centre: types.map((_, i) => k0 + i).concat(ident ? [k0 - 1] : []), creux: true, droite: [k0 + types.length, k0 + types.length + 1],
        largeurs: [...fixes, ...types.map(() => reste / Math.max(1, types.length)), ...fin],
        legende: types.map(x => `${x.court} : ${x.nom.replace(/^([A-ZÉ])(?=[a-zé])/, c => c.toLowerCase())} (${x.reseau.toUpperCase()})`).join(" ; ") + ". " + (ident ? `Identiques : nombre de ${LIB().un}s identiques raccordés au même point, les appareils étant donnés pour un seul. ` : "") + "Σ DU : somme des unités de raccordement du tableau 1 pour une unité, en l/s." });
    }

    n.titre1("Synoptique");
    syn.cadrer();
    n.figureSvg(NB.copieSynoptique($("synoptique")), "Synoptique du réseau : tronçon, nature (R raccordement, C chute, Col collecteur), pente, et DN de chaque canalisation (EU, EV, ou U pour un collecteur unitaire) ; débit à la sortie.");

    n.titre1("Résultats", true);
    n.titre2("Raccordements individuels des appareils");
    const ri = D.raccordementsIndividuels(reseau);
    n.tableau(["Appareil", "Réseau", "DU (l/s)", "di min (mm)", `DN ${mat.nom}`, "Source"], ri.map(x => [x.nom, x.reseau.toUpperCase(), x.du == null ? "-" : fmt(x.du, 1),
      x.di ? String(x.di) + (x.diLong ? ` (${x.diLong} au-delà de 1 m)` : "") : x.dn ? `DN ${x.dn} du siphon` : "-", x.tube ? String(x.tube.dn) + (x.tubeLong ? ` (${x.tubeLong.dn})` : "") : "-", x.source]),
      { droite: [2, 3, 4], largeurs: [24, 9, 9, 16, 12, 30] });
    n.titre2("Tronçons");
    const lt = [];
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      if (!x) continue;
      for (const [k, P] of Object.entries(x.parts)) lt.push([t.id, D.NATURES[x.nature], D.PARTS[k], String(P.n), fmt(P.sdu, 1), fmt(P.qww, 2), fmt(P.qmax, 2), x.pente != null ? fmt(x.pente, 1) : "-", `${D.MATERIAUX[x.materiau].nom} DN ${P.dn || "?"}`, P.regle]);
    }
    n.tableau(["Tronçon", "Nature", "Part", "App.", "Σ DU", "Qww (l/s)", "Qmax (l/s)", "Pente (%)", "Canalisation", "Règle"], lt,
      { droite: [3, 4, 5, 6, 7], largeurs: [7, 11, 7, 5, 6, 8, 8, 7, 12, 29], legende: "Part : EU eaux usées, EV eaux vannes, EU+EV collecteur unitaire. Qww = K √Σ DU ; Qmax : le plus grand de Qww et de la plus forte unité de raccordement (§ 5.3.2.1)." });
    const cs = chutesTriees(r);
    if (cs.length) {
      n.titre2("Chutes et ventilation");
      const lc = [];
      for (const c of cs) for (const [k, x] of Object.entries(c.parts)) lc.push([c.id, c.niveaux.map(nomEtage).join(", "), D.PARTS[k], String(x.n), fmt(x.qmax, 2), `${D.MATERIAUX[c.materiau].nom} DN ${x.dn}`, `DN ${x.vent.dn}`, x.vent2 ? `DN ${x.vent2.dn}` : "-", c.regroupement || "-"]);
      n.tableau(["Chute", "Niveaux", "Part", "App.", "Qmax (l/s)", "Chute", "Ventilation primaire", "Ventilation secondaire", "Regroupement"], lc,
        { droite: [3, 4], largeurs: [8, 18, 7, 6, 9, 14, 13, 13, 12], legende: "Ventilation primaire : la chute prolongée dans son diamètre jusqu'à l'air libre, au-dessus des locaux habités (§ 6.2). Ventilation secondaire : NF EN 12056-2, tableau 12." });
      if (r.ventilations.length) n.tableau(["Regroupement", "Ventilations regroupées", "Plus grande", "Sortie en toiture"], r.ventilations.map(v => [v.nom, v.membres.join(", "), `DN ${v.dnMax}`, v.dn ? `DN ${v.dn}` : "hors tableau"]),
        { largeurs: [18, 46, 18, 18], legende: "Regroupement au-dessus du dernier branchement : diamètre immédiatement supérieur à la plus grande des ventilations regroupées (§ 6.2)." });
    }
    n.titre2("Sorties, transmises au lot VRD");
    n.tableau(["Sortie", "Appareils", "Σ DU (l/s)", "Qww (l/s)", "Qmax (l/s)", "Départ", "Fil d'eau (m)"], lignesSorties(), { droite: [2, 3, 4, 6], largeurs: [12, 13, 9, 9, 9, 36, 12] });
    for (const pr of Object.values(r.profils)) BILAN.note(n, pr, { nom: nomNoeud, titre: Object.keys(r.profils).length > 1 ? "Profil du fil d'eau, " + nomNoeud(pr.sortie) : "Profil du fil d'eau" });
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) n.encadre(al.join(" "), "Points d'attention", "info");

    n.titre1("Conclusion");
    if (ss.length) n.encadre(`${ss.map(s => `${nomNoeud(s.id)} : **${fmt(s.total.qmax, 2)} l/s** (Qww ${fmt(s.total.qww, 2)} l/s, ${APP_N(s.total.n)}), départ ${departsTxt(s)}${s.filEau != null ? `, fil d'eau ${fmt(s.filEau, 2)} m` : ""}`).join(" ; ")}, transmis au lot VRD pour le dimensionnement des branchements et du réseau extérieur.` +
      (r.alertes.some(x => x.niveau === "haute") || r.erreurs.length ? "" : " Diamètres, pentes et raccordements respectent le NF DTU 60.11 P2."), "Retenu", "ok");
    return n;
  }
  $("bNote").addEventListener("click", () => { if (!resultat || !Object.keys(resultat.sorties).length) { message("Rien à mettre dans la note : saisissez d'abord le réseau, relié à une sortie."); return; } noteEU().ouvrir(); });

  /* ---------------- charte des outils B27 : pastilles, synthèse, à propos, aides */
  function resumer(ss, al) {
    const nH = al.filter(a => a.niveau === "haute").length, nM = al.filter(a => a.niveau === "moyenne").length;
    const p = [];
    p.push(ss.length ? { etat: "ok", ico: "tuyau", texte: ss.map(s => fmt(s.total.qmax, 2)).join(" / ") + " l/s", titre: "Qmax à la sortie : " + ss.map(s => `${nomNoeud(s.id)} ${fmt(s.total.qmax, 2)} l/s`).join(", ") }
      : { etat: "attente", ico: "tuyau", texte: "Débit à la sortie", titre: "Pas encore d'appareil relié à une sortie", onglet: "reseau" });
    if (reseau.troncons.length) p.push(nH ? { etat: "ko", ico: "echec", texte: `${nH} alerte${nH > 1 ? "s" : ""}` } : nM ? { etat: "ambre", ico: "attention", texte: `${nM} point${nM > 1 ? "s" : ""} d'attention` } : { etat: "ok", ico: "succes", texte: "Aucune alerte" });
    CHARTE.resume(p);
  }
  function synthese() {
    const r = resultat, p = reseau.parametres, a = reseau.affaire || {}, ss = r ? Object.values(r.sorties) : [];
    const L = [];
    L.push(`Évacuation des eaux usées et des eaux vannes${a.projet ? " : " + a.projet : ""}${a.lieu ? " (" + a.lieu + ")" : ""}`);
    L.push(`NF DTU 60.11 P2 (août 2013), ${util().nom.toLowerCase()}, K = ${fmt(r.k, 2)} ; ${D.MATERIAUX[p.materiau].nom}, pente par défaut ${fmt(p.pente, 1)} %, collecteurs ${p.collecteur === "separatif" ? "séparatifs" : "unitaires"}.`);
    L.push("");
    if (!ss.length) { L.push("Pas encore d'appareil relié à une sortie."); return L.join("\n"); }
    L.push("Sorties, à transmettre au VRD :");
    ss.forEach(s => L.push(`- ${nomNoeud(s.id)} : Qmax ${fmt(s.total.qmax, 2)} l/s (Qww ${fmt(s.total.qww, 2)} l/s), ${APP_N(s.total.n)} ; départ ${departsTxt(s)}${s.filEau != null ? ` ; fil d'eau ${fmt(s.filEau, 2)} m` : ""}`));
    const cs = chutesTriees(r);
    if (cs.length) { L.push(""); L.push("Chutes (DN, ventilation primaire) :"); cs.forEach(c => L.push(`- ${c.id} (${c.niveaux.map(nomEtage).join(", ")}) : ${Object.entries(c.parts).map(([k, x]) => `${D.PARTS[k]} DN ${x.dn}, ${fmt(x.qmax, 2)} l/s${x.vent2 ? ", ventilation secondaire DN " + x.vent2.dn : ""}`).join(" ; ")}${c.regroupement ? " ; regroupement " + c.regroupement : ""}`)); }
    if (r.ventilations.length) r.ventilations.forEach(v => L.push(`- Regroupement ${v.nom} : sortie en DN ${v.dn}`));
    L.push(""); L.push("Tronçons :");
    for (const t of reseau.troncons) { const x = r.troncons[t.id]; if (x && Object.keys(x.parts).length) L.push(`- ${t.id} (${D.NATURES[x.nature].toLowerCase()}${x.pente != null ? ", " + fmt(x.pente, 1) + " %" : ""}) : ${Object.entries(x.parts).map(([k, P]) => `${D.PARTS[k]} DN ${P.dn}, ${fmt(P.qmax, 2)} l/s`).join(" ; ")}`); }
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) { L.push(""); L.push("Points d'attention :"); al.forEach(t => L.push("- " + t)); }
    return L.join("\n");
  }

  const APROPOS = {
    versions: [
      { v: "v3", date: "2026-12-14", titre: "Passage jour / nuit animé",
        texte: "Le passage du thème clair au thème sombre s'ouvre en cercle depuis le bouton et le soleil et la lune se remplacent, comme dans la Bible technique. Le choix est désormais commun à tous les outils." },
      { v: "v2", date: "2026-12-14", titre: "Boutons en icônes",
        texte: "En haut de la page, Ouvrir, Enregistrer, Synthèse et Note de calcul ne montrent plus que leur icône (le nom s'affiche au survol), le pilotage par une IA a sa propre icône, dont la couleur et la pastille disent l'état, et les boutons ne tournent plus au survol." },
      { v: "v1", date: "2026-11-29", titre: "Première version",
        texte: "Évacuation des eaux usées et des eaux vannes saisie sur un synoptique par niveaux, repris de la Calculette Eau froide : logements, blocs sanitaires et appareils seuls, raccordements, chutes, collecteurs séparatifs ou unitaires, ventilation primaire et secondaire en option. Débits et diamètres du NF DTU 60.11 P2, contrôles des pentes et des raccordements, fils d'eau, débits par sortie à transmettre au VRD, reprise des appareils d'un réseau Eau froide, note de calcul à la charte B27, synthèse à copier, enregistrement du réseau et pilotage par une IA." }
    ],
    outil: [["Domaine", "évacuation gravitaire des eaux usées et des eaux vannes dans les bâtiments, à colonnes de chute séparées (NF DTU 60.11 P2, § 1 et § 5.1)"],
      ["Contrôle du moteur", "node tests/test_dtu6011p2.js ; node tests/stress.js"]],
    methode: `<p><b>Débits (§ 5.3.2).</b> Unités de raccordement DU du tableau 1, débit probable Qww = K √ΣDU avec le coefficient K du tableau 4, charge Qmax = le plus grand de Qww et de la plus forte unité de raccordement.</p>
      <p><b>Raccordements (§ 5.3 et § 6.1).</b> Tableau 3 pour un appareil seul, tableau 6 pour les groupes qu'il cite, tableau 5 sinon ; limites d'une conduite sans ventilation : 10 m, 3 coudes, 1 m de dénivellation, pente de 1 %.</p>
      <p><b>Chutes (§ 5.4 et § 6.2).</b> Tableau 7 selon l'angle des embranchements ; DN 100 pour les eaux vannes et au-delà de 11 appareils ; diamètre constant sur la hauteur, ventilation primaire dans ce diamètre ; regroupement au DN immédiatement supérieur. Ventilation secondaire en option : NF EN 12056-2, tableau 12.</p>
      <p><b>Collecteurs (§ 5.5 et § 6.3).</b> Tableau 8 en séparatif (remplissage 50 %), tableau 9 en unitaire (70 %), selon la pente ; jamais plus petits que la chute ; pente de 1 % au moins.</p>`,
    sources: [
      ["Unités de raccordement", "NF DTU 60.11 P2 (août 2013), tableau 1"],
      ["Diamètres par matériau", "NF DTU 60.11 P2, tableau 2 ; au-delà, NF EN 12056-2 (novembre 2000), tableau 1"],
      ["Raccordements", "NF DTU 60.11 P2, tableaux 3, 5 et 6, § 6.1 et figure 1"],
      ["Simultanéité", "NF DTU 60.11 P2, § 5.3.2.1 et tableau 4"],
      ["Chutes et ventilation", "NF DTU 60.11 P2, tableau 7, § 5.4 et § 6.2 ; ventilation secondaire : NF EN 12056-2, tableau 12"],
      ["Collecteurs", "NF DTU 60.11 P2, tableaux 8 et 9, § 5.5 et § 6.3"],
      ["Exemple", "NF DTU 60.11 P2, annexe A (informative)"]
    ]
  };
  const AIDES_PAGE = {
    utilisation: { titre: "Type d'utilisation", texte: "<p>Il fixe le coefficient de simultanéité K du tableau 4 : utilisation irrégulière (maison individuelle, bureau) 0,5 ; régulière (immeuble collectif d'habitation, hôpital, école, restaurant, hôtel) 0,7 ; fréquente (toilettes ou douches publiques) 1,0 ; spéciale (laboratoire) 1,2.</p><p>Il choisit aussi le mot employé pour les groupes d'appareils : logement, bloc sanitaire, local ou chambre.</p>" },
    k: { titre: "K imposé", texte: "<p>Les documents particuliers du marché peuvent préciser un type d'utilisation (note du tableau 4). Une valeur ici remplace celle du type d'utilisation ; vide, c'est le tableau 4 qui s'applique.</p>" },
    pente: { titre: "Pente", texte: "<p>Pente des conduites de raccordement et des collecteurs, en % (cm/m). 1 % au moins (§ 6.1 et § 6.3). Les tableaux 8 et 9 vont de 1 à 5 cm/m ; une pente entre deux lignes est lue à la ligne inférieure.</p>" },
    collecteur: { titre: "Collecteurs séparatifs ou unitaires", texte: "<p><b>Unitaire</b> : EU et EV réunies dans un même collecteur, tableau 9 (remplissage 70 %). <b>Séparatif</b> : un collecteur EU et un collecteur EV, tableau 8 (remplissage 50 %).</p><p>Raccordements et chutes restent toujours séparés (§ 5.1) ; à l'aval d'un collecteur unitaire, tout reste unitaire.</p>" },
    embranchement: { titre: "Embranchements sur les chutes", texte: "<p>Angle des piquages sur la chute : à plus de 45° (culotte à 87°30, côté sûr) ou à 45° au plus. Le tableau 7 admet plus de débit à 45°.</p>" },
    nature: { titre: "Nature du tronçon", texte: "<p>Déduite du tracé : un tronçon qui change de niveau est une chute ; sur un niveau, un tronçon qui reçoit une chute est un collecteur, un tronçon qui mène à une chute est un raccordement. On peut l'imposer, par exemple pour une petite descente de rez-de-chaussée traitée en raccordement.</p>" },
    coudes: { titre: "Coudes", texte: "<p>Coudes à 90° de la conduite de raccordement, sans compter le coude de raccordement : 3 au plus sans ventilation (§ 6.1). Compté sur toute la conduite, du groupe jusqu'à la chute ou au collecteur.</p>" },
    denivele: { titre: "Dénivellation", texte: "<p>Hauteur franchie par la conduite de raccordement avec une inclinaison de 45° ou plus : 1,0 m au plus sans ventilation (§ 6.1, figure 1).</p>" },
    ventilation: { titre: "Ventilation", texte: "<p><b>Primaire</b> : la chute est prolongée dans son diamètre jusqu'à l'air libre, au-dessus des locaux habités (§ 6.2).</p><p><b>Primaire et secondaire</b> : une colonne de ventilation secondaire en plus, qui augmente le débit admis par la chute selon la NF EN 12056-2 (tableau 12) ; hors du NF DTU 60.11 P2, signalé dans la note.</p>" },
    regroupement: { titre: "Regroupement des ventilations", texte: "<p>Donner le même nom aux chutes dont les ventilations se rejoignent au-dessus du dernier branchement : la sortie commune prend le diamètre immédiatement supérieur à la plus grande des ventilations regroupées (§ 6.2).</p>" },
    nombre: { titre: "Nombre", texte: "<p>Groupes identiques raccordés en ce point, chacun par sa propre conduite : le raccordement est dimensionné pour un seul, la chute et les collecteurs pour tous.</p>" },
    fileau: { titre: "Fil d'eau", texte: "<p>Cote du fil d'eau (bas intérieur de la canalisation) en ce point, en m, dans le repère de votre choix (NGF, ou par rapport au rez-de-chaussée). Donnée sur un pied de chute ou au départ d'un collecteur, elle descend le long des collecteurs, de leur pente, jusqu'à la sortie : la cote obtenue est transmise au VRD.</p>" },
    dnimpose: { titre: "DN imposé", texte: "<p>Pour une canalisation existante ou un choix de conception. Un DN imposé plus petit que le DN requis, ou que celui de l'amont, est signalé en alerte.</p>" }
  };

  /* ---------------- démarrage */
  CHARTE.poserIcones();
  CHARTE.initTheme();
  CHARTE.initAide(AIDES_PAGE);
  CHARTE.initModales({ apropos: APROPOS, synthese });
  initAffaire();
  parametres();
  syn.normaliser();
  if (!syn.sel) { const s = sorties()[0]; if (s) syn.sel = { type: "noeud", id: s.id }; }
  recalculer(false);
  panneau();
  let cadre = false;
  CHARTE.initOnglets("calculette_eu_onglet", id => { if (id === "reseau" && !cadre) { cadre = true; requestAnimationFrame(() => syn.cadrer()); } });

  /* ---------------- pilotage par une IA : window.B27 et outils WebMCP (src/api_ia.js,
     docs/pilotage-ia.md). Un agent lit, charge ou calcule un réseau et produit la note. */
  function affaireIA(champs) {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    for (const [k] of NB.CHAMPS_AFFAIRE) if (champs[k] != null) reseau.affaire[k] = String(champs[k]);
    if (champs.projet != null) reseau.projet = reseau.affaire.projet;
    memoriser(); initAffaire();
  }
  IA.brancherPage({
    cle: CLE, versionTrace: Synoptique.VERSION_TRACE,
    reseau: () => reseau, resultat: () => resultat,
    installer: (r, disposer) => installer(r, disposer),
    pret: () => !!(resultat && Object.keys(resultat.sorties).length),
    affaire: affaireIA,
    note: () => noteEU()
  });
})();
