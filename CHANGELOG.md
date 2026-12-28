# Changelog

## 1.1.0 — 2026-12-28

- **Terrain brush.** A new *Vision 3D* button (GM only) opens a palette of ready-made brushes: plateau, ravine, sloping bank, water, bridge, tree, eraser. Paint on the map; heights default to sensible values and can be changed in one click. Undo (Ctrl+Z), Alt + wheel for brush size, and *See as a player* to check the shadow from any token without leaving the tool.
- Bridges painted on a multi-level scene write the deck on the level shown and its underside on the level below. Water stays flat; slopes ease between the ground around them.
- Painting is stored in the scene and goes on top of terrain Regions, which keep working as before.

## 1.0.5 — 2026-12-28

- The GitHub repository is now **vision-3d** (old links redirect). The package id `vision-relief` does not change.
- New user guide, in English (GUIDE.md) and French (GUIDE.fr.md), with an illustrated before/after diagram.
- The *Screen thickness* hint now says that the top of a screen is the walking surface: a bridge screen that rose above the deck used to hide the river from characters standing on the bridge.

## 1.0.4 — 2026-12-28

- The module is renamed **Vision 3D** (formerly *Vision en relief*). The package id `vision-relief` does not change: existing installs and manifest links keep working and update normally.
- Fix: terrain shadows now reach as far as a creature can see in light. A creature with darkvision (for example 60 ft) used to get terrain shadows only within its darkvision range, so in a lit scene it could see over trees and banks beyond that range.

## 1.0.3 — 2026-12-28
- Slopes stop at the water's edge: the water surface stays flat, so a creature in the water is never buried under the slope.
- Walking down or up a slope is never a fall, whatever its length, as long as the ground is continuous along the path. Real drops (a cliff, a gap in a bridge) still fall, with D&D 5e fall damage.
- Scene Levels: walking down a riverbank moves the token to the level below (and back up at the top of the bank), without a fall.

## 1.0.2 — 2026-12-28
- Water: a terrain area can be marked as water. A non-flying creature there swims, with its eyes just above the surface: it sees less far and is harder to see.
- Screens: a terrain area can be a suspended slab (bridge deck, vault) with a thickness. Sight and movement pass beneath it, but not through it, for tokens and for the shadow.
- Gentle slopes: a terrain area can ease from its edge to its elevation over a chosen width (riverbank, embankment). Tokens walk up and down slopes and small steps (up to 5 ft) without falling.
- Shadow: a creature's own patch of ground no longer hides it (the shadow on water and low ground now matches token visibility).
- Reciprocity across levels: between two levels, the line of sight must be clear in the terrain of both, so if you see a token it always sees you (unless it is hidden by a Stealth check).
- Scene Levels: sight and shadow are computed with the terrain of each viewer's own level.

## 1.0.1 — 2026-12-28
- Scene Levels: each token now uses the terrain of its own level and scene, even when another level or scene is displayed (no more false "Falling" status on tokens elsewhere).
- Scene Levels: terrain lower than the level floor (a river, a chasm) is a hole — a token stepping into it falls to the level below, with D&D 5e fall damage.
- Scene Levels: tokens on another visible level are judged with the viewer's terrain, and the shadow is drawn above every visible level.
- README: the module's goal is now stated — reviving caewok's Elevated Vision experience on V14.

## 1.0.0 — 2026-12-27
First public release.
- Terrain Region behaviour (ground elevation + priority), Scene Levels aware.
- Automatic token elevation; D&D 5e falling lands on terrain.
- Symmetric eye-to-eye 3D line of sight; hidden tokens disappear for players.
- Smooth soft-edged shadow on hidden ground, live while moving or dragging, matching token visibility.
- French and English localisation.
