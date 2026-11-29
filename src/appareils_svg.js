/* Pictogrammes des appareils sanitaires, au trait sur une grille de 24 (même manière que les icônes
   de la charte) : vues en plan pour les appareils posés au sol ou sur un plan, vue de face pour les
   urinoirs. Repris de la Calculette Eau froide et adapté le 2026-11-29 aux appareils du tableau 1
   du NF DTU 60.11 P2 (grilles de sol, urinoir rigole, groupe de sécurité). Global APPAREILS_SVG. */
(function (racine) {
  "use strict";
  const WC = '<rect x="6" y="2.5" width="12" height="5" rx="1"/><path d="M7.5 7.5c-1 3.5-.5 8.5 2 11a3.5 3.5 0 0 0 5 0c2.5-2.5 3-7.5 2-11"/><ellipse cx="12" cy="13" rx="2.6" ry="3.4"/>';
  const URINOIR = '<path d="M6 3h12v7a6 7 0 0 1-12 0z"/><path d="M9 3v6.5a3 3 0 0 0 6 0V3"/>';
  const DOUCHE = '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 4l16 16M20 4 4 20"/>';
  const LL = '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M4 7h16"/><circle cx="12" cy="14" r="4.5"/><circle cx="12" cy="14" r="2"/><circle cx="7" cy="4.8" r=".6"/><path d="M14 4.8h3"/>';
  const GRILLE = '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><path d="M7.5 7.5h9M7.5 10.5h9M7.5 13.5h9M7.5 16.5h9"/>';
  const chiffre = (t, x) => `<text x="${x || 13.5}" y="22.5" font-size="7" font-weight="700" stroke="none" fill="currentColor" font-family="Inter,Segoe UI,sans-serif">${t}</text>`;
  const TRACES = {
    evier: '<rect x="2" y="7" width="20" height="11" rx="1.5"/><rect x="4" y="9" width="9" height="7" rx="1.5"/><path d="M15.5 10h4.5M15.5 12.5h4.5M15.5 15h4.5"/><circle cx="8.5" cy="12.5" r=".8"/><path d="M8.5 7V4h3"/>',
    lavabo: '<path d="M3 6h18v5a9 7.5 0 0 1-18 0z"/><ellipse cx="12" cy="11.5" rx="5.5" ry="4"/><circle cx="12" cy="12" r=".7"/><path d="M12 6v3"/>',
    lavemain: '<path d="M6 7h12v4a6 5.5 0 0 1-12 0z"/><ellipse cx="12" cy="11.5" rx="3.5" ry="2.6"/><path d="M12 7v2"/>',
    bidet: '<rect x="7" y="3" width="10" height="3" rx="1"/><path d="M7.5 6c-1.5 3-1.5 9 1.5 12.5a4.5 4.5 0 0 0 6 0c3-3.5 3-9.5 1.5-12.5"/><circle cx="12" cy="12" r="1.2"/>',
    baignoire: '<rect x="2" y="6" width="20" height="12" rx="2"/><rect x="4.5" y="8" width="15" height="8" rx="4"/><circle cx="7.5" cy="12" r=".8"/>',
    // douche à grille fixe : la grille au centre ; avec bouchon : un bouchon plein
    douche: DOUCHE + '<rect x="9.5" y="9.5" width="5" height="5" rx=".6"/><path d="M11 11.2h2M11 12.8h2"/>',
    douchebouchon: DOUCHE + '<circle cx="12" cy="12" r="2" fill="currentColor"/>',
    wc: WC,
    wc9: WC + chiffre("9", 17),
    // urinoir avec chasse d'eau : réservoir au-dessus ; avec vanne de rinçage : robinet de chasse
    urinoir: URINOIR + '<rect x="8" y="0.6" width="8" height="2.4" rx=".6"/><path d="M12 17v4.5"/>',
    urinoirvanne: URINOIR + '<path d="M12 3V1"/><path d="M10 1h4"/><path d="M12 17v4.5"/>',
    urinoirrigole: '<path d="M2 7h20v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z"/><path d="M2 10h20"/><path d="M8 7V4M16 7V4"/><path d="M12 16v5"/>',
    lavelinge: LL,
    lavelinge12: LL + chiffre("12", 12.5),
    lavevaisselle: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M4 7h16"/><path d="M8 4.8h8"/><path d="M7 18.5h10"/><path d="M8.5 18.5c0-3 .5-5.5 1.5-7.5M12 18.5V10.5M15.5 18.5c0-3-.5-5.5-1.5-7.5"/>',
    bac: '<rect x="3" y="5" width="18" height="14" rx="1"/><rect x="7" y="8.5" width="10" height="7"/><path d="M3 5l4 3.5M21 5l-4 3.5M3 19l4-3.5M21 19l-4-3.5"/><path d="M12 5V2.5h3"/>',
    grille50: GRILLE,
    grille70: GRILLE,
    grille100: GRILLE,
    // groupe de sécurité : soupape et vidange vers l'entonnoir
    groupesecu: '<path d="M3 8h6M15 8h6"/><path d="M9 5v6l6-6v6z"/><path d="M12 11v4"/><path d="M8.5 17h7l-2 3h-3z"/><path d="M12 20v2.5"/>'
  };
  function svg(id, taille) {
    const t = taille || 24;
    return `<svg class="ico-app" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRACES[id] || TRACES.lavabo}</svg>`;
  }
  // Rangement de la bibliothèque, par pièce
  const FAMILLES = [
    ["Cuisine", ["evier", "lavevaisselle"]],
    ["Salle d'eau", ["lavabo", "lavemain", "douche", "douchebouchon", "baignoire", "bidet"]],
    ["WC et urinoirs", ["wc", "wc9", "urinoir", "urinoirvanne", "urinoirrigole"]],
    ["Buanderie, sols et entretien", ["lavelinge", "lavelinge12", "bac", "grille50", "grille70", "grille100", "groupesecu"]]
  ];
  /* Rendu réaliste de l'appareil, fait par Blender pour la Calculette Eau froide (images reprises
     dans img/appareils), pour la bibliothèque ; le pictogramme au trait reste pour le synoptique et
     les listes, et pour les appareils sans rendu. */
  const RENDUS = { evier: "evier", lavevaisselle: "lavevaisselle", lavabo: "lavabo", lavemain: "lavemain", bidet: "bidet", douche: "douche", douchebouchon: "douche",
    baignoire: "baignoire", wc: "wc", wc9: "wc", urinoir: "urinoirsiph", urinoirvanne: "urinoir", lavelinge: "lavelinge", lavelinge12: "lavelinge", bac: "bac" };
  function rendu(id, l, h) {
    const k = TRACES[id] ? id : "lavabo";
    if (!RENDUS[k]) return `<span class="app-picto" style="width:${l}px;height:${h}px">${svg(k, Math.round(Math.min(l, h) * 0.62))}</span>`;
    return `<img class="app-rendu" src="img/appareils/${RENDUS[k]}.webp?v=6" width="${l}" height="${h}" alt="" onerror="this.outerHTML=APPAREILS_SVG.svg('${k}',40)">`;
  }
  racine.APPAREILS_SVG = { svg, rendu, FAMILLES, TRACES };
})(this);
