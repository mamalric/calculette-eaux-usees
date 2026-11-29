/* Profil du fil d'eau jusqu'à la sortie : profil en long des collecteurs, d'une cote de fil d'eau
   donnée jusqu'à la sortie vers le lot VRD, et tableau tronçon par tronçon. Repris du bilan de
   pression de la Calculette Eau froide (même place dans la page et dans la note) et adapté le
   2026-11-29 : ici, ce sont les cotes qui descendent, de la longueur de chaque collecteur
   multipliée par sa pente. Le calcul vient du moteur (res.profils) ; ici, seulement la mise en
   forme pour la page et pour la note. Global BILAN. */
(function (racine) {
  "use strict";
  const fmt = (x, d) => x == null || !isFinite(x) ? "-" : Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* Profil en long en SVG. couleurs : valeurs CSS (variables de la page) ou couleurs fixes (note). */
  function profil(pr, nom, couleurs) {
    const k = couleurs || { trait: "var(--primaire)", point: "var(--froid)", texte: "var(--encre)", discret: "var(--discret)", ligne: "var(--ligne)" };
    // un tronçon de longueur nulle (coude du tracé) ne fait pas de point, les étiquettes se
    // superposeraient : le point précédent (sauf le départ) prend le nom de son extrémité aval
    const etapes = [], pts = [{ x: 0, z: pr.feDepart, id: pr.depart }];
    let x = 0;
    for (const e of pr.etapes) {
      if (!(e.longueur > 0)) { if (pts.length > 1) pts[pts.length - 1].id = e.de; continue; }
      x += e.longueur; etapes.push(e); pts.push({ x, z: e.fe, id: e.de });
    }
    const W = 620, H = 210, G = 64, D = 24, T = 26, B = 46;
    const L = Math.max(x, 1e-6), zMax = Math.max(...pts.map(p => p.z)), zMin = Math.min(...pts.map(p => p.z)), dz = Math.max(zMax - zMin, 0.05);
    const X = v => G + v / L * (W - G - D), Y = z => T + (zMax - z) / dz * (H - T - B);
    let s = `<svg class="profil" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px" role="img" aria-label="Profil du fil d'eau jusqu'à la sortie" font-family="Inter,Segoe UI,Arial,sans-serif">`;
    s += `<line x1="${G}" x2="${W - D}" y1="${H - B + 8}" y2="${H - B + 8}" stroke="${k.ligne}"/>`;
    s += `<polyline points="${pts.map(p => `${X(p.x).toFixed(1)},${Y(p.z).toFixed(1)}`).join(" ")}" fill="none" stroke="${k.trait}" stroke-width="3" stroke-linejoin="round"/>`;
    etapes.forEach((e, i) => {
      const xm = (X(pts[i].x) + X(pts[i + 1].x)) / 2, ym = (Y(pts[i].z) + Y(pts[i + 1].z)) / 2;
      s += `<text x="${xm.toFixed(1)}" y="${(ym - 8).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="${k.discret}">${esc(e.troncon)} : ${fmt(e.longueur, 1)} m à ${fmt(e.pente, 1)} %</text>`;
    });
    pts.forEach((p, i) => {
      const cx = X(p.x), cy = Y(p.z), fin = i === pts.length - 1;
      s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${fin || i === 0 ? 5 : 3.5}" fill="${fin ? k.trait : k.point}"/>`;
      s += `<line x1="${cx.toFixed(1)}" x2="${cx.toFixed(1)}" y1="${(cy + 6).toFixed(1)}" y2="${H - B + 8}" stroke="${k.ligne}" stroke-dasharray="2 3"/>`;
      const anc = i === 0 ? "start" : fin ? "end" : "middle";
      s += `<text x="${cx.toFixed(1)}" y="${H - B + 22}" text-anchor="${anc}" font-size="11" fill="${k.texte}"${fin || i === 0 ? ' font-weight="700"' : ""}>${esc(nom(p.id))}</text>`;
      s += `<text x="${cx.toFixed(1)}" y="${H - B + 36}" text-anchor="${anc}" font-size="11" fill="${k.texte}">${fmt(p.z, 2)} m</text>`;
    });
    s += `<text x="4" y="${T + 4}" font-size="10.5" fill="${k.discret}">${fmt(zMax, 2)} m</text><text x="4" y="${H - B}" font-size="10.5" fill="${k.discret}">${fmt(zMin, 2)} m</text>`;
    return s + `</svg>`;
  }

  const ENTETES = ["Tronçon", "De, vers", "L (m)", "Pente (%)", "Chute (m)", "Fil d'eau amont (m)", "Fil d'eau aval (m)"];
  function lignes(pr, nom) {
    const L = pr.etapes.map(e => [e.troncon, `${nom(e.vers)} vers ${nom(e.de)}`, fmt(e.longueur, 1), fmt(e.pente, 1), fmt(e.chute, 3), fmt(e.feAmont, 3), fmt(e.fe, 3)]);
    L.push(["Total", "", fmt(pr.longueur, 1), "", fmt(pr.feDepart - pr.feSortie, 3), fmt(pr.feDepart, 3), fmt(pr.feSortie, 3)]);
    return L;
  }
  function phrase(pr, nom) {
    return `Fil d'eau à la sortie ${nom(pr.sortie)} : ${fmt(pr.feSortie, 2)} m, à partir de ${fmt(pr.feDepart, 2)} m donné à ${nom(pr.depart)}, soit ${fmt(pr.feDepart - pr.feSortie, 2)} m de chute sur ${fmt(pr.longueur, 1)} m de collecteur.`;
  }

  /* Page : phrase, profil, tableau (lignes cliquables : data-t). */
  function html(pr, o) {
    if (!pr) return `<p class="vide" style="margin:0">Le profil apparaît quand une cote de fil d'eau est donnée sur un nœud en amont d'un collecteur (pied de chute, par exemple) : elle descend alors le long des collecteurs, de leur pente, jusqu'à la sortie.</p>`;
    const tab = lignes(pr, o.nom).map((l, i, t) => `<tr${i < t.length - 1 ? ` class="clic" data-t="${esc(pr.etapes[i].troncon)}"` : ' class="tot"'}>` +
      l.map((v, j) => `<td${j === 1 ? ' class="g"' : ""}>${i === t.length - 1 && j === 0 ? "<b>Total</b>" : esc(v)}</td>`).join("") + `</tr>`).join("");
    return `<div class="note info" style="margin:0 0 14px">${o.ico ? o.ico("info", 15) : ""}<span>${esc(phrase(pr, o.nom))}</span></div>` + profil(pr, o.nom) +
      `<div class="tableau" style="margin-top:14px"><table class="res"><thead><tr>${ENTETES.map((e, j) => `<th${j === 1 ? ' class="g"' : ""}>${e}</th>`).join("")}</tr></thead><tbody>${tab}</tbody></table></div>`;
  }

  /* Note de calcul (NoteB27) : titre, phrase, profil aux couleurs de la charte imprimée, tableau. */
  function note(n, pr, o) {
    if (!pr) return;
    n.titre2(o.titre || "Profil du fil d'eau");
    n.para(phrase(pr, o.nom));
    n.figureSvg(profil(pr, o.nom, { trait: "#7da32f", point: "#20718f", texte: "#1e2220", discret: "#666666", ligne: "#cccccc" }), "Profil en long du fil d'eau des collecteurs, de la cote donnée jusqu'à la sortie.");
    n.tableau(ENTETES, lignes(pr, o.nom), { droite: [2, 3, 4, 5, 6], total: true, largeurs: [10, 30, 9, 10, 11, 15, 15],
      legende: "Chute : longueur multipliée par la pente ; cotes de fil d'eau dans le repère des cotes données." });
  }

  racine.BILAN = { profil, lignes, phrase, html, note, ENTETES };
})(this);
