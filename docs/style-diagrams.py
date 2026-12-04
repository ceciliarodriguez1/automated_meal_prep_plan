"""Draws the pictures of STYLE_GUIDE.md as SVG files. Usage: python3 docs/style-diagrams.py docs

Every colour here is a light-appearance token of app/globals.css. When a token changes, change it here too.
"""
import math
import sys
from xml.sax.saxutils import escape

OUT = sys.argv[1]
CANVAS, SURFACE, FILL, FILL_H, FILL_P, SEP, CONTROL = "#eef8fb", "#ffffff", "#dcecf3", "#cbe2ec", "#b7d5e2", "#c3e6f1", "#457b9d"
INK, INK2 = "#03045e", "#35607f"
ACCENT, ACCENT_H, ACCENT_P, TINT, TINT_H, TINT_P = "#0077b6", "#023e8a", "#03045e", "#caf0f8", "#ade8f4", "#90e0ef"
POS, POS_T, DANGER, DANGER_T, CAUTION, CAUTION_T = "#14665a", "#d5f0ea", "#b00f1c", "#fde8ea", "#7a5208", "#fdf3d7"
EDITED, EDITED_T, MIX1, MIX2 = "#dccbaa", "#f3ecdc", "#023e8a", "#90e0ef"
STAR, STAR_LINE, STAR_OFF = "#f5c518", "#8a6100", "#b98900"
SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"
SERIF = "'Source Serif 4', Georgia, 'Times New Roman', serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"


def doc(name, w, h, title, desc, body, defs=""):
    text = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" '
        f'aria-labelledby="t d" font-family="{SANS}">\n<title id="t">{escape(title)}</title>\n<desc id="d">{escape(desc)}</desc>\n'
        f'<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">'
        f'<path d="M0,0 L10,5 L0,10 z" fill="{CONTROL}"/></marker>{defs}</defs>\n'
        f'<rect width="{w}" height="{h}" fill="#ffffff"/>\n' + "\n".join(body) + "\n</svg>\n"
    )
    with open(f"{OUT}/{name}", "w") as f:
        f.write(text)


def box(x, y, w, h, fill=SURFACE, stroke=SEP, sw=1, rx=10, dash=None, opacity=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    o = f' opacity="{opacity}"' if opacity else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}{o}/>'


def t(x, y, s, size=13, weight=400, fill=INK, anchor="start", font=None, extra=""):
    fam = f' font-family="{font}"' if font else ""
    return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{fam}{extra}>{escape(s)}</text>'


def head(x, y, s):
    return t(x, y, s.upper(), 11, 700, INK2, extra=' letter-spacing="0.08em"')


def cap(x, y, s, anchor="middle"):
    return t(x, y, s, 11.5, 400, INK2, anchor)


def star(cx, cy, r, on):
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append(f"{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{STAR if on else FILL}" stroke="{STAR_LINE if on else STAR_OFF}" stroke-width="1.2" stroke-linejoin="round"/>'


def stars(x, y, n, r=6, gap=16):
    return "".join(star(x + i * gap, y, r, i < n) for i in range(5))


def tick(x, y, colour="#ffffff", s=1.0, sw=2):
    return f'<path d="M{x},{y} l{3 * s},{3 * s} l{6 * s},{-7 * s}" fill="none" stroke="{colour}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>'


def button(x, y, w, label, fill, colour, h=36):
    return box(x, y, w, h, fill, "none", 0) + t(x + w / 2, y + h / 2 + 5, label, 13.5, 600, colour, "middle")


def pill(x, y, w, label, fill, colour, h=28, stroke="none", dash=None, weight=400, size=12.5):
    return box(x, y, w, h, fill, stroke, 1 if stroke != "none" else 0, h / 2, dash) + t(x + w / 2, y + h / 2 + 4.5, label, size, weight, colour, "middle")


# ---------------------------------------------------------------- colours
b = [t(744, 16, "left half: light appearance   right half: dark appearance", 11, 400, INK2, "end")]


def swatch(x, y, name, light, dark):
    return [
        f'<rect x="{x}" y="{y}" width="43" height="38" fill="{light}"/><rect x="{x + 43}" y="{y}" width="43" height="38" fill="{dark}"/>',
        box(x, y, 86, 38, "none", CONTROL, 1, 6),
        t(x, y + 53, name, 11, 700),
        t(x, y + 66, light.upper(), 10, 400, INK, font=MONO),
        t(x, y + 78, dark.upper(), 10, 400, INK2, font=MONO),
    ]


ROWS = [
    [("Surfaces and lines", [("Canvas", "#eef8fb", "#030a26"), ("Surface", "#ffffff", "#0a1740"), ("Fill", "#dcecf3", "#13265c"),
                             ("Fill hover", "#cbe2ec", "#1b3274"), ("Fill press", "#b7d5e2", "#24408c"), ("Separator", "#c3e6f1", "#1f3570"),
                             ("Control", "#457b9d", "#5f8fc0")])],
    [("Text", [("Ink", "#03045e", "#f1faee"), ("Ink 2", "#35607f", "#a8dadc")]),
     ("Signals", [("Positive", "#14665a", "#7fe0c4"), ("Positive tint", "#d5f0ea", "#0d3b3a"), ("Danger", "#b00f1c", "#ff9aa2"),
                  ("Danger tint", "#fde8ea", "#4a1320"), ("Caution", "#7a5208", "#f2c55c"), ("Caution tint", "#fdf3d7", "#3a2e0e")])],
    [("Accent", [("Accent", "#0077b6", "#48cae4"), ("Accent hover", "#023e8a", "#90e0ef"), ("Accent press", "#03045e", "#ade8f4"),
                 ("On accent", "#ffffff", "#03045e"), ("Tint", "#caf0f8", "#0b3d73"), ("Tint hover", "#ade8f4", "#0e4a8a"),
                 ("Tint press", "#90e0ef", "#1158a3")])],
    [("Written by hand", [("Edited", "#dccbaa", "#dccbaa"), ("Edited tint", "#f3ecdc", "#3d3523"), ("Edited hover", "#eadfc7", "#4a4029")]),
     ("Feedback boxes", [("Box week", "#a7e8f5", "#0f4c5c"), ("Box week field", "#e3f8fc", "#155868"), ("Box avoid", "#ff7f50", "#8a3a22"),
                         ("Box avoid field", "#ffe3d8", "#903f26")])],
    [("Who is home, plate", [("Lunch, starch", "#caf0f8", "#16356f"), ("Dinner, protein", "#00b4d8", "#006da8"), ("Both, veg", "#023e8a", "#90e0ef")]),
     ("Stars", [("Star", "#f5c518", "#f5c518"), ("Star line", "#8a6100", "#b98900"), ("Star off line", "#b98900", "#d9a400")]),
     ("Mix", [("Mix 1", "#023e8a", "#90e0ef"), ("Mix 2", "#90e0ef", "#0353a4")])],
]
y = 44
for row in ROWS:
    x = 12
    for label, items in row:
        b.append(head(x, y - 8, label))
        for name, light, dark in items:
            b += swatch(x, y, name, light, dark)
            x += 94
    y += 112
doc("style-colours.svg", 760, y - 24, "The colour tokens",
    "Each colour token of the site as a swatch, with its light value and its dark value.", b)

# ---------------------------------------------------------------- type
ROLES = [
    ("Week of 16 November", SERIF, 600, 32, INK, "Page title", "serif 600 · 32 / 38"),
    ("Chicken and rice", SERIF, 600, 20, INK, "Recipe name, monogram", "serif 600 · 20 / 28"),
    ("Monday", SERIF, 600, 17, INK, "Day name", "serif 600 · 17 / 24"),
    ("This week's plan", None, 600, 20, INK, "Section title", "sans 600 · 20 / 28"),
    ("Want something different?", None, 600, 17, INK, "Sub-heading, product name", "sans 600 · 17 / 24"),
    ("Chicken, rice and broccoli", None, 400, 17, INK, "Meal text", "sans 400 · 17 / 24"),
    ("Notes and typed text", None, 400, 15, INK, "Body", "sans 400 · 15 / 22"),
    ("Change meals", None, 600, 15, INK, "Button, field label, link", "sans 600 · 15 / 22"),
    ("One line under a section title", None, 400, 15, INK2, "Help text", "sans 400 · 15 / 22 · Ink 2"),
    ("Lunch", None, 600, 13, INK2, "Column header, label", "sans 600 · 13 / 18"),
    ("One line under a field", None, 400, 13, INK2, "Caption", "sans 400 · 13 / 18 · Ink 2"),
    ("Move", None, 600, 11, ACCENT_P, "Small: the Move button only", "sans 600 · 11 / 14"),
]
b = []
y = 8
for sample, font, weight, size, colour, role, spec in ROLES:
    hgt = size + 22
    b += [t(16, y + hgt / 2 + size * 0.35, sample, size, weight, colour, font=font),
          t(744, y + hgt / 2 - 2, role, 12, 700, INK, "end"),
          t(744, y + hgt / 2 + 13, spec, 11, 400, INK2, "end", font=MONO),
          f'<line x1="16" y1="{y + hgt + 4}" x2="744" y2="{y + hgt + 4}" stroke="{SEP}"/>']
    y += hgt + 8
doc("style-type.svg", 760, y, "The text styles", "Each text role of the site, drawn in its font, weight and size.", b)

# ---------------------------------------------------------------- shape
b = [box(0, 0, 760, 292, CANVAS, "none", 0, 0), head(16, 24, "Corners")]
SHAPES = [(16, "16px", "cards"), (10, "10px", "buttons, fields, meal boxes"), (6, "6px", "labels"), (0, "0px", "the two feedback boxes"), (30, "full", "chips, pills, switch")]
for i, (rx, name, use) in enumerate(SHAPES):
    x = 16 + i * 148
    b += [box(x, 36, 136, 60, SURFACE, CONTROL, 1, rx), t(x + 68, 114, name, 13, 700, INK, "middle"), cap(x + 68, 130, use)]
b.append(head(16, 168, "Lines"))
LINES = [
    ("1px Separator", "meal box, card, divider", box(0, 0, 108, 44, SURFACE, SEP, 1)),
    ("1px Control", "field, hover", box(0, 0, 108, 44, SURFACE, CONTROL, 1)),
    ("Accent + ring", "selected, open", box(-1.5, -1.5, 111, 47, "none", ACCENT, 1, 11, opacity=0.45) + box(0, 0, 108, 44, SURFACE, ACCENT, 1)),
    ("1px dashed Control", "nobody home, add", box(0, 0, 108, 44, "none", CONTROL, 1, dash="5 4")),
    ("2px Positive", "accepted plan", box(0, 0, 108, 44, POS_T, POS, 2)),
    ("Focus", "2px Accent, 2px away", box(-4, -4, 116, 52, "none", ACCENT, 2, 13) + box(0, 0, 108, 44, FILL, "none", 0)),
]
for i, (name, use, shape) in enumerate(LINES):
    x = 20 + i * 123
    b += [f'<g transform="translate({x},184)">{shape}</g>', t(x + 54, 252, name, 12, 700, INK, "middle"), cap(x + 54, 268, use)]
doc("style-shape.svg", 760, 292, "Corners and lines", "The five corner sizes and the six kinds of line of the site. There are no shadows.", b)

# ---------------------------------------------------------------- controls
b = [head(16, 22, "Buttons")]
for i, name in enumerate(["rest", "hover", "pressed"]):
    b.append(cap(190 + i * 132, 22, name))
KINDS = [("Filled", "Accept plan", (ACCENT, ACCENT_H, ACCENT_P), "#ffffff"), ("Tinted", "Change meals", (TINT, TINT_H, TINT_P), ACCENT_H),
         ("Grey", "Copy as text", (FILL, FILL_H, FILL_P), INK), ("Destructive", "Reject plan", (FILL, FILL_H, FILL_P), DANGER)]
for r, (kind, label, fills, colour) in enumerate(KINDS):
    y = 32 + r * 46
    b.append(t(16, y + 23, kind, 13, 700))
    for i, fill in enumerate(fills):
        b.append(button(130 + i * 132, y, 120, label, fill, colour))
b += [cap(620, 22, "disabled"), box(560, 32, 120, 36, FILL, "none", 0), t(620, 55, "Save", 13.5, 600, INK2, "middle", extra=' opacity="0.5"'),
      cap(620, 114, "text link"), t(620, 141, "Select all lunches", 13.5, 600, ACCENT, "middle", extra=' text-decoration="underline"'),
      cap(620, 172, "one Filled button in a card"),
      head(16, 244, "Labels"), head(330, 244, "Message boxes")]
x = 16
for label, fill, colour, w in [("Draft", FILL, INK2, 46), ("Accepted", POS_T, POS, 68), ("Rejected", DANGER_T, DANGER, 66), ("New", TINT, ACCENT_H, 40)]:
    b += [box(x, 256, w, 22, fill, "none", 0, 6), t(x + w / 2, 271, label, 12, 600, colour, "middle")]
    x += w + 10
b += [box(330, 252, 200, 32, CAUTION_T, "none", 0), t(344, 273, "Warning: check this meal", 12.5, 400, CAUTION),
      box(544, 252, 200, 32, DANGER_T, "none", 0), t(558, 273, "Error: something failed", 12.5, 400, DANGER),
      head(16, 322, "Chips, tags and pills")]
b += [box(16, 334, 96, 30, FILL, "none", 0, 15), t(30, 354, "Bok choi", 13, 400, INK), t(96, 354, "×", 14, 400, INK2, "middle"), cap(64, 382, "chip"),
      pill(128, 337, 52, "quick", FILL, INK2, 24, size=11.5), cap(154, 382, "tag"),
      pill(196, 335, 78, "✓ pasta", TINT, ACCENT_H, 28, weight=600), cap(235, 382, "filter, chosen"),
      pill(294, 335, 78, "✓ Lunch", "#a6bbd6", INK, 28, weight=600), cap(333, 382, "pill, on"),
      pill(388, 335, 70, "Dinner", FILL, INK2, 28, weight=600), cap(423, 382, "pill, off"),
      pill(474, 335, 66, "+ Add", "none", INK2, 28, CONTROL, "4 3", 600), cap(507, 382, "pill, add"),
      box(566, 339, 20, 20, ACCENT, "none", 0, 4), tick(570.5, 349), cap(576, 382, "tick box"),
      box(606, 334, 126, 30, FILL, "none", 0, 15), t(620, 354, "Serves", 13), t(663, 354, "3", 13, 700),
      f'<circle cx="692" cy="349" r="11" fill="{SURFACE}"/><circle cx="716" cy="349" r="11" fill="{SURFACE}"/>',
      t(692, 354, "−", 14, 600, INK, "middle"), t(716, 354, "+", 14, 600, INK, "middle"), cap(669, 382, "stepper"),
      head(16, 420, "Fields"), head(330, 420, "One choice"), head(560, 420, "Switch")]
b += [t(16, 444, "Recipe name", 12.5, 600), box(16, 450, 130, 34, SURFACE, CONTROL, 1), cap(81, 502, "rest"),
      box(161.5, 448.5, 133, 37, "none", ACCENT, 2, 11.5, opacity=0.3), box(163, 450, 130, 34, SURFACE, ACCENT, 1), t(175, 472, "Soup", 13),
      f'<line x1="207" y1="459" x2="207" y2="476" stroke="{INK}"/>', cap(228, 502, "typing"),
      box(330, 440, 204, 44, FILL, "none", 0), box(334, 444, 96, 36, TINT, "none", 0, 6), t(382, 467, "Weeks", 13, 600, ACCENT_H, "middle"),
      t(482, 467, "All dishes", 13, 400, INK, "middle"), cap(432, 502, "segmented control"),
      f'<rect x="560" y="446" width="51" height="31" rx="15.5" fill="{FILL_P}"/><circle cx="575.5" cy="461.5" r="13.5" fill="#ffffff"/>',
      f'<rect x="640" y="446" width="51" height="31" rx="15.5" fill="{ACCENT}"/><circle cx="675.5" cy="461.5" r="13.5" fill="#ffffff"/>',
      cap(585, 502, "off"), cap(665, 502, "on"),
      head(16, 540, "Stars"), head(200, 540, "Mix bar"), head(520, 540, "Loading circle")]
b += [stars(26, 568, 3, 9, 24), cap(74, 600, "3 of 5"),
      f'<circle cx="205" cy="558" r="5" fill="{MIX1}"/>', t(216, 562, "Previous meals", 12.5, 600), t(322, 562, "65%", 12.5, 400, INK2),
      t(400, 562, "35%", 12.5, 400, INK2, "end"), t(480, 562, "New meals", 12.5, 600, INK, "end"), f'<circle cx="491" cy="558" r="5" fill="{MIX2}"/>',
      f'<rect x="200" y="574" width="296" height="12" rx="6" fill="{MIX2}"/><rect x="200" y="574" width="192" height="12" rx="6" fill="{MIX1}"/>',
      f'<circle cx="392" cy="580" r="13" fill="{SURFACE}" stroke="{ACCENT}" stroke-width="2"/>',
      f'<circle cx="532" cy="572" r="9" fill="none" stroke="{FILL_P}" stroke-width="3"/>',
      f'<path d="M532,563 A9,9 0 0 1 541,572" fill="none" stroke="{ACCENT}" stroke-width="3" stroke-linecap="round"/>',
      t(550, 577, "Reading the video.", 12.5, 400, INK2), t(668, 577, "12 s", 12.5, 400, INK2)]
doc("style-controls.svg", 760, 614, "The controls",
    "The four kinds of button at rest, on hover and pressed. The labels, the message boxes, chips, tags, pills, the tick box, the stepper, "
    "a field at rest and while typing, the segmented control, the switch, the stars, the mix bar and the loading circle.", b)

# ---------------------------------------------------------------- plan
b = [box(8, 8, 744, 316, CANVAS, "none", 0, 10)]


def meal(x, y, name, fill=SURFACE, stroke=SEP, ring=None, dish="Chicken, rice and broccoli", rated=4, new=False, extra=""):
    out = []
    if ring:
        out.append(box(x - 1.5, y - 1.5, 231, 71, "none", ring, 1, 11.5))
    out += [box(x, y, 228, 68, fill, stroke, 1), t(x + 12, y + 24, dish, 13.5), t(x + 216, y + 20, "Edit", 10.5, 600, INK2, "end"),
            stars(x + 18, y + 45, rated, 5, 13), t(x + 218, y + 60, "Move", 9.5, 600, ACCENT_P, "end"), extra, cap(x + 114, y + 88, name)]
    if new:
        out += [box(x + 84, y + 36, 34, 18, TINT, "none", 0, 5), t(x + 101, y + 49, "New", 10.5, 600, ACCENT_H, "middle")]
    return out


XS, YS = [22, 266, 510], [22, 124, 226]
b += meal(XS[0], YS[0], "Previous meal: Mix 1 line", stroke=MIX1, ring=MIX1)
b += meal(XS[1], YS[0], "New dish: Mix 2 line", stroke=MIX2, ring=MIX2, dish="Lentil and tomato stew", rated=0)
b += meal(XS[2], YS[0], "Written by hand: Edited line", stroke=EDITED, ring=EDITED, dish="Leftovers", rated=0)
b += meal(XS[0], YS[1], "Selected: Tint fill", fill=TINT, stroke=MIX1, ring=MIX1)
b += meal(XS[1], YS[1], "Just replaced: New label", stroke=MIX2, ring=MIX2, dish="Baked cod and potatoes", rated=0, new=True)
b += [box(XS[2], YS[1], 228, 68, "none", CONTROL, 1, dash="5 4"), t(XS[2] + 114, YS[1] + 39, "Nobody home", 13, 400, INK2, "middle"),
      cap(XS[2] + 114, YS[1] + 88, "Nobody home: dashed")]
b += meal(XS[0], YS[2], "Picked up: Accent line and ring", stroke=ACCENT, extra=box(XS[0] - 2.5, YS[2] - 2.5, 233, 73, "none", ACCENT, 2, 12, opacity=0.3))
b += meal(XS[1], YS[2], "Drop target: dashed Accent outline", extra=box(XS[1] - 4, YS[2] - 4, 236, 76, "none", ACCENT, 2, 13, "6 4"))
b += [box(XS[2], YS[2], 228, 68, SURFACE, ACCENT, 1), box(XS[2] - 1.5, YS[2] - 1.5, 231, 71, "none", ACCENT, 2, 11.5, opacity=0.3),
      t(XS[2] + 12, YS[2] + 24, "Chicken, rice and brocc", 13.5), f'<line x1="{XS[2] + 164}" y1="{YS[2] + 11}" x2="{XS[2] + 164}" y2="{YS[2] + 28}" stroke="{INK}"/>',
      box(XS[2] + 108, YS[2] + 38, 52, 22, FILL, "none", 0, 6), t(XS[2] + 134, YS[2] + 53, "Cancel", 10.5, 600, INK, "middle"),
      box(XS[2] + 166, YS[2] + 38, 50, 22, TINT, "none", 0, 6), t(XS[2] + 191, YS[2] + 53, "Save", 10.5, 600, ACCENT_H, "middle"),
      cap(XS[2] + 114, YS[2] + 88, "Being edited: a field, Cancel, Save")]
b.append(head(16, 352, "Who is home? One press goes to the next answer"))
HOME = [("Not home", "none", INK2, CONTROL, "5 4", 400), ("Lunch", "#caf0f8", INK, "none", None, 600), ("Dinner", "#00b4d8", INK, "none", None, 600), ("Both", "#023e8a", "#ffffff", "none", None, 600)]
for i, (word, fill, colour, stroke, dash, weight) in enumerate(HOME):
    x = 16 + i * 150
    b += [box(x, 364, 112, 40, fill, stroke, 1 if stroke != "none" else 0, 10, dash), t(x + 56, 389, word, 13, weight, colour, "middle")]
    if i < 3:
        b.append(f'<line x1="{x + 118}" y1="384" x2="{x + 144}" y2="384" stroke="{CONTROL}" stroke-width="1.6" marker-end="url(#a)"/>')
b += [f'<polyline points="522,404 522,420 72,420 72,407" fill="none" stroke="{CONTROL}" stroke-width="1.6" marker-end="url(#a)"/>',
      head(16, 458, "Feedback boxes: the only square corners"),
      box(16, 470, 300, 96, "#a7e8f5", "none", 0, 0), t(32, 494, "This week only", 13, 600), box(32, 504, 268, 46, "#e3f8fc", CONTROL, 1),
      box(316, 470, 300, 96, "#ff7f50", "none", 0, 0), t(332, 494, "Always avoid", 13, 600), box(332, 504, 268, 46, "#ffe3d8", CONTROL, 1),
      button(632, 530, 116, "Change meals", TINT, ACCENT_H)]
doc("style-plan.svg", 760, 582, "The parts of the plan",
    "A meal box in nine states: previous meal, new dish, written by hand, selected, just replaced, nobody home, picked up, drop target and being edited. "
    "The four answers of the Who is home table. The two coloured feedback boxes with square corners.", b)

# ---------------------------------------------------------------- cards
T1, T2, T3 = "#0f74c5", "#05893e", "#a04c9a"
defs = (f'<linearGradient id="two" x1="0" y1="0" x2="1" y2="1"><stop offset="0.5" stop-color="{T1}"/><stop offset="0.5" stop-color="{T2}"/></linearGradient>')
b = [box(0, 0, 760, 470, CANVAS, "none", 0, 0), head(16, 24, "Recipe card: the line has the colour of the tag")]


def recipe(x, name, facts, tags, stroke, sw, label):
    out = [box(x, 36, 232, 128, SURFACE, stroke, sw, 16), t(x + 16, 64, name, 16, 600, INK, font=SERIF), stars(x + 23, 82, 4, 6, 15),
           t(x + 16, 106, facts, 11.5, 400, INK2), cap(x + 116, 184, label)]
    tx = x + 16
    for word, colour in tags:
        w = len(word) * 6.4 + 30
        out += [box(tx, 122, w, 24, FILL, "none", 0, 12), f'<circle cx="{tx + 12}" cy="134" r="4" fill="{colour}"/>', t(tx + 21, 138, word, 11.5, 400, INK2)]
        tx += w + 6
    return out


b += recipe(16, "Roast chicken", "Serves 3 · 45 min · 9 ingredients", [], SEP, 1, "no tag: 1px Separator")
b += recipe(264, "Tomato pasta", "Serves 2 · 20 min · 6 ingredients", [("pasta", T1)], T1, 2, "one tag: 2px, its colour")
b += recipe(512, "Green curry", "Serves 4 · 30 min · 11 ingredients", [("pasta", T1), ("quick", T2)], "url(#two)", 2, "two tags: equal parts, no blend")
b += [head(16, 226, "Person card"), box(16, 238, 356, 216, SURFACE, "none", 0, 16),
      f'<circle cx="64" cy="286" r="32" fill="{TINT}"/>', t(64, 297, "A", 30, 600, ACCENT_H, "middle", font=SERIF),
      t(112, 293, "Person A", 18, 600, INK, font=SERIF), t(356, 262, "Remove", 10.5, 600, DANGER, "end"),
      t(32, 346, "Usually home for", 11.5, 600, INK2), pill(32, 354, 78, "✓ Lunch", "#a6bbd6", INK, 28, weight=600), pill(118, 354, 70, "Dinner", FILL, INK2, 28, weight=600),
      t(32, 406, "Disliked ingredients", 11.5, 600, INK2),
      box(32, 414, 104, 28, FILL, "none", 0, 14), t(46, 433, "Aubergine", 12.5), t(122, 433, "×", 13, 400, INK2, "middle"),
      pill(144, 414, 66, "+ Add", "none", INK2, 28, CONTROL, "4 3", 600),
      head(392, 226, "Shopping list row"), box(392, 238, 352, 96, SURFACE, "none", 0, 16),
      box(408, 254, 18, 18, SURFACE, CONTROL, 1.5, 4), t(438, 268, "Brown rice", 14), t(700, 268, "500 g", 13, 400, INK2, "end"), t(724, 268, "×", 14, 400, INK2, "middle"),
      f'<line x1="408" y1="286" x2="728" y2="286" stroke="{SEP}"/>',
      box(408, 300, 18, 18, ACCENT, "none", 0, 4), tick(412, 309), t(438, 314, "Eggs", 14, 400, INK2, extra=' text-decoration="line-through" opacity="0.6"'),
      t(700, 314, "6", 13, 400, INK2, "end", extra=' opacity="0.6"'), t(724, 314, "×", 14, 400, INK2, "middle"),
      head(392, 372, "Selecting recipes"), box(392, 384, 168, 70, TINT, ACCENT, 1, 16), t(408, 412, "Tomato pasta", 15, 600, INK, font=SERIF),
      f'<circle cx="538" cy="406" r="11" fill="{ACCENT}"/>', tick(533, 406), cap(476, 442, "ticked"),
      box(576, 384, 168, 70, SURFACE, SEP, 1, 16), t(592, 412, "Green curry", 15, 600, INK, font=SERIF),
      f'<circle cx="722" cy="406" r="11" fill="{SURFACE}" stroke="{CONTROL}" stroke-width="1.5"/>', cap(660, 442, "not ticked")]
doc("style-cards.svg", 760, 470, "The cards",
    "Three recipe cards: with no tag, with one tag and with two tags. A person card with a monogram, pills and chips. "
    "Two rows of the shopping list, one ticked. Two recipe cards in select mode.", b, defs)
