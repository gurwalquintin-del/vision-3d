# Vision 3D — Terrain Line of Sight for Foundry VTT V14

*[Version française plus bas](#version-française)*

Ravines and plateaus finally block sight. A character standing a few metres back from a cliff edge cannot see someone pressed against the wall below — and the ground they cannot see is shaded for them.

Built for **Foundry VTT V14** (native Regions and Scene Levels).

![With and without Vision 3D](docs/schema-en.png)

![Demo: the river comes into view as the character reaches the bridge](docs/demo.gif)

![Paint the terrain with ready-made brushes](docs/pinceau.jpg)

**[Read the user guide](GUIDE.md).** Install with the manifest `https://github.com/gurwalquintin-del/vision-3d/releases/latest/download/module.json`

**Bringing Elevated Vision back.** caewok's [*Elevated Vision*](https://github.com/caewok/fvtt-elevated-vision) brought terrain-aware sight to Foundry V11, but it has not been updated for V14. *Vision 3D* sets out to revive that experience on V14. It is a separate project, rewritten from scratch: it contains no Elevated Vision code and is not affiliated with its author.

## Features

- **Paint the terrain.** A Vision 3D button opens a palette of ready-made brushes (upper level, tree, plateau, bridge, sloping bank, water, ravine, eraser), plus your own zones (cliff, roof, floor…). Paint on the map; no settings to learn. Bridges on multi-level scenes and flat water surfaces are handled for you.
- **Paint the terrain with Regions.** Add the *Terrain: ground elevation* behaviour to any Region and set its elevation. Overlapping areas use a priority value.
- **Gentle slopes.** Give an area a slope width and its edge eases down (or up) to its elevation: riverbanks no longer behave like cliffs.
- **Water and bridges.** Mark an area as water: swimmers keep their eyes at the surface. Mark an area as a screen (bridge deck, vault): you see under it, never through it.
- **Tokens stand on the ground.** Tokens placed or moved onto a terrain area take its elevation, except flying creatures. With D&D 5e, the system's falling rules land on the terrain instead of the level floor.
- **Real 3D line of sight.** Two creatures see each other when a line between their eyes clears the terrain. Each leans to the edge of its space toward the other. The rule is symmetric: if one sees the other, the other sees it too.
- **Hidden creatures disappear** for the players who cannot see them. Walls, lights and non-sight senses (tremorsense, blindsight, truesight-like modes) are untouched.
- **Shaded hidden ground.** A smooth, soft-edged shadow covers the ground where a creature would be hidden. It updates live while a token moves or is dragged, and it matches token visibility exactly.
- **GM-friendly.** With no token selected, the GM sees everything. Scenes without terrain Regions behave exactly as before.
- **Scene Levels.** Terrain Regions bound to a level only apply on that level.
- Gridless and gridded scenes, any grid unit (feet or metres).

## Quick start

1. Easiest: click the **Vision 3D** button and paint (see the [user guide](GUIDE.md)). Or draw a Region over the lower (or higher) area — a ravine, a pit, a plateau.
2. Add the behaviour **Terrain: ground elevation** and enter the ground elevation in scene units (e.g. `-20` for a 20 ft ravine).
3. Set the scene's level bottom below the lowest ground.
4. Outside every terrain Region the ground is the scene's base elevation (0 by default; override with the scene flag `flags.vision-relief.base`).

## Settings

| Setting | Scope | Default |
|---|---|---|
| Eye height of a Medium creature (metres; other sizes scale) | World | 1.5 |
| Shade the area hidden by terrain | World | On |
| Shadow opacity (0–1) | Per player | 1 |

Per-token eye height: flag `flags.vision-relief.yeux` (metres).

## Disable

Turn the module off in *Manage Modules*, or disable/remove the terrain behaviours of a single scene.

## Known limits

- The shadow is computed for a Medium creature; for much larger or smaller creatures the edge is slightly offset.
- Height values are approximations of a creature's eyes, not a full 3D model.

## Compatibility

Foundry VTT V14 (verified 14.371). System-agnostic; extra integration with D&D 5e falling. libWrapper recommended. Tested alongside Baileywiki Better Levels and Mass Edit.

## AI disclosure

This module's code was written with the assistance of an AI (Claude, by Anthropic), then tested, tuned and validated in real play by the author.

## Support the project

Made by **Gurwal — The Dungeon’s Master**, professional French-speaking Game Master.
- Website: https://dungeonmaster.fr
- YouTube / Twitch: live D&D games — links on the website
- Patreon: *(link to add)*

## License

MIT — see `LICENSE`.

**Tip: tree canopy.** Draw each tree crown as a Region with *Screen* checked (from just below the ground up to the crown's height), and add the crown image as an overhead tile with Radial occlusion. On a multi-level scene, give these tiles an elevation above your highest level's floor, so the shadow is drawn beneath them.

---

## Version française

Les ravins et les plateaux cachent enfin ce qui est en contrebas. Un personnage à quelques mètres du bord d'une falaise ne voit pas quelqu'un plaqué contre la paroi, en bas — et le sol qu'il ne voit pas est assombri pour lui.

Conçu pour **Foundry VTT V14** (régions et niveaux natifs).

![Avec et sans Vision 3D](docs/schema-fr.png)

**[Lire le mode d'emploi](GUIDE.fr.md).** Installation avec le manifeste `https://github.com/gurwalquintin-del/vision-3d/releases/latest/download/module.json`

**Faire revivre Elevated Vision.** [*Elevated Vision*](https://github.com/caewok/fvtt-elevated-vision), de caewok, apportait une vision tenant compte du relief à Foundry V11, mais n'a pas été mis à jour pour V14. *Vision 3D* veut faire revivre cette expérience sur V14. C'est un projet distinct, réécrit entièrement : il ne contient aucun code d'Elevated Vision et n'est pas affilié à son auteur.

### Fonctions

- **Peindre le terrain** : un bouton Vision 3D ouvre une palette de pinceaux prêts à l'emploi (niveau supérieur, arbre, plateau, pont, berge en pente, eau, ravin, gomme), plus vos propres zones (falaise, toit, étage…). On peint sur la carte, sans réglage à apprendre. Les ponts sur plusieurs niveaux et la surface plate de l'eau sont gérés tout seuls.
- **Les pentes douces** : donnez une largeur de pente à une zone et son bord descend (ou monte) en douceur jusqu'à son altitude : une berge ne se comporte plus comme une falaise.
- **L'eau et les ponts** : une zone marquée « Eau » fait nager les créatures, les yeux au ras de l'eau ; une zone « Écran » (tablier de pont, voûte) laisse voir dessous, jamais au travers.
- **Le relief se peint avec des régions** : comportement *Relief : altitude du sol*, avec une priorité quand des zones se chevauchent.
- **Les tokens se posent sur le sol**, sauf ceux qui volent. Avec D&D 5e, la chute du système s'arrête sur le relief.
- **Vraie ligne de vue en 3D**, d'yeux à yeux, chaque créature se penchant au bord de sa case. La règle est réciproque.
- **Les créatures cachées disparaissent** pour les joueurs qui ne les voient pas. Murs, lumières et sens autres que la vue ne changent pas.
- **Zone d'ombre lisse et floue** sur le sol où une créature serait cachée, rafraîchie en direct pendant un déplacement ou un glisser-déposer, et qui coïncide exactement avec la visibilité des tokens.
- **Pour le MJ** : sans token sélectionné, il voit tout. Une scène sans relief fonctionne comme avant.
- **Niveaux de scène** : une région de relief liée à un niveau ne compte que sur ce niveau.
- Scènes avec ou sans grille, en pieds ou en mètres.

### Prise en main

1. Le plus simple : cliquez sur le bouton **Vision 3D** et peignez (voir le [mode d'emploi](GUIDE.fr.md)). Ou dessinez une région sur la zone plus basse (ou plus haute) : ravin, fosse, plateau.
2. Ajoutez le comportement **Relief : altitude du sol** et indiquez l'altitude dans l'unité de la scène (ex. `-20` pour un ravin de 6 m en pieds).
3. Réglez le bas du niveau de la scène sous le sol le plus bas.
4. Hors des régions, le sol est à l'altitude de base de la scène (0 par défaut ; drapeau `flags.vision-relief.base`).

### Désactiver

Décochez le module dans *Gérer les modules*, ou désactivez les comportements de relief d'une scène.

### Transparence sur l'IA

Le code de ce module a été écrit avec l'assistance d'une IA (Claude, d'Anthropic), puis testé, ajusté et validé en jeu par l'auteur.

### Soutenir le projet

Par **Gurwal — The Dungeon’s Master**, MJ professionnel : https://dungeonmaster.fr — parties en direct sur YouTube et Twitch.

**Astuce : le couvert des arbres.** Dessinez chaque cime comme une région avec l'option *Écran* (d'un peu sous le sol jusqu'à la hauteur de l'arbre) et posez l'image de la cime en tuile haute avec l'occultation Radiale. Sur une carte à plusieurs niveaux, donnez à ces tuiles une élévation supérieure au plancher du niveau le plus haut, pour que l'ombre passe dessous.
