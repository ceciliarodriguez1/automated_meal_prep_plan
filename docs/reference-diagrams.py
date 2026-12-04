"""Draws the page pictures of docs/REFERENCE.md as SVG files (ref-*.svg).

Usage: python3 docs/reference-diagrams.py <docs folder>

Each picture is a wireframe of one page of the app: a simplified layout with the real labels.
The people and the dishes in the pictures are examples only.
"""
import math
import sys
import textwrap
from xml.sax.saxutils import escape

OUT = sys.argv[1]

# The colours of the site (app/globals.css, light appearance).
INK, INK2, LINE, SEP, CANVAS = "#03045e", "#35607f", "#457b9d", "#c3e6f1", "#eef8fb"
ACCENT, ACCENT_H, TINT, FILL = "#0077b6", "#023e8a", "#caf0f8", "#dcecf3"
GREEN, GREEN_T = "#14665a", "#d5f0ea"
RED, RED_T = "#b00f1c", "#fde8ea"
SAND = "#dccbaa"
WEEK_BOX, WEEK_FIELD, AVOID_BOX, AVOID_FIELD = "#a7e8f5", "#e3f8fc", "#ff7f50", "#ffe3d8"
HOME_LUNCH, HOME_DINNER, HOME_BOTH = "#caf0f8", "#00b4d8", "#023e8a"
MIX_1, MIX_2 = "#023e8a", "#90e0ef"
STAR, STAR_LINE, STAR_OFF = "#f5c518", "#8a6100", "#b98900"
PILL_ON = "#a6bbd6"
SCRIM = "#787eac"
NOTE = "#b74b21"  # the numbered callouts; this colour is not in the site
WHITE = "#ffffff"

SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"
SERIF = "'Source Serif 4', Georgia, 'Times New Roman', serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
W = 760
STAR_PATH = "M12 2.8l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.31l-5.69 2.99 1.09-6.33-4.6-4.49 6.36-.92z"
NAV = ["Plan", "Household", "Recipes", "Find a recipe"]
MENUS = {"Plan", "Household", "Recipes"}  # these entries open a menu with their pages
OWNER = {"History": "Plan", "Rules": "Household", "Guidance": "Household"}


# ---------------------------------------------------------------- helpers
def doc(name, h, title, desc, body):
    text = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" role="img" '
        f'aria-labelledby="t d" font-family="{SANS}">\n<title id="t">{escape(title)}</title>\n'
        f'<desc id="d">{escape(desc)}</desc>\n<rect width="{W}" height="{h}" fill="#ffffff"/>\n'
        + "\n".join(body) + "\n</svg>\n"
    )
    with open(f"{OUT}/{name}", "w") as f:
        f.write(text)


def tw(s, size, bold=False):
    """An estimate of the width of a text."""
    return len(s) * size * (0.585 if bold else 0.545)


def box(x, y, w, h, fill=WHITE, stroke="none", rx=8, sw=1.2, dash=False):
    d = ' stroke-dasharray="5 4"' if dash else ""
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>'


def t(x, y, s, size=12, weight=400, fill=INK, anchor="start", serif=False, mono=False, deco=None):
    fam = f' font-family="{SERIF}"' if serif else f' font-family="{MONO}"' if mono else ""
    dec = f' text-decoration="{deco}"' if deco else ""
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{fam}{dec}>{escape(s)}</text>'


def line(x1, y1, x2, y2, colour=SEP, sw=1):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{colour}" stroke-width="{sw}"/>'


def frame(h, active=None):
    """The page: pale blue, with the white header and its four entries."""
    b = [box(0.75, 0.75, W - 1.5, h - 1.5, CANVAS, "none", rx=12)]
    if active is not None:
        b += [box(0.75, 0.75, W - 1.5, 40, WHITE, "none", rx=12), box(0.75, 20, W - 1.5, 21, WHITE, "none", rx=0),
              line(0, 41, W, 41), t(24, 26, "Weekly Meal Planner", 12.5, 600)]
        x = 736
        for name in reversed(NAV):
            menu = name in MENUS
            w = tw(name, 11, True) + 16 + (14 if menu else 0)
            x -= w
            on = name == OWNER.get(active, active)
            ink = ACCENT_H if on else INK2
            if on:
                b.append(box(x, 10, w, 22, TINT, rx=7))
            b.append(t(x + 8, 25, name, 11, 600, ink))
            if menu:
                b.append(f'<path d="M{x + w - 16:.1f},19.5 l3.5,3.5 l3.5,-3.5" fill="none" stroke="{ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>')
            x -= 4
    b.append(box(0.75, 0.75, W - 1.5, h - 1.5, "none", SEP, rx=12, sw=1.5))
    return b


def card(x, y, w, h, stroke="none", sw=1.2):
    return box(x, y, w, h, WHITE, stroke, rx=14, sw=sw)


KINDS = {"primary": (ACCENT, WHITE), "tinted": (TINT, ACCENT_H), "quiet": (FILL, INK), "reject": (FILL, RED)}


def button(b, x, y, label, kind="quiet", h=26, size=11.5, right=False, w=None):
    """A button. `right`: x is its right edge. Returns its left edge and its width."""
    w = w or tw(label, size, True) + 22
    if right:
        x -= w
    fill, ink = KINDS[kind]
    b += [box(x, y, w, h, fill, rx=8), t(x + w / 2, y + h / 2 + size * 0.36, label, size, 600, ink, "middle")]
    return x, w


def buttons_right(b, xr, y, items, gap=7):
    """Buttons in a row that ends at xr. `items` are (label, kind), from left to right."""
    for label, kind in reversed(items):
        x, _ = button(b, xr, y, label, kind, right=True)
        xr = x - gap
    return xr


def link(x, y, s, size=11.5, anchor="start"):
    return t(x, y, s, size, 600, ACCENT, anchor, deco="underline")


def field(x, y, w, h=28, text="", placeholder=False, fill=WHITE, size=11.5):
    out = [box(x, y, w, h, fill, LINE, rx=8, sw=1)]
    if text:
        out.append(t(x + 10, y + 18, text, size, 400, INK2 if placeholder else INK))
    return out


def stars(x, y, n, size=11):
    """Five stars; n of them are given. y is the top."""
    out = []
    k = size / 24
    for i in range(5):
        on = n is not None and i < n
        out.append(f'<path d="{STAR_PATH}" transform="translate({x + i * (size + 2):.1f},{y:.1f}) scale({k:.3f})" '
                   f'fill="{STAR if on else "none"}" stroke="{STAR_LINE if on else STAR_OFF}" stroke-width="1.6" stroke-linejoin="round"/>')
    return out


def badge(b, x, y, label, tone="draft"):
    fill, ink = {"draft": (FILL, INK2), "accepted": (GREEN_T, GREEN), "rejected": (RED_T, RED), "new": (TINT, ACCENT_H)}[tone]
    w = tw(label, 10.5, True) + 12
    b += [box(x, y, w, 18, fill, rx=5), t(x + w / 2, y + 13, label, 10.5, 600, ink, "middle")]
    return w


def pill(b, x, y, label, on=False, add=False, dot=None, h=24, plain=False):
    """A round pill. `add`: the dashed "+ Add". `dot`: the colour of a tag. `plain`: a tag, not a button."""
    text = ("✓ " if on and not plain else "") + label
    w = tw(text, 11, not plain) + 20 + (12 if dot else 0)
    if add:
        b.append(box(x, y, w, h, WHITE, LINE, rx=h / 2, sw=1, dash=True))
    else:
        b.append(box(x, y, w, h, (TINT if dot or plain is None else PILL_ON) if on else FILL, rx=h / 2))
    tx = x + 10
    if dot:
        b.append(f'<circle cx="{x + 13:.1f}" cy="{y + h / 2:.1f}" r="4" fill="{dot}"/>')
        tx += 12
    b.append(t(tx, y + h / 2 + 4, text, 11, 400 if plain else 600, INK if on else INK2))
    return w


def chip(b, x, y, label):
    """A remembered item with its x."""
    w = tw(label, 11.5) + 36
    b += [box(x, y, w, 24, FILL, rx=12), t(x + 11, y + 16, label, 11.5), t(x + w - 14, y + 16.5, "×", 13, 400, INK2, "middle")]
    return w


def note(x, y, n):
    """A numbered callout. The table under the picture explains each number."""
    return [f'<circle cx="{x}" cy="{y}" r="8.5" fill="{NOTE}" stroke="#ffffff" stroke-width="1.5"/>',
            t(x, y + 3.8, str(n), 10.5, 700, WHITE, "middle")]


def segmented(b, x, y, w, options, on, h=34):
    """A row of choices; one is chosen. An option is a label or (label, detail)."""
    b.append(box(x, y, w, h, FILL, rx=8))
    part = (w - 6) / len(options)
    for i, option in enumerate(options):
        label, detail = option if isinstance(option, tuple) else (option, None)
        cx = x + 3 + part * i + part / 2
        chosen = i == on
        if chosen:
            b.append(box(x + 3 + part * i, y + 3, part, h - 6, TINT, rx=5))
        if detail:
            b += [t(cx, y + h / 2 - 1.5, label, 11.5, 600 if chosen else 400, ACCENT_H if chosen else INK, "middle"),
                  t(cx, y + h / 2 + 11, detail, 9.5, 400, ACCENT_H if chosen else INK2, "middle")]
        else:
            b.append(t(cx, y + h / 2 + 4, label, 11.5, 600 if chosen else 400, ACCENT_H if chosen else INK, "middle"))


def stepper(b, x, y, label, value):
    w = tw(f"{label} {value}", 11.5) + 74
    b += [box(x, y, w, 26, FILL, rx=13), t(x + 13, y + 17, label, 11.5), t(x + 13 + tw(label + " ", 11.5), y + 17, str(value), 11.5, 700)]
    for i, sign in enumerate(("−", "+")):
        cx = x + w - 37 + i * 24
        b += [f'<circle cx="{cx:.1f}" cy="{y + 13}" r="10" fill="#ffffff"/>', t(cx, y + 17.5, sign, 13, 600, INK, "middle")]
    return w


def checkbox(x, y, on=False, size=13):
    out = [box(x, y, size, size, ACCENT if on else WHITE, ACCENT if on else LINE, rx=3.5, sw=1.2)]
    if on:
        out.append(f'<path d="M{x + 3},{y + 6.8} l2.6,2.6 l4.6,-5.2" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')
    return out


def chevron(x, y, opened):
    """The sign before a heading that opens and closes."""
    d = f"M{x},{y - 2} l4,4 l4,-4" if opened else f"M{x + 2},{y - 4} l4,4 l-4,4"
    return f'<path d="{d}" fill="none" stroke="{INK2}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'


def round_x(x, y, colour=INK2, size=14):
    return t(x, y + size * 0.34, "×", size, 400, colour, "middle")


def wrap(x, y, s, chars, size=12, weight=400, fill=INK, gap=None, serif=False, most=None):
    lines = textwrap.wrap(s, chars)
    if most and len(lines) > most:
        lines = lines[:most]
        lines[-1] = lines[-1].rstrip(" ,.") + "…"
    gap = gap or size * 1.35
    return [t(x, y + i * gap, one, size, weight, fill, serif=serif) for i, one in enumerate(lines)], len(lines)


def avatar(cx, cy, r, letter, size=None):
    return [f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{FILL}"/>',
            t(cx, cy + (size or r) * 0.36, letter, size or r, 600, INK, "middle", serif=len(letter) == 1)]


# ---------------------------------------------------------------- Plan, part 1: the choices of the week
H = 744
b = frame(H, "Plan")
b.append(t(24, 82, "Week of 7 December 2026", 25, 600, serif=True))
x = buttons_right(b, 702, 58, [("← Previous", "quiet"), ("Next Monday", "quiet"), ("Following →", "quiet")])
b += [box(710, 58, 26, 26, FILL, rx=8), box(717, 66, 12, 11, "none", INK, rx=2, sw=1.2), line(717, 70, 729, 70, INK, 1.2),
      line(720.5, 63.5, 720.5, 66.5, INK, 1.2), line(725.5, 63.5, 725.5, 66.5, INK, 1.2)]
b += note(x - 6, 71, 1)
b += [card(24, 98, 712, 624), t(44, 128, "Who is home?", 16, 600)]
cols = [140 + i * 194 for i in range(3)]
for cx, letter in zip(cols, "ABC"):
    b += avatar(cx + 93, 158, 17, letter)
days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
states = [("both", "both", "dinner"), ("both", "lunch", "dinner"), ("both", "both", "away"), ("lunch", "both", "dinner"), ("both", "away", "dinner")]
HOME = {"away": ("Not home", WHITE, INK2, 400), "lunch": ("Lunch", HOME_LUNCH, INK, 600), "dinner": ("Dinner", HOME_DINNER, INK, 600), "both": ("Both", HOME_BOTH, WHITE, 600)}
for r, (day, row) in enumerate(zip(days, states)):
    y = 186 + r * 34
    b.append(t(44, y + 19, day, 13.5, 600, serif=True))
    for cx, state in zip(cols, row):
        word, fill, ink, weight = HOME[state]
        b += [box(cx, y, 186, 28, fill, LINE if state == "away" else "none", rx=8, sw=1, dash=state == "away"),
              t(cx + 93, y + 18, word, 11.5, weight, ink, "middle")]
b += note(130, 200, 2)
b.append(link(44, 376, "Reset"))
b += note(88, 372, 3)
x = 716
for word, fill in reversed([("Not home", None), ("Home for lunch", HOME_LUNCH), ("Home for dinner", HOME_DINNER), ("Home for both", HOME_BOTH)]):
    x -= tw(word, 11.5)
    b.append(t(x, 376, word, 11.5, 400, INK2))
    x -= 18
    b.append(box(x, 365, 12, 12, fill or WHITE, "none" if fill else LINE, rx=3.5, sw=1, dash=not fill))
    x -= 16
b += [line(44, 394, 716, 394), t(44, 420, "Where should the meals come from?", 13.5, 600),
      t(674, 420, "Solver", 11.5, 600, INK, "end"), box(682, 407, 34, 19, "#b7d5e2", rx=9.5), '<circle cx="691.5" cy="416.5" r="7.5" fill="#ffffff"/>']
b += note(626, 416, 4)
b += [f'<circle cx="49" cy="443" r="4" fill="{MIX_1}"/>', t(59, 447, "Previous meals", 11.5, 600), t(152, 447, "55%", 11.5, 400, INK2),
      f'<circle cx="711" cy="443" r="4" fill="{MIX_2}"/>', t(701, 447, "New meals", 11.5, 600, INK, "end"), t(634, 447, "45%", 11.5, 400, INK2, "end"),
      box(44, 457, 672, 10, MIX_2, rx=5), box(44, 457, 370, 10, MIX_1, rx=5), box(404, 457, 10, 10, MIX_1, rx=0),
      f'<circle cx="414" cy="462" r="9" fill="#ffffff" stroke="{LINE}" stroke-width="1.2"/>']
b += note(414, 440, 5)
b += [line(44, 484, 716, 484), t(44, 510, "What is the goal this week?", 13.5, 600), t(392, 510, "How much exercise this week?", 13.5, 600)]
segmented(b, 44, 520, 324, ["Maintain", "Lose gently", "Lose steadily"], 0, h=40)
segmented(b, 392, 520, 324, [("Little", "under 2½ hours"), ("Moderate", "2½ to 5 hours"), ("A lot", "over 5 hours")], 1, h=40)
b += note(380, 505, 6)
b += [line(44, 578, 716, 578), t(44, 604, "What do you want to use up?", 13.5, 600)]
b += field(44, 614, 672, 54, "chicken thighs, spinach, a tin of sweetcorn")
b += note(252, 600, 7)
x, w = button(b, 44, 680, "Generate plan", "primary", h=28)
b += note(x + w + 14, 694, 8)
doc("ref-plan.svg", H, "The Plan page: the choices of the week",
    "The header has eight page links. Below the title are the buttons to change the week. The card Who is home has a table with one box "
    "for each person and day, a slider for previous meals and new meals, the Solver switch, the goal, the exercise, a box for food to use up "
    "and the button Generate plan.", b)

# ---------------------------------------------------------------- Plan, part 2: the plan, the ingredients, the shopping list
H = 1010
b = frame(H)
b += [card(24, 16, 712, 646), t(44, 48, "This week's plan", 16, 600)]
badge(b, 178, 34, "Draft")
b += note(232, 43, 1)
buttons_right(b, 716, 30, [("Copy as text", "quiet"), ("Reject plan", "reject"), ("Accept plan", "primary")])
b += [box(44, 66, 672, 388, CANVAS, rx=8), t(140, 86, "Lunch", 10.5, 600, INK2), t(427, 86, "Dinner", 10.5, 600, INK2)]
ORIGIN = {"previous": MIX_1, "new": MIX_2, "own": SAND}
# (dish, origin, stars, selected, label, line under the stars)
A = ("Chicken, rice and broccoli", "previous", 4, False, None, "You have: chicken thighs")
B = ("Lentil and spinach soup, brown rice", "new", None, True, None, None)
C = ("Baked salmon, potatoes, green beans", "new", None, False, "New", None)
D = ("Beef chilli with beans and rice", "previous", 5, False, None, None)
E = ("Omelette, salad and new potatoes", "own", 3, False, None, None)
week = [(A, C), (A, C), (B, D), (B, D), (None, E)]
for r, (day, meals) in enumerate(zip(days, week)):
    y = 94 + r * 66
    b.append(t(54, y + 22, day, 12.5, 600, serif=True))
    for c, meal in enumerate(meals):
        x = 140 + c * 287
        if meal is None:
            b += [box(x, y, 277, 58, "none", LINE, rx=8, sw=1, dash=True), t(x + 12, y + 22, "Nobody home", 12.5, 400, INK2)]
            continue
        dish, origin, n, picked, label, extra = meal
        b += [box(x, y, 277, 58, TINT if picked else WHITE, ORIGIN[origin], rx=8, sw=2), t(x + 12, y + 20, dish, 12.5),
              t(x + 266, y + 19, "Edit", 10.5, 600, INK2, "end"), t(x + 266, y + 50, "Move", 9, 600, INK, "end")]
        b += stars(x + 12, y + 27, n)
        if label:
            badge(b, x + 84, y + 24, label, "new")
        if extra:
            b.append(t(x + 12, y + 51, extra, 10.5, 400, INK2))
b += note(330, 94, 2) + note(330, 226, 3) + note(716, 109, 4) + note(716, 141, 5) + note(236, 127, 6)
b += [link(140, 440, "Select all lunches"), link(427, 440, "Select all dinners"),
      line(44, 472, 716, 472), t(44, 498, "Change 2 selected meals", 13.5, 600),
      box(44, 510, 336, 96, WEEK_BOX, rx=0), t(60, 532, "This week only", 12, 600), box(380, 510, 336, 96, AVOID_BOX, rx=0), t(396, 532, "Always avoid", 12, 600)]
b += field(60, 542, 304, 48, "something quicker", fill=WEEK_FIELD) + field(396, 542, 304, 48, "Person B does not like aubergine", fill=AVOID_FIELD)
b += note(44, 510, 7)
x, w = button(b, 44, 618, "Change 2 meals", "tinted")
x2, w2 = button(b, x + w + 8, 618, "Clear selection")
b += note(x2 + w2 + 14, 631, 8)

b += [card(24, 678, 712, 132), t(44, 710, "Ingredients", 16, 600)]
b += note(142, 705, 9)
button(b, 716, 692, "Copy as text", right=True)
b += [t(44, 742, "Chicken, rice and broccoli", 13.5, 600), t(44, 758, "Monday lunch, Tuesday lunch", 10.5, 400, INK2)]
stepper(b, 44, 768, "Serves", 5)
for i, item in enumerate(["750 g chicken thighs", "375 g rice", "500 g broccoli", "2 tbsp soy sauce", "2 cloves garlic", "1 lemon"]):
    b.append(t(330 + (i // 3) * 200, 742 + (i % 3) * 17, item, 11.5))
b.append(t(330, 796, "▸ Recipe", 11.5, 600, INK2))

b += [card(24, 826, 712, 162), t(44, 858, "Shopping list", 16, 600)]
b += note(168, 853, 10)
b += [t(44, 884, "Item", 10.5, 600, INK2), t(246, 884, "Amount", 10.5, 600, INK2)]
b += field(44, 890, 194, 28) + field(246, 890, 62, 28)
button(b, 316, 891, "Add")
for i, (item, amount, done) in enumerate([("Broccoli", "500 g", False), ("Lemons", "2", True), ("Rice", "1 kg", False)]):
    y = 852 + i * 30
    ink = "#8fa9b9" if done else INK
    b += checkbox(400, y, done)
    b += [t(424, y + 11, item, 12.5, 400, ink, deco="line-through" if done else None),
          t(684, y + 11, amount, 11.5, 400, "#8fa9b9" if done else INK2, "end", deco="line-through" if done else None), round_x(704, y + 7)]
    if i < 2:
        b.append(line(400, y + 21.5, 716, y + 21.5))
b.append(link(400, 962, "Clear ticked"))
doc("ref-plan-meals.svg", H, "The Plan page: the plan, the ingredients and the shopping list",
    "The card This week's plan has a status label and the buttons Copy as text, Reject plan and Accept plan. Each day has a lunch box and a dinner box. "
    "Each box has the dish, its stars and the buttons Edit and Move. Below are the two feedback boxes, This week only and Always avoid, and the button "
    "Change meals. Then come the Ingredients card and the Shopping list card.", b)

# ---------------------------------------------------------------- Plan: the dish picker
H = 372
b = [box(0.75, 0.75, W - 1.5, H - 1.5, SCRIM, rx=12)]
b += [card(118, 36, 216, 300, LINE, 1.2), t(138, 64, "Monday dinner and Tuesday dinner", 9.5, 600, INK2), round_x(320, 58),
      t(226, 180, "Baked salmon, potatoes,", 16, 600, INK, "middle", serif=True), t(226, 201, "green beans", 16, 600, INK, "middle", serif=True),
      t(226, 226, "Dish 2 of 10", 10.5, 400, INK2, "middle")]
for cx, sign, word, ink, fill in ((64, "✕", "Another", RED, RED_T), (388, "✓", "Choose", GREEN, GREEN_T)):
    b += [f'<circle cx="{cx}" cy="180" r="24" fill="{fill}" stroke="{ink}" stroke-width="1.5"/>', t(cx, 187, sign, 19, 700, ink, "middle"),
          t(cx, 222, word, 10.5, 600, WHITE, "middle")]
b += note(64, 144, 1) + note(388, 144, 2) + note(334, 42, 3)
b += [card(504, 36, 216, 300, LINE, 1.2), t(524, 66, "What do you fancy?", 13.5, 600), round_x(704, 58),
      t(524, 86, "Tick one or more. Nothing here is", 9.5, 400, INK2), t(524, 99, "remembered after you choose a dish.", 9.5, 400, INK2)]
for i, (name, on) in enumerate([("Chicken", True), ("Beef", False), ("Pork", False), ("Lamb", False), ("White fish", True), ("Salmon or oily fish", False), ("Prawns", False)]):
    y = 114 + i * 24
    b += checkbox(524, y, on)
    b.append(t(546, y + 11, name, 11.5))
button(b, 524, 294, "✓ Show dishes", "primary", w=176)
b += note(504, 306, 4)
b += [f'<path d="M424,180 H486" fill="none" stroke="#ffffff" stroke-width="1.8"/>', f'<path d="M480,174 l8,6 l-8,6" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>',
      t(456, 204, "the card turns", 10.5, 600, WHITE, "middle"), t(456, 218, "after the first", 10.5, 600, WHITE, "middle"), t(456, 232, "“Another”", 10.5, 600, WHITE, "middle")]
doc("ref-picker.svg", H, "The dish picker",
    "A card on the dimmed page shows one dish. A red button at the left asks for another dish. A green button at the right chooses the dish. "
    "The other side of the card has a list of main proteins with tick boxes and the button Show dishes.", b)

# ---------------------------------------------------------------- Household
H = 608
b = frame(H, "Household")
b.append(t(24, 82, "Household", 25, 600, serif=True))


def person(x, y, letter, name, lunch, dinner, favourites, ingredients, recipes, adding=False):
    b.append(card(x, y, 348, 300))
    b.extend(avatar(x + 44, y + 44, 24, letter))
    b.extend([t(x + 80, y + 50, name, 16, 600, serif=True), t(x + 334, y + 22, "Remove", 9, 600, RED, "end"),
              t(x + 20, y + 92, "Usually home for", 10.5, 600, INK2)])
    w = pill(b, x + 20, y + 100, "Lunch", lunch)
    pill(b, x + 28 + w, y + 100, "Dinner", dinner)
    for i, (title, items) in enumerate((("Favourite meals", favourites), ("Disliked ingredients", ingredients), ("Disliked recipes", recipes))):
        gy = y + 146 + i * 54
        b.append(t(x + 20, gy, title, 10.5, 600, INK2))
        cx = x + 20
        for item in items:
            cx += chip(b, cx, gy + 8, item) + 6
        if adding and i == 1:
            b.extend(field(cx, gy + 6, x + 328 - cx - 58, 28, "mush"))
            button(b, x + 328, gy + 7, "Add 2", right=True)
        else:
            pill(b, cx, gy + 8, "+ Add", add=True)


person(24, 98, "A", "Person A", True, True, ["Chicken, rice and broccoli"], ["Aubergine", "Olives"], ["Fish pie"])
person(388, 98, "B", "Person B", False, True, ["Beef chilli"], ["Celery"], [], adding=True)
b += note(100, 116, 1) + note(194, 143, 2) + note(204, 210, 3) + note(318, 264, 4) + note(672, 117, 5)
# The list that opens under the field.
lx, ly, lw = 512, 334, 204
b.append(box(lx, ly, lw, 84, WHITE, LINE, rx=8, sw=1))
for i, (name, on, ink) in enumerate([("Mushrooms", True, INK), ("Mushroom stock", True, INK), ("“Mush”, as typed", False, INK2)]):
    y = ly + 8 + i * 27
    b += checkbox(lx + 12, y, on)
    b.append(t(lx + 34, y + 11, name, 11.5, 400, ink))
    if i < 2:
        b.append(line(lx + 12, y + 20, lx + lw - 12, y + 20))
b += note(lx, ly + 42, 6)
b.append(card(24, 430, 348, 156))
b += avatar(68, 474, 24, "All", 12)
b += [t(104, 480, "Everyone", 16, 600, serif=True), t(44, 524, "Disliked ingredients", 10.5, 600, INK2), t(212, 524, "Disliked recipes", 10.5, 600, INK2)]
w = chip(b, 44, 532, "Coriander")
pill(b, 50 + w, 532, "+ Add", add=True)
pill(b, 212, 532, "+ Add", add=True)
b += note(194, 474, 7)
b.append(box(388, 430, 348, 68, "none", LINE, rx=14, sw=1, dash=True))
b += field(408, 450, 244, 28, "Add a person", placeholder=True)
button(b, 716, 451, "Add", right=True)
b += note(388, 464, 8)
doc("ref-household.svg", H, "The Household page",
    "One card for each person. A card has the picture, the name, the pills Lunch and Dinner, and three groups: Favourite meals, Disliked ingredients "
    "and Disliked recipes. Each item has a cross and each group has the button Add. One more card is for everyone. A dashed box adds a person.", b)

# ---------------------------------------------------------------- Rules
H = 572
b = frame(H, "Rules")
b.append(t(24, 82, "Rules", 25, 600, serif=True))
groups = [
    (24, 98, "Dietary needs", [("One portion is gluten-free for pasta and bread.", True), ("Do not use a food that a person at the meal dislikes.", True)]),
    (24, 292, "Nutrition", [("Each meal has vegetables, a protein and a carbohydrate.", True), ("No deep-fried food.", False)]),
    (388, 98, "Planning the week", [("Cook each dish one time and eat it two times.", True), ("Friday dinner is quick.", True)]),
    (388, 292, "Cooking", [("Most dishes take 40 minutes or less.", True)]),
]
n = 0
for x, y, name, rules in groups:
    b += [card(x, y, 348, 54 + len(rules) * 62), t(x + 20, y + 32, name, 16, 600, serif=True), round_x(x + 326, y + 26)]
    for i, (text, on) in enumerate(rules):
        n += 1
        ry = y + 50 + i * 62
        if i:
            b.append(line(x + 20, ry, x + 328, ry))
        b.append(t(x + 20, ry + 24, str(n), 13.5, 600, INK2, serif=True))
        lines, _ = wrap(x + 42, ry + 24, text, 29, 12.5, 400, INK if on else INK2, gap=16)
        b += lines
        b += [t(x + 240, ry + 24, "Move", 9, 600, INK), box(x + 266, ry + 9, 44 if on else 34, 22, PILL_ON if on else FILL, rx=11),
              t(x + (288 if on else 283), ry + 24, "✓ On" if on else "Off", 10.5, 600, INK if on else INK2, "middle"), round_x(x + 326, ry + 20)]
b += note(176, 124, 1) + note(350, 108, 2) + note(34, 170, 3) + note(254, 156, 4) + note(302, 143, 5) + note(350, 152, 6)
b.append(card(24, 486, 712, 64))
b.append(t(44, 523, "8", 13.5, 600, INK2, serif=True))
b += field(66, 504, 552, 28)
button(b, 716, 505, "Add rule", right=True)
b += note(24, 518, 7)
doc("ref-rules.svg", H, "The Rules page",
    "The rules are in cards, one card for each category, in two columns. Each rule has a number, its text, the word Move, a pill that shows On or Off, "
    "and a cross. A card at the bottom has a box for a new rule and the button Add rule.", b)

# ---------------------------------------------------------------- Recipes
TAGS = {"chicken": "#c7841a", "fish": "#1d8fa8", "quick": "#2f8f5b", "soup": "#8a5fc7", "vegetarian": "#5b8f1d"}


def recipe_card(x, y, w, h, name, n, facts, ingredients, tags, active=True, chars=30):
    colour = TAGS[tags[0]] if tags else SEP
    b.append(box(x, y, w, h, WHITE, colour, rx=14, sw=2 if tags else 1.2))
    lines, k = wrap(x + 16, y + 26, name, chars - (10 if not active else 0), 13.5, 600, INK if active else INK2, gap=17, serif=True)
    b.extend(lines)
    names = k
    if not active:
        badge(b, x + w - 92, y + 13, "Not active")
    cy = y + 22 + k * 17
    b.extend(stars(x + 16, cy - 6, n))
    lines, k = wrap(x + 16, cy + 22, facts, int(chars * 1.25), 10.5, 400, INK2, gap=14)
    b.extend(lines)
    cy += 22 + k * 14
    if ingredients:
        lines, k = wrap(x + 16, cy + 4, ingredients, int(chars * 1.12), 11.5, 400, INK2, gap=15, most=3 - names)
        b.extend(lines)
    cx = x + 16
    for tag in tags:
        cx += pill(b, cx, y + h - 34, tag, dot=TAGS[tag], h=20, plain=True) + 5


def glass_bar(y, h, placeholder):
    """The bar of both recipe pages: search, Select and the card sizes. The filter pills go below, in the same bar."""
    b.append(f'<rect x="24" y="{y}" width="712" height="{h}" rx="14" fill="#ffffff" fill-opacity="0.72" stroke="{SEP}" stroke-width="1.2"/>')
    b.extend(field(36, y + 12, 494, 28, placeholder, placeholder=True))
    button(b, 540, y + 13, "Select", w=60)
    b.append(box(610, y + 12, 114, 28, FILL, rx=8))
    b.append(box(647, y + 15, 37, 22, TINT, rx=5))
    for i, bars in enumerate((1, 3, 5)):
        gx = 617 + i * 37
        width = (22 - 2 * (bars - 1)) / bars
        for k in range(bars):
            b.append(box(gx + k * (width + 2), y + 20, width, 12, ACCENT_H if i == 1 else INK2, rx=1.5))


H = 548
b = frame(H, "Recipes")
b += [t(24, 82, "Recipes", 25, 600, serif=True), t(24, 101, "24 recipes, 22 active.", 12, 400, INK2)]
x, _ = button(b, 736, 62, "New recipe", "primary", h=28, right=True)
b += note(x - 12, 76, 1)
glass_bar(112, 88, "Search by name, tag or ingredient")
b += note(600, 124, 2) + note(724, 124, 3)
x = 36
for tag in TAGS:
    x += pill(b, x, 164, tag, dot=TAGS[tag]) + 7
b += note(x + 8, 176, 4) + note(24, 156, 7)
cards = [
    ("Chicken, rice and broccoli", 4, "Serves 4 · 30 min · 520 kcal a serving · 6 ingredients · 4 steps", "chicken thighs, rice, broccoli, soy sauce, garlic, lemon", ["chicken", "quick"], True),
    ("Baked salmon with potatoes and green beans", None, "Serves 2 · 40 min · 7 ingredients · 5 steps", "salmon fillets, new potatoes, green beans, olive oil, lemon, dill", ["fish"], True),
    ("Lentil and spinach soup", 5, "Serves 6 · 45 min · 9 ingredients · 6 steps", "red lentils, spinach, onion, carrot, celery, garlic, stock", ["soup", "vegetarian"], True),
    ("Beef chilli with beans", 5, "Serves 6 · 1 h 10 min · 11 ingredients · 6 steps", "beef mince, kidney beans, tomatoes, onion, peppers, chilli", [], True),
    ("Vegetable omelette", 3, "Serves 2 · 15 min · 5 ingredients · 3 steps", "eggs, peppers, spinach, cheese, butter", ["quick", "vegetarian"], True),
    ("Fish tacos", None, "Name only. Open it to add the ingredients and steps.", "", ["fish"], False),
]
for i, (name, n, facts, ingredients, tags, active) in enumerate(cards):
    recipe_card(24 + (i % 3) * 242, 214 + (i // 3) * 164, 228, 150, name, n, facts, ingredients, tags, active, chars=28)
b += note(24, 230, 5) + note(118, 258, 6)
doc("ref-recipes.svg", H, "The Recipes page",
    "Below the title is the number of recipes and the button New recipe. A row has the search box, the button Select and three buttons for the size "
    "of the cards. A row of pills shows the tags. Each recipe is a card with its name, stars, facts, ingredients and tags. The line round a card has "
    "the colour of its tag.", b)

# ---------------------------------------------------------------- New recipe sheet
def labelled(x, y, w, label, h=26, value=None, bold=False):
    """A box with its small, quiet name above it."""
    b.append(t(x, y, label, 10, 600, INK2))
    b.extend(field(x, y + 6, w, h))
    if value:
        b.append(t(x + 10, y + 23, value, 12.5 if bold else 11.5, 600 if bold else 400))


def recipe_groups(x, y, w, values=None, tags=True, plate=None):
    """The groups of a recipe: About, Ingredients, Recipe, Nutrition. Returns the y below them.
    `plate` is the ticked parts of the plate, for an opened lunch or dinner recipe."""
    v = values or {}
    half = (w - 10) / 2
    quarter = (w - 30) / 4
    b.append(t(x, y, "About", 13.5, 600))
    labelled(x, y + 20, half if tags else w, "Recipe name", value=v.get("name"), bold=True)
    if tags:
        labelled(x + half + 10, y + 20, half, "Tags", value=v.get("tags"))
    for i, label in enumerate(["Servings", "Preparation (min)", "Cooking (min)", "Total (min)"]):
        labelled(x + i * (quarter + 10), y + 70, quarter, label, value=v.get(label))
    if plate is not None:
        b.append(t(x, y + 122, "Plate", 10, 600, INK2))
        for i, part in enumerate(["Protein", "Vegetables", "Starch"]):
            px = x + i * 110
            b.extend(checkbox(px, y + 130, part in plate))
            b.append(t(px + 20, y + 141, part, 11.5))
        y += 42
    y += 118
    left = (w - 16) * 0.4
    b.extend([line(x, y, x + w, y), t(x, y + 24, "Ingredients", 13.5, 600), t(x + left + 16, y + 24, "Recipe", 13.5, 600)])
    b.extend(field(x, y + 34, left, 58) + field(x + left + 16, y + 34, w - left - 16, 58))
    for i, text in enumerate(v.get("ingredients", [])):
        b.append(t(x + 10, y + 52 + i * 16, text, 11.5))
    for i, text in enumerate(v.get("recipe", [])):
        b.append(t(x + left + 26, y + 52 + i * 16, text, 11.5))
    y += 108
    b.extend([line(x, y, x + w, y), t(x, y + 24, "Nutrition", 13.5, 600), t(x + 66, y + 24, "in one serving", 10.5, 400, INK2)])
    for i, label in enumerate(["Energy (kcal)", "Fat (g)", "Saturated fat (g)", "Carbohydrate (g)", "Sugars (g)", "Fibre (g)", "Protein (g)", "Salt (g)"]):
        labelled(x + (i % 4) * (quarter + 10), y + 44 + (i // 4) * 44, quarter, label, 22, value=v.get(label))
    return y + 126


H = 640
b = [box(0.75, 0.75, W - 1.5, H - 1.5, SCRIM, rx=12)]
b += [card(40, 20, 680, 600), t(64, 50, "Lunch and dinner", 10.5, 600, INK2), t(64, 80, "New recipe", 25, 600, serif=True),
      t(64, 108, "Import from a link", 10, 600)]
b += note(180, 46, 1)
b += field(64, 114, 330, 28, "https://example.com/recipes/lentil-soup", size=10.5)
x, w = button(b, 402, 115, "Import", "tinted")
b += [box(x + w + 8, 115, 200, 26, WHITE, LINE, rx=8, sw=1, dash=True), box(x + w + 20, 121, 10, 14, "none", INK2, rx=2, sw=1.2),
      t(x + w + 38, 132, "Drop a PDF or choose one", 10.5, 600, INK2), t(64, 156, "This link is read as a web page.", 10.5, 400, INK2)]
b += note(52, 128, 2) + note(x + w + 8 + 200, 116, 3)
y = recipe_groups(64, 186, 632)
b += [line(64, y, 696, y), t(64, y + 24, "Rating", 13.5, 600)]
b += stars(64, y + 32, None, 13)
xr = buttons_right(b, 696, y + 26, [("Close", "quiet"), ("Add recipe", "primary")])
b += note(xr - 8, y + 39, 4)
doc("ref-new-recipe.svg", H, "The New recipe sheet",
    "The New recipe form is a sheet on the dimmed page. It starts with a box for a link, the button Import and a dashed box for a PDF. "
    "Then come the groups About, Ingredients, Recipe, Nutrition and Rating. The buttons Close and Add recipe are at the bottom right.", b)

# ---------------------------------------------------------------- An opened recipe, several recipes, the menu
S = 42  # The height of the Plate row.
H = 778 + S
b = [box(0.75, 0.75, W - 1.5, H - 1.5, SCRIM, rx=12)]
b += [card(40, 20, 680, 528 + S), t(64, 50, "Lunch and dinner", 10.5, 600, INK2), t(64, 80, "Chicken, rice and broccoli", 25, 600, serif=True),
      t(696, 52, "3 of 24", 10.5, 400, INK2, "end"), line(40, 110, 720, 110)]
b += stars(64, 88, 4)
y = recipe_groups(64, 138, 632, {
    "name": "Chicken, rice and broccoli", "tags": "chicken, quick", "Servings": "4", "Preparation (min)": "10",
    "Cooking (min)": "20", "Total (min)": "30", "Energy (kcal)": "520", "Fat (g)": "14", "Protein (g)": "38",
    "ingredients": ["500 g chicken thighs", "300 g rice"], "recipe": ["1. Cook the rice.", "2. Fry the chicken for 10 minutes."]},
    plate=["Protein", "Vegetables", "Starch"])
b.append(line(40, 496 + S, 720, 496 + S))
b += checkbox(64, 515 + S, True)
b.append(t(84, 526 + S, "Active (the planner may use it)", 11.5))
xr = buttons_right(b, 696, 509 + S, [("Close", "quiet"), ("Move to ▾", "quiet"), ("Delete", "reject"), ("Save", "primary")])
for i, sign in enumerate(("‹", "›")):
    cx = xr - 38 + i * 26
    b += [f'<circle cx="{cx}" cy="{522 + S}" r="12" fill="{FILL}"/>', t(cx, 527 + S, sign, 15, 600, INK, "middle")]
b += (note(672, 36, 1) + note(104, 256, 2) + note(64, 508 + S, 3) + note(xr - 62, 522 + S, 4) + note(506, 504 + S, 5) + note(604, 504 + S, 6)
      + note(696, 504 + S, 7))
# The bar for several recipes.
D = 260 + S
b += [t(40, 322 + D, "SEVERAL RECIPES", 10.5, 700, WHITE), card(40, 332 + D, 452, 54, LINE, 1), t(60, 364 + D, "3 selected", 12, 600), link(128, 364 + D, "Select all")]
buttons_right(b, 474, 346 + D, [("Move to ▾", "quiet"), ("Delete", "reject"), ("Done", "quiet")])
b += note(40, 346 + D, 8)
b += [box(40, 410 + D, 150, 84, TINT, ACCENT, rx=14, sw=2), t(56, 436 + D, "Beef chilli", 13.5, 600, serif=True),
      f'<circle cx="170" cy="{430 + D}" r="9" fill="{ACCENT}"/>', f'<path d="M165.5,{430 + D} l3,3 l5.5,-6" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>']
b += stars(56, 446 + D, 5)
b += [t(56, 480 + D, "Serves 6 · 1 h 10 min", 10.5, 400, INK2),
      box(204, 410 + D, 288, 84, "none", WHITE, rx=14, sw=1.2, dash=True), t(220, 436 + D, "“Fish tacos” is now under Snacks.", 11.5, 400, WHITE),
      t(220, 452 + D, "The planner no longer uses it.", 11.5, 400, WHITE), t(220, 478 + D, "Undo", 11.5, 600, WHITE, deco="underline"), t(262, 478 + D, "Hide", 11.5, 600, WHITE, deco="underline")]
b += note(204, 424 + D, 9)
# The menu of a right click.
b += [t(540, 322 + D, "RIGHT CLICK ON A CARD", 10.5, 700, WHITE), box(540, 332 + D, 180, 162, WHITE, LINE, rx=8, sw=1),
      t(554, 354 + D, "Open", 11.5), t(554, 376 + D, "Select", 11.5), line(540, 386 + D, 720, 386 + D), t(554, 403 + D, "Move to", 10.5, 600, INK2),
      t(554, 422 + D, "Desserts", 11.5), t(554, 442 + D, "Snacks", 11.5), line(540, 454 + D, 720, 454 + D), t(554, 476 + D, "Delete…", 11.5, 400, RED)]
b += note(720, 346 + D, 10)
doc("ref-recipe-actions.svg", H, "An opened recipe, the bar for several recipes and the menu of a card",
    "An opened recipe is a sheet on the dimmed page. It has the name, the stars, the place of the recipe in the list and the groups About, "
    "Ingredients, Recipe and Nutrition. The group About ends with the label Plate and three tick boxes: Protein, Vegetables and Starch. The row at the bottom has the tick Active, two arrows and the buttons Close, Move to, Delete and Save. "
    "A bar for selected recipes has Select all, Move to, Delete and Done. A right click on a card opens a menu with Open, Select, the places to move to and Delete.", b)

# ---------------------------------------------------------------- The Recipes menu of the header
H = 150
b = frame(H, "Recipes")
rx_ = None
x = 736
for name in reversed(NAV):
    w = tw(name, 11, True) + 16 + (14 if name in MENUS else 0)
    x -= w
    if name == "Recipes":
        rx_ = x
    x -= 4
rx_ = rx_ + tw("Recipes", 11, True) + 30 - 230  # the menu lines up with the right side of the button
b += [f'<rect x="{rx_:.1f}" y="46" width="230" height="92" rx="14" fill="#ffffff" fill-opacity="0.85" stroke="{SEP}" stroke-width="1.2"/>',
      box(rx_ + 6, 52, 218, 38, TINT, rx=8), t(rx_ + 18, 69, "Lunch and dinner", 12.5, 600, ACCENT_H), t(rx_ + 18, 83, "The recipes that the planner uses", 10, 400, INK2),
      t(rx_ + 18, 111, "Other recipes", 12.5, 600), t(rx_ + 18, 125, "Desserts, bread, sides and more", 10, 400, INK2)]
doc("ref-nav.svg", H, "The header and the Recipes menu",
    "The header has the name of the app and four entries: Plan, Household, Recipes and Find a recipe. Plan, Household and Recipes each open a menu. "
    "The menu of Recipes is open and has two rows: Lunch and dinner, and Other recipes.", b)

# ---------------------------------------------------------------- Other recipes
H = 466
b = frame(H, "Recipes")
b.append(t(24, 82, "Other recipes", 25, 600, serif=True))
button(b, 736, 62, "New recipe", "primary", h=28, right=True)
glass_bar(98, 88, "Search by name or ingredient")
x = 36
for name in ["Bread", "Desserts", "Salad dressing", "Sides"]:
    x += pill(b, x, 150, name, plain=None) + 7
b += note(x + 8, 162, 1)
b.append(link(736, 208, "Open all categories", anchor="end"))
b += note(612, 204, 2)


def category(x, y, name, count, opened):
    b.append(chevron(x, y - 5, opened))
    b.append(t(x + 16, y, name, 16, 600))
    b.append(t(x + 22 + tw(name, 16, True), y, str(count), 10.5, 400, INK2))


category(24, 232, "Bread", 4, False)
category(24, 264, "Desserts", 6, True)
b += note(156, 259, 3)
recipe_card(24, 278, 168, 150, "Lemon yoghurt cake", 4, "Serves 8 · 55 min · 7 ingredients · 5 steps", "flour, yoghurt, eggs, sugar, lemon", [], chars=19)
recipe_card(204, 278, 168, 150, "Baked apples with cinnamon", None, "Serves 4 · 35 min · 5 ingredients · 3 steps", "apples, cinnamon, honey, raisins, butter", [], chars=19)
category(388, 232, "Salad dressing", 3, False)
b += note(572, 227, 4)
category(388, 264, "Sides", 5, True)
recipe_card(388, 278, 168, 150, "Tzatziki", 5, "Serves 4 · 10 min · 6 ingredients · 2 steps", "yoghurt, cucumber, garlic, mint, lemon", [], chars=19)
recipe_card(568, 278, 168, 150, "Coleslaw", None, "Serves 6 · 15 min · 6 ingredients · 2 steps", "cabbage, carrot, onion, mayonnaise", [], chars=19)
doc("ref-other-recipes.svg", H, "The Other recipes page",
    "The page has the same bar as the Recipes page, with the search box and one pill for each category. The cards show no tags. The categories are in two columns. "
    "Each category has a name and a number of recipes. A press on the name opens or closes the category. An open category shows its recipe cards.", b)

# ---------------------------------------------------------------- Find a recipe
H = 566
b = frame(H, "Find a recipe")
b += [t(24, 82, "Find a recipe", 25, 600, serif=True), card(24, 98, 712, 188), t(44, 128, "What do you feel like?", 13.5, 600)]
b += field(44, 138, 672, 44, "something warm with chickpeas")
segmented(b, 44, 194, 300, ["Old recipes", "New recipes"], 1)
b += note(356, 211, 1)
x, w = button(b, 44, 240, "Find three more", "primary", h=28)
b += note(x + w + 14, 254, 2)
b += [box(24, 302, 712, 244, WHITE, MIX_2, rx=14, sw=2), t(44, 332, "Chickpea and tomato stew", 16, 600, serif=True)]
b += note(24, 318, 3)
b += stars(44, 340, None)
b.append(t(44, 370, "8 ingredients · 4 steps", 10.5, 400, INK2))
x = 44
for tag in ["vegetarian", "stew"]:
    x += pill(b, x, 378, tag, h=20, plain=True) + 5
b.append(round_x(704, 326, INK2, 16))
xr = buttons_right(b, 686, 314, [("Copy as text", "quiet"), ("Save", "tinted")])
b += note(xr - 6, 327, 4) + note(718, 312, 5)
b += [line(44, 410, 716, 410), t(44, 432, "Ingredients", 10.5, 600, INK2), t(330, 432, "Recipe", 10.5, 600, INK2)]
stepper(b, 44, 440, "Serves", 4)
b += note(176, 453, 6)
for i, item in enumerate(["2 tins chickpeas", "400 g chopped tomatoes", "1 onion", "200 g spinach"]):
    b.append(t(44, 484 + i * 16, item, 11.5))
for i, step in enumerate(["Fry the onion for 5 minutes.", "Add the tomatoes and the chickpeas.", "Cook for 20 minutes on a low heat.", "Add the spinach and serve with rice."]):
    b += [t(330, 452 + i * 20, f"{i + 1}.", 11.5, 400, INK2), t(348, 452 + i * 20, step, 11.5)]
doc("ref-find-recipe.svg", H, "The Find a recipe page",
    "A card has a box for what you feel like, the choice Old recipes or New recipes and the button to find recipes. Each recipe found is a card "
    "with its name, stars, tags, the buttons Copy as text and Save, a cross, the ingredients with a Serves control and the numbered steps.", b)

# ---------------------------------------------------------------- History
H = 524
b = frame(H, "History")
b.append(t(24, 82, "History", 25, 600, serif=True))
segmented(b, 506, 56, 230, ["Weeks", "All dishes"], 0)
b += note(506, 60, 1)
b.append(box(24, 104, 250, 34, FILL, rx=8))
x = 27
for name, on in (("Accepted", True), ("Drafts", False), ("Rejected", False)):
    text = ("✓ " if on else "") + name
    w = tw(text, 11.5, on) + 22
    if on:
        b.append(box(x, 107, w, 28, TINT, rx=5))
    b.append(t(x + w / 2, 125, text, 11.5, 600 if on else 400, ACCENT_H if on else INK, "middle"))
    x += w + 3
b += note(286, 121, 2)
b += [box(566, 104, 170, 34, FILL, rx=8), t(580, 125, "From", 10.5, 600, INK2), t(612, 125, "Any", 11.5), t(660, 125, "To", 10.5, 600, INK2), t(680, 125, "Any", 11.5)]
b += note(554, 121, 3)
b += [chevron(26, 164, True), t(44, 172, "December 2026", 16, 600, serif=True)]
b += note(190, 166, 4)
b += [card(24, 186, 712, 268), t(38, 212, "Week of 7 December 2026", 13.5, 600)]
badge(b, 224, 199, "Accepted", "accepted")
button(b, 696, 195, "Copy as text", right=True)
b.append(round_x(716, 208, INK2, 15))
b += note(730, 190, 5)
b.append(box(36, 230, 688, 214, CANVAS, rx=8))
b += [t(124, 246, "Lunch", 10.5, 600, INK2), t(424, 246, "Dinner", 10.5, 600, INK2)]
for r, (day, meals) in enumerate(zip(days, week)):
    y = 252 + r * 38
    b.append(t(46, y + 19, day, 11, 600, serif=True))
    for c, meal in enumerate(meals):
        x = 124 + c * 300
        if meal is None:
            b += [box(x, y, 290, 32, "none", LINE, rx=8, sw=1, dash=True), t(x + 10, y + 20, "Nobody home", 10.5, 400, INK2)]
            continue
        b += [box(x, y, 290, 32, WHITE, ORIGIN[meal[1]], rx=8, sw=1.6), t(x + 10, y + 14, meal[0], 10.5)]
        b += stars(x + 10, y + 18, meal[2], 9)
b += note(340, 252, 6)
b += [chevron(26, 476, False), t(44, 484, "November 2026", 16, 600, serif=True)]
doc("ref-history.svg", H, "The History page",
    "A control at the top right changes between Weeks and All dishes. A row has the choices Accepted, Drafts and Rejected, and the dates From and To. "
    "The weeks are below a heading for each month. Each week is a card with its status, the button Copy as text, a cross and the ten meals with their stars.", b)

# ---------------------------------------------------------------- Guidance
H = 584
b = frame(H, "Guidance")
b += [t(24, 82, "Guidance", 25, 600, serif=True), card(24, 98, 712, 464)]
xs = [272, 436, 600]
for cx, (name, detail) in zip(xs, [("Little", "under 2½ hours"), ("Moderate", "2½ to 5 hours"), ("A lot", "over 5 hours")]):
    b += [t(cx, 128, name, 13.5, 600, INK, "middle"), t(cx, 144, detail, 10.5, 400, INK2, "middle")]
PLATES = {"Maintain": [20, 25, 30], "Lose gently": [15, 20, 30], "Lose steadily": [15, 15, 30]}
PARTS = [("Vegetables or salad", "#023e8a", WHITE), ("Protein", "#00b4d8", INK), ("Starchy carbohydrate", "#caf0f8", INK)]


def at(cx, cy, share, radius):
    angle = share / 100 * 2 * math.pi - math.pi / 2
    return cx + radius * math.cos(angle), cy + radius * math.sin(angle)


for r, (goal, starches) in enumerate(PLATES.items()):
    cy = 210 + r * 116
    b += [line(44, cy - 56, 716, cy - 56), t(44, cy + 5, goal, 13.5, 600)]
    for cx, starch in zip(xs, starches):
        start = 0
        for (_, fill, ink), share in zip(PARTS, (75 - starch, 25, starch)):
            x1, y1 = at(cx, cy, start, 40)
            x2, y2 = at(cx, cy, start + share, 40)
            b.append(f'<path d="M{cx},{cy} L{x1:.2f},{y1:.2f} A40,40 0 {1 if share > 50 else 0} 1 {x2:.2f},{y2:.2f} Z" fill="{fill}" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>')
            tx, ty = at(cx, cy, start + share / 2, 25)
            b.append(t(tx, ty + 3.8, f"{share}%", 10.5, 600, ink, "middle"))
            start += share
b.append(t(600, 496, "Planned as Lose gently", 10.5, 400, INK2, "middle"))
b += note(676, 492, 1)
b.append(line(44, 506, 716, 506))
x = 44
for name, fill, _ in PARTS:
    b += [box(x, 514, 12, 12, fill, rx=3.5), t(x + 18, 524, name, 10.5, 400, INK2)]
    x += tw(name, 10.5) + 40
b.append(t(44, 544, "Approximate shares of the plate. The planner is told these in words, not numbers.", 10.5, 400, INK2))
doc("ref-guidance.svg", H, "The Guidance page",
    "A table of nine plates. The columns are the exercise levels Little, Moderate and A lot. The rows are the goals Maintain, Lose gently and Lose steadily. "
    "Each plate shows the share of vegetables or salad, protein and starchy carbohydrate. Protein is always 25%.", b)
