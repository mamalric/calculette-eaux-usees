// Tests du moteur du NF DTU 60.11 P2 : node tests/test_dtu6011p2.js
// L'exemple de l'annexe A du DTU (immeuble de 12 appartements) doit redonner ses valeurs ; les
// autres cas contrôlent chaque tableau et chaque alerte.
const assert = require("assert");
const D = require("../src/dtu6011p2.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} : ${a} attendu ${b}`);

/* Annexe A : 3 étages, 1 sous-sol, 12 appartements, 6 par chute (2 par étage) ; appartement :
   2 WC 7,5 l, 3 lavabos, 1 baignoire, 1 douche, 1 évier, 1 lave-vaisselle ; buanderie au
   sous-sol : 2 lave-linge 6 kg, 2 bacs à laver. Collecteurs unitaires A, B, C à 1,5 cm/m. */
const APPART = { lavabo: 3, baignoire: 1, douche: 1, evier: 1, lavevaisselle: 1, wc: 2 };
function annexeA(o = {}) {
  const r = {
    projet: "Annexe A du NF DTU 60.11 P2",
    parametres: { utilisation: "collectif", materiau: "pvc", pente: o.pente || 1.5, collecteur: "unitaire", embranchement: o.embranchement || "sup45",
      etages: [{ nom: "Sous-sol", altitude: -3 }, { nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }] },
    noeuds: [
      { id: "S", nom: "Sortie", type: "sortie", etage: 0 },
      { id: "J2", nom: "", type: "noeud", etage: 0 }, { id: "J1", nom: "", type: "noeud", etage: 0 },
      { id: "P1", nom: "Pied de chute 1", type: "noeud", etage: 0, filEau: o.filEau },
      { id: "P2", nom: "Pied de chute 2", type: "noeud", etage: 0 },
      { id: "BU", nom: "Buanderie", type: "groupe", etage: 0, appareils: { lavelinge: 2, bac: 2 } }
    ],
    troncons: [
      { id: "C", de: "S", vers: "J2", longueur: 8 }, { id: "B", de: "J2", vers: "J1", longueur: 5 }, { id: "A", de: "J1", vers: "P1", longueur: 10 },
      { id: "TB", de: "J1", vers: "BU", longueur: 2 }, { id: "TP2", de: "J2", vers: "P2", longueur: 3 }
    ]
  };
  for (const [c, P] of [[1, "P1"], [2, "P2"]]) {
    let bas = P;
    for (let et = 1; et <= 3; et++) {
      const nid = `C${c}N${et}`, g = `C${c}G${et}`;
      r.noeuds.push({ id: nid, nom: "", type: "noeud", etage: et }, { id: g, nom: "Appartement", type: "groupe", etage: et, nombre: 2, appareils: { ...APPART } });
      r.troncons.push({ id: `C${c}T${et}`, de: bas, vers: nid, longueur: 3 }, { id: `C${c}R${et}`, de: nid, vers: g, longueur: 3 });
      bas = nid;
    }
  }
  return r;
}

test("annexe A : unités de raccordement d'un appartement (tableaux A.1 et A.2)", () => {
  const b = D.bilanGroupes([{ appareils: APPART }]);
  proche(b.eu.sdu, 2.8, 1e-9, "ΣDU EU"); assert.strictEqual(b.eu.n, 7);
  proche(b.ev.sdu, 4.0, 1e-9, "ΣDU EV"); assert.strictEqual(b.ev.n, 2);
});
test("annexe A : chutes EU et EV, Qww et diamètres (tableau 7)", () => {
  const res = D.calculer(annexeA());
  const bas = res.troncons.C1T1;
  assert.strictEqual(bas.nature, "chute");
  proche(bas.parts.eu.qww, 2.87, 0.005, "Qww chute EU");
  proche(bas.parts.ev.qww, 3.43, 0.005, "Qww chute EV");
  assert.strictEqual(bas.parts.eu.diReq, 93, "EU, embranchement > 45° : di 93");
  assert.strictEqual(bas.parts.eu.dn, 100);
  assert.strictEqual(bas.parts.ev.dn, 100, "EV : DN 100");
  // embranchement ≤ 45° : di 83 pour EU et EV (DN 90), mais DN 100 au moins pour les EV (§ 5.4)
  const r2 = D.calculer(annexeA({ embranchement: "inf45" })).troncons.C1T1;
  assert.strictEqual(r2.parts.eu.diReq, 83);
  assert.strictEqual(r2.parts.ev.diReq, 83);
  assert.strictEqual(r2.parts.ev.dn, 100, "EV : DN 100 selon le 5.4");
  // l'annexe donne DN 90 pour l'EU à 45°, mais la chute reçoit 42 appareils : plus de 11, DN 100 (§ 5.4)
  assert.strictEqual(r2.parts.eu.dn, 100);
  assert.ok(/plus de 11 appareils/.test(r2.parts.eu.regle));
  // sans la règle des 11 appareils, le tableau 7 donne bien DN 90 en PVC
  const c = D.diametreChute({ qmax: 2.87, n: 6 }, { mat: "pvc", embranchement: "inf45" });
  assert.strictEqual(c.tube.dn, 90);
});
test("annexe A : collecteurs unitaires A, B, C à 1,5 cm/m (tableau 9)", () => {
  const res = D.calculer(annexeA());
  const A = res.troncons.A, B = res.troncons.B, C = res.troncons.C;
  for (const x of [A, B, C]) { assert.strictEqual(x.nature, "collecteur"); assert.strictEqual(x.unitaire, true); }
  proche(A.parts.un.qww, 4.47, 0.005, "Qww A"); assert.strictEqual(A.parts.un.dn, 100);
  proche(B.parts.un.qww, 4.61, 0.005, "Qww B"); assert.strictEqual(B.parts.un.dn, 100);
  proche(C.parts.un.qww, 6.42, 0.005, "Qww C"); assert.strictEqual(C.parts.un.dn, 125);
  // à 3 cm/m, A, B et C en DN 100
  const r3 = D.calculer(annexeA({ pente: 3 }));
  assert.strictEqual(r3.troncons.C.parts.un.dn, 100);
  assert.strictEqual(r3.alertes.filter(a => a.niveau === "haute").length, 0, JSON.stringify(r3.alertes));
});
test("natures déduites du tracé", () => {
  const res = D.calculer(annexeA());
  assert.strictEqual(res.troncons.C1R2.nature, "raccordement");
  assert.strictEqual(res.troncons.C1T2.nature, "chute");
  assert.strictEqual(res.troncons.TB.nature, "raccordement", "buanderie au sous-sol, sans chute : raccordement");
  assert.strictEqual(res.troncons.TP2.nature, "collecteur");
  assert.strictEqual(Object.keys(res.chutes).length, 2, "deux chutes");
});
test("chute : diamètre constant sur la hauteur, ventilation primaire dans son diamètre (§ 6.2)", () => {
  const res = D.calculer(annexeA());
  const haut = res.troncons.C1T3;
  assert.strictEqual(haut.parts.eu.dn, 100, "haut de chute au diamètre du pied");
  const c = res.chutes.C1T1;
  assert.deepStrictEqual(c.troncons.sort(), ["C1T1", "C1T2", "C1T3"]);
  assert.strictEqual(c.parts.eu.vent.dn, 100);
  assert.strictEqual(c.parts.ev.vent.dn, 100);
});
test("regroupement de ventilations : diamètre immédiatement supérieur (§ 6.2)", () => {
  const r = annexeA();
  r.troncons.find(t => t.id === "C1T3").regroupement = "V1";
  r.troncons.find(t => t.id === "C2T3").regroupement = "V1";
  const res = D.calculer(r);
  assert.strictEqual(res.ventilations.length, 1);
  assert.strictEqual(res.ventilations[0].dnMax, 100);
  assert.strictEqual(res.ventilations[0].dn, 110, "PVC : 110 suit 100 au tableau 2");
  assert.strictEqual(res.ventilations[0].membres.length, 4);
});
test("raccordements individuels (tableau 3) et DN par matériau (tableau 2)", () => {
  const P = id => ({ n: 1, compte: { [id]: 1 }, qmax: D.APP[id].du || 0, wc: !!D.APP[id].wc });
  const dn = (id, mat, L) => { const x = D.diametreRaccordement(P(id), { mat, pente: 1, longueurRacc: L || 0 }); return D.tubePour(mat, x.diReq, x.dnMin).dn; };
  assert.strictEqual(dn("lavabo", "pvc"), 32);
  assert.strictEqual(dn("evier", "pvc"), 40); assert.strictEqual(dn("evier", "fonte"), 50);
  assert.strictEqual(dn("wc", "pvc"), 80); assert.strictEqual(dn("wc", "fonte"), 75);
  assert.strictEqual(dn("wc9", "pvc"), 90); assert.strictEqual(dn("wc9", "fonte"), 100);
  assert.strictEqual(dn("lavelinge12", "pvc"), 50);
  assert.strictEqual(dn("baignoire", "pvc", 0.8), 40, "baignoire, raccordement de 1 m au plus : 33 mm");
  assert.strictEqual(dn("baignoire", "pvc", 2), 50, "baignoire, plus de 1 m : 38 mm");
  assert.strictEqual(dn("grille70", "pvc"), 75, "grille de sol DN 70 : DN du siphon");
});
test("groupes d'appareils : tableau 6, puis tableau 5", () => {
  const part = (app, k = 0.7) => D.debits(D.bilanGroupes([{ appareils: app }]).eu, k);
  const x1 = D.diametreRaccordement(part({ lavabo: 1, bidet: 1 }), { mat: "pvc", pente: 1 });
  assert.strictEqual(x1.diReq, 25); assert.ok(/tableau 6/.test(x1.regle));
  const x2 = D.diametreRaccordement(part({ lavabo: 1, douchebouchon: 1 }), { mat: "pvc", pente: 1 });
  assert.strictEqual(x2.diReq, 43, "lavabo + douche : 43 mm");
  const x3 = D.diametreRaccordement(part({ evier: 1, lavabo: 1, douche: 1, lavelinge: 1, lavevaisselle: 1 }), { mat: "pvc", pente: 1 });
  assert.ok(/tableau 5/.test(x3.regle)); assert.strictEqual(x3.diReq, 56, "Qmax 1,04 l/s : ligne 1,50 l/s, 56 mm");
});
test("tableau 5 : la ligne 2,00 l/s (48 mm) ne fait jamais descendre sous 56 mm (décision 7)", () => {
  const P = D.debits(D.bilanGroupes([{ appareils: { evier: 10 } }]).eu, 0.7);
  proche(P.qmax, 1.565, 0.001);
  const x = D.diametreRaccordement(P, { mat: "pvc", pente: 1 });
  assert.strictEqual(x.diReq, 56); assert.ok(x.coquille);
  const r = { parametres: { utilisation: "collectif", materiau: "pvc", pente: 1, etages: [{ nom: "RDC", altitude: 0 }] },
    noeuds: [{ id: "S", type: "sortie", etage: 0 }, { id: "G", nom: "Cuisine", type: "groupe", etage: 0, appareils: { evier: 10 } }],
    troncons: [{ id: "T1", de: "S", vers: "G", longueur: 4 }] };
  const res = D.calculer(r);
  assert.ok(res.alertes.some(a => /48 mm/.test(a.texte) && a.niveau === "moyenne"));
  // avec un WC, la ligne 2,00 l/s ne s'applique pas : 73 mm
  const W = D.debits(D.bilanGroupes([{ appareils: { wc: 2 } }]).ev, 0.7);
  assert.strictEqual(D.diametreRaccordement(W, { mat: "pvc", pente: 1 }).diReq, 73);
});
test("raccordement au-delà de 2,50 l/s : tableau 8, alerte", () => {
  const P = D.debits(D.bilanGroupes([{ appareils: { wc: 6 } }]).ev, 1.0);
  const x = D.diametreRaccordement(P, { mat: "pvc", pente: 1 });
  assert.ok(x.horsT5); assert.strictEqual(x.dnMin, 125, "3,46 l/s à 1 cm/m, tableau 8 : DN 125");
});
test("collecteurs : séparatif (tableau 8), pente lue à la ligne inférieure", () => {
  const c = D.diametreCollecteur(3.4, 2.2, false);
  assert.strictEqual(c.pLigne, 2); assert.strictEqual(D.DN_COLL[c.j], 100);
  const c2 = D.diametreCollecteur(3.6, 2.2, false);
  assert.strictEqual(D.DN_COLL[c2.j], 125);
  const c3 = D.diametreCollecteur(200, 5, true);
  assert.ok(c3.hors, "au-delà du DN 300");
});
test("alertes : pente sous 1 %, raccordement trop long, coudes, dénivellation (§ 6.1, § 6.3)", () => {
  const r = annexeA({ pente: 0.8 });
  const t = r.troncons.find(x => x.id === "C1R2"); t.longueur = 12; t.coudes = 4; t.denivele = 1.2;
  const res = D.calculer(r);
  const txt = res.alertes.map(a => a.texte).join("\n");
  assert.ok(/sous le minimum de 1 % des collecteurs \(§ 6.3\)/.test(txt));
  assert.ok(/sous le minimum de 1 % des conduites de raccordement \(§ 6.1\)/.test(txt));
  assert.ok(/au-delà des 10 m/.test(txt)); assert.ok(/4 coudes/.test(txt)); assert.ok(/1,20 m/.test(txt));
});
test("unitaire : seulement un collecteur ; pas de séparatif à l'aval d'un unitaire", () => {
  const r = annexeA();
  r.parametres.collecteur = "separatif";
  r.troncons.find(t => t.id === "A").reseau = "unitaire";
  r.troncons.find(t => t.id === "C1T1").reseau = "unitaire";
  const res = D.calculer(r);
  assert.strictEqual(res.troncons.B.unitaire, true, "forcé en unitaire à l'aval de A");
  assert.ok(res.alertes.some(a => a.cible === "B" && /séparatif en aval/.test(a.texte)));
  assert.ok(res.alertes.some(a => a.cible === "C1T1" && /ne peut pas être unitaire/.test(a.texte)));
  assert.strictEqual(res.troncons.C1T1.unitaire, false);
});
test("séparatif jusqu'à la sortie : collecteurs EU et EV au tableau 8, au moins le DN des chutes", () => {
  const r = annexeA(); r.parametres.collecteur = "separatif";
  const res = D.calculer(r);
  const A = res.troncons.A;
  assert.ok(A.parts.eu && A.parts.ev && !A.parts.un);
  assert.strictEqual(A.parts.eu.dn, 100, "EU : 2,87 l/s, DN 100 admet 3,1 l/s à 1,5 cm/m");
  assert.strictEqual(A.parts.ev.dn, 125, "EV : 3,43 l/s, au-delà des 3,1 l/s du DN 100 à 1,5 cm/m");
  assert.ok(/tableau 8/.test(A.parts.ev.regle));
  // la buanderie arrive sur la part EU de B
  assert.strictEqual(res.troncons.B.parts.eu.n, 42 + 4);
});
test("diamètre imposé trop petit : alerte haute ; jamais plus petit que l'amont", () => {
  const r = annexeA(); r.troncons.find(t => t.id === "C").dnImpose = 100;
  const res = D.calculer(r);
  assert.ok(res.alertes.some(a => a.cible === "C" && /DN 100 imposé/.test(a.texte) && a.niveau === "haute"));
});
test("ventilation secondaire (NF EN 12056-2, tableau 12)", () => {
  const P = { qmax: 5.0, n: 20 };
  const p1 = D.diametreChute(P, { mat: "pvc", embranchement: "sup45" });
  assert.strictEqual(p1.tube.dn, 125, "ventilation primaire : ligne 117 mm, DN 125 (NF EN 12056-2)");
  assert.ok(p1.viaEN);
  const p2 = D.diametreChute(P, { mat: "pvc", embranchement: "sup45", secondaire: true });
  assert.strictEqual(p2.tube.dn, 100); assert.strictEqual(p2.vent2, 50);
});
test("fil d'eau : descend le long des collecteurs jusqu'à la sortie", () => {
  const res = D.calculer(annexeA({ filEau: -3.5 }));
  proche(res.noeuds.J1.filEau, -3.65, 1e-9); proche(res.noeuds.S.filEau, -3.5 - (10 + 5 + 8) * 0.015, 1e-9);
  const pr = res.profils.S;
  assert.strictEqual(pr.depart, "P1"); assert.strictEqual(pr.etapes.length, 3);
  proche(res.sorties.S.filEau, -3.845, 1e-9);
});
test("sortie : débit transmis au VRD (EU+EV réunies)", () => {
  const res = D.calculer(annexeA());
  const s = res.sorties.S;
  proche(s.total.qww, 6.42, 0.005); assert.strictEqual(s.total.n, 12 * 9 + 4);
  proche(s.eu.qww, 0.7 * Math.sqrt(12 * 2.8 + 2.6), 1e-9);
});
test("groupes identiques : un raccordement par unité, tous comptés dans la chute", () => {
  // 4 logements identiques (évier, lavabo, douche, WC) raccordés au même point d'une chute
  const r = { parametres: { utilisation: "collectif", materiau: "pvc", pente: 1, collecteur: "unitaire", embranchement: "sup45", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }] },
    noeuds: [{ id: "S", type: "sortie", etage: 0 }, { id: "P", type: "noeud", etage: 0 }, { id: "H", type: "noeud", etage: 1 },
      { id: "G", type: "groupe", etage: 1, nombre: 4, appareils: { evier: 1, lavabo: 1, douche: 1, wc: 1 } }],
    troncons: [{ id: "C", de: "S", vers: "P", longueur: 10 }, { id: "V", de: "P", vers: "H", longueur: 3 }, { id: "R", de: "H", vers: "G", longueur: 2 }] };
  const res = D.calculer(r), racc = res.troncons.R.parts, chute = res.troncons.V.parts;
  // raccordement d'une seule unité : EU 0,5 + 0,3 + 0,4 = 1,2, Qww = 0,7 √1,2 = 0,767 l/s ; EV un WC, Qmax 2,0 l/s
  assert.strictEqual(racc.eu.n, 3); proche(racc.eu.qww, 0.7 * Math.sqrt(1.2), 1e-9);
  assert.strictEqual(racc.ev.n, 1); proche(racc.ev.qmax, 2.0, 1e-9);
  // la chute reçoit les 4 unités
  assert.strictEqual(chute.eu.n, 12); proche(chute.eu.qww, 0.7 * Math.sqrt(4.8), 1e-9);
  assert.strictEqual(chute.ev.n, 4); proche(chute.ev.qww, 0.7 * Math.sqrt(8), 1e-9);
  assert.ok(res.hypotheses.some(h => /Groupes identiques/.test(h)), "hypothèse écrite dans la note");
  assert.ok(!res.alertes.length, res.alertes.map(a => a.texte).join(" "));
});
test("réseau sans sortie, groupe isolé : erreurs lisibles", () => {
  const res = D.calculer({ parametres: { etages: [{ nom: "RDC", altitude: 0 }] }, noeuds: [{ id: "G", type: "groupe", appareils: { wc: 1 } }], troncons: [] });
  assert.ok(res.erreurs.some(e => /sortie/.test(e)));
});

console.log(`${n} tests passés`);
