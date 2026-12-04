<h1 align="center">Style guide</h1>

<p align="center">
  <b>A pale blue page, white cards, navy text and one blue accent.</b><br>
  A serif font marks the things of the kitchen.
</p>

<p align="center">
  <a href="#principles">Principles</a> &nbsp;|&nbsp;
  <a href="#colour">Colour</a> &nbsp;|&nbsp;
  <a href="#text">Text</a> &nbsp;|&nbsp;
  <a href="#corners-and-lines">Corners and lines</a> &nbsp;|&nbsp;
  <a href="#sizes">Sizes</a> &nbsp;|&nbsp;
  <a href="#controls">Controls</a> &nbsp;|&nbsp;
  <a href="#the-plan">The plan</a> &nbsp;|&nbsp;
  <a href="#cards">Cards</a> &nbsp;|&nbsp;
  <a href="#motion">Motion</a>
</p>

---

The full rules are in [docs/STYLE_GUIDE_FULL.md](docs/STYLE_GUIDE_FULL.md). The live examples are on the page `/style-guide`.

## Principles

| | Principle |
|:-:|:--|
| 1 | The tool is quiet |
| 2 | Blue is for actions |
| 3 | One colour, one meaning |
| 4 | One Filled button in a card |
| 5 | Easy to press |
| 6 | The device decides |

## Colour

<p align="center">
  <img src="docs/style-colours.svg" alt="Each colour token as a swatch with its light value and its dark value, in groups: surfaces and lines, text, signals, accent, written by hand, feedback boxes, who is home and plate, stars, mix." width="760">
</p>

| Colour | Meaning |
|:--|:--|
| Blue | An action, or a selection |
| Green | Accepted |
| Red | Rejected, a delete or an error |
| Amber | A warning |
| Yellow | A rating |
| Sand | A meal written by hand |

Use only these tokens.

## Text

<p align="center">
  <img src="docs/style-type.svg" alt="Each text style drawn in its font, weight and size, from the 32px serif page title to the 11px Move button." width="760">
</p>

| Font | Use |
|:--|:--|
| Source Serif 4 | The page title, day names, recipe names and monograms |
| The font of the device | All other text |

## Corners and lines

<p align="center">
  <img src="docs/style-shape.svg" alt="The five corner sizes: 16px for cards, 10px for buttons and fields, 6px for labels, 0px for the two feedback boxes, full for chips and pills. The six kinds of line." width="760">
</p>

Glass is for controls that float over the page. There are no shadows.

## Sizes

| Measure | Value |
|:--|:--|
| Base step | 4px |
| Content width | 896px at most |
| Space between cards | 32px |
| Button, field and link height | 36px, or 44px on a touch screen |
| Menu button in place of the links | Below 1024px |

## Controls

<p align="center">
  <img src="docs/style-controls.svg" alt="The four kinds of button at rest, on hover and pressed. Labels, message boxes, chips, tags, pills, a tick box, a stepper, a field, a segmented control, a switch, stars, the mix bar and the loading circle." width="760">
</p>

| Button | Use |
|:--|:--|
| Filled | The one main action |
| Tinted | The second action |
| Grey | All other actions |
| Destructive | Reject, remove, delete |

## The plan

<p align="center">
  <img src="docs/style-plan.svg" alt="A meal box in nine states: previous meal, new dish, written by hand, selected, just replaced, nobody home, picked up, drop target and being edited. The four answers of the Who is home table. The two feedback boxes." width="760">
</p>

| Action on a meal box | Result |
|:--|:--|
| Press | Selects the meal |
| Double press | Copies the dish |
| Edit | The box becomes a field |
| Hold or drag | Swaps two dishes |
| Press a star | Gives the rating |

## Cards

<p align="center">
  <img src="docs/style-cards.svg" alt="Three recipe cards with no tag, one tag and two tags. A person card with a monogram, pills and chips. Two rows of the shopping list. Two recipe cards in select mode." width="760">
</p>

## Motion

| What moves | Time |
|:--|:--|
| A colour change | 120ms |
| A switch knob | 200ms |
| Recipe cards that change size | 380ms |
| The turn of the dish picker card | 400ms |

With "reduce motion" on, nothing moves.

---

The pictures come from `docs/style-diagrams.py`. Run `python3 docs/style-diagrams.py docs` after a token changes.
