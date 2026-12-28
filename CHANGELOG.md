# Changelog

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
