import { test } from "node:test";
import assert from "node:assert/strict";
import { creerCalque, tamponner, encoder, decoder, vide, appliquerCalques, opsPinceau, PINCEAUX } from "../scripts/peinture.mjs";

const sol = (nx, ny, base = 0) => ({ nx, ny, pas: 10, sx: 0, sy: 0, base, min: base, h: new Float32Array(nx * ny).fill(base), w: new Uint8Array(nx * ny), eb: null, eh: null });

test("tamponner: un disque touche exactement les cases du rayon", () => {
  const c = creerCalque(11, 11);
  const bb = tamponner(c, 5, 5, 2, { type: "sol", h: 10 });
  assert.deepEqual(bb, { i0: 3, j0: 3, i1: 7, j1: 7 });
  assert.equal(c.h[5 * 11 + 5], 10); assert.equal(c.h[5 * 11 + 7], 10);
  assert.ok(Number.isNaN(c.h[7 * 11 + 7]), "coin hors du disque");
  assert.ok(Number.isNaN(c.h[0]));
});

test("tamponner: hors de la grille ne plante pas et renvoie null", () => {
  const c = creerCalque(5, 5);
  assert.equal(tamponner(c, -20, -20, 2, { type: "sol", h: 1 }), null);
});

test("gomme: remet les cases à vide", () => {
  const c = creerCalque(5, 5);
  tamponner(c, 2, 2, 1, { type: "eau", h: -10 });
  tamponner(c, 2, 2, 1, { type: "ecran", eb: -6, eh: 0 });
  tamponner(c, 2, 2, 5, { type: "gomme" });
  assert.ok(vide(c));
});

test("encoder puis decoder redonne le même calque", () => {
  const c = creerCalque(20, 7);
  tamponner(c, 4, 3, 2, { type: "sol", h: 12.5 });
  tamponner(c, 12, 3, 3, { type: "eau", h: -10 });
  tamponner(c, 16, 2, 1, { type: "pente" });
  tamponner(c, 8, 5, 1, { type: "ecran", eb: -0.5, eh: 12 });
  const d = decoder(encoder(c), 20, 7);
  assert.deepEqual([...d.f], [...c.f]);
  for (let k = 0; k < c.h.length; k++) { assert.equal(Number.isNaN(d.h[k]), Number.isNaN(c.h[k])); if (!Number.isNaN(c.h[k])) assert.equal(d.h[k], c.h[k]); }
  for (let k = 0; k < c.eh.length; k++) if (!Number.isNaN(c.eh[k])) { assert.equal(d.eh[k], c.eh[k]); assert.equal(d.eb[k], c.eb[k]); }
});

test("decoder: taille différente → recadré sur la partie commune", () => {
  const c = creerCalque(10, 10); tamponner(c, 1, 1, 0, { type: "sol", h: 5 }); tamponner(c, 9, 9, 0, { type: "sol", h: 7 });
  const d = decoder(encoder(c), 12, 8);
  assert.equal(d.nx, 12); assert.equal(d.ny, 8);
  assert.equal(d.h[1 * 12 + 1], 5);
  assert.ok(Number.isNaN(d.h[7 * 12 + 9]));
});

test("decoder: texte illisible → null", () => {
  assert.equal(decoder("xyz", 5, 5), null);
  assert.equal(decoder(undefined, 5, 5), null);
  assert.equal(decoder({ a: 1 }, 5, 5), null);
});

test("appliquerCalques: sol, eau et écrans", () => {
  const S = sol(5, 5); const c = creerCalque(5, 5);
  tamponner(c, 1, 1, 0, { type: "sol", h: 10 }); tamponner(c, 3, 3, 0, { type: "eau", h: -10 });
  const e = creerCalque(5, 5); tamponner(e, 2, 2, 0, { type: "ecran", eb: -0.5, eh: 12 });
  const n = appliquerCalques(S, [c], e);
  assert.ok(n > 0);
  assert.equal(S.h[6], 10); assert.equal(S.h[18], -10); assert.equal(S.w[18], 1); assert.equal(S.min, -10);
  assert.equal(S.eb[12], -0.5); assert.equal(S.eh[12], 12);
});

test("appliquerCalques: le calque du dessus l'emporte", () => {
  const S = sol(3, 1); const a = creerCalque(3, 1), b = creerCalque(3, 1);
  tamponner(a, 1, 0, 0, { type: "eau", h: -10 }); tamponner(b, 1, 0, 0, { type: "sol", h: 0 });
  appliquerCalques(S, [a, b], null);
  assert.equal(S.h[1], 0); assert.equal(S.w[1], 0);
});

test("pente peinte: interpolée entre le haut et le bas, sans NaN", () => {
  const S = sol(12, 1, 0); const c = creerCalque(12, 1);
  for (let i = 8; i < 12; i++) tamponner(c, i, 0, 0, { type: "eau", h: -10 });
  for (let i = 3; i < 8; i++) tamponner(c, i, 0, 0, { type: "pente" });
  appliquerCalques(S, [c], null);
  const v = [...S.h.slice(3, 8)];
  for (let i = 1; i < v.length; i++) assert.ok(v[i] < v[i - 1], "décroissante");
  assert.ok(v[0] < 0 && v[4] > -10);
  assert.equal(S.h[9], -10); assert.equal(S.w[9], 1);
});

test("pente sans bas: garde le sol, pas de NaN", () => {
  const S = sol(6, 1, 0); const c = creerCalque(6, 1);
  for (let i = 2; i < 5; i++) tamponner(c, i, 0, 0, { type: "pente" });
  appliquerCalques(S, [c], null);
  for (const x of S.h) assert.ok(Number.isFinite(x)); assert.equal(S.h[3], 0);
});

test("pinceau pont: sol au tablier ici, écran dessous", () => {
  const o = opsPinceau("pont", null, { base: 0, dessous: true, pieds: true });
  assert.deepEqual(o.courant, [{ type: "sol", h: 0 }]);
  assert.deepEqual(o.dessous, [{ type: "ecran", eb: -6, eh: 0 }]);
  assert.deepEqual(o.ecrans, []);
  const s = opsPinceau("pont", null, { base: 0, dessous: false, pieds: true });
  assert.deepEqual(s.dessous, []);
});

test("pinceau arbre: écran du sol à la hauteur, sur tous les niveaux", () => {
  const o = opsPinceau("arbre", 12, { base: 0, dessous: true, pieds: true });
  assert.deepEqual(o.ecrans, [{ type: "ecran", eb: -0.5, eh: 12 }]);
  assert.deepEqual(o.courant, []);
});

test("pinceau gomme: efface ici, l'écran de pont dessous et les arbres", () => {
  const o = opsPinceau("gomme", null, { base: 0, dessous: true, pieds: true });
  assert.deepEqual(o.courant, [{ type: "gomme" }]); assert.deepEqual(o.dessous, [{ type: "gomme-ecran" }]); assert.deepEqual(o.ecrans, [{ type: "gomme" }]);
});

test("valeurs par défaut en pieds et en mètres", () => {
  const P = Object.fromEntries(PINCEAUX.map(p => [p.id, p]));
  assert.equal(P.plateau.defaut(true), 10); assert.equal(P.ravin.defaut(true), -20); assert.equal(P.eau.defaut(true), -10); assert.equal(P.arbre.defaut(true), 12);
  assert.equal(P.plateau.defaut(false), 3); assert.equal(P.ravin.defaut(false), -6); assert.equal(P.eau.defaut(false), -3); assert.equal(P.arbre.defaut(false), 3.6);
  const m = opsPinceau("pont", null, { base: 0, dessous: true, pieds: false });
  assert.deepEqual(m.dessous, [{ type: "ecran", eb: -1.8, eh: 0 }]);
});

import { teinteHauteur, zoneValide, pinceauDeZone } from "../scripts/peinture.mjs";
test("teinte : plus haut = plus clair, plus profond = plus sombre", () => {
  const lum = (c) => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);
  assert.ok(lum(teinteHauteur(30)) > lum(teinteHauteur(10)));
  assert.ok(lum(teinteHauteur(-30)) < lum(teinteHauteur(-10)));
  assert.equal(teinteHauteur(0), 0x8e7cc3);
  assert.equal(teinteHauteur(3, false), teinteHauteur(3 / 0.3048, true));
});
test("zones créées : validation et pinceau équivalent", () => {
  assert.ok(zoneValide({ id: "z1", nom: "Falaise", type: "sol", h: 30 }));
  assert.ok(!zoneValide({ id: "z1", nom: " ", type: "sol", h: 30 }));
  assert.ok(!zoneValide({ id: "z1", nom: "X", type: "lave", h: 0 }));
  assert.equal(pinceauDeZone({ type: "sol" }), "plateau");
  assert.equal(pinceauDeZone({ type: "eau" }), "eau");
});
test("niveau supérieur : sol à +20 ft par défaut", () => {
  const o = opsPinceau("superieur", undefined, { base: 0, pieds: true });
  assert.deepEqual(o.courant, [{ type: "sol", h: 20 }]);
});
