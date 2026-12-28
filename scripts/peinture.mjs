/* Vision 3D — calque de terrain peint au pinceau (logique pure, sans Foundry).
   Un calque est une grille de cases (la même que celle du calcul de vue) :
   h  = hauteur du sol peinte (NaN = rien de peint),
   f  = marques (1 = eau, 2 = pente douce),
   eb/eh = bas et haut d'un écran (tablier de pont, feuillage), NaN = aucun. */

export const EAU = 1, PENTE = 2;

export function creerCalque(nx, ny) {
  const n = nx * ny;
  return { nx, ny, h: new Float32Array(n).fill(NaN), f: new Uint8Array(n), eb: new Float32Array(n).fill(NaN), eh: new Float32Array(n).fill(NaN) };
}

export function vide(c) {
  for (let k = 0; k < c.h.length; k++) if (!Number.isNaN(c.h[k]) || c.f[k] || !Number.isNaN(c.eh[k])) return false;
  return true;
}

export function copier(c) {
  return { nx: c.nx, ny: c.ny, h: c.h.slice(), f: c.f.slice(), eb: c.eb.slice(), eh: c.eh.slice() };
}

/* Applique une opération sur un disque de rayon r (en cases) centré sur (ci, cj). Renvoie la boîte touchée, ou null. */
export function tamponner(c, ci, cj, r, op) {
  const r2 = r * r + 0.01, i0 = Math.max(0, Math.floor(ci - r)), i1 = Math.min(c.nx - 1, Math.ceil(ci + r));
  const j0 = Math.max(0, Math.floor(cj - r)), j1 = Math.min(c.ny - 1, Math.ceil(cj + r));
  let bb = null;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const di = i - ci, dj = j - cj; if (di * di + dj * dj > r2) continue;
    const k = j * c.nx + i;
    switch (op.type) {
      case "sol": c.h[k] = op.h; c.f[k] &= ~(EAU | PENTE); break;
      case "eau": c.h[k] = op.h; c.f[k] = (c.f[k] & ~PENTE) | EAU; break;
      case "pente": c.h[k] = NaN; c.f[k] = (c.f[k] & ~EAU) | PENTE; break;
      case "ecran": c.eb[k] = op.eb; c.eh[k] = op.eh; break;
      case "gomme-ecran": c.eb[k] = NaN; c.eh[k] = NaN; break;
      case "gomme": c.h[k] = NaN; c.f[k] = 0; c.eb[k] = NaN; c.eh[k] = NaN; break;
      default: continue;
    }
    if (!bb) bb = { i0: i, j0: j, i1: i, j1: j };
    else { if (i < bb.i0) bb.i0 = i; if (i > bb.i1) bb.i1 = i; if (j < bb.j0) bb.j0 = j; if (j > bb.j1) bb.j1 = j; }
  }
  return bb;
}

/* Compression par répétitions : [valeur, nombre, valeur, nombre…], NaN → null. */
function rle(a) {
  const out = []; let prev, n = 0;
  for (let k = 0; k < a.length; k++) {
    const v = Number.isNaN(a[k]) ? null : Math.round(a[k] * 100) / 100;
    if (n && v === prev) n++; else { if (n) out.push(prev, n); prev = v; n = 1; }
  }
  if (n) out.push(prev, n);
  return out;
}
function derle(r, n, Type, vide) {
  const a = new Type(n); let k = 0;
  for (let p = 0; p + 1 < r.length; p += 2) {
    const v = r[p] === null ? vide : Number(r[p]), m = Number(r[p + 1]);
    if (!Number.isFinite(m) || m < 0 || (r[p] !== null && !Number.isFinite(v))) return null;
    for (let q = 0; q < m && k < n; q++) a[k++] = v;
  }
  return k === n ? a : null;
}

export function encoder(c) {
  return JSON.stringify({ v: 1, nx: c.nx, ny: c.ny, h: rle(c.h), f: rle(c.f), eb: rle(c.eb), eh: rle(c.eh) });
}

/* Décode un calque et le ramène à la taille (nx, ny) demandée (partie commune gardée). Illisible → null. */
export function decoder(s, nx, ny) {
  if (typeof s !== "string") return null;
  let o; try { o = JSON.parse(s); } catch (e) { return null; }
  if (!o || o.v !== 1 || !(o.nx > 0) || !(o.ny > 0) || ![o.h, o.f, o.eb, o.eh].every(Array.isArray)) return null;
  const n = o.nx * o.ny;
  const src = { nx: o.nx, ny: o.ny, h: derle(o.h, n, Float32Array, NaN), f: derle(o.f, n, Uint8Array, 0), eb: derle(o.eb, n, Float32Array, NaN), eh: derle(o.eh, n, Float32Array, NaN) };
  if (!src.h || !src.f || !src.eb || !src.eh) return null;
  if (o.nx === nx && o.ny === ny) return src;
  const c = creerCalque(nx, ny), mx = Math.min(nx, o.nx), my = Math.min(ny, o.ny);
  for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    const a = j * nx + i, b = j * o.nx + i; c.h[a] = src.h[b]; c.f[a] = src.f[b]; c.eb[a] = src.eb[b]; c.eh[a] = src.eh[b];
  }
  return c;
}

/* Pose les calques (du plus bas au plus haut) puis les écrans d'arbres sur le sol S du calcul de vue.
   S : { nx, ny, h, w, eb, eh, min }. Renvoie le nombre de cases peintes. */
export function appliquerCalques(S, calques, ecrans) {
  const N = S.nx * S.ny, masque = new Uint8Array(N); let n = 0, pentes = 0;
  const ecran = (c, k) => { if (Number.isNaN(c.eh[k])) return;
    if (!S.eb) { S.eb = new Float32Array(N).fill(NaN); S.eh = new Float32Array(N).fill(NaN); }
    S.eb[k] = c.eb[k]; S.eh[k] = c.eh[k]; n++; };
  for (const c of calques) {
    if (!c || c.nx !== S.nx || c.ny !== S.ny) continue;
    for (let k = 0; k < N; k++) {
      if (c.f[k] & PENTE) { masque[k] = 1; S.w[k] = 0; n++; pentes++; }
      else if (!Number.isNaN(c.h[k])) { masque[k] = 0; S.h[k] = c.h[k]; S.w[k] = (c.f[k] & EAU) ? 1 : 0; if (c.h[k] < S.min) S.min = c.h[k]; n++; }
      ecran(c, k);
    }
  }
  if (ecrans && ecrans.nx === S.nx && ecrans.ny === S.ny) for (let k = 0; k < N; k++) ecran(ecrans, k);
  if (pentes) pentesPeintes(S, masque);
  return n;
}

/* Pente douce peinte : la hauteur des cases marquées s'étale entre les cases voisines non marquées
   (le haut de la berge et le bord de l'eau), comme une toile tendue (moyenne des voisines, itérée). */
export function pentesPeintes(S, masque) {
  const nx = S.nx, ny = S.ny, N = nx * ny, h = S.h, ids = [];
  for (let k = 0; k < N; k++) if (masque[k]) ids.push(k);
  if (!ids.length) return;
  /* départ : la hauteur de la case non marquée la plus proche (parcours en largeur), pour converger vite */
  const fixe = new Uint8Array(N); let file = [];
  for (let k = 0; k < N; k++) if (!masque[k]) { fixe[k] = 1; }
  for (const k of ids) { const i = k % nx, j = (k - i) / nx;
    if ((i > 0 && fixe[k - 1]) || (i < nx - 1 && fixe[k + 1]) || (j > 0 && fixe[k - nx]) || (j < ny - 1 && fixe[k + nx])) file.push(k); }
  const vu = new Uint8Array(N); for (const k of file) vu[k] = 1;
  while (file.length) { const suiv = [];
    for (const k of file) { const i = k % nx, j = (k - i) / nx; let s = 0, m = 0;
      for (const kk of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, j > 0 ? k - nx : -1, j < ny - 1 ? k + nx : -1]) {
        if (kk < 0) continue; if (fixe[kk] || (vu[kk] && !masque[kk]) ) { s += h[kk]; m++; } else if (masque[kk] && vu[kk] === 2) { s += h[kk]; m++; } else if (masque[kk] && !vu[kk]) { vu[kk] = 1; suiv.push(kk); } }
      if (m) h[k] = s / m; vu[k] = 2; }
    file = suiv; }
  /* relaxation : chaque case marquée prend la moyenne de ses 4 voisines, jusqu'à stabilité */
  for (let it = 0; it < 4000; it++) { let delta = 0;
    for (const k of ids) { const i = k % nx, j = (k - i) / nx; let s = 0, m = 0;
      if (i > 0) { s += h[k - 1]; m++; } if (i < nx - 1) { s += h[k + 1]; m++; }
      if (j > 0) { s += h[k - nx]; m++; } if (j < ny - 1) { s += h[k + nx]; m++; }
      const v = h[k] + 1.85 * (s / m - h[k]); delta = Math.max(delta, Math.abs(v - h[k])); h[k] = v; }
    if (delta < 0.005) break; }
  for (const k of ids) { if (!Number.isFinite(h[k])) h[k] = S.base ?? 0; if (h[k] < S.min) S.min = h[k]; }
}

/* Les pinceaux de la palette, avec leur hauteur par défaut (pieds ou mètres) relative au sol du niveau. */
export const PINCEAUX = [
  { id: "plateau", couleur: 0xc9a46a, defaut: (pieds) => pieds ? 10 : 3 },
  { id: "superieur", couleur: 0xe0cc9c, defaut: (pieds) => pieds ? 20 : 6 },   /* (1.2) étage, toit, haut de falaise */
  { id: "ravin", couleur: 0x8a5a44, defaut: (pieds) => pieds ? -20 : -6 },
  { id: "pente", couleur: 0xb8b072, defaut: () => null },
  { id: "eau", couleur: 0x4f8fb8, defaut: (pieds) => pieds ? -10 : -3 },
  { id: "pont", couleur: 0x8e7cc3, defaut: () => null },
  { id: "arbre", couleur: 0x5f8a4e, defaut: (pieds) => pieds ? 12 : 3.6 },
  { id: "gomme", couleur: 0xffffff, defaut: () => null },
];

/* Couleur de la teinte selon la hauteur par rapport au sol du niveau : plus c'est haut, plus c'est clair ; plus c'est profond, plus c'est sombre.
   Les niveaux supérieurs (falaises, toits, étages) se distinguent ainsi d'un coup d'œil. */
const mix = (a, b, t) => { const c = (s) => [(s >> 16) & 255, (s >> 8) & 255, s & 255], A = c(a), B = c(b);
  return A.reduce((v, x, i) => (v << 8) | Math.round(x + (B[i] - x) * t), 0); };
export function teinteHauteur(dh, pieds = true) {
  const ft = pieds ? dh : dh / 0.3048;
  if (Math.abs(ft) < 0.1) return 0x8e7cc3;   /* au ras du sol : tablier de pont */
  const t = Math.min(1, Math.max(0, (Math.abs(ft) - 5) / 25));   /* écart bien visible entre +10, +20 et +30 ft */
  return ft > 0 ? mix(0xb8935c, 0xf2e6c8, t) : mix(0x9a6650, 0x4a2a22, t);
}

/* Zones créées par le MJ : un nom, un comportement (sol, eau, feuillage) et une hauteur. */
export const TYPES_ZONE = ["sol", "eau", "arbre"];
export function zoneValide(z) {
  return !!z && typeof z.id === "string" && typeof z.nom === "string" && z.nom.trim() !== "" && TYPES_ZONE.includes(z.type) && Number.isFinite(Number(z.h));
}
/* Le pinceau intégré qui fait le même travail qu'une zone créée */
export const pinceauDeZone = (z) => z.type === "sol" ? "plateau" : z.type;

/* Ce qu'écrit un pinceau : sur le niveau courant, sur le niveau juste en dessous (écran du pont), et dans le calque d'arbres. */
export function opsPinceau(id, hauteur, { base = 0, dessous = false, pieds = true } = {}) {
  const o = { courant: [], dessous: [], ecrans: [] }, H = Number(hauteur), d = PINCEAUX.find(p => p.id === id)?.defaut(pieds);
  const haut = Number.isFinite(H) ? H : d;
  switch (id) {
    case "plateau": case "superieur": case "ravin": o.courant.push({ type: "sol", h: base + haut }); break;
    case "eau": o.courant.push({ type: "eau", h: base + haut }); break;
    case "pente": o.courant.push({ type: "pente" }); break;
    case "pont": o.courant.push({ type: "sol", h: base }); if (dessous) o.dessous.push({ type: "ecran", eb: base - (pieds ? 6 : 1.8), eh: base }); break;
    case "arbre": o.ecrans.push({ type: "ecran", eb: base - (pieds ? 0.5 : 0.15), eh: base + haut }); break;
    case "gomme": o.courant.push({ type: "gomme" }); if (dessous) o.dessous.push({ type: "gomme-ecran" }); o.ecrans.push({ type: "gomme" }); break;
  }
  return o;
}
