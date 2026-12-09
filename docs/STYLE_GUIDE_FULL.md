# Style guide

The look of the Weekly Meal Planner as it is built today: a pale ocean-blue page with white, rounded cards, deep navy text and one ocean-blue accent, and a serif kept for the week's menu. It follows Apple's Human Interface Guidelines for colour, type, control sizes and light and dark appearance.

- **Tokens** (colours, fonts, text sizes, radius) are defined once in `app/globals.css`.
- **Shared styles** (buttons, fields, cards, type roles) are plain strings in `components/styles.ts`; the shared components (labels, tick boxes, chips and so on) are in `components/ui.tsx`, which also passes the strings on. A page without `"use client"` (the style guide) must take the strings from `components/styles.ts`.
- **Header and navigation** are in `app/layout.tsx` and `components/nav.tsx`.
- A live version with swatches and examples is at `/style-guide` in the app (linked in the footer).

If this file and the code ever disagree, the code is what the site shows; update this file.

---

## 1. Principles

1. **The kitchen has the character; the tool is quiet.** Everything is pale blue and white. The serif marks the things of the kitchen: the page title, the day names of the plan, recipe names and people's monograms. Nothing else uses it.
2. **Blue is spent carefully.** The accent is for the main action, selection and links. It is never a background for content or a heading colour.
3. **One colour, one meaning.** Blue = act or selected. Green = accepted. Red = rejected, deleting or an error. Amber = a warning to check. The "Who is home?" table has three strengths of blue of its own that are used nowhere else. Nothing is shown by colour alone: every status is also a word.
4. **One filled button per card.** At most one Tinted button beside it; everything else is grey.
5. **Easy to hit.** Tick boxes sit in a 44px target. Buttons and fields are 36px tall with a mouse and 44px on a touch screen.
6. **Follows the device.** Light or dark appearance, increased contrast, reduced motion and the browser's text size are all respected. There is no appearance switch in the app.

---

## 2. Colour

The palette is **ocean blue** (the nine blues from `#03045E` to `#CAF0F8`) with touches of **summer ocean breeze** (`#F1FAEE`, `#A8DADC`, `#457B9D`, `#1D3557` and the red `#E63946`, darkened for text). Colours are named by the job they do. Each has a light and a dark value; the dark values apply when the device is in dark appearance. Contrast figures are against Surface unless stated.

### Surfaces and lines

| Token | Light | Dark | Used for |
|---|---|---|---|
| Canvas | `#EEF8FB` | `#030A26` | Page background; the inset behind the plan's meal boxes until the plan is accepted (then Positive tint) |
| Surface | `#FFFFFF` | `#0A1740` | Cards, header bar, fields, meal boxes |
| Fill | `#DCECF3` | `#13265C` | Grey and destructive buttons; Draft label; the saved-dislike box under the plan; disabled buttons; nav hover; chips; segmented control bar |
| Fill hover | `#CBE2EC` | `#1B3274` | Grey button on hover |
| Fill press | `#B7D5E2` | `#24408C` | Grey button pressed |
| Separator | `#C3E6F1` | `#1F3570` | Dividers, meal box outlines, header underline, card outline in dark |
| Control | `#457B9D` | `#5F8FC0` | Field outlines (4.6:1 light, 5.1:1 dark); dashed "Nobody home" box; meal box outline on hover |

"Grey" in this guide now means these pale blue-greys.

### Text

| Token | Light | Dark | Contrast | Used for |
|---|---|---|---|---|
| Ink | `#03045E` | `#F1FAEE` | 17.8 / 16.2 | Body text, headings, meal text, grey button text |
| Ink 2 | `#35607F` | `#A8DADC` | 6.7 / 11.3 | Help text, captions, column headers, placeholders, "Nobody home", Draft label, footer |

Text is never lighter than Ink 2. Ink 2 is at least 5.5:1 on every surface it appears on (Canvas, Fill, Tint).

### Accent (ocean blue)

| Token | Light | Dark | Used for |
|---|---|---|---|
| Accent | `#0077B6` | `#48CAE4` | Filled button; text links; tick boxes; selected meal box outline; focus outline; field outline while typing; mix slider thumb |
| Accent hover | `#023E8A` | `#90E0EF` | Filled button and text link on hover; **all text on a Tint** (Tinted button, New label, current page, chosen segment, chosen tag filter) |
| Accent press | `#03045E` | `#ADE8F4` | Filled button and text link pressed; Tinted button text when pressed; the "Move" button (on a meal box and on a rule) |
| On accent | `#FFFFFF` | `#03045E` | Text on a Filled button (4.9:1 light, 9.2:1 dark) |
| Tint | `#CAF0F8` | `#0B3D73` | Selected meal box; Tinted button; New label; current page in the header; chosen segment |
| Tint hover | `#ADE8F4` | `#0E4A8A` | Tinted button, selected meal box and current page on hover |
| Tint press | `#90E0EF` | `#1158A3` | Tinted button pressed |

Accent as text is 4.9:1 on Surface and 4.5:1 on Canvas (9.0 and 10.1 in dark). On a Tint, Accent itself would be only 4.0:1, so text on a Tint uses Accent hover: 8.4:1 light, 7.3:1 dark.

### Signals

| Token | Light | Dark | Used for |
|---|---|---|---|
| Positive | `#14665A` | `#7FE0C4` | Accepted label text |
| Positive tint | `#D5F0EA` | `#0D3B3A` | Accepted label fill (5.7:1 / 7.8:1) |
| Danger | `#B00F1C` | `#FF9AA2` | Rejected label text; Reject, Delete and Remove button text; error text |
| Danger tint | `#FDE8EA` | `#4A1320` | Rejected label fill; error box (6.1:1 / 7.4:1) |
| Caution | `#7A5208` | `#F2C55C` | Warning box text |
| Caution tint | `#FDF3D7` | `#3A2E0E` | Warning box fill (6.2:1 / 8.2:1) |
| Edited | `#DCCBAA` | `#DCCBAA` | The line round a meal written by hand: sandy beige, the owner's choice. It is pale: 1.6:1 on Surface (10.9:1 on the dark Surface), so it is told apart from the two blues by hue; a screen-reader label says the same in words. A line only, never text |
| Edited tint | `#F3ECDC` | `#3D3523` | The fill of a hand-written meal when it is selected: a pale sand. Ink text is 15.1:1 on it, Ink 2 5.7:1 (11.3 and 7.9 in dark) |
| Edited tint hover | `#EADFC7` | `#4A4029` | That box on hover |
| Scrim | navy `#03045E` at 50% | black at 65% | The dimmed page behind a picture shown large or being edited, and the corners outside the circle in the editor |
| Box week | `#A7E8F5` | `#0F4C5C` | The box round the "This week only" field. Ink text is 13.1:1 on it (8.9:1 in dark) |
| Box avoid | `#FF7F50` | `#8A3A22` | The box round the "Always avoid" field: coral. Ink text is 7.1:1 on it (7.3:1 in dark) |
| Box week field | `#E3F8FC` | `#155868` | The field inside the "This week only" box: a lighter shade of the box. Ink text is 16.1:1 on it. It is empty until typed in: no example text |
| Box avoid field | `#FFE3D8` | `#903F26` | The field inside the "Always avoid" box: a lighter coral. Ink text is 14.6:1 on it. It is empty until typed in: no example text |

Positive is a sea green and Danger is the summer-breeze red, darkened so it reads as text.

### Who is home?

| Token | Light | Dark | Used for |
|---|---|---|---|
| Home lunch | `#CAF0F8` | `#16356F` | A day someone is home for lunch only (pale blue), with Ink text |
| Home dinner | `#00B4D8` | `#006DA8` | A day someone is home for dinner only (bright blue), with Ink text |
| Home both | `#023E8A` | `#90E0EF` | A day someone is home for both (deep blue; in dark, the brightest), with On accent text |

One ocean blue at three well-separated strengths: the more meals someone is home for, the stronger the blue. Pale to bright is 2.0:1 and bright to deep is 4.1:1 in light (2.1:1 and 3.8:1 in dark). They are used only in the "Who is home?" table and its legend, always with the word written on them (text is at least 7.2:1 in light and 5.2:1 in dark).

### Plate

| Token | Light | Dark | Used for |
|---|---|---|---|
| Plate veg | `#023E8A` | `#90E0EF` | Vegetables or salad, with On accent text |
| Plate protein | `#00B4D8` | `#006DA8` | Protein, with Ink text |
| Plate starch | `#CAF0F8` | `#16356F` | Starchy carbohydrate, with Ink text |

The same three strengths as "Who is home?", used only for the plates on the Guidance page and their legend. The largest part (vegetables) is the strongest blue. Each part has its share written on it.

### Stars

| Token | Light | Dark | Used for |
|---|---|---|---|
| Star | `#F5C518` | `#F5C518` | The inside of a chosen star |
| Star line | `#8A6100` | `#B98900` | The outline of a chosen star: a darker yellow than its inside (5.5:1 on white, 3.4:1 against the yellow) |
| Star off line | `#B98900` | `#D9A400` | The outline of a star that is not chosen (3.2:1 on white, 2.6:1 on a selected meal box; 7.7:1 on the dark Surface) |

A star that is not chosen is filled with Fill (the grey). Yellow is used for nothing else, so it always means a rating. The outline of an unchosen star is a deep yellow rather than a bright one, because a bright yellow line on white is under 2:1 and would vanish.

### Mix bar

| Token | Light | Dark | Used for |
|---|---|---|---|
| Mix 1 | `#023E8A` | `#90E0EF` | Previous meals: the left of the bar, and the line round anything that is a previous meal or an old recipe, on every page (10.2:1 on Surface) |
| Mix 2 | `#90E0EF` | `#0353A4` | New meals: the right of the bar, and the line round anything that is a new dish or a new recipe, on every page (1.5:1 on Surface: pale, told from Mix 1 by its strength; a screen-reader label says it in words) |

One blue at two strengths: previous meals (strong) and new meals (soft). Each part is also named, with its percentage, above the bar.

### Switch

| Token | Light | Dark | Used for |
|---|---|---|---|
| Switch thumb | `#FFFFFF` | `#FFFFFF` | The round knob of a switch, and nothing else. White in both appearances, as on Apple's switches |

The track of a switch uses tokens that already exist: Fill press when off, Accent when on.

### Increased contrast

When the device asks for more contrast, Ink 2 becomes `#1D3557` (dark: `#D6EEF0`), Separator becomes `#457B9D` (dark: `#5F8FC0`) and Control becomes `#1D3557` (dark: `#A8DADC`).

Tailwind's own colour palette is switched off, so only the tokens above exist.

---

## 3. Typography

- **Everything else: the device's own sans-serif** (`system-ui`: San Francisco on Apple devices, Segoe UI on Windows, Roboto on Android).
- **Page title, day names of the plan, recipe names and monograms: Source Serif 4** (variable serif, bundled with the app). Fallbacks: Georgia, Times New Roman, serif.

Sizes are in rem, so they follow the browser's text-size setting.

| Role | Where | Font | Weight | Size / line | Colour |
|---|---|---|---|---|---|
| Page title | "Week of 16 November 2026", "Household", "Rules", "Recipes", "Find a recipe", "History", "Guidance" | Source Serif 4 | 600 | 32 / 38 | Ink |
| Day name (plan) | Monday … Friday beside the meal boxes | Source Serif 4 | 600 | 17 / 24 | Ink |
| Recipe name | On a recipe card and at the top of an opened recipe; "No recipes yet" | Source Serif 4 | 600 | 20 / 28 | Ink (Ink 2 when not active) |
| Monogram | A person's initial in a circle | Source Serif 4 | 600 | 20 / 28 | Accent hover |
| Section title | "Who is home?", "This week's plan", "People", "New recipe" … | Sans | 600 | 20 / 28 | Ink |
| Sub-heading | "Want something different?", "Everyone", "Add a person", the dishes in the Ingredients card | Sans | 600 | 17 / 24 | Ink |
| Product name | "Weekly Meal Planner" in the header | Sans | 600 | 17 / 24 | Ink (Accent on hover) |
| Meal text | Dish in a meal box | Sans | 400 | 17 / 24 | Ink |
| Body | Notes, fields | Sans | 400 | 15 / 22 | Ink |
| Field label, button text, nav links, text links | | Sans | 600 | 15 / 22 | See Buttons |
| Help text | Line under a section title | Sans | 400 | 15 / 22 | Ink 2 |
| Column header | "Lunch" / "Dinner" above the plan, "Favourite meals" and "Disliked ingredients" on a person's card | Sans | 600 | 13 / 18 | Ink 2 |
| Label | Draft, Accepted, Rejected, New | Sans | 600 | 13 / 18 | See Labels |
| Caption | Line under a field; small hints; footer | Sans | 400 | 13 / 18 | Ink 2 |
| Small | The "Move" button on a meal box and on a rule, and nothing else | Sans | 600 | 11 / 14 | Accent press |

Everything is in sentence case. There are no all-capitals labels and no extra letter-spacing. The smallest text is 13px.

---

## 4. Shape and stroke

| Radius | Used for |
|---|---|
| 16px | Cards |
| 10px | Buttons, fields, meal boxes, message boxes, nav links, the inset behind the plan |
| 6px | Labels |
| 0px (square) | The two coloured feedback boxes under the plan, and nothing else |
| Full | Chips, tags, tag filter buttons, monograms, the mix slider, its thumb and its colour dots, a switch and its knob |

There are no shadows. Cards are white on the pale blue page; in dark appearance, where Surface and Canvas are close (1.1:1), cards get a 1px Separator outline.

| Stroke | Colour | Used for |
|---|---|---|
| 1px solid | Separator | Dividers, table rows, header underline, meal box, recipe card, monogram |
| 1px solid | Control | Text fields and drop-downs; meal box and recipe card on hover |
| 1px solid + 1px ring | Accent | The recipe that is open; a selected meal box in a plan that does not say where its dishes are from |
| 1px solid + 1px ring | Mix 1, Mix 2 or Edited | A meal box, a dish in "All dishes" or a recipe card: previous meal or old recipe, new dish or new recipe, or (meal boxes only) written by hand |
| 2px solid | Positive | The box that holds the week's meals (days, lunches and dinners), once the plan is accepted; the box also changes from Canvas to Positive tint, a pale green. Before that the line is there but transparent, so nothing moves. On Positive tint: Ink 14.8:1, Ink 2 5.6:1, the Positive line 5.7:1 (11.5, 8.1 and 7.8 in dark). The "Select all" links use Accent hover there (8.5:1), because Accent would be only 4.1:1. The "Accepted" label and the "Accepted ✓" button say the same in words |
| 1px dashed | Control | "Nobody home" box; the "Add a person" card |
| 2px outline, 2px offset | Accent | Keyboard focus, on everything |
| 2px ring | Accent at 30% | A text field while typing (with an Accent border) |

Buttons and message boxes have no border.

---

## 5. Spacing, sizes and layout

A 4px base. Steps in use: 4, 8, 12, 16, 20, 24, 32.

| Measure | Value |
|---|---|
| Content width | 896px maximum, centred |
| Page side padding | 16px (24px on wider screens) |
| Page top and bottom padding | 32px |
| Header bar padding | 8px top and bottom |
| Between cards | 32px |
| Card padding | 20px (24px on wider screens) |
| Between sections inside a card | 16–24px |
| Inset behind the plan | 12px padding (16px on wider screens) |
| Between day rows in the plan | 12px |
| Day-name column width | 104px |
| Meal box padding | 14px sides, 12px top and bottom |
| Between a label and its field, and a field and its caption | 6px |
| Between buttons in a row | 8–12px |
| Button, field and nav link height | 36px minimum; 44px on a touch screen |
| Tick box | 20 × 20px inside a 44 × 44px target |
| Switch | 51 × 31px track, 27px knob; its row is 36px tall, 44px on a touch screen |

On narrow screens the plan's day name, lunch and dinner stack in one column, and the Lunch / Dinner column headings are replaced by a small "Lunch" / "Dinner" header inside each box. The header's links wrap under the product name.

---

## 6. Components

### Header and navigation

- A **Surface** bar across the top with a 1px Separator line under it.
- The product name on the left in plain text; it turns Accent on hover. There is no logo.
- Four entries on the right: Plan, Household, Recipes, Find a recipe. The first three hold several pages: **Plan** (Plan, History), **Household** (Household, Rules, Guidance) and **Recipes** (Lunch and dinner, Other recipes). In the row each has 10px at its sides and the entries are 2px apart.
- **An entry that holds several pages** (`Group` in `components/nav.tsx`) is a button with a small arrow after its name. Resting the pointer on it opens its menu, and so does a press (a touch screen, the keyboard); the menu stays 0.18 seconds after the pointer leaves, so a slip off its edge does not close it. Escape, a press elsewhere and leaving it with the keyboard close it. The menu is **glass** (see Glass): 288px wide, 8px under the button (the menu of "Recipes" lines up with the right side of its button, so it stays in the window), 16px corners, a 1px Separator line, 8px padding, no shadow. Each row is a link, 44px tall at least, with its name in Meal text semibold; the two rows of "Recipes" also have one Caption line in Ink 2 under the name; Fill on hover; the page that is open has the Tint fill and Accent hover name. The button has the Tint look of the current page while one of its pages is open. In the list of a narrow screen there is no menu: the name of the entry is a Caption heading and its pages follow it.
- **Narrow screens (under 1024px):** the row of links does not fit, so it is replaced by a menu button on the right: three 2px Ink bars in a 44 × 44px target with 10px corners, Fill on hover. Pressing it opens the same links as a list under the product name, inside the header bar, each 44px tall and the full width; pressing it again, choosing a link or pressing Escape closes it. There is no shadow and nothing floats over the page.
  - Current page: Tint fill with Accent hover text.
  - Other pages: Ink 2 text; Fill background and Ink text on hover.

### Buttons

All buttons are solid, borderless, 15px semibold, with 10px corners.

| Kind | Fill | Text | Hover | Pressed | Used for |
|---|---|---|---|---|---|
| **Filled** | Accent | On accent | Accent hover | Accent press | Accept plan; Generate plan (when there is no plan yet); Save; New recipe; Add recipe; Find recipes |
| **Tinted** | Tint | Accent hover | Tint hover | Tint press | Change meals; Add your first recipe; Save (a meal written by hand; a found recipe) |
| **Grey** | Fill | Ink | Fill hover | Fill press | Copy as text, Previous / Next Monday / Following, Generate a new plan, Clear selection, Add (on a person's card), Add person, Add rule, Close |
| **Destructive** | Fill | Danger | Fill hover | Fill press | Reject plan; Remove (a person); Delete (a rule); Delete (an opened recipe) |

- **Disabled:** every kind becomes Fill with faded Ink 2 text and does not react to hover. A Save button is disabled, and so grey, until there is something to save.
- **Text link button:** no box. Accent, 15px semibold, underlined (4px offset); Accent hover on hover, Accent press pressed. Used for "Select all lunches", "Select all dinners" and the two "Reset" links.

### Labels

Small labels with 6px corners, 13px semibold, padding 8px × 2px. The word carries the meaning.

| Label | Fill | Text | Where |
|---|---|---|---|
| **Draft** | Fill | Ink 2 | Beside "This week's plan"; History |
| **Accepted** | Positive tint | Positive | Same |
| **Rejected** | Danger tint | Danger | Same |
| **New** | Tint | Accent hover | Inside a meal box that has just been replaced |

The Draft style is also used for "Not active" on a recipe card.

### Cards

Surface, 16px corners, 20–24px padding, no border or shadow (a 1px Separator outline in dark appearance). Each card opens with a Section title, optionally followed by one line of Help text.

### Meal box

Meal boxes sit on a Canvas inset inside the plan card.

- **Normal:** Surface fill, 1px Separator border, the dish in Meal text starting at the box's left padding, and a small "Edit" button at the top right. On hover the border becomes Control. There is no tick box to see.
- **Selecting:** pressing anywhere on the box selects the meal for changing, and pressing again deselects it; the pointer is a hand over the whole box. The "Edit" and "Move" buttons and the stars do their own job and do not select. A hidden tick box is kept for the keyboard and screen readers: Tab reaches it, Space selects, and the box then shows the 2px Accent focus outline.
- **Copying a dish:** a double click (or double tap) anywhere on the box, the two clicks no more than 0.25 seconds apart (shorter than the system's own double click; anything slower is two separate clicks), except on its buttons and stars, copies the dish text and nothing else to the clipboard. The ticks stay as they were before the double click. The word "Copied" shows in Caption style beside the stars for 1.5 seconds and is read out to a screen reader; nothing else changes.
- **Edit button** (`btnInline`): 13px semibold Ink 2 with no fill, 6px corners, 28px tall (44 × 44px on a touch screen); Fill background and Ink text on hover. It is always visible. Pressing the dish or the tick box only ticks the meal; nothing but this button starts editing.
- **Being edited:** the box becomes a field holding the dish (Surface, 1px Accent border and ring, the cursor already in it), an "Also Tuesday dinner" tick when another meal shares the dish (ticked to start), and Cancel (Grey) and Save (Tinted) at the bottom right. Enter saves and Escape cancels. One meal is edited at a time.
- **Old and new on every page:** the same line is used wherever a dish or recipe is shown in a box of its own (`ORIGIN` and `originCard` in `components/styles.ts`). Mix 1: a previous meal in a plan (Plan and History), every dish in History › All dishes, every saved recipe card on the Recipes page, and a recipe found under "Old recipes". Mix 2: a new dish in a plan and a recipe found under "New recipes". On a recipe card the line follows the card's 16px corners. A plan made before this was kept is shown with an estimate (see `DECISIONS.md`), so it has the same two lines.
- **Where the dish is from:** the line round a meal box is a 1px border plus a 1px ring in one of three colours: Mix 1 (the strong blue of the previous / new bar) for a previous meal, Mix 2 (its soft blue) for a new dish, and Edited (sandy beige) for a meal written by hand. A screen reader is told "Previous meal", "New dish" or "Written by you". There is no legend on the page (the owner asked for it to be removed). A plan made before this was recorded has no blue lines (a hand-written meal is still sand).
- **Moving a meal (drag and drop):** press and hold a meal box for 0.4 seconds to pick it up, or with a mouse simply start dragging it (8px of movement with the button down); a press without movement still only ticks it, and a finger that moves first scrolls the page. **Picked up:** the box follows the pointer at 80% opacity with a 1px Accent border and a 2px Accent ring at 30%, above the other boxes; no shadow. **Over another meal:** that box gets a 2px dashed Accent outline, 2px away from its edge, only while the carried box is over it; "Nobody home" boxes and everything else show nothing. **Dropped on a meal:** the two dishes change places. **Dropped anywhere else, or Escape:** the box goes back (a 150ms glide, none when the device asks for reduced motion). Near the top or bottom of the window the page scrolls. Text in a meal box cannot be selected, so a long press picks the box up.
- **Move button** (`btnMove`): always at the bottom right corner of the box (6px from the bottom, 8px from the right), placed on its own and not lined up with the stars or anything else; the stars row and the "You have" line stop 48px short of the right edge (80px while a meal is being moved and the button reads "Swap here") so they never run under it. 11px semibold in Accent press, the darkest blue (17.8:1 on Surface, 14.7:1 on a selected box), which sets it apart from the Ink 2 "Edit"; 11px is the smallest text on the site and the smallest Apple allows; no fill, 6px corners, 24px tall (44 × 44px on a touch screen); Fill background on hover. It does the same swap without dragging: press "Move" (the box takes the picked-up border and ring and its button reads "Cancel"), then "Swap here" on another meal. Escape cancels.
- **Selected:** Tint fill (Tint hover on hover); the fill is what says "selected", and the line keeps saying where the dish is from. A hand-written meal that is selected takes the Edited tint fill instead of the blue one (Edited tint hover on hover). In a plan that does not say where its dishes are from, a selected box also gets a 1px Accent border plus a 1px Accent ring.
- **Just replaced:** a "New" label under the dish.
- **Nobody home:** no fill, 1px dashed Control border, the words "Nobody home" in Ink 2, no tick box.

### Chips, tags and monograms

- **Chip** (`Chip` in `components/ui.tsx`): one remembered favourite or dislike. On the Household page every chip, and every row of the list of choices, starts with a capital letter ("Bok choi"), whatever was typed. A Fill pill with fully rounded ends, at least 32px tall, 15px Ink text, and a round × button (28px; 44px on a touch screen) whose × turns Danger on hover. Resting the pointer on a dislike shows why and when it was saved.
- **Tag** (`tag`): a recipe's tag. A smaller Fill pill, 13px Ink 2 text, not clickable.
- **Tag filter button:** above the recipe grid, one per tag. Fill with Ink 2 text; when chosen, Tint with Accent hover text and a ✓ in front. More than one can be chosen at a time: the grid then shows only the recipes that have each chosen tag. **"No tag"** is the first button of the row, shown while a recipe has no tag: it shows only those recipes. It is not a tag, so it has an empty ring (12px, 1.5px line in the colour of its text) where a tag has its colour dot, and 24px of space after the pair "No tag" and "Not active" where the tags are 8px apart. "No tag" cannot be on together with a tag: a press on one turns the other off. **"Not active"** is next to it, shown while a recipe is not active: it shows only the recipes that the planner does not use. Its mark is the same ring with a line across it. It can be on together with tags and with "No tag".
- **Monogram** (`Monogram`): a circle, Tint fill, no border, the person's initial in Source Serif 4 in Accent hover. On a Household card it is 80px with a 36px initial, and the "Everyone" card shows "All" in 17px sans instead. Decoration only: the name is always beside it.
- **Avatar** (`Avatar`): a person's picture outside the Household page, wherever their name would be a heading. A circle of 32px, 48px, or 64px growing to 88px: their picture, or a monogram of that size when they have none. It only shows; it cannot be pressed, and pictures are changed on the Household page only. At the top of the "Who is home?" table it is 88px (64px on a screen narrower than 640px, so the columns still fit) and **stands in place of the name**: the name is not written, but it is read out by screen readers and appears in a **name label** while the pointer rests on the picture: a small rectangle with 10px corners, Ink fill with the name in 13px semibold Surface (17.8:1), on one line. It **follows the pointer**, 12px to the right of it and 18px below, so it is wherever the pointer is on the picture; near the right edge of the window it goes to the left of the pointer. Reached with the keyboard or pressed on a touch screen, where there is no pointer to follow, it sits 6px under the picture, centred. It appears at once and does not animate.
- **Pill** (`pillOn`, `pillOff`, `pillAdd`): a round button the size of a chip (32px tall; 44px on a touch screen), 15px semibold. **On / off** is a yes-or-no choice: on is a see-through navy (Accent hover at 35%, which is `#A6BBD6` on a white card; 45% on hover) with Ink text and an Ink ✓ in front (9.0:1). Accent hover is used and not Ink, because Ink thinned out over white turns lilac; off is Fill with Ink 2 text. **Add** ends a row of chips: no fill, a 1px dashed Control border, "+ Add" in Ink 2; solid border and Fill on hover.

### Shopping list

The last card on the Plan page (`ShoppingList` in `components/shopping-list.tsx`). From the top: the Section title "Shopping list"; a field with a Grey "Add" button beside it (Enter adds too; no example text); then the items, one to a row with a Separator line between rows. The items are in alphabetical order, capitals ignored; an amount at the start ("500g", "2 kg", "1 L", "6") is skipped, so "500g mince" sits under M. A new item goes to its place in the order, not to the bottom.

**Two columns.** From 768px the card is two columns under its title, 5 : 6 with a 32px gap: the entry line on the left, the list on the right, growing as items are added, with "Clear ticked" under it. Narrower, the list goes under the entry line.

**Item and amount.** The entry line is two fields and the Grey "Add" button on one row: "Item" (takes the free width of the left column) and "Amount" (96px), each with its name above it in the Eyebrow style, so neither needs example text inside. The amount may be left empty. Enter in either field adds the item, both fields empty again and the cursor goes back to Item. In a row, the amount sits at the right, before the ×, in 15px Ink 2 with tabular figures so the amounts line up down the list; a ticked row greys and crosses out both. The same item added again (capitals ignored) with the same unit is added to the line that is there ("500 g" + "250 grams" = "750 g"; "6" + "6" = "12"); another unit, or an amount against none, is a line of its own. A ticked line is never added to. The usual units are shown one way (g, kg, ml, L, tbsp, tsp); anything else typed after the number is kept as the unit ("2 tins").

- **Row:** at least 44px tall. A tick box (20px, square, Accent when ticked), the item in Meal text (17px Ink), always starting with a capital letter however it was typed, and at the right end a round × button (28px; 44px on a touch screen; Ink 2, turning Danger on a Fill circle on hover). Pressing anywhere on the words ticks the item.
- **Ticked:** the item stays where it is. Its words are crossed out and drawn in Ink 2 at 60% (about 2.8:1 on Surface): deliberately faint, because the item is finished with, and the crossing-out and the tick say so without relying on the colour.
- **Clear ticked:** a text link under the list, shown only when something is ticked.
- An empty list shows only the title and the field.

### Person card

A card for each person on the Household page, two to a row on wider screens, with 24px between its groups. There are no fields, drop-downs or tick boxes at rest: everything is text, chips and pills.

- **Picture:** an 80px circle beside the name: the person's picture, or the monogram when there is none. On hover it gets a 2px Accent ring at 30%.
  - **Pressing it** shows the picture large: a 288px circle in the middle of the dimmed page (Scrim), with Grey "Edit" and "Close" buttons under it. A press anywhere, or Escape, closes it. With no picture there is nothing to show, so pressing opens the editor.
  - **Edit strip:** resting the pointer on the circle shows a grey strip across its bottom 28px (Fill, cut to the circle's edge) with "Edit" in 11px semibold Ink; Fill hover on hover. It also shows when reached with the keyboard. On a touch screen nothing can hover, so Edit is in the large view.
  - **Editor:** a card in the middle of the dimmed page, 352px wide at most, headed "Picture". A 256px square holds the image; the circle that will be shown is clear and the corners outside it are dimmed with Scrim. Drag the image to centre it (or use the arrow keys). Under it, "Size" with a slider (1 to 4 times) and a quiet "Reset". Then a Grey "Choose another…" ("Choose image…" when there is none) and, when a picture is saved, a quiet "Remove picture" that turns Danger on hover and asks first. At the bottom right, Cancel (Grey) and Save (Filled). Escape cancels.
  - **Dropping** an image on the circle opens the editor with it; the circle shows a solid 2px Accent ring while the image is held over it.
  - The Everyone card works the same way, with "All" as what shows when it has no picture.
- **Top:** the monogram, then the name as a heading (Source Serif 4, 20px semibold). The name can be typed over: a 1px Separator outline shows on hover and the usual field outline while typing; it saves on Enter or when left, and Escape puts it back. In the top right corner of the card, 12px from the top and the right and not lined up with the name, a small "Remove" (`btnInline` in 11px Danger, 7.2:1 on Surface; Danger tint behind it on hover), which asks before removing.
- **Usually home for:** a column header and two pills, Lunch and Dinner, on or off.
- **Favourite meals, Disliked ingredients, Disliked recipes:** each a column header and a row of chips ending in a "+ Add" pill. An empty group shows only "+ Add"; nothing says "None yet". The row is 36px tall at least, the height of a field.
- **Adding:** pressing "+ Add" turns that pill into a field with a Grey "Add" button, in the same row, with the cursor in it; the card does not change size. After an Add the field stays, empty, for the next one. Escape closes the list and then the field; a press elsewhere closes the field when nothing is typed. One group is open at a time on a card.
- **Everyone:** the same card with "All" in the monogram, the heading "Everyone" with no caption, and the two dislike groups. Here the two groups sit side by side in two equal columns with 24px between them (one above the other on a narrow screen); on a person's card the groups always run down the card.
- **Add a person:** a dashed outline the shape of a card, holding one field ("Add a person") and a Grey "Add" button.

**Choosing what to add.** Whichever is chosen (favourite meal, disliked ingredient or disliked recipe), a list appears under the field as soon as two letters are typed and something fits. It **floats over the page**: it starts 4px under the field that "+ Add" opened, is as wide as that field and its button, and lies on top of whatever is below (the bottom of the card, the next card), so no card changes size. Surface fill, 1px Control border (the field outline colour, since there are no shadows to lift it), 10px corners, a Separator line between rows; at most 288px tall, scrolling inside itself beyond that. It stays open while boxes are ticked, and closes on Add, on Escape, or on a press anywhere outside the field; what was ticked is kept, and it opens again when the field is pressed. Only one is open at a time. Each row is a tick box (`Check`, 44px tall) with the dish in Body text; the closest fit is first, eight rows at most. Nothing is ticked to begin with, even when only one thing fits, and "Add" is off until a row is ticked. Ticked dishes stay in the list while the words are changed. The last row, in Ink 2, reads “salad”, as typed. The button reads "Add", or "Add 2" when two are ticked. Nothing fits: no list, and "Add" adds the words as typed.

### Recipe card

A card you can click (`cardButton`): Surface, 16px corners, 1px Separator border that becomes Control on hover. From the top: the Recipe name, with a "Not active" label on the right when it is switched off; its stars; a Caption line of facts ("Serves 3 · 30 min · 560 kcal a serving · 8 ingredients · 5 steps"; the time and the energy only when the recipe has them); the first ingredients in 15px Ink 2, two lines at most; and its tags at the bottom. Clicking it opens the recipe in place across the full width, outlined in Accent, with the same boxes as the "New recipe" card, Save, the Active tick and Close.

### Tick boxes

20 × 20px, the browser's own tick box in Accent, always inside a 44 × 44px target (`Check` in `components/ui.tsx`). A tick box with words beside it is one target with its words.

### Fields

Text fields, text areas and drop-downs: Surface fill, 1px Control border, 10px corners, 15px Ink text, placeholder in Ink 2. While typing: Accent border with a 2px Accent ring at 30%. The label sits above the field and a caption below. Text areas grow with their text; the two feedback boxes and the "use up" box are at least 88px tall. Under the plan, each feedback field sits in its own coloured box with 20px padding and **square corners** (the only square corners on the site): Box week for "This week only" and Box avoid (coral) for "Always avoid". The two boxes touch, with no gap between them: side by side on wider screens, one above the other on a narrow one. The label is inside the box, above the field, in Ink; the field is filled with a lighter shade of its box (Box week field, Box avoid field) and keeps its 10px corners.

### "Who is home?" table

One table: the days down the left with the day name in Source Serif 4, and each person's name once across the top (15px semibold Ink). Each person has one box per day (`homeAway`, `homeLunch`, `homeDinner`, `homeBoth` in `components/styles.ts`): 44px tall, 10px corners, with 8px between boxes. Pressing a box steps it to the next answer:

| Answer | Box | Word in the box |
|---|---|---|
| Not home | No fill, 1px dashed Control border, Ink 2 text | "Not home" |
| Home for lunch only | Home lunch fill (pale blue), Ink semibold text | "Lunch" |
| Home for dinner only | Home dinner fill (bright blue), Ink semibold text | "Dinner" |
| Home for both | Home both fill (deep blue), On accent semibold text | "Both" |

After "Both" it goes back to "Not home". The word is always in the box, so colour is never the only sign. On hover a box gets a Control border. While a plan is being made the boxes are faded and cannot be pressed.

Under the table, on one line: on the right, the **legend**, right-aligned: four small squares (16px, 6px corners), each with its meaning in 15px Ink 2: Not home, Home for lunch, Home for dinner, Home for both. On the left, a text link "Reset", shown only when the answers differ from the Household settings.

### Loading circle

Shown while the app waits for something slow, so that the wait does not look like a page that has stopped (`Working` in `components/ui.tsx`, drawn by `.spinner` in `app/globals.css`). It is used where a wait can pass a few seconds with nothing else changing: reading a video link on the Recipes page.

- **The circle:** 20px, a 3px ring of Fill press with one quarter in Accent, turning once a second. No other colour.
- **Always with words:** on its right, in 15px Ink 2, what is happening ("Reading the video. This can take a minute or more.") and then the seconds so far ("12 s"), in figures of equal width so the line does not shift.
- **Reduce motion:** the ring stands still. The words and the seconds still show that the app is working.
- A screen reader hears the words once (`role="status"`), not the count.

### Import from a link

At the top of the "New recipe" form on the Recipes page: a Fill panel with the 10px control radius and 16px padding, holding a label ("Import from a link"), a link field with a Tinted "Import" button on its right, and at the right of that the **PDF drop zone** (each goes under the one before when there is no room). The link can be to a video, a recipe web page or a PDF; there is no line of explanation, but while a link is in the field one Caption line says which one it is read as ("This link is read as a web page."), so the kind is known before Import is pressed. **PDF drop zone:** a button the height of the other buttons (36px, 44px on a touch screen) with a 1px dashed Control border, 10px corners, 12px at the sides, no fill, and in Caption semibold Ink 2 a small page drawn in a 1.5px line (16px) and the words "Drop a PDF or choose one"; Fill hover on hover. A PDF dragged from the computer can be let go anywhere on the Fill panel, so that a near miss does not open the file in the browser. While a file is held over the panel the zone takes a solid Accent border and the Tint fill, its words become "Drop the PDF" in Accent hover, so the change is in the words and the line as well as the colour. A press on the zone opens the system's file chooser (PDF only), for a keyboard, a touch screen or anyone who does not drag. One file at a time; a file that is not a PDF, or is over 50 MB, gives an Error box that names it. The loading line names the file ("Reading "soup.pdf"."). The boxes of the form have no example text in them; the labels say what goes in. Below, as needed: the loading circle while the video, the page or the PDF is read; an Error box if it fails; a Grey button "Try again with my browser login" when the site asked for a login; and one Help text line when the boxes have been filled in. The Filled button of the card stays "Add recipe".

### Glass

The one material of the site, after Apple's Liquid Glass (regular). It is only for controls that float over the page, never for content: the **bar of the search and the tag filter** on the two recipe pages, the **menus in the header**, the **"Move to" menu** and the **menu of a recipe card**. Glass (`glass` in `app/globals.css`) is Surface at 80% over a blur of 32px with the colours behind it made 1.4 times stronger, and a 1px Separator line. The fill is this strong because each glass part has words on it: text under the glass must be a soft shape, never words that you can read. The words on it are Ink and Ink 2, one colour; the only colours on the bar are the dots of the tags and the Tint of the one chosen filter. With "Reduce transparency" or "Increase contrast", or in a browser that cannot blur, the glass is the plain Surface. There is still no shadow.

**The bar** has 16px corners and 12px padding and holds the search field, "Select", the card size picker and the filter buttons. From 768px it stays 8px under the top of the window while the cards go under it; narrower, it scrolls away with the page, because it would take too much of a small screen.

### The page behind a sheet

A sheet is the "New recipe" form, an opened recipe, the picture editor or the dish picker: the browser's own dialog. Behind every sheet the page is dimmed with Scrim **and blurred** (12px), cannot be pressed, and **does not scroll**: not with the wheel, a trackpad, a finger or the keys. Only the sheet scrolls, and a scroll that reaches the end of the sheet stops there (`useLockPageScroll` in `components/ui.tsx`). With "Reduce transparency" or "Increase contrast" it is dimmed and not blurred. The sheet itself is plain Surface, not glass, because it is full of text.

**"New recipe" is a sheet** (it was a card in the page): 768px wide at most, never taller than the window less 16px at top and bottom, scrolling inside itself. Escape, "Close" and a press on the dimmed page close it; what was typed is kept. A PDF with two or more recipes opens the recipe cards in place of the sheet (see Recipe cards of a PDF).

### Message boxes

| Box | Fill | Text | Used for |
|---|---|---|---|
| Warning | Caution tint | Caution | A plan that still breaks a rule after one retry |
| Error | Danger tint | Danger | Something failed |

### Segmented control

A row of equal choices where exactly one is chosen (`Segmented` in `components/ui.tsx`). The row is a Fill bar with 10px corners and 4px padding; the segments share its width equally, are at least 44px tall and have 6px corners. Each has a 15px label and may have a second line in 13px. **Chosen:** Tint fill, Accent hover semibold text. **Not chosen:** no fill, Ink text (second line Ink 2), Fill hover on hover. While a plan is being made the segments are faded and cannot be pressed. Used on the History page to choose between "Weeks" and "All dishes", and on the Plan page for "What is the goal this week?" (Maintain, Lose gently, Lose steadily) and "How much exercise this week?" (Little, Moderate, A lot, each with its hours underneath). When "Lose steadily" is chosen with "A lot" of exercise, a Caption under the two controls says the plan loses gently instead.

### Mix bar

One slider (`MixBar` in `components/ui.tsx`, styled by `.mix-slider` in `app/globals.css`). The track is the mix itself: a 12px-high bar with rounded ends, Mix 1 (previous meals) from the left up to the thumb and Mix 2 (new meals) after it. The thumb is a 28px circle, Surface with a 2px Accent border (Accent hover on hover), and sits on the line between the two colours; the whole slider is a 44px-tall target. It moves in steps of 5, by dragging or with the arrow keys. Above the track, one line: on the left a Mix 1 dot, "Previous meals" in 15px semibold and its percentage in Ink 2; on the right the percentage, "New meals" and a Mix 2 dot. The percentages change as the thumb moves. While a plan is being made the slider is faded and cannot be moved. Used on the Plan page in the "Who is home?" card, under the sub-heading "Where should the meals come from?", with a text link "Reset" when it has been moved.

### Switch

One setting that is on or off (`Switch` in `components/ui.tsx`, drawn by `.switch` in `app/globals.css`). It has the shape and sizes of Apple's switch: a track of 51 × 31px with fully rounded ends, and a round 27px knob 2px inside it.

- **Off:** the knob is at the left; the track is Fill press (1.5:1 against the white knob).
- **On:** the knob is at the right, 20px along; the track is Accent. Apple's own switch is green when on, and Apple allows the app's accent colour instead. Here green means "accepted", so the switch is blue: blue means "act or selected".
- The place of the knob says on or off, so the state is never told by colour alone. A screen reader is told "switch, on" or "switch, off".
- **Label:** its name in 15px semibold Ink, before the switch on the same line. Pressing the name works too. The row is 36px tall, 44px on a touch screen.
- **Motion:** the knob slides and the track changes colour over 200ms. With "reduce motion" nothing animates.
- **Increased contrast:** the track that is off becomes Control.
- **Disabled:** faded to 60%, and it does not react. While a plan is being made the switch is disabled.
- **No shadow** under the knob, because the site has no shadows. This is the one difference from Apple's drawing.
- Keyboard: Tab reaches it, Space changes it, and it shows the usual 2px Accent focus outline.

Used on the Plan page for "Solver", at the right of the sub-heading "Where should the meals come from?". It is off to begin with. No text appears when it is switched on. There is 20px between that row and the mix bar under it. A switch is used, and not a tick box, because it turns on a whole group of work and not one small option.

### Stepper

A minus and a plus for a small whole number (`Stepper` in `components/ui.tsx`), all inside one pill so it reads as a control and not as part of the text near it. The pill is a Fill shape with fully rounded ends. Inside, from the left: the value in 15px Ink with the number semibold ("Serves **3**"), then two round Surface buttons, − and +, each 28px (44px on a touch screen) with a 17px semibold Ink sign; Fill hover on hover and Fill press when pressed. At the lowest or highest value that button loses its fill, fades and stops reacting. Used under the "Ingredients" heading of a recipe, on the Find a recipe page and in the Ingredients card of the Plan page, from 1 to 12 people: the quantities in the list below change as it is pressed.

### Stars

A rating out of five (`Stars` in `components/ui.tsx`; `DishStars` for a dish by name). Five stars in a row, always the same distance apart, whole stars only.

- **Shape:** a five-pointed star, 20px, with a 1.5px outline and rounded joins, in a round 28px target (44px on a touch screen). The targets touch, so the row is 140px wide.
- **Not chosen:** Fill inside, Star off line outline. **Chosen:** Star inside, Star line outline. A rating of three shows the first three chosen.
- **Pressing:** a star gives that many stars at once, with no Save button; pressing the star that is already the rating takes the rating away, leaving the dish not rated (there is no rating of 0). The target shows a Fill circle on hover and Fill press when pressed. Nothing animates.
- **Place:** directly under the name of the dish, starting at the same left edge as the name's first letter, before any caption, tags or labels. On a meal box it is under the dish, in line with its words, with the "New" label after it; when the meal uses something from the "use up" list, a Caption line under the stars at the same left edge reads "You have: chicken thighs, sweetcorn" (Ink 2: 6.7:1 on Surface, 5.5:1 on a selected box). On a recipe card and an opened recipe it is under the Recipe name. Stars never open or tick the box they are in.
- **Where:** every meal on the Plan and History pages, every dish in History's "All dishes" list, every recipe on the Recipes and Find a recipe pages, and the "New recipe" card (under a "Rating (optional)" label, after the boxes). The same dish shows the same stars everywhere. A meal that names two recipes has its own stars.

### Ingredients

The card after the plan and before the shopping list (`PlanIngredients` in `components/plan-ingredients.tsx`): the dishes of the week that are household recipes, each with its ingredients beside it. Only a dish whose ingredients are known is listed: one that matches a saved recipe with ingredients written in it. Every other dish is left out, and with no such dish in the plan the card is not shown at all. A dish that joins two recipes has one row for each recipe, under the name of the recipe. Nothing in it is written by the planner. It replaces the old "Recipes in this plan" toggle boxes.

**In a plan made with the solver** the card lists every dish the solver worked on, in the same rows. Under the title, one line of Help text gives the target ("a portion aims for about 790 kcal, with at most 31 g of fat") and says that every figure is an estimate. On the left of a row, a second Caption line under the meals reads "About 610 kcal and 19 g of fat a portion", followed by "Outside this week's target." when the dish is not on target; the words say it, and no colour is used. On the right, each ingredient is one line in grams ("480 g brown rice", "240 g eggs (about 4)"). A dish that is not one of the household's recipes has a Caption under its list: "A temporary ingredient list: this dish is not in your recipes." A dish whose recipe has nutrition values has the Caption "The energy and fat are from the nutrition values in your recipe." The Serves stepper is on every such row.

- **Header:** the Section title "Ingredients", and "Copy as text" (Grey) on the right.
- **Rows:** one per dish, in the order of the week, divided by 1px Separator lines, 20px above and below. From 768px each row is two columns, 2 : 3 with a 32px gap; narrower, the ingredients go under the dish.
- **Left:** the dish in the Sub-heading style; under it, in Caption, the meals it is eaten at ("Monday dinner, Tuesday dinner"); then the Serves stepper, which starts at the portions the week needs (one per person per meal) and rescales the list. A recipe that does not say how many it serves has no stepper and is shown as written.
- **Right:** the recipe's ingredients in 15px Ink, one per line, in two columns from 640px (a line never splits across columns). Under them, when the recipe has steps, a small "Recipe" disclosure: an Ink 2 arrow that turns when open and the word in 15px semibold Ink 2 (Ink on hover), at least 28px tall (44px on a touch screen); the steps open in 15px Ink.
- No colour is used: the card is type, space and hairlines only, so the plan above stays the one place with colour.

### Dish picker

The card that opens when the same meal is asked to change a third time (`MealPicker` in `components/meal-picker.tsx`; the turn is drawn by `.flip-card` in `app/globals.css`). It is a modal dialog, like the picture editor: the page behind is dimmed with Scrim and cannot be pressed, focus stays inside, and Escape closes it. A press on the dimmed page does nothing.

- **The card:** upright, 288 × 416px (narrower on a phone: the screen width less 32px), Surface with a 1px Control outline and the 16px card radius. No shadow. It has two sides and only the side facing the reader can be seen or focused.
- **Front, one dish:** the meal in the Eyebrow style top left ("Friday dinner", or both meals when they share the dish) and a round "×" top right (36px, 44px on a touch screen; Ink 2, Fill on hover). In the middle, the dish in the serif at 20px semibold, centred, and under it one Caption line: "In the plan now", "Dish 3 of 10", "Finding dishes…". Errors show in a message box at the foot.
- **Reverse, a tick list:** a Sub-heading ("What do you fancy?" for the main protein, "What kind of dish?" for the kind), a Caption line, the tick boxes one per line (the list scrolls if it is longer than the card), and one Filled button across the foot, "✓ Show dishes", off until a box is ticked.
- **The two round buttons:** 56px circles with a 2px outline, left and right of the card from 640px, under it on a narrower screen. Left: Danger outline and sign on Danger tint, a "✕", with the word "Another" under it in Caption. Right: Positive outline and sign on Positive tint, a "✓", with the word "Choose". Red and green keep their meanings here (rejected, accepted), and each is also a sign and a word. Both are at 40% while the card is busy or shows its reverse side.
- **Swipe:** the front follows the finger sideways and tilts a little (1° for every 30px). Past 80px the outline turns Positive (right) or Danger (left), and letting go there counts as the button on that side. Let go sooner and the card glides back in 150ms. The ← and → keys do the same as the buttons.
- **The turn:** the card turns round its upright axis in 400ms. This is the only thing on the site that turns. With "reduce motion" the sides change places at once and the card does not glide.
- **The dimmed page is Scrim**, the same as behind the picture editor (deep navy at 50%, black at 65% in dark), not a separate grey.

### Recipe cards of a PDF

The cards that open when a PDF has two or more recipes (`RecipeDeck` in `components/recipe-deck.tsx`). They use the style of the dish picker: a modal dialog on Scrim, one upright card, and a round button at each side.

- **The card:** 416 × 576px at most (narrower and shorter on a small screen), Surface with a 1px Control outline and the 16px card radius. No shadow. From the top: the Eyebrow "Recipe 2 of 5", a Quiet button "All 5" and the round "×"; the recipe name in the serif at 20px semibold with one Caption line ("Serves 4 · 40 min"); the ingredients and the steps in Caption size, which scroll in the card; then a Quiet "Remove" and a Filled "Add recipe" at the right. On Other recipes, a "Category" box is above the two buttons.
- **The two round buttons:** the 56px circles of the dish picker, with a 2px Control outline on Surface and an Ink 2 sign (`pickMove`). Left: "‹" with the word "Previous". Right: "›" with the word "Next". They have no red and no green, because they choose nothing. A button is off at the first or the last recipe.
- **Swipe:** the card follows the finger and tilts as in the dish picker. Past 80px to the left, the next recipe shows. Past 80px to the right, the previous recipe shows. The ← and → keys do the same as the buttons.
- **All recipes:** the button "All 5" shows each recipe as a small card (`cardButton` with 12px padding) in a grid of two columns, three from 640px: a number in the Eyebrow style and the name in the serif at 16px semibold. The card of the recipe that was open has a Control outline. A press on a small card opens that recipe. A pinch does the same as the button: two fingers that come together show all recipes, and two fingers that go apart show the one recipe again.
- **A recipe leaves the cards** when it is added or removed. The cards close after the last one.

---

## 7. Hover, press, focus and motion

- The card of the dish picker turns in 400ms and glides back from a swipe in 150ms (see Dish picker).

- Every button, link and meal box changes to the next step of its own colour on hover, and a step further when pressed.
- The change is animated over 120ms. With "reduce motion" switched on there is no animation.
- The pointer becomes a hand over anything clickable that is not disabled.
- Keyboard focus is always a 2px Accent outline, 2px away from the element.

---

## 8. Page layouts

- **Plan:** the Page title "Week of 16 November 2026" with the three week buttons on the right, and after them the **week picker**: a square Grey button (36px, 44px on a touch screen; 10px corners) with a calendar drawn in a 1.5px line, the same line as the stars. It opens the calendar of the History page (see History › Calendar) under itself, lined up with its right edge, on the month of the week on show, and the button has the 2px Accent ring at 30% while it is open. Here the calendar chooses a week at a time: the five days of the week on show, Monday to Friday, are joined by the Tint band and set in Accent hover, semibold; the pointer lights up Monday to Friday of the row it is over in Fill; Saturday and Sunday are in Ink 2; no day is filled. A press on any day goes to the week that day is in and closes the calendar. Then the "Who is home?" card (the table, with Reset and the legend under it; the mix slider, with the "Solver" switch at the right of its sub-heading; the weight goal and exercise segmented controls, side by side on wider screens; under a divider, the sub-title "What do you want to use up?" above a three-line field across the full width, empty until typed in (no example text, no caption); and the Generate button). Then the "This week's plan" card: title and status label on the left; Copy (Grey), Reject (Destructive) and Accept (Filled) on the right; the five day rows on their inset, each meal with its own "Edit" button, with the two "Select all" text links below Friday; a grey box only when a dislike was saved (with "Undo: this week only") or used for this week only (with "Always avoid"); no other message is shown after a change; a divider; and the feedback area with its two boxes and the Tinted "Change meals" button, which is disabled until a meal is ticked. Last on the page, in its own card, the shopping list.
- **Household:** Page title, then straight to a grid of person cards, the "Everyone" card and the dashed "Add a person" box. No section title.
- **Rules:** Page title, then one card for each category, each holding a numbered list that reads as a page of text, not as a form. **Categories:** they only help reading, so they are kept in the browser and nowhere else. A card starts with the category's name (Source Serif 4, 20px semibold, Ink, the same as a name on the Household page) and, at the right, a small round × that takes the category away; its rules then go to "Other", the last card, which is shown only when it has rules and whose name is fixed. A new rule starts in "Other". A category is never shown empty: when its last rule is moved out or deleted, the category goes too. The name is typed over where it stands, with the same hover and focus states as a rule. The Rules page is the one page that is not held to the 896px column: it uses the whole width of the window, with the usual 24px at each side (16px under 640px), so the cards widen as the window does; the bar at the top stays where it is on every page. From 768px the category cards stand in two columns, and from 1536px in three (24px apart), filled one after the other and each card kept whole; the columns carry no meaning and only shorten the page. The numbers run on from one card to the next, down the left column and then the right. Each rule has a "Move" button (`btnMove`) before its pill: it opens the system list of categories, ending in "Other" and "New category…". The same list is the way to move a rule without dragging. **Dragging a rule:** exactly as a meal is dragged on the Plan page (hold 0.4 seconds, or with a mouse start dragging; the same picked-up look of 80% opacity, 1px Accent line and Accent ring at 30%; Escape or a drop anywhere else puts it back with the 150ms glide; the page scrolls near the top and bottom of the window). The card it is over gets the 2px dashed Accent outline, 2px from its edge, and a drop puts the rule in that category. Only while a rule is carried, a dashed box reading "New category" (1px dashed Control border, 16px corners, 64px tall, 15px semibold Ink 2) shows under the cards; a drop there makes a category holding that rule, with its name selected, ready to type. A plain press on a rule still starts typing where it was pressed. Under the cards is a card with the row for a new rule. There is no "Add category" button: a category is made by putting a rule in a new one. Every row is one grid: the number (Source Serif 4, 17px semibold, Ink 2, 28px column), the rule in Meal text, and on the right an On / Off pill (`pillOn` / `pillOff`, with a ✓ when on) and a small round × that deletes the rule (Ink 2; Fill and Danger on hover; 28px, 44px on a touch screen; it asks first). Rows are divided by 1px Separator lines with 14px above and below. The whole rule is one weight: nothing in it is bold. A rule that is off is in Ink 2. When the card is narrower than 448px inside (in two columns, or on a phone) the "Move" button, the pill and the × go under the rule. **Editing in place:** there is no Edit button. A rule is typed over where it stands, in the same way as a name on the Household page: no box at rest, a 1px Separator border on hover, and an Accent border with a 2px Accent ring at 30% on a Surface fill while typing. The field is exactly the size of the words and grows with them. It saves on Enter or when left; Shift+Enter makes a new line; Escape puts the words back; a rule left empty goes back to what it was. **Adding:** a card of its own after the categories, on the same grid, shows the number the new rule will take, an empty field and a Grey "Add rule" button.
- **Recipes:** Page title with a count ("4 recipes, 3 active") and a Filled "New recipe" button on the right. Pressing it opens the "New recipe" sheet (see The page behind a sheet). **The words of a sheet are in steps**, so it is read by its headings first: a line in the Eyebrow style that says where the recipe is ("Lunch and dinner", or its category); the title in the Page title style (Source Serif 4, 32px: "New recipe", or the name of an opened recipe) with the stars under it; then groups divided by 1px Separator lines, each with a Sub-heading (17px semibold): "About" (Recipe name, Tags, then Servings and the three times, with the short names "Preparation (min)", "Cooking (min)" and "Total (min)" so that each name stays on one line and the four fields are level), "Ingredients" and "Recipe" side by side, "Nutrition" with "in one serving" after it in Caption (eight number fields, four to a row, two on a narrow screen), and "Rating". The name of a box is Caption semibold in Ink 2, the quiet text; what is typed is 15px Ink, and the recipe name is typed in 17px semibold. Nothing says "optional". At the bottom right are a Grey "Close" and the Filled "Add recipe", the last button. Below, in one glass bar (see Glass): a search field with "Select" and the **card size picker** at its right, and the tag filter buttons. Under the bar is the grid of recipe cards. **Card size picker:** a Fill bar (10px corners, 4px padding) with three small pictures of a row, each 44 × 28px (36px tall on a touch screen): one wide block, three blocks, five thin blocks, drawn in Ink 2 and in Accent hover when chosen. Each has a spoken name and a tooltip ("One recipe in a row", "Three recipes in a row", "Five recipes in a row"). The chosen picture has a Tint plate (6px corners) behind it, and the plate slides to the picture that is pressed in 300ms. The choice is kept in the browser for both recipe pages; it starts at three. **Tag colours** (Recipes page only; a recipe with a category shows no tags, has no Tags box and has the plain 1px line): every tag in use has one colour of its own, and the line round a recipe card has the colour of its tag. There are 24 colours (`lib/tag-colour.ts`): twelve hues, 27.5 degrees apart over the whole wheel except the reds, which mean deleting and errors here, each in a dark tone and a light tone. So two tags differ in tone, or in hue by at least 27.5 degrees. (Before, a hue was made from the name alone, and two tags could be 9 degrees apart and look the same.) A tag takes its place among the 24 from its name; when two want the same place, the second in the alphabet takes the next free one. The tones and the strength are the tokens `--tag-l`, `--tag-l-2` and `--tag-c` in `app/globals.css`: on Surface the light tone is about 3.1:1 and the dark tone about 7:1 (stronger with Increase contrast). These are the only colours not listed as a named token, because a tag can have any name. The line is 2px. **A card with no tag** keeps the 1px Separator line, so colour is only there when it says something. **A card with two or three tags** has the line in equal parts, one for each tag, with a clean break between them and no blend, starting at the top left; with more than three tags the line shows the first three. **Never by colour alone:** every tag is also named on the card, in its label, with a dot of its colour (10px; 12px on the filter buttons) before the name; the smallest card, which has no room for the names, shows the dots, each with the name as its tooltip and its spoken name. The tag filter buttons above the cards have the same dots, so they are the key to the colours. A selected card has the Accent line and the Tint fill in place of its tag colour. The recipe cards no longer have the Mix 1 line of a previous meal: every recipe card had it, so it said nothing. **The three sizes** (from 768px; a narrower window has 1, 2 or 3 in a row, and 1, 2 or 4 from 640px): one in a row shows the name (Source Serif 4, 20px), the stars, the line of facts, four lines of ingredients, three lines of the steps and the tags; three in a row shows the name (17px), the stars, the facts, two lines of ingredients and the tags; five in a row shows the name (15px, three lines at most) and how long it takes, in a card with 12px padding and 12px between cards. **The change of size is animated:** every card in sight glides, and grows or shrinks, from where it was to where it is in 380ms (ease-out); cards that come into sight fade in. The first card that was in sight stays at the same height in the window, so the place in the list is kept. With reduce motion there is no glide and no slide, only the kept place. With no recipes, one centred card says "No recipes yet" with a Tinted "Add your first recipe" button. **An opened recipe** is a sheet over the page, made with the browser's own dialog, as the picture editor is: the page behind is dimmed with Scrim, blurred and cannot be pressed, and it does not change or scroll, so closing the sheet is a return to exactly the place where the card was pressed. Nothing in the list is opened in place, and no card is marked afterwards. The sheet is Surface with 16px corners, 768px wide at most (16px from each edge of a narrow window) and never taller than the window less 16px at top and bottom. It has three parts, divided by 1px Separator lines: at the top, always in sight, an Eyebrow line ("Lunch and dinner" or the category), the recipe's name in the Page title style (Source Serif 4, 32px semibold) and its stars, with the place of the recipe at the right in Caption ("3 of 427"); in the middle the boxes, which scroll; at the bottom, always in sight, the row of buttons. In an opened lunch or dinner recipe, the group "About" ends with the label "Plate" (Caption semibold in Ink 2) and three tick boxes in one row: "Protein", "Vegetables" and "Starch". The "New recipe" sheet and the Other recipes do not have them. **Every button of the sheet is in that one row**, so that the pointer does not cross the sheet between them; the top has no button. In that row the "Active" tick is at the left. At the right, 8px apart and always in this order: the round "‹" and "›", a Grey "Close", a Grey "Move to ▾", a Destructive "Delete" (Fill with Danger text) and the Filled "Save", which is the last button on every recipe. **Keys:** Command-S (Ctrl+S) and Command-Return save from anywhere in the sheet; Return in a box of one line is Save, and in a tall box it is a new line; Escape is Close. The tooltips of Save and Close name their keys. **What each button does:** "Close", Escape and a press on the dimmed page close the sheet; if a box was changed or a place chosen they ask first ("Close "…" without saving? Your changes are lost."), and otherwise they do not. "Save" saves and closes the sheet; but in a recipe that was reached with "‹" or "›" a save leaves the sheet open and the button reads "Saved", so that recipes can be edited one after the other (a save that moves the recipe always closes it). It is disabled until a box changes or a place is chosen, and if the save fails the sheet stays open with the error. "Delete" is never the Filled button and asks first ("Delete "…"? Its file is removed for good. This cannot be undone.") because the file cannot be brought back. "Move to" is a **pop-up button** (`MoveMenu` in `components/recipes-view.tsx`): after its words stand two small arrows, one up and one down, drawn in a 1.5px line, which say that it opens a list and does not act at once. A press opens its **menu** above the button, lined up with its right edge, and the button has the 2px Accent ring at 30% while it is open. The menu is glass (see Glass): 256px wide, 16px corners, a 1px Separator line, 6px padding, no shadow, 320px tall at most and scrolling inside itself beyond that. Its rows are 36px tall (44px on a touch screen), Body text, 6px corners, Fill on hover and on keyboard focus. The rows are in groups divided by a 1px Separator line: "Recipes (lunch and dinner)" (on Other recipes only), the categories in the order of the alphabet, then "New category…" in Ink 2. Every row has a column of 16px for a tick at its left, so the names line up; the chosen place has the tick and is semibold in Accent hover, so it is not told by colour alone. Keys: the arrows, Home and End move through the rows, Return chooses, and Escape closes the menu and not the sheet. A press elsewhere closes it. Choosing a place moves nothing yet: the button becomes Tinted and names the place ("Move to: Desserts ▾"), and Save is the confirmation; there is no line of words about it. The first row of the menu is then "Do not move", in Ink 2 in a group of its own, which takes the choice back. The "Active" tick is shown only for a recipe that is, or is about to be, a lunch or dinner recipe: it goes as soon as a category is chosen, because the planner will not use the recipe. "New category…" opens a Fill box above the buttons with a field "Name of the new category" and a Grey "Cancel". The field offers the categories there are already, in the order of the alphabet (capitals do not change the order), so that a category is not made twice; Enter in the field is Save, and Escape there closes only that box. **After a move or a delete** the card's place in the grid is taken by a line of the same size as a card (1px dashed Control border, 16px corners, Body text in Ink 2), so the cards round it stay where they are. It says what happened and ends in text links: "Undo" (after a move only; it puts the recipe back), a link to the other page, and "Hide". It stays for 5 seconds and then goes by itself; the cards then close up over its place with the same 380ms glide as a change of card size (no glide with reduce motion). The 5 seconds wait while the pointer or the keyboard is on the line, so that Undo can be reached. It also goes when another recipe is opened. If neither neighbour of the card is on the page, the same line stands by itself in a cell of the grid, where the cards were. No message is shown under the page title. **From one opened recipe to the next:** in the row of buttons, before "Close", stand two round buttons, "‹" and "›", the same as in the calendar (36px, 44px on a touch screen; Ink 2, Fill on hover, a 2px Accent ring at 30% on keyboard focus; 40% when there is no recipe that way). They go to the recipe before and after in the order of the cards on show, so a search or a filter also limits them. The left and right arrow keys do the same, but not while the cursor is in a box. If a box was changed or a place chosen they ask first, as Close does. The pressed arrow keeps the keyboard focus. There is no animation between recipes. **The menu of a card:** a right click on a card (or the menu key) opens a menu at the pointer, so that a move or a delete needs no way to the sheet and back. It is glass, as the "Move to" menu is: a 1px Separator line, 16px corners, 6px padding, 224px wide, no shadow, kept 8px inside the window. Its rows are 32px tall (44px on a touch screen), Body text, 6px corners, Fill on hover and on keyboard focus: "Open", "Select", then under a Separator line a Caption semibold "Move to" with the places in the order of the alphabet, then under a Separator line "Delete…" in Danger. A place pressed here moves the recipe at once, and the dashed line with Undo follows; "Delete…" asks first. Arrow keys move through the rows; Escape, a press elsewhere and a scroll close it. It does not open while recipes are being selected. A new category is made in the sheet or in the bar of the selected recipes, not here. **Selecting several recipes:** a Grey "Select" button stands between the search field and the card size picker. A press held on a card for half a second starts the same selection with that card ticked (mouse or finger; a finger that moves more than 10px is a scroll and starts nothing; a phone gives a short buzz). The button stays, because a held press cannot be found by looking and cannot be done with the keyboard. Pressing it turns it into a Tinted "Done" and every card gets a round mark at its top right: 24px, a 1.5px Control ring on Surface, and when ticked Accent with a white tick drawn in a 2px line. A press anywhere on a card then ticks it and does not open it; a ticked card has the Tint fill and an Accent border, so the tick is not told by colour alone. The stars cannot be pressed meanwhile. A bar of the selected recipes stays 16px above the bottom of the window: Surface, 1px Control border, 16px corners, no shadow. At its left it says "3 selected" (Body, semibold; "Select recipes" with none) and has the text link "Select all" or "Select none", which is about the recipes on show. At its right, 8px apart and in the order of an opened recipe: a Grey "Move to ▾", a Destructive "Delete", then, only after a place is chosen, the Filled "Move 3 recipes", and last a Grey "Done". These are the only two things that can be done with a selection. "Move to" works as in the sheet: choosing a place moves nothing, the button becomes Tinted and names the place, and the Filled button confirms; "New category…" opens the same Fill box above the buttons. Delete asks first and names how many. "Move to" and "Delete" are disabled with nothing ticked. Done, the Tinted "Done" and Escape end the selection and change nothing. After a move or a delete the selection ends, and one dashed line stands in the place of the first of those cards ("3 recipes are now under Desserts."), with Undo after a move, which puts each recipe back where it was. There is no animation.
- **Other recipes:** the same page for the recipes that are not a lunch or a dinner, each under a category (Desserts, Cocktails, Bread and Snacks are offered from the start; a category exists only while a recipe is in it). Page title with no line under it (no count and no explanation), and the same Filled "New recipe" button; here the form has one more field, "Category" (in Meal text semibold), which offers the categories and takes a new name, and no "Tags" box: these recipes have no tags. From 640px the word "Category" and its box are on one line, 16px apart; on a narrower screen the box is under the word. Below the search field, one filter button for each category in use (the same buttons as the tag filter on Recipes; shown from two categories), then one group for each category: its name as a Section title, and its cards under it. **Two columns of categories:** from 768px the categories stand in two columns, 32px apart: shared out by size, so that the two columns are about as long when every category is open: the height of a category is counted as its rows of cards plus half a row for its name, and the categories are placed tallest first, each in the column that is shorter so far. Inside a column they keep the order of the alphabet. In a column each category follows the one above it at once, 4px under a closed one and 24px under an open one; the two columns are not lined up with each other, so a tall open category at the left does not push down a category at the right. A column is half as wide, so it holds fewer cards in a row: one, two or three for the three card sizes. Below 768px, and when only one category is on show, there is one column. Nothing stands under the categories: the page has no closing line of text. **A category opens and closes:** its name is a button, as a month is on the History page: a "›" in Ink 2 before the name, pointing down while the category is open, the name in the Section title, and after it the number of its recipes in Caption; Fill on hover, 10px corners, 36px tall (44px on a touch screen). Every category is closed to begin with, so the page is a short list of all the categories, 4px apart, and none is reached by scrolling past the cards of another. What is opened is kept in the browser. A text link at the right above the first category, "Open all categories" or "Close all categories", does all of them. Its press area is the size of a button (36px tall, 44px on a touch screen, 8px at each side, Fill on hover, 10px corners), and nothing lies over it. While a search or a filter is on, every category with a match is open, has no "›" and cannot be closed, and the link is not shown. A recipe that is added opens its category. The arrows of an opened recipe and "Select all" go through the cards of the open categories only. A card has no "Not active" label and an opened recipe has no "Active" tick, because Active is about the planner. "Move to ▾" starts with "Recipes (lunch and dinner)", which puts the recipe back. With nothing here, one centred card says "Nothing here yet" with a Tinted "Add a recipe" button.
- **Find a recipe:** Page title, then one card with the question "What do you feel like?" (Meal text, semibold) above a two-line field and a Filled "Find recipes" button, which reads "Finding…" while working. While the field still holds the words the recipes on the page were asked for, it reads "Find three more" and adds three different recipes under the ones already there; as soon as the words are changed it reads "Find recipes" again, and pressing it starts from an empty page. While working, one line of Help text says it can take a minute. Then one card per recipe: the Recipe name (Source Serif 4, 20px), a Caption line of facts ("8 ingredients · 5 steps") and its tags on the left, and, on the right, a Grey "Copy as text" button (it copies the name, the ingredients and the steps) and a Tinted "Save" button, which becomes an "In your recipes" label (the Accepted colours) once saved, and last a round × button (36px; 44px on a touch screen; Ink 2, turning Danger on a Fill circle on hover) that takes the card off the page. Under a divider, two columns: "Ingredients" (the "Serves" stepper, then a plain list) and "Recipe" (a numbered list, numbers in Ink 2); they stack on a narrow screen. Between the field and the button sits a segmented control (at most 384px wide) with two choices, "Old recipes" and "New recipes"; "New recipes" is chosen to start. Changing the choice makes the button read "Find recipes" again, since the next three are a new search.
- **Guidance** (for testing): Page title, then one card: a table of nine plates, the weight goal down the side and exercise across the top (its hours in a Caption under each heading). Each plate is a circle in three parts, starting at the top and going clockwise: vegetables, protein, starchy carbohydrate, each with its percentage written on it and a 2px Surface line between the parts. "Lose steadily" with "A lot" reads "Planned as Lose gently" under its plate. Under the table, the legend (the same swatches as "Who is home?") and one Caption line.
- **History:** Page title with a segmented control at the right of the same row, "Weeks" and "All dishes", 320px wide at most (under the title on a narrow screen). In the Weeks view a second row follows: on the left, **which plans to show**, a bar built like a segmented control (Fill, 10px corners, 4px padding) holding three buttons, "Accepted", "Drafts" and "Rejected". Each is on or off by itself, so any mix can be shown: on is the chosen look of a segment (Tint fill, Accent hover text, semibold) with a ✓ before the word, so it is not told by colour alone; off is Ink on the bar, Fill hover on hover; 44px tall. Only "Accepted" is on to begin with. With none on, one line of Help text says to choose one. On the right of that row are the dates (below). There is no tick box for drafts any more. **All dishes** is one card holding every dish ever cooked or accepted, A to Z, in two columns on wider screens, on a Canvas panel like a plan: each dish is a Surface box (10px corners, 12px apart) with the Mix 1 line of a previous meal, the dish in 15px Ink and its stars under it. **Weeks** is one card per plan with its week, status label, Copy button, a delete × and the plan in the same layout as the Plan page, read-only: no tick boxes and no hover. History is the only page where a plan is set smaller, so that more weeks fit on a screen (`compact` on `PlanGrid`): the card has 12px padding (not 20 or 24px) and 8px between its title row and the plan; the week is in Sub title (17px semibold), not Section title; the dishes and day names are in Caption text (13px), not Meal text (17px); a meal box has 10px at the sides and 4px above and below, with the stars straight under the dish; boxes and rows are 6px apart; the Canvas panel has 8px padding. **Deleting a plan:** a round × at the right of "Copy as text" (36px, 44px on a touch screen; Ink 2, turning Danger on a Fill circle on hover). It asks first, naming the week and saying it cannot be undone, then the card leaves the page. The line round each box is the same as on the Plan page (previous, new, written by hand). **Dates:** at the right of the second row (under the plan filter when the row is too narrow), a bar built in the same way: Fill, 10px corners, 4px padding. It holds two buttons, "From" and "To", each a Caption name in Ink 2 and then the date in Body text ("23 Nov 2026"), or "Any" when none is set; 44px tall, the same as a segment, so the two bars on the row are the same height; 6px corners, Fill hover on hover. A button with a date takes the chosen look of a segment: Tint fill, Accent hover text, semibold. Pressing a button opens the app's own calendar (`components/date-range.tsx`), not the browser's; there are no boxed date fields and no "dd/mm/yyyy". The button whose calendar is open has a 2px Accent ring at 30%. **Calendar:** a panel that floats 4px under the bar and lies over the page: Surface, 1px Control border, 16px corners, 12px padding, 288px wide (336px on a touch screen; never wider than the window less 32px); no shadow. It lines up with the right end of the bar from 640px and with the left end below. Top row: round "‹" and "›" buttons (36px, Ink 2, Fill on hover) with the month and year between them in Source Serif 4, 17px semibold. Then the first letters of the days, Monday first, in Caption semibold Ink 2. Then six rows of days, each a 36px circle (44px on a touch screen) in Body text with tabular figures: Fill on hover; today has a 1px Accent line inside it and is semibold; the two chosen dates are Accent with On-accent text, semibold; the days between them have a Tint band that runs from circle to circle, rounded at its two ends; a day that cannot be chosen ("From" after "To", or the reverse) is Ink 2 at 50%. When that end has a date, a "Any date" text link under a Separator line clears it. Choosing a day closes the calendar; so do Escape and a press anywhere else, and only one calendar is open at a time. Keys: arrows move a day or a week, Page Up and Page Down a month, Enter chooses. While either date is set, a round × (36px, Ink 2) at the end of the bar clears both. A week is shown when any of its days, Monday to Friday, is between the dates; with nothing between them, one line of Help text says so. **Months:** the weeks are always grouped by month, also when only one month is on show. Each month has a heading outside the cards: a button with a "›" in Ink 2 and the month and year in Source Serif 4, 20px semibold, Ink (Fill on hover, 10px corners, 36px tall, 44px on a touch screen). Pressing it folds that month's cards away or brings them back; the "›" points down while open. To begin with only one month is open, the month of the latest accepted plan, and the others are folded; if that month is not on show, the first month on show is open. What is opened or folded by hand is not kept after a reload. "Copy as text" still copies the plain-text version.
