/* Vision en relief (Terrain Line of Sight) — v1.0.1 — licence MIT, voir LICENSE.
 * Code écrit avec l'assistance d'une IA (Claude, Anthropic), testé et validé par l'auteur.
 * Le relief défini par des régions (comportement « Relief : altitude du sol ») cache ce qui est en contrebas ou en retrait.
 * Inspiré du comportement d'Elevated Vision (caewok, https://github.com/caewok/fvtt-elevated-vision) ; code écrit à neuf, aucun extrait repris.
 * Interventions dans le moteur : deux enveloppes seulement (Token#isVisible pour masquer, et _findSupportingSurface de dnd5e pour que la
 * gravité du système pose les tokens sur le sol du relief). Sans région de relief sur la scène, rien ne change.
 */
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
    for (const b of r.behaviors) if (b.type === TYPE && !b.disabled) out.push({ r, alt: Number(b.system.altitude) || 0, prio: Number(b.system.priorite) || 0 }); }
  return out; }
function reliefs() { return reliefsDe(canvas.scene, niveauId()); }
/* Carte du sol d'une scène et d'un niveau donnés (pas forcément ceux affichés) : un token sur un autre niveau ou une autre scène
   garde son vrai sol (sinon dnd5e le croit en train de tomber). */
function construireSol(scene, lvId) {
  const L = reliefsDe(scene, lvId), S = { actif: L.length > 0, h: null, pas: 10, sx: 0, sy: 0, nx: 0, ny: 0, base: 0, min: 0 };
  if (!S.actif || !scene) return S;
  const d = scene.dimensions, gs = scene.grid?.size ?? 100; S.pas = Math.max(4, gs / 5); S.sx = d.sceneX; S.sy = d.sceneY;
  S.nx = Math.ceil(d.sceneWidth / S.pas); S.ny = Math.ceil(d.sceneHeight / S.pas);
  const multi = (scene.levels?.size ?? 1) > 1, lv = lvId ? scene.levels?.get?.(lvId) : null, fb = lv?.getFlag?.(ID, "base") ?? scene.getFlag(ID, "base");   // sol hors régions : drapeau du niveau, de la scène, sinon le bas du niveau (cartes à niveaux) ou 0
  S.base = Number(fb ?? (multi ? (lv?.elevation?.base ?? lv?.elevation?.bottom ?? 0) : 0)) || 0; S.h = new Float32Array(S.nx * S.ny).fill(S.base); S.min = S.base;
  L.sort((a, b) => a.prio - b.prio || a.alt - b.alt);   // la priorité la plus haute est appliquée en dernier : elle l'emporte
  for (const { r, alt } of L) { const tree = r.polygonTree; const bb = r.bounds ?? r.object?.bounds;
    const i0 = bb ? Math.max(0, Math.floor((bb.x - S.sx) / S.pas)) : 0, i1 = bb ? Math.min(S.nx - 1, Math.ceil((bb.right - S.sx) / S.pas)) : S.nx - 1;
    const j0 = bb ? Math.max(0, Math.floor((bb.y - S.sy) / S.pas)) : 0, j1 = bb ? Math.min(S.ny - 1, Math.ceil((bb.bottom - S.sy) / S.pas)) : S.ny - 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = S.sx + (i + 0.5) * S.pas, y = S.sy + (j + 0.5) * S.pas;
      if (tree ? tree.testPoint({ x, y }) : r.testPoint({ x, y, elevation: alt })) { S.h[j * S.nx + i] = alt; if (alt < S.min) S.min = alt; } } }
  return S;
}
const SOLS = new Map();
function solPour(scene, lvId) { if (!scene) return null; if (scene === canvas.scene && (lvId ?? null) === niveauId() && Sol.niveau === niveauId()) return Sol;
  const k = `${scene.id}|${lvId ?? ""}`; let S = SOLS.get(k); if (!S) { S = construireSol(scene, lvId); SOLS.set(k, S); } return S; }
function reconstruire() {
  SOLS.clear(); const S = canvas.ready ? construireSol(canvas.scene, niveauId()) : { actif: false, h: null };
  Object.assign(Sol, S, { niveau: niveauId() }); Sol.ver++; if (!Sol.actif) Sol.h = null;
}
function solA(x, y, S = Sol) { if (!S?.h) return null; const i = Math.floor((x - S.sx) / S.pas), j = Math.floor((y - S.sy) / S.pas);
  if (i < 0 || j < 0 || i >= S.nx || j >= S.ny) return S.base; return S.h[j * S.nx + i]; }

/* ── Hauteurs des créatures (unités de la scène) ── */
function yeux(t) { const f = t.document.getFlag(ID, "yeux"); const m = Number.isFinite(Number(f)) && f !== null && f !== undefined && f !== "" ? Number(f) : (game.settings.get(ID, "yeux") * (TAILLE[t.actor?.system?.traits?.size] ?? 1)); return m * M_EN_UNITES(); }
function taille(t) { return yeux(t) * 1.2; }   // 1,50 m d'yeux → 1,80 m de haut
function vole(t) { t = t?.document ? t : { actor: t?.actor, document: t }; const a = t.actor, mv = a?.system?.attributes?.movement ?? {}; return !!(mv.hover || (mv.speeds?.fly ?? mv.fly) > 0 && !a.statuses?.has("prone")) || a?.statuses?.has("flying") || t.document.movementAction === "fly"; }

/* ── Ligne de vue 3D : bloquée si elle passe sous le sol quelque part ── */
function oeil(o, vers) { const c = o.center, r = Math.min(o.w, o.h) / 2 * 0.95, dx = vers.x - c.x, dy = vers.y - c.y, n = Math.hypot(dx, dy) || 1, k = Math.min(r, n);
  return { x: c.x + dx / n * k, y: c.y + dy / n * k, z: o.document.elevation + yeux(o) }; }   // la créature se penche jusqu'au bord de sa case
function ligneLibre(A, B) {   // parcours exact case par case (DDA) : le segment est linéaire, son point le plus bas dans une case est à l'entrée ou à la sortie
  if (!Sol.h) return true; const dx = B.x - A.x, dy = B.y - A.y, P = Sol.pas;
  let i = Math.floor((A.x - Sol.sx) / P), j = Math.floor((A.y - Sol.sy) / P); const iB = Math.floor((B.x - Sol.sx) / P), jB = Math.floor((B.y - Sol.sy) / P);
  const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const dti = si ? Math.abs(P / dx) : Infinity, dtj = sj ? Math.abs(P / dy) : Infinity;
  let ti = si ? ((si > 0 ? (i + 1) * P + Sol.sx - A.x : A.x - (i * P + Sol.sx)) / Math.abs(dx)) : Infinity;
  let tj = sj ? ((sj > 0 ? (j + 1) * P + Sol.sy - A.y : A.y - (j * P + Sol.sy)) / Math.abs(dy)) : Infinity;
  let t0 = 0; const h = (ii, jj) => (ii < 0 || jj < 0 || ii >= Sol.nx || jj >= Sol.ny) ? Sol.base : Sol.h[jj * Sol.nx + ii];
  for (let n = 0; n < 100000; n++) { const fin = (i === iB && j === jB), t1 = fin ? 1 : Math.min(ti, tj, 1);
    const zmin = A.z + (B.z - A.z) * (B.z >= A.z ? t0 : t1);
    if (t1 > 1e-6 && t0 < 1 - 1e-6 && zmin < h(i, j) - 1e-3) return false;   // les extrémités elles-mêmes (œil, point visé) ne comptent pas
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
  const cle = `${Sol.ver}|${t.document.x},${t.document.y},${t.document.elevation}|` + obs.map(o => `${o.id}:${o.document.x},${o.document.y},${o.document.elevation}`).join(";");
  const c = cache.get(t); if (c?.cle === cle) return c.v;
  let v = true; for (const o of obs) if (sensSansVue(o, t) || voitRelief(o, t)) { v = false; break; }
  cache.set(t, { cle, v }); return v; }

/* ── Zone cachée assombrie (sol que l'observateur ne voit pas à cause du relief) ── */
// Rendu léger et net : depuis les yeux, on lance des rayons ; chaque tronçon de sol caché devient un petit quadrilatère
// (secteur entre deux rayons). Le tout est un seul dessin vectoriel noir, recalculé à chaque image pendant un déplacement ou un glisser-déposer.
let voile = null, voileRAF = null;
function effacerVoile() { if (voile) voile.clear(); }
function observateursVoile() {   // pendant un glisser-déposer, on prend la position de l'aperçu du token
  const obs = observateurs(), apercus = canvas.tokens?.preview?.children ?? [];
  return obs.map(o => { const a = apercus.find(c => c._original === o || c.id === o.id); const t = a ?? o;
    return { x: t.center.x, y: t.center.y, r: Math.min(o.w, o.h) / 2 * 0.95, E: (t.document?.elevation ?? o.document.elevation) + yeux(o), sol: (t.document?.elevation ?? o.document.elevation), H: game.settings.get(ID, "yeux") * M_EN_UNITES(), portee: o.vision?.data?.radius || Infinity }; }); }
// Intervalles cachés le long d'un rayon (parcours exact des cases du sol, DDA). Dans une case plus basse que l'œil, la pente (h−E)/d
// croît avec d : la partie cachée est [entrée, d*], d* = (h−E)/pente max ; dans une case plus haute, la pente décroît : visible ou non dès l'entrée.
function rayonCache(ox, oy, dx, dy, E, portee, Hc = 0, rT = 0) {
  const P = Sol.pas, si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, out = [];
  let i = Math.floor((ox - Sol.sx) / P), j = Math.floor((oy - Sol.sy) / P);
  const dti = Math.abs(P / (dx || 1e-12)), dtj = Math.abs(P / (dy || 1e-12));
  let ti = (si > 0 ? (i + 1) * P + Sol.sx - ox : ox - (i * P + Sol.sx)) / Math.abs(dx || 1e-12);
  let tj = (sj > 0 ? (j + 1) * P + Sol.sy - oy : oy - (j * P + Sol.sy)) / Math.abs(dy || 1e-12);
  let maxP = -Infinity, debut = -1, fin = 0, d0 = 0;
  const cacher = (a, b) => { if (b <= a + 0.5) return; if (debut < 0) debut = a; fin = b; };
  const montrer = () => { if (debut >= 0) { out.push([debut, fin]); debut = -1; } };
  for (let n = 0; n < 4000 && d0 < portee; n++) {
    if (i < 0 || j < 0 || i >= Sol.nx || j >= Sol.ny) break;
    const d1 = Math.min(ti, tj, portee), h = Sol.h[j * Sol.nx + i] + 0.05 - E;
    if (d1 > 0.5) { const a = Math.max(d0, 0.5);
      // Zone noire = là où les yeux d'une créature qui s'y tiendrait ne croisent pas ceux de l'observateur : exactement la règle des tokens.
      // (créature de taille M ; elle se penche aussi d'une demi-case vers l'observateur)
      const hT = h + Hc;   // les yeux d'une créature qui se tiendrait là
      if (maxP === -Infinity) montrer();
      else if (hT < 0) { const dV = maxP < 0 ? hT / maxP + rT : Infinity;   // visible au-delà de dV (la créature se penche aussi de rT vers l'observateur)
        if (dV <= a + 0.5) montrer(); else if (dV >= d1) cacher(a, d1); else { cacher(a, dV); montrer(); } }
      else { const dV = maxP > 0 ? hT / maxP + rT : Infinity;   // visible jusqu'à dV
        if (dV >= d1) montrer(); else if (dV <= a + 0.5) cacher(a, d1); else { montrer(); cacher(dV, d1); } }
      maxP = Math.max(maxP, h < 0 ? h / d1 : h / a); }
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
      let iv = rayonCache(ox, oy, dx, dy, o.E, portee, o.H, canvas.grid.size / 2 * 0.95);
      if (autres.length) iv = iv.filter(([d0, d1]) => { const m = (d0 + d1) / 2, p = { x: ox + dx * m, y: oy + dy * m }; p.z = solA(p.x, p.y) + 0.05 + q0H;
        return !autres.some(q => ligneLibre({ x: q.x, y: q.y, z: q.E }, p)); });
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
async function poser(td, opts = {}) { if (!game.users.activeGM?.isSelf || !td?.parent) return; const S = solPour(td.parent, td.level ?? td._source?.level); if (!S?.actif) return;
  const gs = td.parent.grid?.size ?? canvas.grid.size, x = (opts.x ?? td.x) + td.width * gs / 2, y = (opts.y ?? td.y) + td.height * gs / 2, e = opts.elevation ?? td.elevation, g = solA(x, y, S);
  if (g === null) return;
  if (e < g - 1e-3 || (e > g + 1e-3 && !vole(td) && opts.creation)) await td.update({ elevation: g }, { [ID]: true, animate: false });
}

/* Filet de sécurité : si Foundry n'a pas chargé nos traductions (module mis à jour sans relancer le monde), on les charge nous-mêmes. */
Hooks.once("i18nInit", () => { if (!game.i18n.has("VISIONRELIEF.Settings.yeux.name")) fetch(`modules/${ID}/lang/${game.i18n.lang === "fr" ? "fr" : "en"}.json`)
  .then(r => r.json()).then(j => foundry.utils.mergeObject(game.i18n.translations, j)).catch(() => {}); });

Hooks.once("init", () => {
  const f = foundry.data.fields;
  class ReliefBehavior extends foundry.data.regionBehaviors.RegionBehaviorType {
    static defineSchema() { return {
      altitude: new f.NumberField({ required: true, nullable: false, initial: 0, label: "VISIONRELIEF.Behavior.altitude.label", hint: "VISIONRELIEF.Behavior.altitude.hint" }),
      priorite: new f.NumberField({ required: true, nullable: false, integer: true, initial: 0, label: "VISIONRELIEF.Behavior.priorite.label", hint: "VISIONRELIEF.Behavior.priorite.hint" }) }; }
  }
  CONFIG.RegionBehavior.dataModels[TYPE] = ReliefBehavior;
  CONFIG.RegionBehavior.typeLabels[TYPE] = "TYPES.RegionBehavior.vision-relief.relief";
  CONFIG.RegionBehavior.typeIcons[TYPE] = "fa-solid fa-mountain";
  game.settings.register(ID, "yeux", { name: "VISIONRELIEF.Settings.yeux.name", hint: "VISIONRELIEF.Settings.yeux.hint", scope: "world", config: true, type: Number, default: 1.5, onChange: () => rafraichir() });
  game.settings.register(ID, "voile", { name: "VISIONRELIEF.Settings.voile.name", hint: "VISIONRELIEF.Settings.voile.hint", scope: "world", config: true, type: Boolean, default: true, onChange: () => planifier() });
  game.settings.register(ID, "opacite", { name: "VISIONRELIEF.Settings.opacite.name", hint: "VISIONRELIEF.Settings.opacite.hint", scope: "client", config: true, type: Number, default: 1, onChange: () => planifier() });
});

Hooks.once("setup", () => {
  const LW = globalThis.libWrapper;
  const masquer = function (wrapped, ...args) { const v = wrapped(...args); if (!v) return v; try { if (cacheParRelief(this)) return false; } catch (e) { console.warn(`${ID} |`, e); } return v; };
  const sol = function (wrapped, opts = {}) { const s = wrapped(opts); try { const pos = opts?.position ?? this._source, S = solPour(this.parent, pos.level ?? this._source?.level ?? this.level); if (!S?.actif) return s;
      const gs = this.parent?.grid?.size ?? canvas.grid.size, g = solA((pos.x ?? this.x) + (this.width ?? 1) * gs / 2, (pos.y ?? this.y) + (this.height ?? 1) * gs / 2, S), e = pos.elevation ?? this.elevation;
      if (g !== null && g <= e + 1e-3 && (!s || g > s.elevation)) return { ...(s ?? {}), elevation: g, level: s?.level ?? null };
      /* Cartes à niveaux : un relief plus bas que le plancher du niveau est un trou (rivière, gouffre) : on tombe sur le niveau du dessous */
      const sc = this.parent, lv = sc?.levels?.get?.(pos.level ?? this._source?.level ?? this.level), bas = Number(lv?.elevation?.bottom);
      if (g !== null && s && g < s.elevation - 1e-3 && Number.isFinite(bas) && g < bas - 1e-3) { const dessous = sc.levels.find(l => l !== lv && Number(l.elevation?.bottom) <= g + 1e-3 && g < Number(l.elevation?.top ?? Infinity));
        if (dessous) return { ...s, elevation: g, level: dessous }; } } catch (e) { console.warn(`${ID} |`, e); } return s; };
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
Hooks.on("updateToken", (td, ch, o) => { if (td.parent !== canvas.scene) return; if (("x" in ch || "y" in ch || "elevation" in ch) && !o?.[ID]) setTimeout(() => poser(td).catch(() => {}), 400); planifier(); });
Hooks.on("createToken", (td) => { if (td.parent === canvas.scene) setTimeout(() => poser(td, { creation: true }).catch(() => {}), 400); });
Hooks.on("controlToken", () => planifier());
Hooks.on("sightRefresh", () => planifier());
Hooks.on("refreshToken", (t) => { if (t.isPreview || t.animationContexts?.size || t._animation) planifier(); });

globalThis.visionRelief = { solA, reconstruire, rafraichir, voitRelief, cacheParRelief, observateurs, oeil, ligneLibre, yeux, taille, etat: () => ({ ...Sol, h: undefined }) };
Hooks.on("canvasPan", () => planifier());   // le flou suit le zoom
