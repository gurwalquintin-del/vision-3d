# Mode d'emploi — Vision 3D

*[English version](GUIDE.md)*

Vision 3D fait suivre le relief à la ligne de vue dans Foundry VTT V14. Vous décrivez le sol de la carte avec des régions, et le module s'occupe du reste : les tokens se posent sur le sol, les créatures cachées par une falaise, une berge ou un arbre disparaissent pour les joueurs, et le sol qu'ils ne voient pas est assombri pour eux.

![Avec et sans Vision 3D](docs/schema-fr.png)

## 1. Installer le module

1. Dans Foundry, ouvrez **Modules complémentaires › Installer un module**.
2. Cherchez **Vision 3D**, ou collez ce manifeste dans le champ *URL du manifeste* :
   `https://github.com/gurwalquintin-del/vision-3d/releases/latest/download/module.json`
3. Dans votre monde, activez le module dans **Gérer les modules**. libWrapper est recommandé.

## 2. Le principe en une minute

- **Le sol** : hors de toute région, il est à l'altitude de base de la scène (0 par défaut). Une région de relief change l'altitude du sol sous elle.
- **Les yeux** : une créature de taille M a les yeux à 1,50 m au-dessus de ses pieds. Les autres tailles sont proportionnelles.
- **La vue** : deux créatures se voient si une ligne entre leurs yeux passe au-dessus du sol et à côté des écrans (ponts, feuillages). Chacune se penche jusqu'au bord de sa case.
- **La réciprocité** : si je te vois, tu me vois. Une créature cachée par un jet de Discrétion reste cachée, comme d'habitude.
- **L'ombre** : le sol où une créature serait cachée est assombri pour le joueur, en direct pendant les déplacements.

## 3. Peindre le terrain (le plus simple)

1. Dans la barre d'outils de gauche, cliquez sur le bouton **Vision 3D** (une montagne). Une petite palette s'ouvre.
![La palette du pinceau et une carte peinte](docs/pinceau.jpg)

2. Choisissez un pinceau, puis peignez sur la carte en maintenant le clic. **Alt + molette** change la taille du pinceau.
3. C'est tout : la vue suit le relief dès que vous relâchez le clic.

| Pinceau | Ce qu'il fait | Hauteur par défaut |
|---|---|---|
| Niveau supérieur | Un étage, un toit, le haut d'une falaise | +20 ft |
| Arbre / buisson | Un feuillage : on voit sa cime et sa face, il cache ce qui est derrière, sur tous les niveaux | 12 ft |
| Plateau / rocher | Un sol plus haut que le sol du niveau | +10 ft |
| Pont | Le tablier (la partie sur laquelle on marche), au niveau du sol. Sur une carte à plusieurs niveaux, le dessous du pont est ajouté tout seul au niveau du dessous | — |
| Berge en pente | Une pente douce entre ce qui est plus haut et plus bas autour (berge, talus) | — |
| Eau (rivière, lac) | De l'eau où l'on nage, surface plate | −10 ft |
| Ravin / fosse | Un sol plus bas, sans eau : trou, fossé, fosse | −20 ft |
| Gomme | Efface ce qui a été peint à cet endroit | — |

- Les pinceaux sont classés du plus haut au plus bas. La hauteur se change d'un clic sur la valeur, dans la palette. Elle est comptée depuis le sol du niveau affiché.
- **+ Nouvelle zone** crée votre propre pinceau : un nom (Falaise, Toit, Étage…), un comportement (sol, eau ou feuillage) et une hauteur. Vos zones apparaissent sous « Mes zones », sur toutes les cartes du monde. Le crayon (ou un clic droit) les modifie ; retirer une zone ne retire pas ce qui a été peint avec elle.
- La teinte suit la hauteur : plus c'est haut, plus c'est clair ; plus c'est profond, plus c'est sombre.
- **Annuler** (ou Ctrl+Z) défait le dernier coup de pinceau.
- **Voir comme un joueur** : cliquez ensuite sur un token pour voir l'ombre du relief depuis lui, sans quitter l'outil.
- On peint toujours sur le **niveau affiché** ; ce qu'on peint se voit aussi depuis les niveaux du dessus.
- La teinte colorée n'apparaît que pour le MJ, pendant qu'il peint.

## 4. Pour aller plus loin : les régions

Les régions de relief restent disponibles pour une forme précise ou un réglage fin. La peinture passe par-dessus.

### Le relief de base

1. Dessinez une **région** sur la zone plus basse ou plus haute : ravin, fosse, plateau, rocher.
2. Ajoutez-lui le comportement **Relief : altitude du sol**.
3. Indiquez l'**Altitude du sol**, dans l'unité de la scène : `-20` pour un ravin de 20 ft, `10` pour un rocher de 10 ft.
4. Si deux régions se chevauchent (un rocher dans un plateau), donnez une **Priorité** plus haute à celle qui doit l'emporter.
5. Vérifiez que le bas du niveau de la scène est sous le sol le plus bas.

### Les options de la région

| Option | À quoi elle sert | Exemple |
|---|---|---|
| Altitude du sol | Hauteur du sol dans la zone | `-10` pour le lit d'une rivière |
| Priorité | Départage les zones qui se chevauchent | `2` pour un rocher posé sur un plateau à `1` |
| Pente douce (largeur) | Le bord descend en douceur au lieu de tomber à pic. `0` = falaise | `15` pour une berge en pente |
| Eau (on y nage) | Les créatures nagent, les yeux au ras de l'eau | Une rivière, un lac |
| Écran | La zone ne change pas le sol : c'est une dalle suspendue, entre l'altitude et l'altitude plus l'épaisseur. On voit dessous, jamais au travers | Le dessous d'un pont, une voûte, un feuillage |
| Épaisseur de l'écran | Hauteur de la dalle | `6` pour un tablier de pont |

### Recettes rapides

| Élément | Région | Réglages |
|---|---|---|
| Ravin | Le fond du ravin | Altitude `-20` |
| Plateau ou rocher | Le dessus | Altitude `10`, priorité `2` s'il est posé sur une autre zone |
| Berge en pente | La berge | Altitude du bas, pente douce `15` |
| Rivière | Le lit | Altitude `-10`, case *Eau* cochée |
| Pont | Le tablier, au niveau des berges | Altitude `0`, priorité `2` |
| Dessous du pont | Le tablier, au niveau de la rivière | Écran, altitude `-6`, épaisseur `6` |
| Arbre ou buisson | La cime | Écran, d'un peu sous le sol jusqu'à la hauteur de la cime |

**Le haut d'un écran est la surface où l'on marche.** Pour un pont, l'altitude plus l'épaisseur doit tomber au niveau du tablier, pas au-dessus. Sinon, un personnage debout sur le pont a les yeux derrière un rebord invisible et ne voit plus la rivière au loin.

**Les arbres.** Posez l'image de la cime en tuile haute avec l'occultation *Radiale*. Sur une carte à plusieurs niveaux, donnez à ces tuiles une élévation supérieure au plancher du niveau le plus haut, pour que l'ombre passe sous les cimes.

### Les cartes à plusieurs niveaux

- Une région de relief liée à un niveau ne compte que sur ce niveau.
- Reproduisez donc le relief sur chaque niveau d'où on le voit. Par exemple, la rivière à `-10` sur le niveau des berges et sur celui du sommet des falaises.
- Une créature qui descend une berge à pied passe au niveau du dessous sans tomber, et remonte de la même façon.

## 5. Les tokens

- **Posés sur le sol** : un token posé ou déplacé sur une zone de relief prend son altitude. Les créatures qui volent ne sont pas touchées.
- **Nage** : dans l'eau, une créature garde les yeux au ras de la surface. Elle voit moins loin et on la voit moins.
- **Sous l'eau** : avec Token Magic FX, un token dans l'eau prend un effet d'eau animé, qui disparaît quand il en sort ou vole au-dessus.
- **Plus bas que le sol du niveau** (dans l'eau, au fond d'un ravin) : le token reste dessiné par-dessus la carte, même sur une carte sans niveaux, et y descend tout seul en marchant.
- **Chutes (D&D 5e)** : marcher sur une pente n'est jamais une chute. Un vrai vide (falaise, trou dans un pont) déclenche la chute du système, avec sa carte de dégâts dans le chat.
- **Hauteur des yeux** : pour une créature particulière, réglez le drapeau `flags.vision-relief.yeux`, en mètres.

## 6. En partie

- **Le MJ** voit tout quand aucun token n'est sélectionné. En sélectionnant un token, il voit exactement ce que voit ce token.
- **Les joueurs** voient l'ombre du relief autour de leurs personnages, et les créatures cachées disparaissent pour eux.
- **Les sens autres que la vue** (perception des vibrations, vision aveugle…) ne sont pas affectés par le relief.

## 7. Réglages

| Réglage | Portée | Par défaut |
|---|---|---|
| Hauteur des yeux d'une créature de taille M (m) | Monde | 1,5 |
| Assombrir la zone cachée par le relief | Monde | Oui |
| Opacité de la zone d'ombre (0 à 1) | Chaque joueur | 1 |
| Effet « sous l'eau » (Token Magic FX) | Monde | Oui |

## 8. En cas de souci

| Ce que vous voyez | Ce qu'il faut vérifier |
|---|---|
| Aucune ombre, tout le monde voit tout | La *Vision des tokens* est-elle activée dans la configuration de la scène ? |
| Depuis un pont, on ne voit pas la rivière au loin | L'écran du pont monte au-dessus du tablier : réduisez son épaisseur. |
| Un token « tombe » en descendant une berge | Donnez une pente douce à la berge. |
| L'ombre passe au-dessus des cimes des arbres | Montez l'élévation des tuiles de cime au-dessus du niveau le plus haut. |
| Un relief ne compte pas sur un niveau | La région n'est pas liée à ce niveau : ajoutez une copie de la région sur ce niveau. |

## 9. Limites connues

- Le bord de l'ombre est calculé pour une créature de taille M. Pour une créature beaucoup plus grande ou plus petite, il est légèrement décalé.
- Entre deux niveaux, l'ombre suit le niveau de la créature qui regarde.
- Les hauteurs sont une approximation des yeux des créatures, pas un modèle 3D complet.
