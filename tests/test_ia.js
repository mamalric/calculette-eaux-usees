// Tests du pilotage par une IA : node tests/test_ia.js
// Module des outils (src/api_ia.js), description publiée (b27-outil.json) et serveur MCP
// (src/mcp_serveur.js) piloté comme le ferait un client : ancienne poignée de main initialize,
// puis MCP 2026-07-28 sans état. Repris de la Calculette Eau froide le 2026-11-29.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const IA = require("../src/api_ia.js");
const D = require("../src/dtu6011p2.js");
let n = 0;
async function test(nom, f) { await f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);
const NOMS = ["eaux_usees_catalogue", "eaux_usees_exemple", "eaux_usees_calculer", "eaux_usees_reprendre_eau_froide"];

// Petit réseau de la Calculette Eau froide (format CVC) : deux niveaux d'appartements, un WC à
// robinet de chasse (à choisir) et un poste d'eau (non repris).
function reseauEauFroide() {
  return {
    format: "calculette-eau-froide-cvc 1", projet: "Essai", parametres: { usage: "habitation", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1", altitude: 3 }, { nom: "R+2", altitude: 6 }] },
    noeuds: [{ id: "C", nom: "Compteur", type: "source", etage: 0 }, { id: "N1", type: "noeud", etage: 0 }, { id: "N2", type: "noeud", etage: 1 }, { id: "N3", type: "noeud", etage: 2 },
      { id: "L1", nom: "T3", type: "groupe", etage: 1, nombre: 2, appareils: { evier: 1, lavabo: 1, douche: 1, wc: 1, lavelinge: 1, lavevaisselle: 1 } },
      { id: "L2", nom: "T4", type: "groupe", etage: 2, nombre: 1, appareils: { evier: 1, lavabo: 2, baignoire: 1, wc: 1, wcrobinet: 1, lavelinge: 1 } },
      { id: "P", nom: "Local ménage", type: "groupe", etage: 0, appareils: { poste12: 1, bac: 1 } }],
    troncons: [{ id: "T1", de: "C", vers: "N1", longueur: 10 }, { id: "T2", de: "N1", vers: "N2", longueur: 3 }, { id: "T3", de: "N2", vers: "N3", longueur: 3 },
      { id: "T4", de: "N2", vers: "L1", longueur: 5 }, { id: "T5", de: "N3", vers: "L2", longueur: 5 }, { id: "T6", de: "N1", vers: "P", longueur: 4 }]
  };
}

// Client MCP minimal : un message JSON par ligne, réponse retrouvée par son id.
function client() {
  const p = spawn(process.execPath, [path.join(__dirname, "..", "src", "mcp_serveur.js")], { stdio: ["pipe", "pipe", "pipe"] });
  let tampon = "", id = 0;
  const attente = {}, recus = [];
  p.stdout.setEncoding("utf8");
  p.stdout.on("data", d => {
    tampon += d; let i;
    while ((i = tampon.indexOf("\n")) >= 0) {
      const m = JSON.parse(tampon.slice(0, i)); tampon = tampon.slice(i + 1); recus.push(m);
      if (attente[m.id]) { attente[m.id](m); delete attente[m.id]; }
    }
  });
  return {
    demander: (method, params) => new Promise(ok => { const k = ++id; attente[k] = ok; p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: k, method, ...(params ? { params } : {}) }) + "\n"); }),
    notifier: method => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n"),
    fermer: () => new Promise(ok => { p.on("exit", code => ok({ code, recus })); p.stdin.end(); })
  };
}
const META = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" } };

(async () => {
  await test("exemple : l'immeuble de l'annexe A du NF DTU 60.11 P2", () => {
    const r = IA.calculer(IA.exemple()).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    assert.strictEqual(r.sorties.length, 1);
    const s = r.sorties[0];
    proche(s.qmax_ls, 6.42, 0.005, "Qmax à la sortie (annexe A : 6,42 l/s)");
    assert.strictEqual(s.appareils, 112);
    assert.deepStrictEqual(s.departs[0].canalisations.map(c => [c.part, c.dn]), [["EU+EV", 125]], "collecteur C en DN 125 à 1,5 cm/m (annexe A)");
    proche(s.fil_eau_m, -3.845, 1e-9, "fil d'eau descendu de -3,50 m sur 23 m à 1,5 %");
    const c = r.chutes.find(x => x.troncons.includes("T6"));
    proche(c.eu.qmax_ls, 2.87, 0.005, "chute EU (annexe A : 2,87 l/s)");
    proche(c.ev.qmax_ls, 3.43, 0.005, "chute EV (annexe A : 3,43 l/s)");
    assert.strictEqual(c.ev.dn, 100, "eaux vannes : DN 100 au moins (§ 5.4)");
  });
  await test("réseau incomplet : erreurs lisibles, rien n'est inventé", () => {
    const r = IA.calculer({ noeuds: [{ id: "S", type: "sortie" }, { id: "G", type: "groupe", appareils: { evier: 1, jacuzzi: 1 } }], troncons: [{ de: "S", vers: "X" }] }).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.erreurs.some(e => /jacuzzi/.test(e) && /evier/.test(e)), "appareil inconnu, avec la liste des appareils");
    assert.ok(r.erreurs.some(e => /X introuvable/.test(e)));
    assert.ok(r.erreurs.some(e => /longueur/.test(e)));
    assert.ok(r.completions.some(c => /utilisation = "collectif"/.test(c)), "valeurs par défaut signalées");
  });
  await test("pente sous 1 % : non conforme, alerte citant le § 6.3", () => {
    const e = IA.exemple(); e.parametres.pente = 0.5;
    for (const t of e.troncons) delete t.pente;
    const r = IA.calculer(e).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.alertes.some(a => a.niveau === "haute" && /§ 6\.3/.test(a.texte)), "collecteur");
    assert.ok(r.alertes.some(a => a.niveau === "haute" && /§ 6\.1/.test(a.texte)), "raccordement");
  });
  await test("collecteurs séparatifs : une canalisation EU et une EV en sortie (tableau 8)", () => {
    const e = IA.exemple(); e.parametres.collecteur = "separatif";
    for (const t of e.troncons) delete t.reseau;
    const r = IA.calculer(e).resume;
    const can = r.sorties[0].departs[0].canalisations;
    assert.deepStrictEqual(can.map(c => c.part), ["EU", "EV"]);
    assert.ok(can.every(c => c.dn >= 100), "les tableaux 8 et 9 commencent au DN 100");
    assert.strictEqual(r.sorties[0].departs[0].reseau, "separatif");
  });
  await test("reprise d'un réseau Eau froide : appareils repris, à choisir et non repris", () => {
    const x = IA.reprendreEauFroide(reseauEauFroide());
    assert.strictEqual(x.ok, true);
    assert.deepStrictEqual(x.a_choisir.map(a => a.appareil), ["wcrobinet"], "WC à robinet de chasse : à choisir (décision 6)");
    assert.deepStrictEqual(x.non_repris.map(a => a.appareil), ["poste12"], "poste d'eau : non repris");
    assert.strictEqual(x.reseau.noeuds.find(n => n.type === "sortie").etage, 0, "la sortie au niveau le plus bas");
    assert.strictEqual(x.reseau.noeuds.filter(n => n.type === "groupe").length, 3);
    assert.ok(!x.reseau.noeuds.some(n => n.type === "source"), "le tracé de l'eau froide n'est pas repris");
    const r = IA.calculer(x.reseau).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    // WC à robinet choisi : compté en WC 6 l
    const y = IA.reprendreEauFroide(reseauEauFroide(), { wcrobinet: "wc" });
    assert.deepStrictEqual(y.a_choisir, []);
    assert.strictEqual(y.reseau.noeuds.find(n => n.id === "GL2").appareils.wc, 2);
    const z = IA.reprendreEauFroide(reseauEauFroide(), { wcrobinet: "jacuzzi" });
    assert.strictEqual(z.ok, false);
    assert.ok(z.erreurs.some(e => /jacuzzi/.test(e)));
  });
  await test("schéma : l'exemple n'emploie que des valeurs admises", () => {
    const s = IA.schema(), apps = Object.keys(s.properties.noeuds.items.properties.appareils.properties);
    assert.deepStrictEqual(apps, D.APPAREILS.map(a => a.id));
    for (const x of IA.exemple().noeuds) for (const k of Object.keys(x.appareils || {})) assert.ok(apps.includes(k), k);
    assert.ok(s.properties.parametres.properties.materiau.enum.includes(IA.exemple().parametres.materiau));
    for (const o of IA.description().outils) assert.ok(/^eaux_usees_[a-z_]+$/.test(o.name) && o.description && o.inputSchema.type === "object", o.name);
  });
  await test("b27-outil.json à jour (node src/mcp_serveur.js --description > b27-outil.json)", () => {
    const publie = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "b27-outil.json"), "utf8"));
    assert.deepStrictEqual(publie, JSON.parse(JSON.stringify(IA.description())));
  });
  await test("serveur MCP, ancienne poignée de main (clients 2025-11-25)", async () => {
    const c = client();
    const ini = await c.demander("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.strictEqual(ini.result.protocolVersion, "2025-11-25");
    assert.ok(ini.result.capabilities.tools && ini.result.serverInfo.name === "calculette-eaux-usees" && ini.result.instructions);
    c.notifier("notifications/initialized");
    const l = await c.demander("tools/list");
    assert.deepStrictEqual(l.result.tools.map(t => t.name), NOMS);
    assert.ok(l.result.tools.every(t => t.annotations.readOnlyHint === true && !("lieu" in t)));
    const ex = await c.demander("tools/call", { name: "eaux_usees_exemple", arguments: {} });
    const r = await c.demander("tools/call", { name: "eaux_usees_calculer", arguments: { reseau: ex.result.structuredContent } });
    assert.strictEqual(r.result.isError, false);
    assert.deepStrictEqual(JSON.parse(r.result.content[0].text), r.result.structuredContent, "texte = JSON du contenu structuré");
    proche(r.result.structuredContent.sorties[0].qmax_ls, 6.42, 0.005);
    const ef = await c.demander("tools/call", { name: "eaux_usees_reprendre_eau_froide", arguments: { reseau_eau_froide: reseauEauFroide(), correspondances: { wcrobinet: "wc" } } });
    assert.strictEqual(ef.result.isError, false);
    assert.strictEqual(ef.result.structuredContent.ok, true);
    const mauvais = await c.demander("tools/call", { name: "eaux_usees_calculer", arguments: { reseau: { noeuds: [], troncons: [{ de: "A", vers: "B" }] } } });
    assert.strictEqual(mauvais.result.isError, true, "réseau invalide signalé à l'agent");
    const inconnu = await c.demander("tools/call", { name: "eaux_pluviales", arguments: {} });
    assert.strictEqual(inconnu.error.code, -32602);
    const methode = await c.demander("resources/list");
    assert.strictEqual(methode.error.code, -32601);
    const fin = await c.fermer();
    assert.strictEqual(fin.code, 0, "fin propre à la fermeture de stdin");
    assert.ok(!fin.recus.some(m => m.id === undefined), "aucune réponse à une notification");
  });
  await test("serveur MCP 2026-07-28 : server/discover, _meta à chaque requête", async () => {
    const c = client();
    const d = await c.demander("server/discover", {});
    assert.deepStrictEqual(d.result.supportedVersions, ["2026-07-28"]);
    assert.strictEqual(d.result.resultType, "complete");
    assert.ok(d.result._meta["io.modelcontextprotocol/serverInfo"].name === "calculette-eaux-usees");
    const l = await c.demander("tools/list", { _meta: META });
    assert.strictEqual(l.result.resultType, "complete");
    assert.strictEqual(l.result.tools.length, NOMS.length);
    const r = await c.demander("tools/call", { name: "eaux_usees_calculer", arguments: { reseau: IA.exemple() }, _meta: META });
    assert.strictEqual(r.result.resultType, "complete");
    assert.strictEqual(r.result.structuredContent.conforme, true);
    const v = await c.demander("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "2099-01-01" } });
    assert.strictEqual(v.error.code, -32022);
    assert.deepStrictEqual(v.error.data, { supported: ["2026-07-28"], requested: "2099-01-01" });
    await c.fermer();
  });
  await test("WebMCP : outils déclarés par registerTool et exécutés comme window.B27", async () => {
    // navigateur simulé : document.modelContext (brouillon W3C) et une page minimale
    const declares = [];
    global.document = { modelContext: { registerTool: o => { declares.push(o); } } };
    const stock = {};
    global.localStorage = { getItem: k => (k in stock ? stock[k] : null), setItem: (k, v) => { stock[k] = String(v); } };
    let reseau = { parametres: {}, noeuds: [{ id: "S", type: "sortie", x: 0, y: -75 }], troncons: [] }, resultat = null;
    const page = { cle: "essai", versionTrace: 3, reseau: () => reseau, resultat: () => resultat, pret: () => !!resultat && Object.keys(resultat.sorties).length > 0,
      installer: (r, disposer) => { reseau = r; if (disposer) r.noeuds.forEach((x, i) => { x.x = i * 180; x.y = -75; }); resultat = D.calculer(r); return 0; },
      affaire: () => {}, note: () => { throw new Error("pas de note hors navigateur"); } };
    const B27 = IA.brancherPage(page);
    try {
      assert.deepStrictEqual(declares.map(o => o.name), [...NOMS, "eaux_usees_lire", "eaux_usees_charger", "eaux_usees_restaurer", "eaux_usees_note"]);
      assert.strictEqual(B27.webmcp, 8);
      assert.ok(declares.every(o => typeof o.execute === "function" && o.inputSchema && typeof o.annotations.readOnlyHint === "boolean"));
      assert.strictEqual(declares.find(o => o.name === "eaux_usees_charger").annotations.readOnlyHint, false);
      const ch = await declares.find(o => o.name === "eaux_usees_charger").execute({ reseau: IA.exemple() });
      assert.strictEqual(ch.ok, true); assert.strictEqual(ch.disposition, "automatique");
      proche(ch.resume.sorties[0].qmax_ls, 6.42, 0.005);
      assert.ok(JSON.parse(stock.essai_avant_ia).noeuds.length === 1, "réseau remplacé gardé");
      const re = await B27.appeler("eaux_usees_restaurer", {});
      assert.strictEqual(re.ok, true); assert.strictEqual(reseau.noeuds.length, 1, "réseau d'avant remis");
      const lu = B27.lire();
      assert.strictEqual(lu.reseau.noeuds.length, 1);
      await assert.rejects(B27.appeler("eau_froide_cvc_calculer", {}), /inconnu ici/);
    } finally { delete global.document; delete global.localStorage; }
  });
  console.log(`${n} tests passés`);
})().catch(e => { console.error(e); process.exit(1); });
