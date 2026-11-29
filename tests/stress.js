// Stress test du moteur : node tests/stress.js [nombre de réseaux]
// Des réseaux tirés au hasard (graine fixe, donc rejouables), puis chaque résultat est recalculé
// ici, indépendamment du moteur, et comparé : appareils et débits de chaque tronçon, nature
// déduite du tracé, réseau unitaire ou séparatif, diamètres des collecteurs lus dans les
// tableaux 8 et 9, règles de conception (pas de réduction vers l'aval, chute de diamètre
// constant, DN 100 des chutes EV), alertes de pente, débits des sorties et fils d'eau.
// Repris du stress test de la Calculette Eau froide le 2026-11-29.
const assert = require("assert");
const D = require("../src/dtu6011p2.js");
const N = Number(process.argv[2]) || 2000;

let graine = 20261129;
const alea = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
const entre = (a, b) => a + Math.floor(alea() * (b - a + 1));
const parmi = l => l[Math.floor(alea() * l.length)];
const proche = (a, b, m) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${m} : ${a} au lieu de ${b}`);

function reseauEU() {
  const nbEt = entre(1, 8);
  const etages = Array.from({ length: nbEt }, (_, i) => ({ nom: "R" + i, altitude: i * 3 }));
  const p = { utilisation: parmi(Object.keys(D.UTILISATIONS)), materiau: parmi(Object.keys(D.MATERIAUX)), pente: parmi([0.5, 1, 1, 1.5, 2, 2.5, 3, 4, 5, 6]),
    collecteur: parmi(["unitaire", "separatif"]), embranchement: parmi(["sup45", "inf45"]), etages };
  if (alea() < 0.1) p.k = parmi([0.5, 0.7, 1, 1.2, 0.8]);
  const r = { parametres: p, noeuds: [{ id: "S", type: "sortie", etage: 0 }], troncons: [] };
  if (alea() < 0.15) r.noeuds.push({ id: "S2", type: "sortie", etage: 0 });
  const nb = entre(1, 45);
  for (let i = 1; i <= nb; i++) {
    const parents = r.noeuds.filter(n => n.type !== "groupe"), a = parmi(parents);
    const etage = Math.min(nbEt - 1, (a.etage || 0) + (alea() < 0.35 ? 1 : 0));
    const groupe = alea() < 0.5;
    const app = {};
    if (groupe) { for (const x of D.APPAREILS) if (alea() < 0.2) app[x.id] = entre(1, 3); }
    const n = { id: "N" + i, type: groupe ? "groupe" : "noeud", etage, ...(groupe ? { nombre: alea() < 0.3 ? entre(2, 8) : 1, appareils: app } : {}) };
    if (!groupe && alea() < 0.15) n.filEau = Math.round((alea() * 4 - 4) * 100) / 100;
    r.noeuds.push(n);
    const t = { id: "T" + i, de: a.id, vers: n.id, longueur: Math.round(alea() * 200) / 10 };
    if (alea() < 0.3) t.pente = parmi([0.5, 1, 1.2, 1.5, 2, 2.7, 3, 4, 5, 7]);
    if (alea() < 0.1) t.materiau = parmi(Object.keys(D.MATERIAUX));
    if (alea() < 0.05) t.nature = parmi(Object.keys(D.NATURES));
    if (alea() < 0.15) t.reseau = parmi(["unitaire", "separatif"]);
    if (alea() < 0.2) t.embranchement = parmi(["sup45", "inf45"]);
    if (alea() < 0.15) t.ventilation = "secondaire";
    if (alea() < 0.1) { t.coudes = entre(0, 5); t.denivele = Math.round(alea() * 15) / 10; }
    if (alea() < 0.04) t.dnImpose = parmi(D.MATERIAUX[t.materiau || p.materiau].tubes).dn;
    r.troncons.push(t);
  }
  return r;
}

function verifier(R) {
  const p = R.parametres, res = D.calculer(R);
  const parId = Object.fromEntries(R.noeuds.map(n => [n.id, n]));
  const fils = id => R.troncons.filter(t => t.de === id);
  const versT = Object.fromEntries(R.troncons.map(t => [t.vers, t]));
  const K = Number(p.k) > 0 ? Number(p.k) : D.UTILISATIONS[p.utilisation].k;
  proche(res.k, K, "K");
  // groupes en amont d'un nœud, recomptés
  const groupes = id => [parId[id]].filter(n => n.type === "groupe").concat(...fils(id).map(t => groupes(t.vers)));
  const bilan = (gs, unite) => {
    const out = { eu: { sdu: 0, duMax: 0, n: 0 }, ev: { sdu: 0, duMax: 0, n: 0 } };
    for (const g of gs) for (const [k, v] of Object.entries(g.appareils || {})) {
      const a = D.APP[k], nb = v * (unite ? 1 : (g.nombre || 1)), P = out[a.reseau];
      P.n += nb; if (a.du == null) continue; P.sdu += a.du * nb; P.duMax = Math.max(P.duMax, a.du);
    }
    return out;
  };
  // nature déduite : changement de niveau = chute ; sur un niveau, collecteur sous une chute,
  // raccordement au-dessus d'une chute ; sinon raccordement pour un seul groupe
  const niv = id => parId[id].etage || 0;
  const estChute = t => t.nature ? t.nature === "chute" : niv(t.de) !== niv(t.vers);
  const chuteAmont = id => fils(id).some(t => estChute(t) || chuteAmont(t.vers));
  const chuteAval = id => { const t = versT[id]; return t ? estChute(t) || chuteAval(t.de) : false; };
  const nature = t => t.nature ? t.nature : estChute(t) ? "chute" : chuteAmont(t.vers) ? "collecteur" : chuteAval(t.de) ? "raccordement" : groupes(t.vers).length <= 1 ? "raccordement" : "collecteur";
  const unitaire = t => (nature(t) === "collecteur" && (t.reseau || p.collecteur) === "unitaire") || fils(t.vers).some(unitaire);
  const penteDe = t => t.pente != null ? t.pente : p.pente;
  const ligne = pente => { let i = 0; D.PENTES.forEach((x, k) => { if (x <= pente + 1e-9) i = k; }); return i; };

  for (const t of R.troncons) {
    const x = res.troncons[t.id];
    if (!x) continue;
    const nat = nature(t), un = unitaire(t);
    assert.strictEqual(x.nature, nat, `${t.id} nature`);
    assert.strictEqual(x.unitaire, un, `${t.id} unitaire`);
    const gs = groupes(t.vers), parUnite = nat === "raccordement" && gs.some(g => (g.nombre || 1) > 1);
    const b = bilan(gs, parUnite);
    const attendu = un ? { un: { sdu: b.eu.sdu + b.ev.sdu, duMax: Math.max(b.eu.duMax, b.ev.duMax), n: b.eu.n + b.ev.n } } : b;
    for (const [cle, A] of Object.entries(attendu)) {
      const P = x.parts[cle];
      if (!A.n) { assert.ok(!P, `${t.id} ${cle} sans appareil`); continue; }
      assert.ok(P, `${t.id} ${cle} manquante`);
      assert.strictEqual(P.n, A.n, `${t.id} ${cle} appareils`);
      proche(P.sdu, A.sdu, `${t.id} ${cle} ΣDU`);
      proche(P.qww, K * Math.sqrt(A.sdu), `${t.id} ${cle} Qww`);
      proche(P.qmax, Math.max(K * Math.sqrt(A.sdu), A.duMax), `${t.id} ${cle} Qmax`);
      for (const k of ["sdu", "qww", "qmax"]) assert.ok(isFinite(P[k]), `${t.id} ${cle} ${k} fini`);
      if (!P.dn) continue;
      assert.ok(isFinite(P.di) && P.di > 0, `${t.id} ${cle} di`);
      const mat = D.MATERIAUX[x.materiau];
      assert.ok(mat.tubes.some(c => c.dn === P.dn), `${t.id} ${cle} DN ${P.dn} hors de la liste du matériau`);
      // collecteur : plus petit DN des tableaux 8 ou 9 qui admet Qmax, à la ligne de pente inférieure
      if (nat === "collecteur" && !P.porte && !P.impose && !P.hors) {
        const T = un ? D.TABLEAU9 : D.TABLEAU8, q = T.q[ligne(penteDe(t))], j = D.DN_COLL.indexOf(P.dn);
        assert.ok(q[j] + 1e-9 >= P.qmax, `${t.id} ${cle} DN ${P.dn} n'admet pas ${P.qmax}`);
        if (j > 0) assert.ok(q[j - 1] + 1e-9 < P.qmax, `${t.id} ${cle} un DN plus petit suffisait`);
      }
      if (nat === "collecteur" && !P.impose) assert.ok(P.dn >= 100, `${t.id} collecteur au moins DN 100 (tableaux 8 et 9)`);
      // chute : DN 100 en eaux vannes et au-delà de 11 appareils (§ 5.4)
      if (nat === "chute" && !P.impose && (cle === "ev" || P.n > 11) && mat.tubes.some(c => c.dn === 100)) assert.ok(P.dn >= 100, `${t.id} ${cle} chute DN 100 (§ 5.4)`);
      // raccordement : le tube retenu tient le diamètre intérieur requis
      if (nat === "raccordement" && !P.impose && !P.hors && P.diReq) assert.ok(P.di + 1e-9 >= P.diReq, `${t.id} ${cle} di ${P.di} < ${P.diReq}`);
      // pas de réduction vers l'aval (NF EN 12056-2, § 5.5), sauf DN imposé (signalé)
      for (const f of fils(t.vers)) {
        const xf = res.troncons[f.id];
        if (!xf) continue;
        for (const [cf, Pf] of Object.entries(xf.parts)) {
          if (!Pf.dn || !(cle === "un" || cf === cle)) continue;
          if (P.impose) { if (P.dn < Pf.dn) assert.ok(res.alertes.some(a => a.cible === t.id && /imposé/.test(a.texte)), `${t.id} DN imposé plus petit, alerte`); continue; }
          if (mat.tubes.some(c => c.dn === Pf.dn)) assert.ok(P.dn >= Pf.dn, `${t.id} ${cle} DN ${P.dn} < ${f.id} DN ${Pf.dn}`);
        }
      }
    }
    // pente sous 1 % d'un raccordement ou d'un collecteur : alerte haute
    if (nat !== "chute" && Object.keys(x.parts).length) {
      proche(x.pente, penteDe(t), `${t.id} pente`);
      const al = res.alertes.some(a => a.cible === t.id && a.niveau === "haute" && /sous le minimum de 1 %/.test(a.texte));
      assert.strictEqual(al, penteDe(t) < 1 - 1e-9, `${t.id} alerte de pente`);
    }
  }
  // chutes : diamètre constant sur la hauteur, ventilation primaire dans ce diamètre
  for (const c of Object.values(res.chutes)) for (const cle of ["eu", "ev"]) {
    const ps = c.troncons.map(id => res.troncons[id].parts[cle]).filter(P => P && P.dn && !P.impose);
    if (!ps.length || !c.parts[cle]) continue;
    for (const P of ps) assert.strictEqual(P.dn, c.parts[cle].dn, `chute ${c.id} ${cle} diamètre constant`);
    assert.strictEqual(c.parts[cle].vent.dn, c.parts[cle].dn, `chute ${c.id} ${cle} ventilation primaire`);
    for (const id of c.troncons) assert.strictEqual(res.troncons[id].nature, "chute");
  }
  // sorties : tous les appareils reliés, toutes parts réunies
  for (const s of R.noeuds.filter(n => n.type === "sortie")) {
    const b = bilan(groupes(s.id), false), x = res.sorties[s.id];
    if (!b.eu.n && !b.ev.n) { assert.ok(!x, `${s.id} sans appareil`); continue; }
    assert.strictEqual(x.total.n, b.eu.n + b.ev.n, `${s.id} appareils`);
    proche(x.total.sdu, b.eu.sdu + b.ev.sdu, `${s.id} ΣDU`);
    proche(x.total.qmax, Math.max(K * Math.sqrt(b.eu.sdu + b.ev.sdu), b.eu.duMax, b.ev.duMax), `${s.id} Qmax`);
  }
  // fils d'eau : une cote donnée descend le long des collecteurs (longueur × pente), la plus basse
  // l'emporte à une jonction
  const fe = id => {
    const n = parId[id];
    if (n.filEau != null) return n.filEau;
    let v = null;
    for (const t of fils(id)) {
      const x = res.troncons[t.id], f = x && x.nature === "collecteur" ? fe(t.vers) : null;
      if (f == null) continue;
      const c = f - x.longueur * x.pente / 100;
      if (v == null || c < v) v = c;
    }
    return v;
  };
  for (const n of R.noeuds) {
    if (!res.troncons[(versT[n.id] || {}).id] && n.type !== "sortie") continue;
    const v = fe(n.id), x = res.noeuds[n.id];
    if (v == null) { assert.ok(!x || x.filEau == null, `${n.id} fil d'eau inventé`); continue; }
    proche(x.filEau, v, `${n.id} fil d'eau`);
  }
  return res;
}

let cas = 0, troncons = 0;
for (let i = 0; i < N; i++) {
  const R = reseauEU();
  try { verifier(R); } catch (e) { console.log("Réseau n°" + i, JSON.stringify(R)); throw e; }
  cas++; troncons += R.troncons.length;
}

/* ---------- Cas calculés à la main ---------- */
// 10 logements identiques (évier, lavabo, douche, WC) sur une chute PVC, K = 0,7 :
// EU : 10 × (0,5 + 0,3 + 0,4) = 12 l/s de ΣDU, Qww = 0,7 × √12 = 2,425 l/s ; 30 appareils, plus
// de 11 : DN 100 (§ 5.4). EV : 10 × 2,0 = 20, Qww = 0,7 × √20 = 3,130 l/s ; DN 100 (§ 5.4).
// Collecteur unitaire à 1 cm/m : 32 l/s de ΣDU, Qww = 3,960 l/s, sous les 4,2 l/s du DN 100 au
// tableau 9 (Qmax = Qww, plus grand que 2,0).
{
  const R = { parametres: { utilisation: "collectif", materiau: "pvc", pente: 1, collecteur: "unitaire", embranchement: "sup45", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
    noeuds: [{ id: "S", type: "sortie", etage: 0 }, { id: "P", type: "noeud", etage: 0 }, { id: "H", type: "noeud", etage: 1 },
      { id: "G", type: "groupe", etage: 1, nombre: 10, appareils: { evier: 1, lavabo: 1, douche: 1, wc: 1 } }],
    troncons: [{ id: "C", de: "S", vers: "P", longueur: 10 }, { id: "V", de: "P", vers: "H", longueur: 3 }, { id: "R", de: "H", vers: "G", longueur: 2 }] };
  const x = D.calculer(R), v = x.troncons.V.parts, c = x.troncons.C.parts.un;
  assert.ok(Math.abs(v.eu.qww - 2.4249) < 1e-4 && v.eu.dn === 100, `chute EU ${v.eu.qww} DN ${v.eu.dn}`);
  assert.ok(Math.abs(v.ev.qww - 3.1305) < 1e-4 && v.ev.dn === 100, `chute EV ${v.ev.qww} DN ${v.ev.dn}`);
  assert.ok(Math.abs(c.qww - 3.9598) < 1e-4, `collecteur ${c.qww}`);
  assert.ok(D.TABLEAU9.q[0][0] >= c.qmax && c.dn === 100, `collecteur DN ${c.dn}, ${D.TABLEAU9.q[0][0]} l/s admis`);
  // raccordement d'un seul logement : EU 1,2 de ΣDU, Qww = 0,767 l/s, tableau 5 ligne 1,00 l/s (43 mm) : PVC 50 (di 44)
  const r = x.troncons.R.parts;
  assert.ok(Math.abs(r.eu.qww - 0.7668) < 1e-4 && r.eu.dn === 50, `raccordement EU ${r.eu.qww} DN ${r.eu.dn}`);
  cas++;
}
console.log(`${cas} réseaux vérifiés (${troncons} tronçons tirés au hasard et 1 cas calculé à la main) : aucun écart.`);
