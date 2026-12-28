/* Vision 3D (Terrain Line of Sight) — v1.2.0 — licence MIT, voir LICENSE.
 * Code écrit avec l'assistance d'une IA (Claude, Anthropic), testé et validé par l'auteur.
 * Le relief défini par des régions (comportement « Relief : altitude du sol ») cache ce qui est en contrebas ou en retrait.
 * Inspiré du comportement d'Elevated Vision (caewok, https://github.com/caewok/fvtt-elevated-vision) ; code écrit à neuf, aucun extrait repris.
 * Interventions dans le moteur : deux enveloppes seulement (Token#isVisible pour masquer, et _findSupportingSurface de dnd5e pour que la
 * gravité du système pose les tokens sur le sol du relief). Sans région de relief sur la scène, rien ne change.
 */
import { decoder, vide, appliquerCalques } from "./peinture.mjs";
import "./pinceau.mjs";
const ID = "vision-relief", TYPE = `${ID}.relief`;
const M_EN_UNITES = () => { const u = String(canvas.scene?.grid?.units ?? "").toLowerCase(); return /^(ft|feet|foot|pi|pieds?|')$/.test(u) ? 10 / 3 : 1; };   // 1,50 m = 5 pi
const TAILLE = { tiny: 0.25, sm: 0.6, med: 1, lg: 2, huge: 3, grg: 5 };

/* ── Carte du sol : altitude par petite case, recalculée quand les régions changent ── */
const Sol = { ver: 0, actif: false, pas: 10, sx: 0, sy: 0, nx: 0, ny: 0, h: null, base: 0, min: 0 };
const niveauId = () => canvas.level?.id ?? null;
const multiNiveaux = () => (canvas.scene?.levels?.size ?? 1) > 1;
function memeNiveau(doc) { if (!multiNiveaux()) return true; const l = doc?.level ?? doc?._source?.level; return !l || l === niveauId(); }   // cartes à niveaux : seul le niveau affiché compte
function surCeNiveau(r) { const L = r.levels; const n = L?.size ?? L?.length ?? 0; if (!n || !multiNiveaux()) return true; return L.has ? L.has(niveauId()) : L.includes(niveauId()); }
function verifierNiveau() { if (Sol.niveau !== niveauId()) reconstruire(); }
function reliefsDe(scene, lvId) { const multi = (scene?.levels?.size ?? 1) > 1, out = [];
  for (const r of scene?.regions ?? []) { const L = r.levels, n = L?.size ?? L?.length ?? 0;
    if (n && multi && lvId && !(L.has ? L.has(lvId) : L.includes(lvId))) continue;
    for (const b of r.behaviors) if (b.type === TYPE && !b.disabled) { const alt = Number(b.system.altitude) || 0;
      out.push({ r, alt, prio: Number(b.system.priorite) || 0, eau: !!b.system.eau, pente: Math.max(0, Number(b.system.pente) || 0), ecran: !!b.system.ecran, bas: alt, haut: alt + (Number(b.system.epaisseur) || 0) }); } }
  return out; }
function reliefs() { return reliefsDe(canvas.scene, niveauId()).filter(x => !x.ecran); }
/* Carte du sol d'une scène et d'un niveau donnés (pas forcément ceux affichés) : un token sur un autre niveau ou une autre scène
   garde son vrai sol (sinon dnd5e le croit en train de tomber). */
function construireSol(scene, lvId) {
  const tout = reliefsDe(scene, lvId), L = tout.filter(x => !x.ecran), E = tout.filter(x => x.ecran && Number.isFinite(x.bas) && Number.isFinite(x.haut));
  const S = { actif: L.length > 0, h: null, w: null, eb: null, eh: null, pas: 10, sx: 0, sy: 0, nx: 0, ny: 0, base: 0, min: 0 };
  if (!scene) return S;
  Object.assign(S, grille(scene));
  const peint = calquesPeints(scene, lvId, S.nx, S.ny);   /* (1.1) terrain peint au pinceau, posé par-dessus les régions */
  S.actif = L.length > 0 || peint.n > 0;
  if (!S.actif) return S;
  const d = scene.dimensions, gs = scene.grid?.size ?? 100;
  const multi = (scene.levels?.size ?? 1) > 1, lv = lvId ? scene.levels?.get?.(lvId) : null, fb = lv?.getFlag?.(ID, "base") ?? scene.getFlag(ID, "base");   // sol hors régions : drapeau du niveau, de la scène, sinon le bas du niveau (cartes à niveaux) ou 0
  S.base = Number(fb ?? (multi ? (lv?.elevation?.base ?? lv?.elevation?.bottom ?? 0) : 0)) || 0; S.h = new Float32Array(S.nx * S.ny).fill(S.base); S.w = new Uint8Array(S.nx * S.ny); S.min = S.base;
  if (E.length) { S.eb = new Float32Array(S.nx * S.ny).fill(NaN); S.eh = new Float32Array(S.nx * S.ny).fill(NaN); }
  L.sort((a, b) => a.prio - b.prio || a.alt - b.alt);   // la priorité la plus haute est appliquée en dernier : elle l'emporte
  const zones = (r, f) => { const tree = r.polygonTree; const bb = r.bounds ?? r.object?.bounds;
    const i0 = bb ? Math.max(0, Math.floor((bb.x - S.sx) / S.pas)) : 0, i1 = bb ? Math.min(S.nx - 1, Math.ceil((bb.right - S.sx) / S.pas)) : S.nx - 1;
    const j0 = bb ? Math.max(0, Math.floor((bb.y - S.sy) / S.pas)) : 0, j1 = bb ? Math.min(S.ny - 1, Math.ceil((bb.bottom - S.sy) / S.pas)) : S.ny - 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = S.sx + (i + 0.5) * S.pas, y = S.sy + (j + 0.5) * S.pas;
      if (tree ? tree.testPoint({ x, y }) : r.testPoint({ x, y, elevation: 0 })) f(j * S.nx + i); } };
  const N = S.nx * S.ny, unite = (scene.grid?.distance || 5) / gs;   // unités de scène par pixel
  for (const { r, alt, eau, pente } of L) {
    if (!(pente > 0)) { zones(r, k => { S.h[k] = alt; S.w[k] = eau ? 1 : 0; if (alt < S.min) S.min = alt; }); continue; }
    /* Pente douce : depuis le bord de la zone, l'altitude rejoint progressivement celle de la zone sur la largeur « pente » */
    const dans = new Uint8Array(N); let n = 0; zones(r, k => { dans[k] = 1; n++; }); if (!n) continue;
    /* dL : distance au bord qui n'est pas à l'altitude de la pente (le haut de la berge) ; dW : distance au bas de la pente
       (bord déjà à son altitude, ou eau). La surface de l'eau reste plate : la pente s'arrête au bord de l'eau. */
    const P = S.pas, D = P * Math.SQRT2, nx = S.nx, ny = S.ny;
    const transf = (src) => { const d = new Float32Array(N), hb = new Float32Array(N);
      for (let k = 0; k < N; k++) { d[k] = src(k) ? 0 : Infinity; hb[k] = S.h[k]; }
      const relax = (k, kk, c) => { const v = d[kk] + c; if (v < d[k]) { d[k] = v; hb[k] = hb[kk]; } };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (!dans[k] || d[k] === 0) continue;
        if (i > 0) relax(k, k - 1, P); if (j > 0) { relax(k, k - nx, P); if (i > 0) relax(k, k - nx - 1, D); if (i < nx - 1) relax(k, k - nx + 1, D); } }
      for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (!dans[k] || d[k] === 0) continue;
        if (i < nx - 1) relax(k, k + 1, P); if (j < ny - 1) { relax(k, k + nx, P); if (i < nx - 1) relax(k, k + nx + 1, D); if (i > 0) relax(k, k + nx - 1, D); } }
      return [d, hb]; };
    const [dL, hb] = transf(k => !dans[k] && Math.abs(S.h[k] - alt) >= 1e-3);
    const [dW] = transf(k => (dans[k] && S.w[k] === 1) || (!dans[k] && Math.abs(S.h[k] - alt) < 1e-3));
    const largeur = pente / unite;
    for (let k = 0; k < N; k++) if (dans[k]) { if (S.w[k] === 1 && !eau) continue;   /* l'eau garde sa surface plate */
      const l = Number.isFinite(dL[k]) ? Math.max(0, dL[k] - P / 2) : Infinity, w = Number.isFinite(dW[k]) ? Math.max(0, dW[k] - P / 2) : Infinity;
      const t = !Number.isFinite(l) ? 1 : Math.min(1, l / Math.max(1e-6, Math.min(largeur, l + w)));
      const v = hb[k] + (alt - hb[k]) * t; S.h[k] = v; if (eau) S.w[k] = 1; if (v < S.min) S.min = v; } }   /* une pente garde l'eau qui est dessous (grève) */
  for (const { r, bas, haut } of E) zones(r, k => { S.eb[k] = Math.min(bas, haut); S.eh[k] = Math.max(bas, haut); });   /* écrans : tablier de pont, voûte… on voit dessous, pas au travers */
  if (peint.n) appliquerCalques(S, peint.calques, peint.ecrans);
  return S;
}
/* Grille du calcul de vue d'une scène (la même pour le pinceau). */
function grille(scene) { const d = scene.dimensions, gs = scene.grid?.size ?? 100, pas = Math.max(4, gs / 5);
  return { pas, sx: d.sceneX, sy: d.sceneY, nx: Math.ceil(d.sceneWidth / pas), ny: Math.ceil(d.sceneHeight / pas) }; }
/* Niveaux d'une scène, du plus bas au plus haut (clé "_" pour une scène sans niveaux). */
function niveauxTries(scene) { const L = [...(scene?.levels ?? [])]; if (L.length <= 1) return [{ id: "_", bas: Number(L[0]?.elevation?.bottom) || 0, doc: L[0] ?? null }];
  return L.map(l => ({ id: l.id, bas: Number(l.elevation?.bottom ?? l.elevation?.base) || 0, doc: l })).sort((a, b) => a.bas - b.bas); }
function cleNiveau(scene, lvId) { return (scene?.levels?.size ?? 1) > 1 && lvId ? lvId : "_"; }
const DECODES = new Map();
function decoderCache(str, nx, ny) { if (typeof str !== "string") return null; const k = `${nx}x${ny}|${str}`; if (DECODES.has(k)) return DECODES.get(k);
  const c = decoder(str, nx, ny); if (DECODES.size > 64) DECODES.clear(); DECODES.set(k, c); return c; }
/* Ce qu'on a peint sur ce niveau et sur ceux du dessous (vus d'en haut), du plus bas au plus haut, et les arbres (tous niveaux). */
function calquesPeints(scene, lvId, nx, ny) { const P = scene?.getFlag?.(ID, "peinture"); const out = { calques: [], ecrans: null, n: 0 };
  if (!P || typeof P !== "object") return out;
  const N = niveauxTries(scene), cle = cleNiveau(scene, lvId), moi = N.find(x => x.id === cle) ?? N[N.length - 1];
  for (const x of N) { if (x.bas > moi.bas) continue; const c = decoderCache(P[x.id], nx, ny); if (c && !vide(c)) { out.calques.push(c); out.n++; } }
  const e = decoderCache(P.ecrans, nx, ny); if (e && !vide(e)) { out.ecrans = e; out.n++; }
  return out; }
const SOLS = new Map();
let SC = null;   /* relief utilisé par les calculs de vue : celui du niveau de l'observateur (pas forcément le niveau affiché) */
const solObs = (o) => { const d = o?.document ?? o; return solPour(d?.parent ?? canvas.scene, d?.level ?? d?._source?.level) ?? Sol; };
function solPour(scene, lvId) { if (!scene) return null; if (scene === canvas.scene && (lvId ?? null) === niveauId() && Sol.niveau === niveauId()) return Sol;
  const k = `${scene.id}|${lvId ?? ""}`; let S = SOLS.get(k); if (!S) { S = construireSol(scene, lvId); SOLS.set(k, S); } return S; }
function reconstruire() {
  SOLS.clear(); const S = canvas.ready ? construireSol(canvas.scene, niveauId()) : { actif: false, h: null };
  Object.assign(Sol, S, { niveau: niveauId() }); Sol.ver++; if (!Sol.actif) Sol.h = null;
}
function eauA(x, y, S = Sol) { if (!S?.w) return false; const i = Math.floor((x - S.sx) / S.pas), j = Math.floor((y - S.sy) / S.pas);
  return i >= 0 && j >= 0 && i < S.nx && j < S.ny && S.w[j * S.nx + i] === 1; }
function solA(x, y, S = Sol) { if (!S?.h) return null; const i = Math.floor((x - S.sx) / S.pas), j = Math.floor((y - S.sy) / S.pas);
  if (i < 0 || j < 0 || i >= S.nx || j >= S.ny) return S.base; return S.h[j * S.nx + i]; }

/* ── Hauteurs des créatures (unités de la scène) ── */
const YEUX_NAGE = 0.3;
const MARCHE = () => 1.5 * M_EN_UNITES();
/* Descente faite en marchant (pas une chute) : une marche, ou une pente d'au plus 45° sur la distance parcourue */
const DERNIER = new Map();
function aPied(chute, doc, x, y, S) { if (chute <= MARCHE() + 1e-3) return true;
  /* Au-delà d'une marche : on marche si le sol est continu le long du trajet (aucun ressaut de plus d'une marche d'une case à l'autre) */
  const o = DERNIER.get(doc.id) ?? doc._source; if (!S?.h || !o || x === undefined || y === undefined) return false;
  const gs = doc.parent?.grid?.size ?? canvas.grid.size, w = (doc.width ?? 1) * gs / 2, h = (doc.height ?? 1) * gs / 2;
  if (Math.hypot(x - o.x, y - o.y) < 1) return false;   /* sur place (chute en cours) : ce n'est pas une marche */
  const ax = o.x + w, ay = o.y + h, bx = x + w, by = y + h, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / S.pas)), M = MARCHE();
  let prev = solA(ax, ay, S); if (prev === null) return false;
  for (let k = 1; k <= n; k++) { const g = solA(ax + (bx - ax) * k / n, ay + (by - ay) * k / n, S); if (g === null || Math.abs(g - prev) > M + 1e-3) return false; prev = g; }
  return true; }
function nage(t) { try { const d = t.document; if (vole(t)) return false; const S = solPour(d.parent, d.level ?? d._source?.level); const c = t.center; return eauA(c.x, c.y, S); } catch (e) { return false; } }
function yeux(t) { const f = t.document.getFlag(ID, "yeux"); let m = Number.isFinite(Number(f)) && f !== null && f !== undefined && f !== "" ? Number(f) : (game.settings.get(ID, "yeux") * (TAILLE[t.actor?.system?.traits?.size] ?? 1)); if (nage(t)) m = Math.min(m, YEUX_NAGE); return m * M_EN_UNITES(); }
function taille(t) { return yeux(t) * 1.2; }   // 1,50 m d'yeux → 1,80 m de haut
function vole(t) { t = t?.document ? t : { actor: t?.actor, document: t }; const a = t.actor, mv = a?.system?.attributes?.movement ?? {}; return !!(mv.hover || (mv.speeds?.fly ?? mv.fly) > 0 && !a.statuses?.has("prone")) || a?.statuses?.has("flying") || t.document.movementAction === "fly"; }

/* ── Ligne de vue 3D : bloquée si elle passe sous le sol quelque part ── */
function oeil(o, vers) { const c = o.center, r = Math.min(o.w, o.h) / 2 * 0.95, dx = vers.x - c.x, dy = vers.y - c.y, n = Math.hypot(dx, dy) || 1, k = Math.min(r, n);
  return { x: c.x + dx / n * k, y: c.y + dy / n * k, z: o.document.elevation + yeux(o) }; }   // la créature se penche jusqu'au bord de sa case
function ligneLibre(A, B) {   // parcours exact case par case (DDA) : le segment est linéaire, son point le plus bas dans une case est à l'entrée ou à la sortie
  if (!SC.h) return true; const dx = B.x - A.x, dy = B.y - A.y, P = SC.pas;
  let i = Math.floor((A.x - SC.sx) / P), j = Math.floor((A.y - SC.sy) / P); const iB = Math.floor((B.x - SC.sx) / P), jB = Math.floor((B.y - SC.sy) / P);
  const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const dti = si ? Math.abs(P / dx) : Infinity, dtj = sj ? Math.abs(P / dy) : Infinity;
  let ti = si ? ((si > 0 ? (i + 1) * P + SC.sx - A.x : A.x - (i * P + SC.sx)) / Math.abs(dx)) : Infinity;
  let tj = sj ? ((sj > 0 ? (j + 1) * P + SC.sy - A.y : A.y - (j * P + SC.sy)) / Math.abs(dy)) : Infinity;
  let t0 = 0; const h = (ii, jj) => (ii < 0 || jj < 0 || ii >= SC.nx || jj >= SC.ny) ? SC.base : SC.h[jj * SC.nx + ii];
  for (let n = 0; n < 100000; n++) { const fin = (i === iB && j === jB), t1 = fin ? 1 : Math.min(ti, tj, 1);
    const zmin = A.z + (B.z - A.z) * (B.z >= A.z ? t0 : t1);
    if (t1 > 1e-6 && t0 < 1 - 1e-6 && zmin < h(i, j) - 1e-3) return false;   // les extrémités elles-mêmes (œil, point visé) ne comptent pas
    if (SC.eb && t1 > 1e-6 && t0 < 1 - 1e-6 && i >= 0 && j >= 0 && i < SC.nx && j < SC.ny) { const k = j * SC.nx + i, lo = SC.eb[k];
      if (lo === lo) { const za = A.z + (B.z - A.z) * t0, zb = A.z + (B.z - A.z) * t1; if (Math.max(za, zb) > lo && Math.min(za, zb) < SC.eh[k]) return false; } }
    if (fin || t1 >= 1) break; t0 = t1; if (ti < tj) { i += si; ti += dti; } else { j += sj; tj += dtj; } }
  return true; }
function pointsCible(t) { const c = t.center, r = Math.min(t.w, t.h) * 0.4, e = t.document.elevation, H = taille(t), pts = [];
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const z of [e + 0.05 * H, e + 0.5 * H, e + H]) pts.push({ x: c.x + dx, y: c.y + dy, z }); return pts; }
function voitRelief(o, t) { return ligneLibre(oeil(o, t.center), oeil(t, o.center)); }   // d'yeux à yeux (chacun penché vers l'autre) : la règle est symétrique par construction
function sensSansVue(o, t) { const d = canvas.grid.measurePath([o.center, t.center]).distance;
  const dm = o.document.detectionModes ?? [], liste = Array.isArray(dm) ? dm : Object.entries(dm).map(([id, m]) => ({ id, ...(m ?? {}) }));
  for (const m of liste) { if (m.enabled === false) continue; if (/tremor|vibration|blind|senseall|aveugle/i.test(m.id ?? "") && (m.range ?? 0) >= d) return true; } return false; }

/* ── Observateurs : tokens dont la vision est active sur ce poste ── */
function observateurs() { const out = []; for (const s of canvas.effects?.visionSources ?? []) { const o = s.object; if (s.active && o?.document && o.document.parent === canvas.scene && !o.document.hidden) out.push(o); } return out; }

const cache = new WeakMap();
/* Cartes à niveaux : une cible sur un autre niveau visible (berge vue depuis la rivière) est jugée avec le relief du niveau de l'observateur. */
function cacheParRelief(t) { verifierNiveau(); if (!Sol.actif || !canvas.scene?.tokenVision) return false; const obs = observateurs(); if (!obs.length) return false;
  if (obs.includes(t) || t.controlled) return false;
  const cle = `${Sol.ver}|${SOLS.size}|${t.document.x},${t.document.y},${t.document.elevation}|` + obs.map(o => `${o.id}:${o.document.x},${o.document.y},${o.document.elevation}`).join(";");
  const c = cache.get(t); if (c?.cle === cle) return c.v;
  /* Règle d'or : si je te vois, tu me vois. Entre deux niveaux, la ligne doit être libre dans le relief des DEUX niveaux
     (le tablier d'un pont n'existe que dans le relief de la rivière, par exemple). */
  const St = solObs(t);
  let v = true; for (const o of obs) { if (sensSansVue(o, t)) { v = false; break; } const So = solObs(o);
    let libre = true; for (const S of (St && St !== So ? [So, St] : [So])) { if (!S?.h) continue; SC = S; if (!voitRelief(o, t)) { libre = false; break; } }
    if (libre) { v = false; break; } }
  cache.set(t, { cle, v }); return v; }

/* ── Zone cachée assombrie (sol que l'observateur ne voit pas à cause du relief) ── */
// Rendu léger et net : depuis les yeux, on lance des rayons ; chaque tronçon de sol caché devient un petit quadrilatère
// (secteur entre deux rayons). Le tout est un seul dessin vectoriel noir, recalculé à chaque image pendant un déplacement ou un glisser-déposer.
let voile = null, voileRAF = null;
function effacerVoile() { if (voile) voile.clear(); }
function observateursVoile() {   // pendant un glisser-déposer, on prend la position de l'aperçu du token
  const obs = observateurs(), apercus = canvas.tokens?.preview?.children ?? [];
  return obs.map(o => { const a = apercus.find(c => c._original === o || c.id === o.id); const t = a ?? o;
    return { x: t.center.x, y: t.center.y, r: Math.min(o.w, o.h) / 2 * 0.95, E: (t.document?.elevation ?? o.document.elevation) + yeux(o), sol: (t.document?.elevation ?? o.document.elevation), H: game.settings.get(ID, "yeux") * M_EN_UNITES(), portee: Infinity,   /* (1.0.4) la vue porte aussi loin que la lumière : le rayon de vision dans le noir (ex. vision dans le noir 18 m) ne doit pas limiter l'ombre du relief sur les zones éclairées */ S: solObs(o) }; }); }
// Intervalles cachés le long d'un rayon (parcours exact des cases du sol, DDA). Dans une case plus basse que l'œil, la pente (h−E)/d
// croît avec d : la partie cachée est [entrée, d*], d* = (h−E)/pente max ; dans une case plus haute, la pente décroît : visible ou non dès l'entrée.
function rayonCache(ox, oy, dx, dy, E, portee, Hc = 0, rT = 0) {
  const P = SC.pas, si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, out = [];
  let i = Math.floor((ox - SC.sx) / P), j = Math.floor((oy - SC.sy) / P);
  const dti = Math.abs(P / (dx || 1e-12)), dtj = Math.abs(P / (dy || 1e-12));
  let ti = (si > 0 ? (i + 1) * P + SC.sx - ox : ox - (i * P + SC.sx)) / Math.abs(dx || 1e-12);
  let tj = (sj > 0 ? (j + 1) * P + SC.sy - oy : oy - (j * P + SC.sy)) / Math.abs(dy || 1e-12);
  let maxG = -Infinity, debut = -1, fin = 0, d0 = 0; const ecr = [], HcEau = YEUX_NAGE * M_EN_UNITES();
  /* La créature visée se penche de rT vers l'observateur : seul le sol situé AVANT ce point peut la cacher (son propre sol ne la cache pas). */
  const hist = []; let ph = -1; const maxAvant = (dd) => { while (ph + 1 < hist.length && hist[ph + 1][0] <= dd) ph++; return ph >= 0 ? hist[ph][1] : -Infinity; };
  const bloque = (a, b, hT) => { const dm = (a + b) / 2; for (const [b0, b1, lo, hi] of ecr) { const z0 = hT * b0 / dm, z1 = hT * b1 / dm; if (Math.max(z0, z1) > lo && Math.min(z0, z1) < hi) return true; } return false; };
  const cacher = (a, b) => { if (b <= a + 0.5) return; if (debut < 0) debut = a; fin = b; };
  const montrer = () => { if (debut >= 0) { out.push([debut, fin]); debut = -1; } };
  for (let n = 0; n < 4000 && d0 < portee; n++) {
    if (i < 0 || j < 0 || i >= SC.nx || j >= SC.ny) break;
    const k = j * SC.nx + i, d1 = Math.min(ti, tj, portee), h = SC.h[k] + 0.05 - E;
    if (d1 > 0.5) { const a = Math.max(d0, 0.5);
      // Zone noire = là où les yeux d'une créature qui s'y tiendrait ne croisent pas ceux de l'observateur : exactement la règle des tokens.
      // (créature de taille M ; elle se penche aussi d'une demi-case vers l'observateur)
      /* (1.2) Case d'arbre (ou de tablier) : on voit sa cime et sa face tournée vers nous, seul ce qui est derrière est caché.
         La case n'est donc jamais noircie par le feuillage ; seul un relief plus haut que sa cime peut la cacher. */
      const cime = SC.eb && SC.eb[k] === SC.eb[k] && SC.eh[k] - E > h ? SC.eh[k] - E : null;
      const hT = cime ?? h + (SC.w?.[k] ? Math.min(Hc, HcEau) : Hc);   // les yeux d'une créature qui se tiendrait là (qui nagerait, sur l'eau)
      const maxP = maxAvant(a - rT);
      if (cime === null && ecr.length && bloque(a, d1, hT)) cacher(a, d1);
      else if (maxP === -Infinity) montrer();
      else if (hT < 0) { const dV = maxP < 0 ? hT / maxP + rT : Infinity;   // visible au-delà de dV (la créature se penche aussi de rT vers l'observateur)
        if (dV <= a + 0.5) montrer(); else if (dV >= d1) cacher(a, d1); else { cacher(a, dV); montrer(); } }
      else { const dV = maxP > 0 ? hT / maxP + rT : Infinity;   // visible jusqu'à dV
        if (dV >= d1) montrer(); else if (dV <= a + 0.5) cacher(a, d1); else { montrer(); cacher(dV, d1); } }
      maxG = Math.max(maxG, h < 0 ? h / d1 : h / a); hist.push([d1, maxG]);
      if (SC.eb) { const lo = SC.eb[k]; if (lo === lo) { const z = [a, d1, lo - E, SC.eh[k] - E], l = ecr[ecr.length - 1]; if (l && Math.abs(l[0 + 1] - a) < 1 && l[2] === z[2] && l[3] === z[3]) l[1] = d1; else ecr.push(z); } } }
    d0 = d1; if (ti < tj) { i += si; ti += dti; } else { j += sj; tj += dtj; } }
  montrer(); return out; }

// Rendu : les tronçons cachés de rayons voisins qui se recouvrent sont réunis en une seule forme (bord proche + bord lointain),
// les distances sont lissées d'un rayon à l'autre : contour lisse, sans crénelage, et très peu de formes à dessiner.
function dessinerVoile() {
  voileRAF = null; if (!canvas.ready) return; verifierNiveau();
  const obs = Sol.actif && canvas.scene?.tokenVision && game.settings.get(ID, "voile") ? observateursVoile() : [];
  if (!obs.length) return effacerVoile();
  if (!voile || voile.destroyed) { voile = new PIXI.Graphics(); voile.eventMode = "none";
    try { voile.sortLayer = 400; voile.sort = -1e9; canvas.primary.addChild(voile); canvas.primary.sortDirty = true; } catch (e) { canvas.interface.addChild(voile); }
    try {   // bord flou, comme celui des visions de token
      const f = new PIXI.BlurFilter(8, 4, 0.25); f.resolution = 0.25; f.padding = 80; /* flou calculé en quart de résolution : doux et très peu coûteux */ voile.filters = [f]; } catch (e) {} }
  const lv = canvas.level?.elevation; let fond = Number(lv?.base ?? lv?.bottom);   // juste au-dessus du fond du niveau affiché…
  try { for (const id of canvas.level?.visibility?.levels ?? []) { const b = Number(canvas.scene.levels.get(id)?.elevation?.bottom); if (Number.isFinite(b) && b > fond) fond = b; } } catch (e) {}   /* …et des niveaux supérieurs visibles depuis lui (berges vues depuis la rivière) */
  const fl = voile.filters?.[0]; if (fl) { fl.blur = Math.max(3, canvas.grid.size * 0.6 * (canvas.stage.scale.x || 1)); fl.padding = fl.blur * 4; }   // flou doux d'environ 2/3 de case (6 passes), quel que soit le zoom
  voile.elevation = Number.isFinite(fond) ? Math.max(Sol.min, fond) : Sol.min; voile.clear();
  voile.beginFill(0x000000, Math.max(0, Math.min(1, game.settings.get(ID, "opacite"))));
  const W = canvas.dimensions.sceneWidth, H = canvas.dimensions.sceneHeight;
  for (const o of obs) { const portee = Math.min(Math.hypot(W, H), o.portee), N = Math.min(1440, Math.max(360, Math.ceil(2 * Math.PI * portee / (canvas.grid.size * 0.4))));
    const autres = obs.filter(q => q !== o), q0H = o.H;   // plusieurs tokens : on ne voile que ce qu'AUCUN ne voit (test au milieu du tronçon)
    const ouvertes = [], finies = [];
    const R = [];
    for (let a = 0; a < N; a++) { const ang = a / N * 2 * Math.PI, dx = Math.cos(ang), dy = Math.sin(ang), ox = o.x + dx * o.r, oy = o.y + dy * o.r;
      SC = o.S; if (!SC?.h) { R.push([ox, oy, dx, dy, []]); continue; }
      let iv = rayonCache(ox, oy, dx, dy, o.E, portee, o.H, canvas.grid.size / 2 * 0.95);
      if (autres.length) iv = iv.filter(([d0, d1]) => { const m = (d0 + d1) / 2, p = { x: ox + dx * m, y: oy + dy * m }; p.z = solA(p.x, p.y, o.S) + 0.05 + q0H;
        return !autres.some(q => { SC = q.S; return SC?.h && ligneLibre({ x: q.x, y: q.y, z: q.E }, p); }); });
      R.push([ox, oy, dx, dy, iv]); }
    const depart = Math.max(0, R.findIndex(r => !r[4].length));   // commencer sur un rayon sans ombre : pas de couture
    for (let a = 0; a <= N; a++) { const [ox, oy, dx, dy, iv0] = R[(depart + a) % N], iv = a < N ? iv0 : [];
      const suite = [];
      for (const [d0, d1] of iv) { const k = ouvertes.findIndex(b => b && b.d0 < d1 && d0 < b.d1);
        const b = k >= 0 ? ouvertes.splice(k, 1)[0] : { pts: [] }; b.d0 = d0; b.d1 = d1; b.pts.push([ox, oy, dx, dy, d0, d1]); suite.push(b); }
      for (const b of ouvertes) finies.push(b); ouvertes.length = 0; ouvertes.push(...suite); }
    for (const b of finies) { const p = b.pts, n = p.length, near = [], far = [];
      const lisse = (k, c) => { let s = 0, w = 0; for (let m = Math.max(0, k - 2); m <= Math.min(n - 1, k + 2); m++) { const q = 3 - Math.abs(m - k); s += p[m][c] * q; w += q; } return s / w; };
      for (let k = 0; k < n; k++) { const [ox, oy, dx, dy] = p[k], d0 = lisse(k, 4), d1 = lisse(k, 5);
        near.push(ox + dx * d0, oy + dy * d0); far.push(ox + dx * d1, oy + dy * d1); }
      const poly = near; for (let k = far.length - 2; k >= 0; k -= 2) poly.push(far[k], far[k + 1]);
      if (poly.length >= 6) voile.drawPolygon(poly); } }
  voile.endFill();
}
const planifier = () => { if (!voileRAF) voileRAF = requestAnimationFrame(dessinerVoile); };
const rafraichir = () => { Sol.ver++; if (canvas.ready) canvas.perception.update({ refreshVision: true }); planifier(); };

/* ── Altitude automatique : les tokens prennent l'altitude du sol, sauf s'ils volent ── */
/* (1.2) attendre la fin du déplacement animé : une altitude écrite pendant l'animation est écrasée par la fin du mouvement */
async function finMouvement(td) { const t = td?.object; if (!t) return; try { await t.movementAnimationPromise; } catch (e) {}
  for (let n = 0; n < 50 && t.animationContexts?.size; n++) await new Promise(r => setTimeout(r, 100)); }
async function poser(td, opts = {}) { if (!game.users.activeGM?.isSelf || !td?.parent) return; await finMouvement(td); const S = solPour(td.parent, td.level ?? td._source?.level); if (!S?.actif) return;
  const gs = td.parent.grid?.size ?? canvas.grid.size, x = (opts.x ?? td.x) + td.width * gs / 2, y = (opts.y ?? td.y) + td.height * gs / 2, e = opts.elevation ?? td.elevation, g = solA(x, y, S);
  if (g === null) return;
  /* Descente à pied sous le plancher du niveau (bas d'une berge, entrée dans l'eau) : on passe au niveau du dessous, sans chute */
  const sc = td.parent, lvId = td.level ?? td._source?.level, lv = lvId ? sc.levels?.get?.(lvId) : null, bas = Number(lv?.elevation?.bottom), M = MARCHE();
  const pied = aPied(e - g, td, td.x, td.y, S); DERNIER.delete(td.id);
  if (lv && Number.isFinite(bas) && g < bas - M - 1e-3 && !vole(td) && pied) {
    const dessous = sc.levels.find(l => l !== lv && Number(l.elevation?.bottom) <= g + 1e-3 && g < Number(l.elevation?.top ?? Infinity));
    if (dessous) return td.update({ elevation: g, level: dessous.id }, { [ID]: true, animate: false }); }
  /* Remontée à pied jusqu'au plancher du niveau du dessus (haut de la berge) : on passe à ce niveau */
  const haut = Number(lv?.elevation?.top);
  if (lv && Number.isFinite(haut) && g >= haut - 1e-3 && !vole(td) && (e <= g + 1e-3 || pied)) {
    const dessus = sc.levels.find(l => l !== lv && Math.abs(Number(l.elevation?.bottom) - haut) < 1e-3 && g < Number(l.elevation?.top ?? Infinity));
    if (dessus) return td.update({ elevation: g, level: dessus.id }, { [ID]: true, animate: false }); }
  const trou = Number.isFinite(bas) && g < bas - M - 1e-3;   /* (1.2) sous le plancher sans niveau en dessous (carte sans niveaux) : on descend au fond de l'eau ou du ravin */
  if (e < g - 1e-3 || (e > g + 1e-3 && !vole(td) && (opts.creation || pied || trou))) await td.update({ elevation: g }, { [ID]: true, animate: false });   /* on monte et on descend les pentes en marchant */
}

/* ── (1.2) Sous l'eau : un token dans l'eau (peinte ou région « eau »), à la surface ou plus bas, prend l'effet « immergé » de Token Magic FX ── */
const IMMERGE = "immergé";
const effetImmerge = () => [
  { filterType: "distortion", filterId: IMMERGE, maskPath: "modules/tokenmagic/fx/assets/distortion-1.png", maskSpriteScaleX: 5, maskSpriteScaleY: 5, padding: 20,
    animated: { maskSpriteX: { active: true, speed: 0.05, animType: "move" }, maskSpriteY: { active: true, speed: 0.07, animType: "move" } } },
  { filterType: "flood", filterId: IMMERGE, time: 0, color: 0x0020bb, billowy: 0.43, tintIntensity: 0.72, glint: 0.31, scale: 70, padding: 10,
    animated: { time: { active: true, speed: 0.0006, animType: "move" } } } ];
function dansLEau(td) { const S = solPour(td.parent, td.level ?? td._source?.level); if (!S?.actif || !S.w) return false;
  const gs = td.parent.grid?.size ?? canvas.grid.size, i = Math.floor((td.x + td.width * gs / 2 - S.sx) / S.pas), j = Math.floor((td.y + td.height * gs / 2 - S.sy) / S.pas);
  if (i < 0 || j < 0 || i >= S.nx || j >= S.ny) return false; const k = j * S.nx + i; return !!S.w[k] && td.elevation <= S.h[k] + 1e-3; }
async function immerger(td) { await finMouvement(td); const TM = globalThis.TokenMagic, t = td?.object;
  if (!TM || !t || td.parent !== canvas.scene || !game.users.activeGM?.isSelf || !game.settings.get(ID, "immersion")) return;
  const veut = dansLEau(td), a = TM.hasFilterId(t, IMMERGE);
  if (veut && !a) await TM.addUpdateFilters(t, effetImmerge()); else if (!veut && a) await TM.deleteFilters(t, IMMERGE); }
let immT = null;
const toutImmerger = () => { clearTimeout(immT); immT = setTimeout(() => { for (const td of canvas.scene?.tokens ?? []) immerger(td).catch(e => console.warn(`${ID} |`, e)); }, 700); };

/* Filet de sécurité : si Foundry n'a pas chargé nos traductions (module mis à jour sans relancer le monde), on les charge nous-mêmes. */
Hooks.once("i18nInit", () => { if (!game.i18n.has("VISIONRELIEF.Behavior.pente.label")) fetch(`modules/${ID}/lang/${game.i18n.lang === "fr" ? "fr" : "en"}.json`)
  .then(r => r.json()).then(j => foundry.utils.mergeObject(game.i18n.translations, j)).catch(() => {}); });

Hooks.once("init", () => {
  const f = foundry.data.fields;
  class ReliefBehavior extends foundry.data.regionBehaviors.RegionBehaviorType {
    static defineSchema() { return {
      altitude: new f.NumberField({ required: true, nullable: false, initial: 0, label: "VISIONRELIEF.Behavior.altitude.label", hint: "VISIONRELIEF.Behavior.altitude.hint" }),
      priorite: new f.NumberField({ required: true, nullable: false, integer: true, initial: 0, label: "VISIONRELIEF.Behavior.priorite.label", hint: "VISIONRELIEF.Behavior.priorite.hint" }),
      eau: new f.BooleanField({ initial: false, label: "VISIONRELIEF.Behavior.eau.label", hint: "VISIONRELIEF.Behavior.eau.hint" }),
      pente: new f.NumberField({ required: true, nullable: false, min: 0, initial: 0, label: "VISIONRELIEF.Behavior.pente.label", hint: "VISIONRELIEF.Behavior.pente.hint" }),
      ecran: new f.BooleanField({ initial: false, label: "VISIONRELIEF.Behavior.ecran.label", hint: "VISIONRELIEF.Behavior.ecran.hint" }),
      epaisseur: new f.NumberField({ required: true, nullable: false, min: 0, initial: 5, label: "VISIONRELIEF.Behavior.epaisseur.label", hint: "VISIONRELIEF.Behavior.epaisseur.hint" }) }; }
  }
  CONFIG.RegionBehavior.dataModels[TYPE] = ReliefBehavior;
  CONFIG.RegionBehavior.typeLabels[TYPE] = "TYPES.RegionBehavior.vision-relief.relief";
  CONFIG.RegionBehavior.typeIcons[TYPE] = "fa-solid fa-mountain";
  game.settings.register(ID, "yeux", { name: "VISIONRELIEF.Settings.yeux.name", hint: "VISIONRELIEF.Settings.yeux.hint", scope: "world", config: true, type: Number, default: 1.5, onChange: () => rafraichir() });
  game.settings.register(ID, "voile", { name: "VISIONRELIEF.Settings.voile.name", hint: "VISIONRELIEF.Settings.voile.hint", scope: "world", config: true, type: Boolean, default: true, onChange: () => planifier() });
  game.settings.register(ID, "immersion", { name: "VISIONRELIEF.Settings.immersion.name", hint: "VISIONRELIEF.Settings.immersion.hint", scope: "world", config: true, type: Boolean, default: true, onChange: () => toutImmerger() });
  game.settings.register(ID, "opacite", { name: "VISIONRELIEF.Settings.opacite.name", hint: "VISIONRELIEF.Settings.opacite.hint", scope: "client", config: true, type: Number, default: 1, onChange: () => planifier() });
});

Hooks.once("setup", () => {
  const LW = globalThis.libWrapper;
  const masquer = function (wrapped, ...args) { const v = wrapped(...args); if (!v) return v; try { if (cacheParRelief(this)) return false; } catch (e) { console.warn(`${ID} |`, e); } return v; };
  const sol = function (wrapped, opts = {}) { const s = wrapped(opts); try { const pos = opts?.position ?? this._source, S = solPour(this.parent, pos.level ?? this._source?.level ?? this.level); if (!S?.actif) return s;
      const gs = this.parent?.grid?.size ?? canvas.grid.size, g = solA((pos.x ?? this.x) + (this.width ?? 1) * gs / 2, (pos.y ?? this.y) + (this.height ?? 1) * gs / 2, S), e = pos.elevation ?? this.elevation;
      if (g === null) return s;
      if (g > e + 1e-3) return { ...(s ?? {}), elevation: g, level: s?.level ?? null };   // sous le relief (on remonte une pente) : le sol est au-dessus, pas de chute
      const sc = this.parent, lv = sc?.levels?.get?.(pos.level ?? this._source?.level ?? this.level), bas = Number(lv?.elevation?.bottom), M = MARCHE();
      const plancher = Number.isFinite(bas) ? bas - M : -Infinity;   // sous le plancher du niveau, au-delà d'une marche : c'est un trou
      if (g >= plancher - 1e-3) {
        if (!vole(this) && aPied(e - g, this, pos.x, pos.y, S)) return { ...(s ?? {}), elevation: e, level: s?.level ?? null };   // pente ou marche : on descend en marchant, sans chute
        if (!s || g > s.elevation || (Number.isFinite(bas) && Math.abs(s.elevation - bas) < 1e-3)) return { ...(s ?? {}), elevation: g, level: s?.level ?? null };
        return s; }
      /* Cartes à niveaux : un relief bien plus bas que le plancher du niveau est un trou (rivière, gouffre) : on tombe sur le niveau du dessous */
      if (!vole(this) && aPied(e - g, this, pos.x, pos.y, S)) return { ...(s ?? {}), elevation: e, level: s?.level ?? null };   // on y descend en marchant : le changement de niveau se fait sans chute (voir poser)
      if (s) { const dessous = sc.levels.find(l => l !== lv && Number(l.elevation?.bottom) <= g + 1e-3 && g < Number(l.elevation?.top ?? Infinity));
        if (dessous) return { ...s, elevation: g, level: dessous }; }
      /* (1.2) Pas de niveau en dessous (carte sans niveaux) : le token descend quand même au fond de l'eau ou du ravin peint */
      if (!vole(this)) return { ...(s ?? {}), elevation: g, level: s?.level ?? null }; } catch (e) { console.warn(`${ID} |`, e); } return s; };
  /* (1.2) Un token plus bas que le sol de son niveau (dans l'eau, au fond d'un ravin peint) reste dessiné au-dessus du fond de carte :
     sans cela, sur une carte sans niveaux, il passait sous l'image. Son altitude réelle (-10 ft…) ne change pas. */
  const plancher = function (wrapped, ...args) { const v = wrapped(...args); try { const td = this.document, lv = td?.level ? td.parent?.levels?.get?.(td.level) : null, bas = Number(lv?.elevation?.bottom);
      if (this.mesh && Number.isFinite(bas) && this.mesh.elevation < bas) this.mesh.elevation = bas; } catch (e) { console.warn(`${ID} |`, e); } return v; };
  if (LW) LW.register(ID, "foundry.canvas.placeables.Token.prototype._refreshElevation", plancher, "WRAPPER");
  else { const P = foundry.canvas.placeables.Token.prototype, o = P._refreshElevation; if (o) P._refreshElevation = function (...a) { return plancher.call(this, o.bind(this), ...a); }; }
  /* D'autres modules (ex. Better Levels) remettent l'altitude d'affichage de tous les tokens à chaque rafraîchissement : on repasse après eux */
  const auPlancher = () => { for (const tk of canvas.tokens?.placeables ?? []) { try { const td = tk.document, lv = td?.level ? td.parent?.levels?.get?.(td.level) : null, bas = Number(lv?.elevation?.bottom);
      if (tk.mesh && !tk.mesh.destroyed && Number.isFinite(bas) && tk.mesh.elevation < bas) tk.mesh.elevation = bas; } catch (e) {} } };
  Hooks.once("ready", () => { Hooks.on("refreshToken", auPlancher); Hooks.on("canvasReady", () => setTimeout(auPlancher, 0)); });
  if (LW) { LW.register(ID, "foundry.canvas.placeables.Token.prototype.isVisible", masquer, "WRAPPER");
    if (CONFIG.Token.documentClass.prototype._findSupportingSurface) LW.register(ID, "CONFIG.Token.documentClass.prototype._findSupportingSurface", sol, "WRAPPER"); }
  else { const P = foundry.canvas.placeables.Token.prototype, d = Object.getOwnPropertyDescriptor(P, "isVisible");
    Object.defineProperty(P, "isVisible", { configurable: true, get() { return masquer.call(this, () => d.get.call(this)); } });
    const D = CONFIG.Token.documentClass.prototype, o = D._findSupportingSurface; if (o) D._findSupportingSurface = function (opts) { return sol.call(this, (x) => o.call(this, x), opts); }; }
});

Hooks.on("canvasReady", () => { reconstruire(); voile = null; rafraichir(); });
Hooks.on("canvasTearDown", () => { try { voile?.destroy(); } catch (e) {} voile = null; });
for (const h of ["createRegion", "updateRegion", "deleteRegion", "createRegionBehavior", "updateRegionBehavior", "deleteRegionBehavior"])
  Hooks.on(h, (doc) => { SOLS.clear(); const sc = doc.parent?.parent ?? doc.parent; if (sc && sc !== canvas.scene && doc.parent !== canvas.scene) return; setTimeout(() => { reconstruire(); rafraichir(); }, 50); });
Hooks.on("updateScene", (sc, ch) => { if (foundry.utils.hasProperty(ch, `flags.${ID}`) || ch.levels) SOLS.clear(); if (sc === canvas.scene && foundry.utils.hasProperty(ch, `flags.${ID}`)) { reconstruire(); rafraichir(); } });
const POS = new Map();   /* dernière position connue de chaque token (sur tous les postes) : distance parcourue pour juger une descente */
Hooks.on("canvasReady", () => { POS.clear(); for (const t of canvas.scene?.tokens ?? []) POS.set(t.id, { x: t.x, y: t.y }); });
Hooks.on("updateToken", (td, ch) => { if (!("x" in ch) && !("y" in ch)) return; const p = POS.get(td.id); if (p) DERNIER.set(td.id, p); POS.set(td.id, { x: td.x, y: td.y }); });
Hooks.on("createToken", (td) => POS.set(td.id, { x: td.x, y: td.y }));
Hooks.on("updateToken", (td, ch, o) => { if (td.parent !== canvas.scene) return; if (("x" in ch || "y" in ch || "elevation" in ch) && !o?.[ID]) setTimeout(() => poser(td).catch(() => {}), 400); planifier(); });
Hooks.on("createToken", (td) => { if (td.parent === canvas.scene) setTimeout(() => poser(td, { creation: true }).catch(() => {}), 400); });
Hooks.on("controlToken", () => planifier());
/* l'effet « immergé » suit le token : après l'altitude automatique, à la création, au chargement de la scène et quand le terrain change */
Hooks.on("updateToken", (td, ch) => { if ("x" in ch || "y" in ch || "elevation" in ch || "level" in ch) setTimeout(() => immerger(td).catch(() => {}), 900); });
Hooks.on("createToken", (td) => setTimeout(() => immerger(td).catch(() => {}), 1200));
Hooks.on("canvasReady", () => toutImmerger());
Hooks.on("updateScene", (sc, ch) => { if (sc === canvas.scene && foundry.utils.hasProperty(ch, `flags.${ID}`)) toutImmerger(); });
for (const h of ["createRegion", "updateRegion", "deleteRegion", "updateRegionBehavior"]) Hooks.on(h, () => toutImmerger());
Hooks.on("sightRefresh", () => planifier());
Hooks.on("refreshToken", (t) => { if (t.isPreview || t.animationContexts?.size || t._animation) planifier(); });

globalThis.visionRelief = { poser, solA, reconstruire, rafraichir, voitRelief, cacheParRelief, observateurs, oeil, ligneLibre, yeux, taille, etat: () => ({ ...Sol, h: undefined }) };
Hooks.on("canvasPan", () => planifier());   // le flou suit le zoom

/* Outils de diagnostic (console) : VisionRelief.rayon(token, x, y) → tronçons cachés le long du rayon vers (x, y) */
globalThis.VisionRelief = {
  sol: (t) => solObs(t), rafraichir: () => rafraichir(),
  grille: (scene = canvas.scene) => grille(scene), niveaux: (scene = canvas.scene) => niveauxTries(scene), cle: (scene = canvas.scene, lvId = canvas.level?.id) => cleNiveau(scene, lvId), solDuNiveau: (scene = canvas.scene, lvId = canvas.level?.id) => solPour(scene, lvId), base: (scene = canvas.scene, lvId = canvas.level?.id) => { const lv = lvId ? scene.levels?.get?.(lvId) : null, fb = lv?.getFlag?.(ID, 'base') ?? scene.getFlag(ID, 'base'); return Number(fb ?? ((scene.levels?.size ?? 1) > 1 ? (lv?.elevation?.base ?? lv?.elevation?.bottom ?? 0) : 0)) || 0; },
  voit(o, t) { const So = solObs(o), St = solObs(t); const r = {}; for (const [k, S] of [['obs', So], ['cible', St]]) { if (!S?.h) { r[k] = null; continue; } SC = S; r[k] = voitRelief(o, t); } r.memeSol = So === St; r.cache = cacheParRelief(t); return r; },
  rayon(t, x, y) { const o = observateursVoile().find(q => q.S && Math.hypot(q.x - t.center.x, q.y - t.center.y) < 1) ?? { x: t.center.x, y: t.center.y, r: Math.min(t.w, t.h) / 2 * 0.95, E: t.document.elevation + yeux(t), H: game.settings.get(ID, "yeux") * M_EN_UNITES(), S: solObs(t) };
    SC = o.S; const dx = x - o.x, dy = y - o.y, n = Math.hypot(dx, dy); return { E: o.E, H: o.H, eau: !!SC?.w?.some?.(v => v), iv: rayonCache(o.x + dx / n * o.r, o.y + dy / n * o.r, dx / n, dy / n, o.E, n * 1.5, o.H, canvas.grid.size / 2 * 0.95) }; }
};
