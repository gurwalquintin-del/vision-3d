# User guide — Vision 3D

*[Version française](GUIDE.fr.md)*

Vision 3D makes line of sight follow the terrain in Foundry VTT V14. You describe the ground of the map with Regions, and the module does the rest: tokens stand on the ground, creatures hidden by a cliff, a riverbank or a tree disappear for players, and the ground they cannot see is shaded for them.

![With and without Vision 3D](docs/schema-en.png)

## 1. Install the module

1. In Foundry, open **Add-on Modules › Install Module**.
2. Search for **Vision 3D**, or paste this manifest into the *Manifest URL* field:
   `https://github.com/gurwalquintin-del/vision-3d/releases/latest/download/module.json`
3. In your world, enable the module in **Manage Modules**. libWrapper is recommended.

## 2. How it works, in one minute

- **The ground**: outside every Region, it sits at the scene's base elevation (0 by default). A terrain Region changes the ground elevation beneath it.
- **Eyes**: a Medium creature's eyes are 1.5 m (5 ft) above its feet. Other sizes scale.
- **Sight**: two creatures see each other when a line between their eyes clears the ground and passes beside screens (bridges, foliage). Each leans to the edge of its space.
- **Reciprocity**: if I can see you, you can see me. A creature hidden by a Stealth check stays hidden, as usual.
- **Shadow**: the ground where a creature would be hidden is shaded for the player, live as tokens move.

## 3. Paint the terrain (the easy way)

1. In the left toolbar, click the **Vision 3D** button (a mountain). A small palette opens.
![The brush palette and a painted map](docs/pinceau.jpg)

2. Pick a brush, then paint on the map while holding the mouse button. **Alt + wheel** changes the brush size.
3. That's it: sight follows the terrain as soon as you release the button.

| Brush | What it does | Default height |
|---|---|---|
| Upper level | An upper floor, a roof, a cliff top | +20 ft |
| Tree / bush | Foliage: you see its crown and the side facing you, and it hides what is behind it, on every level | 12 ft |
| Plateau / boulder | Ground higher than the level's ground | +10 ft |
| Bridge | The deck (the part you walk on), at ground level. On a multi-level scene, the underside of the bridge is added to the level below automatically | — |
| Sloping bank | A gentle slope between whatever is higher and lower around it (bank, embankment) | — |
| Water (river, lake) | Water you swim in, flat surface | −10 ft |
| Ravine / pit | Lower ground, no water: hole, ditch, pit | −20 ft |
| Eraser | Removes what was painted there | — |

- Brushes are sorted from highest to lowest. Change a height by clicking its value in the palette. It is measured from the ground of the level shown.
- **+ New zone** creates your own brush: a name (Cliff, Roof, Floor…), a behaviour (ground, water or foliage) and a height. Your zones appear under "My zones", on every map of the world. The pen icon (or a right-click) edits them; removing a zone keeps what was painted with it.
- The tint follows height: the higher, the lighter; the deeper, the darker.
- **Undo** (or Ctrl+Z) reverts the last brush stroke.
- **See as a player**: then click a token to see the terrain shadow from it, without leaving the tool.
- You always paint on the **level shown**; what you paint is also seen from the levels above.
- The colour tint is only shown to the GM, while painting.

## 4. Going further: Regions

Terrain Regions are still available for a precise shape or fine tuning. Painting goes on top of them.

### Basic terrain

1. Draw a **Region** over the lower or higher area: a ravine, a pit, a plateau, a boulder.
2. Add the **Terrain: ground elevation** behaviour.
3. Enter the **Ground elevation** in scene units: `-20` for a 20 ft ravine, `10` for a 10 ft boulder.
4. When two Regions overlap (a boulder on a plateau), give a higher **Priority** to the one that should win.
5. Check that the scene level's bottom is below the lowest ground.

### Region options

| Option | What it does | Example |
|---|---|---|
| Ground elevation | Height of the ground in the area | `-10` for a riverbed |
| Priority | Settles overlapping areas | `2` for a boulder on a plateau at `1` |
| Gentle slope (width) | The edge eases down instead of dropping. `0` = cliff | `15` for a sloping bank |
| Water (swim) | Creatures swim, eyes at the surface | A river, a lake |
| Screen | The area does not change the ground: it is a hanging slab between the elevation and the elevation plus its thickness. You see under it, never through it | The underside of a bridge, a vault, foliage |
| Screen thickness | Height of the slab | `6` for a bridge deck |

### Quick recipes

| Feature | Region | Settings |
|---|---|---|
| Ravine | The ravine floor | Elevation `-20` |
| Plateau or boulder | Its top | Elevation `10`, priority `2` if it sits on another area |
| Sloping bank | The bank | Elevation of the bottom, gentle slope `15` |
| River | The riverbed | Elevation `-10`, *Water* checked |
| Bridge | The deck, on the bank level | Elevation `0`, priority `2` |
| Under the bridge | The deck, on the river level | Screen, elevation `-6`, thickness `6` |
| Tree or bush | The crown | Screen, from just below the ground up to the crown's height |

**The top of a screen is the surface people walk on.** For a bridge, elevation plus thickness should land on the deck, not above it. Otherwise a character standing on the bridge has its eyes behind an invisible lip and cannot see the river in the distance.

**Trees.** Add the crown image as an overhead tile with *Radial* occlusion. On a multi-level scene, give these tiles an elevation above the highest level's floor, so the shadow is drawn beneath the crowns.

### Multi-level scenes

- A terrain Region bound to a level only applies on that level.
- So repeat the terrain on every level it is seen from. For example, the river at `-10` on both the bank level and the clifftop level.
- A creature walking down a bank moves to the level below without falling, and back up the same way.

## 5. Tokens

- **Standing on the ground**: a token placed or moved onto a terrain area takes its elevation. Flying creatures are left alone.
- **Swimming**: in water, a creature keeps its eyes at the surface. It sees less far and is harder to see.
- **Underwater**: with Token Magic FX, a token in water gets an animated water effect, removed when it leaves or flies above.
- **Below the level's ground** (in water, at the bottom of a ravine): the token stays drawn above the map, even on a map without levels, and walks down into it on its own.
- **Falling (D&D 5e)**: walking down a slope is never a fall. A real drop (a cliff, a gap in a bridge) triggers the system's fall, with its damage card in chat.
- **Eye height**: for a specific creature, set the flag `flags.vision-relief.yeux`, in metres.

## 6. At the table

- **The GM** sees everything when no token is selected. With a token selected, the GM sees exactly what that token sees.
- **Players** see the terrain shadow around their characters, and hidden creatures disappear for them.
- **Senses other than sight** (tremorsense, blindsight…) are not affected by terrain.

## 7. Settings

| Setting | Scope | Default |
|---|---|---|
| Eye height of a Medium creature (m) | World | 1.5 |
| Shade the area hidden by terrain | World | On |
| Shadow opacity (0–1) | Each player | 1 |
| "Underwater" effect (Token Magic FX) | World | On |

## 8. Troubleshooting

| What you see | What to check |
|---|---|
| No shadow, everyone sees everything | Is *Token Vision* enabled in the scene configuration? |
| From a bridge, you cannot see the river in the distance | The bridge screen rises above the deck: lower its thickness. |
| A token "falls" while walking down a bank | Give the bank a gentle slope. |
| The shadow is drawn over the tree crowns | Raise the crown tiles' elevation above the highest level. |
| A terrain area does not count on a level | The Region is not bound to that level: add a copy of it on that level. |

## 9. Known limits

- The shadow edge is computed for a Medium creature. For much larger or smaller creatures it is slightly offset.
- Across levels, the shadow follows the level of the creature looking.
- Heights approximate a creature's eyes; this is not a full 3D model.
