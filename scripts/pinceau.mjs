/* Vision 3D — pinceau de terrain (interface du MJ).
   Un calque d'interaction « vision3d » : on choisit un pinceau dans la palette et on peint sur la carte.
   La peinture est rangée dans la scène (flags.vision-relief.peinture) ; le calcul de vue la lit tout seul. */
import { creerCalque, copier, tamponner, encoder, decoder, opsPinceau, PINCEAUX, PENTE, EAU, teinteHauteur, zoneValide, pinceauDeZone } from "./peinture.mjs";

const ID = "vision-relief", CALQUE = "vision3d";
const t = (k, d) => { const s = game.i18n.localize(`VISIONRELIEF.Pinceau.${k}`); return s === `VISIONRELIEF.Pinceau.${k}` ? d : s; };
const pieds = () => /^(ft|feet|foot|pi|pieds?|')$/i.test(String(canvas.scene?.grid?.units ?? "").trim());

const etat = { pinceau: "plateau", hauteurs: {}, rayon: 1, voirJoueur: false, regard: null, annuler: [], edition: null };
/* Zones créées par le MJ (réglage du monde) : on les retrouve sur toutes les cartes */
const zones = () => { try { return (game.settings.get(ID, "zones") ?? []).filter(zoneValide); } catch (e) { return []; } };
const sauverZones = (L) => game.settings.set(ID, "zones", L);
const hex = (c) => "#" + c.toString(16).padStart(6, "0");
const COUL = (id) => PINCEAUX.find(p => p.id === id).couleur;
/* couleur d'une pastille : les sols prennent la teinte de leur hauteur, comme sur la carte */
const pastille = (type, h) => type === "eau" ? COUL("eau") : type === "arbre" ? COUL("arbre") : teinteHauteur(h, pieds());
/* « Voir comme un joueur » : le token choisi devient la seule source de vision du MJ, sans changer d'outil */
function regarder(id) { etat.regard = id; for (const tk of canvas.tokens?.placeables ?? []) tk.initializeVisionSource?.();
  canvas.perception.update({ refreshVision: true, refreshLighting: true }); globalThis.VisionRelief?.rafraichir?.();
  const L = canvas[CALQUE]; if (L?.teinte) L.teinte.alpha = id ? 0.12 : 0.5; }   /* la teinte s'efface pour bien voir l'ombre */

/* ── Le calque de peinture ── */
class CalqueTerrain extends foundry.canvas.layers.InteractionLayer {
  static get layerOptions() { return foundry.utils.mergeObject(super.layerOptions, { name: CALQUE, zIndex: 950 }); }

  #trait = null; #dernier = null; #sauver = null; #rafDessin = null;

  /* Calques de travail (copies décodées) du niveau affiché, du niveau du dessous et des arbres */
  ouvrir() {
    const VR = globalThis.VisionRelief, sc = canvas.scene; this.G = VR.grille(sc);
    const N = VR.niveaux(sc), cle = VR.cle(sc), i = N.findIndex(x => x.id === cle);
    this.cle = cle; this.cleDessous = i > 0 ? N[i - 1].id : null; this.base = VR.base(sc, canvas.level?.id);
    const P = sc.getFlag(ID, "peinture") ?? {}, lire = (k) => (k && decoder(P[k], this.G.nx, this.G.ny)) || creerCalque(this.G.nx, this.G.ny);
    this.courant = lire(cle); this.dessous = this.cleDessous ? lire(this.cleDessous) : null; this.ecrans = lire("ecrans");
    this.dessiner();
  }

  async _draw(options) {
    await super._draw(options);
    this.teinte = this.addChild(new PIXI.Sprite(PIXI.Texture.EMPTY)); this.teinte.alpha = 0.5;
    this.curseur = this.addChild(new PIXI.Graphics());
    this.etiquette = this.addChild(new PIXI.Text("", { fontFamily: "Signika, sans-serif", fontSize: 22, fill: 0xffffff, stroke: 0x000000, strokeThickness: 4 }));
    /* la scène a été redessinée (changement de scène, rechargement) : la teinte repart de zéro */
    try { this._tex?.destroy(true); } catch (e) {} this._tex = null;
    this.visible = !!this.active; if (this.active) { this.hitArea = canvas.dimensions.rect; this.ouvrir(); this.ecouter(); }
  }

  _activate() {
    super._activate(); this.visible = true; this.hitArea = canvas.dimensions.rect; this.ouvrir();
    this.ecouter();
    Hooks.callAll("visionRelief.pinceau", true); Palette.ouvrir();
  }
  /* écoute de la souris sur toute la scène (rebranchée après chaque redessin : Foundry vide les écouteurs en changeant de scène) */
  ecouter() { const st = canvas.stage; for (const [e, f] of [["pointermove", this._survol], ["pointerup", this._fin], ["pointerupoutside", this._fin]]) { st.off(e, f); st.on(e, f); } }
  _deactivate() {
    super._deactivate(); this.visible = false; this._fin();
    canvas.stage.off("pointermove", this._survol); canvas.stage.off("pointerup", this._fin); canvas.stage.off("pointerupoutside", this._fin); this.curseur?.clear(); if (this.etiquette) this.etiquette.text = "";
    if (etat.regard) regarder(null); etat.voirJoueur = false;
    Palette.fermer();
  }

  /* Teinte : une image d'une case par pixel, étirée sur la scène */
  dessiner() {
    if (this.#rafDessin) return;
    this.#rafDessin = requestAnimationFrame(() => { this.#rafDessin = null;
      const { nx, ny, pas, sx, sy } = this.G, cv = this._cv ?? (this._cv = document.createElement("canvas"));
      if (cv.width !== nx || cv.height !== ny) { cv.width = nx; cv.height = ny; }
      const P = pieds(), ctx = cv.getContext("2d"), img = ctx.createImageData(nx, ny), d = img.data, col = (id) => PINCEAUX.find(p => p.id === id).couleur;
      const peindre = (k, c) => { d[k * 4] = (c >> 16) & 255; d[k * 4 + 1] = (c >> 8) & 255; d[k * 4 + 2] = c & 255; d[k * 4 + 3] = 255; };
      const C = this.courant, E = this.ecrans;
      for (let k = 0; k < nx * ny; k++) {
        if (!Number.isNaN(E.eh[k])) { peindre(k, col("arbre")); continue; }
        if (C.f[k] & PENTE) peindre(k, col("pente"));
        else if (C.f[k] & EAU) peindre(k, col("eau"));
        else if (!Number.isNaN(C.h[k])) peindre(k, teinteHauteur(C.h[k] - this.base, P));   /* plus c'est haut, plus c'est clair */
      }
      ctx.putImageData(img, 0, 0);
      if (!this._tex || this._tex.baseTexture.width !== nx || this._tex.baseTexture.height !== ny) {
        this._tex?.destroy(true); this._tex = new PIXI.Texture(new PIXI.BaseTexture(new PIXI.CanvasResource(cv), { scaleMode: PIXI.SCALE_MODES.LINEAR })); this.teinte.texture = this._tex; }
      else this._tex.baseTexture.update();
      this.teinte.position.set(sx, sy); this.teinte.width = nx * pas; this.teinte.height = ny * pas;
    });
  }

  rayonPx() { return Math.max(0.25, etat.rayon) * canvas.grid.size; }

  _survol = (event) => {
    if (!this.active) return;
    if (globalThis.VisionRelief.cle() !== this.cle) { etat.annuler.length = 0; this.ouvrir(); }   /* le niveau affiché a changé */
    const p = canvas.mousePosition, r = this.rayonPx();
    const zz = 1 / (canvas.stage.scale.x || 1); this.curseur.clear().lineStyle(2 * zz, 0xffffff, 0.9).drawCircle(p.x, p.y, r).lineStyle(1 * zz, 0x000000, 0.6).drawCircle(p.x, p.y, r + 2 * zz);
    /* hauteur sous le curseur */
    const S = globalThis.VisionRelief.solDuNiveau(); let txt = "";
    if (S?.h) { const i = Math.floor((p.x - S.sx) / S.pas), j = Math.floor((p.y - S.sy) / S.pas);
      if (i >= 0 && j >= 0 && i < S.nx && j < S.ny) { const k = j * S.nx + i, h = S.h[k] - this.base, u = canvas.scene.grid.units || "";
        txt = `${h > 0 ? "+" : ""}${Math.round(h * 10) / 10} ${u}${S.w?.[k] ? " · " + t("eauCourt", "eau") : ""}`; } }
    const z = 1 / (canvas.stage.scale.x || 1); this.etiquette.scale.set(z); this.etiquette.text = txt; this.etiquette.position.set(p.x + r + 8 * z, p.y - 14 * z);
    if (this.#trait) this.tracer(p);
  };

  _onClickLeft(event) {
    const p = canvas.mousePosition;
    if (etat.voirJoueur) { /* voir comme un joueur : la vue du token cliqué, sans quitter l'outil */
      const tok = canvas.tokens.placeables.filter(x => x.bounds.contains(p.x, p.y)).at(-1);
      regarder(tok?.id ?? null); return; }
    if (!canvas.dimensions.sceneRect.contains(p.x, p.y)) return;
    this.#trait = { avant: [copier(this.courant), this.dessous ? copier(this.dessous) : null, copier(this.ecrans)], touche: false };
    this.#dernier = null; this.tracer(p);
  }
  _onDragLeftStart() {} _onDragLeftMove() { if (this.#trait) this.tracer(canvas.mousePosition); } _onDragLeftDrop() { this._fin(); } _onDragLeftCancel() { this._fin(); }

  /* Un trait : des coups de tampon tous les demi-rayons, entre la position précédente et la nouvelle */
  tracer(p) {
    const { sx, sy, pas } = this.G, r = this.rayonPx(), pasTrait = Math.max(pas, r / 2), a = this.#dernier ?? p;
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / pasTrait));
    const z = zones().find(x => x.id === etat.pinceau), o = { base: this.base, dessous: !!this.dessous, pieds: pieds() };
    const ops = z ? opsPinceau(pinceauDeZone(z), Number(z.h), o) : opsPinceau(PINCEAUX.some(x => x.id === etat.pinceau) ? etat.pinceau : "plateau", etat.hauteurs[etat.pinceau], o);
    for (let s = (this.#dernier ? 1 : 0); s <= n; s++) { const x = a.x + (p.x - a.x) * s / n, y = a.y + (p.y - a.y) * s / n;
      const ci = (x - sx) / pas - 0.5, cj = (y - sy) / pas - 0.5, rc = r / pas;
      for (const op of ops.courant) if (tamponner(this.courant, ci, cj, rc, op)) this.#trait.touche = true;
      if (this.dessous) for (const op of ops.dessous) if (tamponner(this.dessous, ci, cj, rc, op)) this.#trait.touche = true;
      for (const op of ops.ecrans) if (tamponner(this.ecrans, ci, cj, rc, op)) this.#trait.touche = true; }
    this.#dernier = { x: p.x, y: p.y }; this.dessiner();
  }

  _fin = () => {
    if (!this.#trait) return; const tr = this.#trait; this.#trait = null; this.#dernier = null;
    if (!tr.touche) return;
    etat.annuler.push({ cle: this.cle, cleDessous: this.cleDessous, avant: tr.avant }); if (etat.annuler.length > 30) etat.annuler.shift();
    this.sauver();
  };

  sauver() { clearTimeout(this.#sauver); this.#sauver = setTimeout(() => {
    const maj = { [`flags.${ID}.peinture.${this.cle}`]: encoder(this.courant), [`flags.${ID}.peinture.ecrans`]: encoder(this.ecrans) };
    if (this.dessous && this.cleDessous) maj[`flags.${ID}.peinture.${this.cleDessous}`] = encoder(this.dessous);
    canvas.scene.update(maj).then(() => Palette.rafraichir()); }, 250); }

  annuler() {
    const u = etat.annuler.pop(); if (!u) { ui.notifications.info(t("rienAnnuler", "Rien à annuler.")); return; }
    if (u.cle !== this.cle) { etat.annuler.length = 0; ui.notifications.warn(t("autreNiveau", "Le dernier coup de pinceau était sur un autre niveau.")); return; }
    this.courant = u.avant[0]; if (u.avant[1] && this.dessous) this.dessous = u.avant[1]; this.ecrans = u.avant[2];
    this.dessiner(); this.sauver();
  }
  _onUndoKey(event) { this.annuler(); return true; }
  _onMouseWheel(event) { if (!event.altKey) return; etat.rayon = Math.min(8, Math.max(0.25, etat.rayon * (event.deltaY < 0 ? 1.15 : 1 / 1.15))); this._survol(event); Palette.rafraichir(); }
}

/* ── La palette ── */
class Palette extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "vision3d-palette", classes: ["vision3d-palette"], window: { title: "Vision 3D", icon: "fa-solid fa-mountain-sun", resizable: false }, position: { width: 330, top: 90, left: 110 } };
  static #inst = null;
  static ouvrir() { (this.#inst ??= new Palette()).render({ force: true }); }
  static fermer() { this.#inst?.close({ animate: false }); }
  static rafraichir() { if (this.#inst?.rendered) this.#inst.render(); }

  async _renderHTML() {
    const u = canvas.scene?.grid?.units || "", P = pieds(), el = document.createElement("div"); el.className = "v3d";
    const ligne = (p) => { const d = p.defaut(P), h = etat.hauteurs[p.id] ?? d, c = p.id === "plateau" || p.id === "superieur" || p.id === "ravin" ? teinteHauteur(h, P) : p.couleur;
      return `<li class="v3d-p ${etat.pinceau === p.id ? "actif" : ""}" data-p="${p.id}"><span class="v3d-c" style="background:${p.id === "gomme" ? "transparent" : hex(c)}">${p.id === "gomme" ? '<i class="fa-solid fa-eraser"></i>' : ""}</span>
        <span class="v3d-n">${t(p.id, p.id)}</span>${d === null ? `<span class="v3d-v">${t(p.id + "Info", "")}</span>` : `<input class="v3d-h" type="number" step="${P ? 1 : 0.5}" value="${h}" data-h="${p.id}" title="${t("hauteur", "Hauteur")}"><span class="v3d-u">${u}</span>`}</li>`; };
    const perso = (z) => `<li class="v3d-p v3d-z ${etat.pinceau === z.id ? "actif" : ""}" data-p="${z.id}"><span class="v3d-c" style="background:${hex(pastille(z.type, Number(z.h)))}"></span>
        <span class="v3d-n">${foundry.utils.escapeHTML(z.nom)} <button type="button" class="v3d-ed" data-ed="${z.id}" title="${t("modifier", "Modifier")}"><i class="fa-solid fa-pen"></i></button></span>
        <input class="v3d-h" type="number" step="${P ? 1 : 0.5}" value="${Number(z.h)}" data-z="${z.id}" title="${t("hauteur", "Hauteur")}"><span class="v3d-u">${u}</span></li>`;
    /* classés du plus haut au plus bas (hauteurs modifiées comprises) ; pont au ras du sol, berge juste en dessous */
    const cote = (p) => { const d = p.defaut(P); return d === null ? (p.id === "pont" ? 0 : -0.01) : Number(etat.hauteurs[p.id] ?? d); };
    const Z = zones(), E = etat.edition;
    const form = E ? `<div class="v3d-form"><input type="text" name="nom" maxlength="40" value="${foundry.utils.escapeHTML(E.nom ?? "")}" placeholder="${t("nomZone", "Nom de la zone (ex. Falaise, Toit)")}">
        <div class="v3d-ligne"><select name="type">${["sol", "eau", "arbre"].map(k => `<option value="${k}" ${E.type === k ? "selected" : ""}>${t("type_" + k, k)}</option>`).join("")}</select>
          <input type="number" name="h" step="${P ? 1 : 0.5}" value="${E.h}" title="${t("hauteur", "Hauteur")}"><span class="v3d-u">${u}</span></div>
        <div class="v3d-btn"><button type="button" data-a="enregistrer"><i class="fa-solid fa-check"></i> ${t("enregistrer", "Enregistrer")}</button>
          ${E.id ? `<button type="button" data-a="supprimer"><i class="fa-solid fa-trash"></i> ${t("supprimer", "Retirer")}</button>` : `<button type="button" data-a="fermerForm">${t("annulerForm", "Annuler")}</button>`}</div></div>`
      : `<button type="button" class="v3d-plus" data-a="nouvelle"><i class="fa-solid fa-plus"></i> ${t("nouvelleZone", "Nouvelle zone")}</button>`;
    el.innerHTML = `<p class="v3d-aide">${t("aide", "Choisissez un pinceau, puis peignez sur la carte.")}</p>
      <ul class="v3d-liste">${PINCEAUX.filter(p => p.id !== "gomme").sort((a, b) => cote(b) - cote(a)).map(ligne).join("")}</ul>
      ${Z.length ? `<p class="v3d-titre">${t("mesZones", "Mes zones")}</p><ul class="v3d-liste">${[...Z].sort((a, b) => Number(b.h) - Number(a.h)).map(perso).join("")}</ul>` : ""}
      ${form}
      <ul class="v3d-liste v3d-gomme">${ligne(PINCEAUX.find(p => p.id === "gomme"))}</ul>
      <label class="v3d-taille">${t("taille", "Taille du pinceau")} <input type="range" min="0.25" max="8" step="0.25" value="${etat.rayon}"></label>
      <div class="v3d-btn"><button type="button" data-a="annuler"><i class="fa-solid fa-rotate-left"></i> ${t("annuler", "Annuler")}</button>
        <button type="button" data-a="joueur" class="${etat.voirJoueur ? "actif" : ""}"><i class="fa-solid fa-eye"></i> ${t("joueur", "Voir comme un joueur")}</button></div>
      ${etat.voirJoueur ? `<p class="v3d-aide">${t("joueurAide", "Cliquez sur un token pour voir l'ombre depuis lui.")}</p>` : ""}`;
    return el;
  }
  _replaceHTML(result, content) { content.replaceChildren(result); }
  _onRender() {
    const el = this.element;
    el.querySelectorAll(".v3d-p").forEach(li => li.addEventListener("click", (e) => { if (e.target.closest("input, .v3d-ed")) return; etat.pinceau = li.dataset.p; if (etat.voirJoueur) { etat.voirJoueur = false; regarder(null); } this.render(); }));
    el.querySelectorAll(".v3d-h[data-h]").forEach(i => i.addEventListener("change", () => { const v = Number(i.value); if (Number.isFinite(v)) { etat.hauteurs[i.dataset.h] = v; etat.pinceau = i.dataset.h; } this.render(); }));
    /* zones créées : la hauteur modifiée est gardée pour toutes les cartes */
    el.querySelectorAll(".v3d-h[data-z]").forEach(i => i.addEventListener("change", async () => { const v = Number(i.value); if (!Number.isFinite(v)) return this.render();
      etat.pinceau = i.dataset.z; await sauverZones(zones().map(z => z.id === i.dataset.z ? { ...z, h: v } : z)); this.render(); }));
    const ouvrirEdition = (id) => { const z = zones().find(x => x.id === id); etat.edition = z ? { ...z } : { id: null, nom: "", type: "sol", h: pieds() ? 20 : 6 }; this.render(); };
    el.querySelectorAll(".v3d-ed").forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); ouvrirEdition(b.dataset.ed); }));
    el.querySelectorAll(".v3d-z").forEach(li => li.addEventListener("contextmenu", (e) => { e.preventDefault(); ouvrirEdition(li.dataset.p); }));
    el.querySelector('[data-a="nouvelle"]')?.addEventListener("click", () => ouvrirEdition(null));
    el.querySelector('[data-a="fermerForm"]')?.addEventListener("click", () => { etat.edition = null; this.render(); });
    const F = el.querySelector(".v3d-form");
    if (F) { const lire = () => ({ nom: F.querySelector('[name="nom"]').value.trim(), type: F.querySelector('[name="type"]').value, h: Number(F.querySelector('[name="h"]').value) });
      F.querySelector('[name="type"]').addEventListener("change", (e) => { const v = lire(); /* hauteur proposée selon le comportement choisi */
        if (!etat.edition.id) v.h = v.type === "eau" ? (pieds() ? -10 : -3) : v.type === "arbre" ? (pieds() ? 12 : 3.6) : (pieds() ? 20 : 6);
        Object.assign(etat.edition, v); this.render(); });
      F.querySelector('[name="nom"]').focus();
      F.querySelector('[name="nom"]').addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); F.querySelector('[data-a="enregistrer"]').click(); } });
      F.querySelector('[data-a="enregistrer"]').addEventListener("click", async () => { const v = lire();
        if (!v.nom) return ui.notifications.warn(t("nomRequis", "Donnez un nom à la zone."));
        if (!Number.isFinite(v.h)) v.h = 0;
        const L = zones(), id = etat.edition.id ?? `z${foundry.utils.randomID(8)}`, z = { id, ...v };
        await sauverZones(etat.edition.id ? L.map(x => x.id === id ? z : x) : [...L, z]); etat.edition = null; etat.pinceau = id; this.render(); });
      F.querySelector('[data-a="supprimer"]')?.addEventListener("click", async () => { const id = etat.edition.id;
        await sauverZones(zones().filter(x => x.id !== id)); if (etat.pinceau === id) etat.pinceau = "plateau"; etat.edition = null;
        ui.notifications.info(t("zoneRetiree", "Zone retirée de la palette : ce qui a déjà été peint avec elle reste sur la carte.")); this.render(); }); }
    el.querySelector(".v3d-taille input").addEventListener("input", (e) => { etat.rayon = Number(e.target.value); });
    el.querySelector('[data-a="annuler"]').addEventListener("click", () => canvas[CALQUE]?.annuler());
    el.querySelector('[data-a="joueur"]').addEventListener("click", () => { etat.voirJoueur = !etat.voirJoueur; if (!etat.voirJoueur) regarder(null); this.render(); });
  }
}

/* ── Branchement ── */
Hooks.once("setup", () => { const P = CONFIG.Token.objectClass.prototype, orig = P._isVisionSource;
  P._isVisionSource = function (...a) { if (etat.regard) return this.id === etat.regard; return orig.apply(this, a); }; });
Hooks.once("init", () => { CONFIG.Canvas.layers[CALQUE] = { group: "interface", layerClass: CalqueTerrain };
  game.settings.register(ID, "zones", { scope: "world", config: false, type: Array, default: [], onChange: () => Palette.rafraichir() });
  /* feuille de style de la palette (chargée ici pour ne rien changer au manifeste) */
  if (!document.getElementById("vision3d-css")) { const l = document.createElement("link"); l.id = "vision3d-css"; l.rel = "stylesheet"; l.href = `modules/${ID}/styles/vision3d.css`; document.head.appendChild(l); } });
Hooks.on("getSceneControlButtons", (controls) => {
  if (!game.user?.isGM) return;
  controls[CALQUE] = { name: CALQUE, order: 99, title: t("titre", "Vision 3D : peindre le terrain"), icon: "fa-solid fa-mountain-sun", layer: CALQUE, visible: true, activeTool: "peindre", onChange: (event, active) => { if (active) canvas[CALQUE]?.activate(); },
    tools: { peindre: { name: "peindre", order: 1, title: t("peindre", "Peindre le terrain"), icon: "fa-solid fa-paintbrush" } } };
});
/* Changement de niveau affiché pendant la peinture : on recharge les calques du nouveau niveau */
Hooks.on("updateScene", (sc, ch) => { const L = canvas[CALQUE]; if (sc !== canvas.scene || !L?.active) return; if (foundry.utils.hasProperty(ch, `flags.${ID}`)) return; L.ouvrir(); });
Hooks.on("canvasLevelChange", () => { const L = canvas[CALQUE]; if (L?.active) { etat.annuler.length = 0; L.ouvrir(); } });
