"""Draws the README diagrams of the meal planner as SVG files. Usage: python3 diagrams.py <docs folder>"""
import sys
from xml.sax.saxutils import escape

OUT = sys.argv[1]


def mix(colour, share):
    """A paler form of a colour: `share` of it on white."""
    r, g, b_ = (int(colour[i:i + 2], 16) for i in (1, 3, 5))
    return "#" + "".join(f"{round(255 - (255 - v) * share):02x}" for v in (r, g, b_))


# The pictures of the README use five colours, and paler forms of them for some fills:
#   cacfd6  d6e5e3  9fd8cb  517664  2d3319
# 2d3319 is for text and strong lines, 517664 for other lines. A meaning is never in the colour alone.
P1, P2, P3, P4, P5 = "#9fd8cb", "#cacfd6", "#d6e5e3", "#517664", "#2d3319"
README = dict(
    INK=P5, INK2=P5, LINE=P4, SEP=P2, CANVAS=mix(P3, 0.6), ACCENT=P5, TINT=P1,
    GREEN=P5, GREEN_T=P1, RED=P4, RED_T=P2, BROWN=P4, BROWN_T=P3, BEIGE=P2, BEIGE_T=P3,
    CLAUDE=P4, CLAUDE_T=P2,
)
# The pictures of the other documents (nutrition.svg, spec.svg) keep the colours of the app.
APP = dict(
    INK="#03045e", INK2="#35607f", LINE="#457b9d", SEP="#c3e6f1", CANVAS="#eef8fb", ACCENT="#0077b6", TINT="#caf0f8",
    GREEN="#14665a", GREEN_T="#d5f0ea", RED="#b00f1c", RED_T="#fde8ea", BROWN="#7a5208", BROWN_T="#fdf3d7", BEIGE="#dccbaa", BEIGE_T="#f3ecdc",
    CLAUDE="#b74b21", CLAUDE_T="#ffe8e0",
)


def darker(colour, share=0.68):
    """The same colour, darker: for the line round a box of that colour."""
    return "#" + "".join(f"{round(int(colour[i:i + 2], 16) * share):02x}" for i in (1, 3, 5))


def use(palette):
    """Set the colours for the pictures that follow."""
    globals().update(palette)
    # In the pictures of the README, the line round a filled box is a darker form of its fill.
    globals()["MATCH_LINES"] = palette is README
    globals()["COLOURS"] = list(dict.fromkeys([palette[k] for k in ("LINE", "INK", "ACCENT", "GREEN", "RED", "BROWN")]))


use(README)
SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"


def doc(name, w, h, title, desc, body):
    markers = "".join(
        f'<marker id="a{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>'
        for i, c in enumerate(COLOURS)
    )
    text = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" '
        f'aria-labelledby="t d" font-family="{SANS}">\n<title id="t">{escape(title)}</title>\n'
        f'<desc id="d">{escape(desc)}</desc>\n<defs>{markers}</defs>\n<rect width="{w}" height="{h}" fill="#ffffff"/>\n'
        + "\n".join(body) + "\n</svg>\n"
    )
    with open(f"{OUT}/{name}", "w") as f:
        f.write(text)


def box(x, y, w, h, fill="#ffffff", stroke=None, dash=False, sw=1.5, rx=8):
    stroke = stroke or LINE
    if MATCH_LINES and fill.startswith("#") and fill.lower() != "#ffffff":
        stroke = darker(fill)
    d = ' stroke-dasharray="6 4"' if dash else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>'


def t(x, y, s, size=13, weight=400, fill=None, anchor="start", mono=False, spacing=None):
    fill = fill or INK
    fam = f' font-family="{MONO}"' if mono else ""
    sp = f' letter-spacing="{spacing}"' if spacing else ""
    return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{fam}{sp}>{escape(s)}</text>'


def arrow(pts, colour=None, both=False, dash=False, sw=1.6):
    colour = colour or LINE
    i = COLOURS.index(colour)
    p = " ".join(f"{x},{y}" for x, y in pts)
    start = f' marker-start="url(#a{i})"' if both else ""
    d = ' stroke-dasharray="5 4"' if dash else ""
    return f'<polyline points="{p}" fill="none" stroke="{colour}" stroke-width="{sw}" stroke-linejoin="round" marker-end="url(#a{i})"{start}{d}/>'


def tick(x, y, colour=None):
    colour = colour or GREEN
    return f'<path d="M{x},{y} l4,4 l8,-9" fill="none" stroke="{colour}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'


# ---------------------------------------------------------------- pages
b = []
for cx, label, colour in ((105, "YOUR HOUSEHOLD", GREEN), (380, "PLAN THE WEEK", ACCENT), (655, "YOUR RECIPES", BROWN)):
    b.append(t(cx, 24, label, 12, 700, colour, "middle", spacing="0.08em"))
left = [("Household", "people and dislikes"), ("Rules", "what each plan must obey"), ("Guidance", "how to divide a plate")]
right = [("Find a recipe", "describe it, get 3 ideas"), ("Recipes", "lunch and dinner"), ("Other recipes", "sides, sauces, desserts")]
for i, (name, sub) in enumerate(left):
    y = 44 + i * 80
    b += [box(20, y, 170, 58, GREEN_T, GREEN), t(105, y + 25, name, 15, 600, INK, "middle"), t(105, y + 44, sub, 12, 400, INK2, "middle")]
for i, (name, sub) in enumerate(right):
    y = 44 + i * 80
    b += [box(570, y, 170, 58, BEIGE_T, BROWN), t(655, y + 25, name, 15, 600, INK, "middle"), t(655, y + 44, sub, 12, 400, INK2, "middle")]
b += [
    box(290, 108, 180, 90, ACCENT, ACCENT),
    t(380, 150, "Plan", 30, 800, "#ffffff", "middle"),
    t(380, 176, "10 meals and a shopping list", 12, 400, "#ffffff", "middle"),
    box(305, 262, 150, 58, TINT, ACCENT),
    t(380, 287, "History", 15, 600, INK, "middle"),
    t(380, 306, "past weeks and stars", 12, 400, INK2, "middle"),
    arrow([(190, 73), (288, 132)]),
    arrow([(190, 153), (288, 153)]),
    arrow([(655, 102), (655, 122)]),
    arrow([(570, 153), (472, 153)]),
    arrow([(570, 233), (472, 178)]),
    t(521, 145, "meals", 11.5, 400, INK2, "middle"),
    t(504, 216, "sides", 11.5, 400, INK2, "middle"),
    arrow([(360, 198), (360, 260)]),
    arrow([(400, 262), (400, 200)]),
    t(352, 235, "accepted", 11.5, 400, INK2, "end"),
    t(408, 235, "stars", 11.5, 400, INK2),
]
doc("pages.svg", 760, 334, "The pages of the app",
    "Household and Rules give people, dislikes and rules to the Plan page. Recipes and Other recipes give meals and sides. "
    "Find a recipe saves to Recipes. Accepted plans go to History, and the stars come back to the plan.", b)

# ---------------------------------------------------------------- built
T_REACT = T_TAIL = T_SQL = T_JSON = T_PY = T_YALPS = LINE
T_NEXT, T_CLAUDE = INK, CLAUDE
b = [
    box(10, 30, 590, 524, "none", LINE, dash=True),
    t(24, 21, "YOUR COMPUTER", 12, 700, LINE, spacing="0.08em"),
    t(690, 316, "THE INTERNET", 12, 700, T_CLAUDE, "middle", spacing="0.08em"),
]
wide = [
    ("Pages", "The screens that you see and press", "app/*/page.tsx"),
    ("Routes", "Get each request from a page, and send the answer", "app/api/**/route.ts"),
    ("Service", "Does the work of one request, step by step", "lib/service.ts"),
]
for i, (name, sub, path) in enumerate(wide):
    y = 44 + i * 84
    b += [box(24, y, 562, 58, CANVAS), t(38, y + 24, name, 15, 700), t(38, y + 44, sub, 12.5, 400, INK2), t(572, y + 44, path, 12, 400, INK, "end", mono=True)]
b += [
    f'<text x="572" y="66" font-size="12" font-weight="700" text-anchor="end"><tspan fill="{T_REACT}">React</tspan><tspan fill="{INK2}" font-weight="400">  +  </tspan><tspan fill="{T_TAIL}">Tailwind CSS</tspan></text>',
    t(572, 150, "Next.js", 12, 700, T_NEXT, "end"),
    arrow([(305, 104), (305, 126)], both=True),
    t(315, 119, "JSON", 11.5, 700, T_JSON),
    arrow([(305, 186), (305, 210)]),
    arrow([(161, 270), (161, 298)]),
    arrow([(449, 270), (449, 298)]),
]
groups = [
    (24, "KEEPS THE DATA", [
        ("Database", "People, rules, plans, stars", "data/mealplanner.db", "SQLite", T_SQL),
        ("Recipe files", "One file for each recipe", "recipes/**/*.json", "JSON", T_JSON),
        ("Parser tools", "Read a video, a web page or a PDF", "lib/import-recipe.ts", "Python", T_PY),
    ]),
    (312, "MAKES THE PLAN", [
        ("Claude link", "Sends the request, reads the answer", "lib/ai.ts", "Claude Code", T_CLAUDE),
        ("Checks", "Find the faults in an answer", "lib/validate.ts", "", INK),
        ("Solver", "Sets the grams of each ingredient", "lib/solver.ts", "yalps", T_YALPS),
    ]),
]
for gx, label, items in groups:
    b += [box(gx, 300, 274, 242, CANVAS, SEP), t(gx + 12, 319, label, 11.5, 700, INK2, spacing="0.08em")]
    for i, (name, sub, path, tag, colour) in enumerate(items):
        y = 328 + i * 70
        b += [box(gx + 12, y, 250, 62), t(gx + 24, y + 21, name, 14, 700), t(gx + 24, y + 38, sub, 12, 400, INK2),
              t(gx + 24, y + 54, path, 11.5, 400, INK, mono=True)]
        if tag:
            b.append(t(gx + 250, y + 20, tag, 12, 700, colour, "end"))
b += [
    box(630, 328, 120, 62, CLAUDE_T, T_CLAUDE),
    t(690, 354, "Claude", 15, 700, INK, "middle"),
    t(690, 373, "writes the meals", 12, 400, INK2, "middle"),
    arrow([(576, 359), (628, 359)], both=True),
]
doc("built.svg", 760, 566, "How the app is built",
    "On your computer: the pages call the routes with JSON, the routes call the service. The service uses the database, the recipe files "
    "and the parser tools to keep data, and the Claude link, the checks and the solver to make the plan. Only the Claude link talks to the internet.", b)

# ---------------------------------------------------------------- plan
b = []
steps = [
    ("Memory", ["people, rules,", "recipes, stars"], False),
    ("Claude", ["writes", "10 meals"], False),
    ("Checks", ["the code tests", "each meal"], False),
    ("Solver", ["sets the grams", "if it is on"], True),
    ("Draft plan", ["you read it"], False),
    ("History", ["after you", "accept"], False),
]
xs = [10 + i * 127 for i in range(6)]
for x, (name, lines, dash) in zip(xs, steps):
    fill = TINT if name == "Claude" else "#ffffff"
    b += [box(x, 70, 105, 64, fill, LINE, dash=dash), t(x + 52.5, 92, name, 14, 700, INK, "middle")]
    for j, line in enumerate(lines):
        b.append(t(x + 52.5, 109 + j * 15, line, 11.5, 400, INK2, "middle"))
for x in xs[:-1]:
    b.append(arrow([(x + 105, 102), (x + 125, 102)]))
c = [x + 52.5 for x in xs]
b += [
    arrow([(c[2], 70), (c[2], 36), (c[1] + 14, 36), (c[1] + 14, 68)], RED),
    t((c[1] + c[2]) / 2 + 7, 27, "a fault: back to Claude, 1 time only", 12, 600, RED, "middle"),
    arrow([(c[4], 134), (c[4], 172), (c[1], 172), (c[1], 136)], ACCENT),
    t((c[1] + c[4]) / 2, 164, "your feedback: Claude changes only the meals that you ticked", 12, 600, ACCENT, "middle"),
    arrow([(c[5], 134), (c[5], 204), (c[0], 204), (c[0], 136)], GREEN),
    t((c[0] + c[5]) / 2, 222, "the next plan learns from the accepted plans and their stars", 12, 600, GREEN, "middle"),
]
doc("plan.svg", 760, 236, "How a plan is made",
    "Memory goes to Claude, which writes ten meals. The code checks each meal. A fault goes back to Claude one time. "
    "The solver sets the grams if it is on. You read the draft. Your feedback goes back to Claude for the ticked meals only. "
    "An accepted plan goes to the history, and the next plan learns from it.", b)

# ---------------------------------------------------------------- plan checks
b = [box(10, 10, 355, 232, CANVAS, SEP), t(26, 36, "Each dish, one at a time", 14, 700)]
for i in range(5):
    y = 56 + i * 30
    on = i == 1
    b += [box(44, y, 66, 22, ACCENT if on else "#ffffff", ACCENT if on else LINE, sw=1.2, rx=5),
          t(77, y + 15, f"dish {i + 1}", 11.5, 600 if on else 400, "#ffffff" if on else INK2, "middle")]
b += [
    f'<path d="M40,97 C22,97 22,127 38,127" fill="none" stroke="{LINE}" stroke-width="1.6" marker-end="url(#a0)"/>',
    t(77, 222, "then the next dish", 11.5, 400, INK2, "middle"),
    f'<path d="M110,97 H130 M130,62 V200" fill="none" stroke="{LINE}" stroke-width="1.6"/>',
]
for i, line in enumerate(["No food that an eater dislikes", "Not a dish with one star", "Not cooked in the last 2 weeks", "Cooked 1 time, eaten 2 times",
                          "Protein, vegetables and starch"]):
    y = 72 + i * 27
    b += [tick(142, y - 5), t(164, y, line, 12.5)]
b.append(t(164, 196, "if the meal uses your recipes", 11.5, 400, INK2))
b += [box(395, 10, 355, 232, CANVAS, SEP), t(411, 36, "Each dish against each other dish", 14, 700)]
for k, (name, words) in enumerate([("Dish A", ["chicken", "rice", "broccoli", "lemon"]), ("Dish B", ["chicken", "rice", "broccoli", "soy"])]):
    y = 52 + k * 66
    b += [box(411, y, 323, 56), t(423, y + 17, name, 11.5, 700, INK2)]
    x = 423
    for n, word in enumerate(words):
        w = len(word) * 6.6 + 18
        shared = n < 3
        b += [box(x, y + 26, w, 21, BROWN_T if shared else "#ffffff", BROWN if shared else SEP, sw=1.2, rx=10.5),
              t(x + w / 2, y + 41, word, 11.5, 400, INK, "middle")]
        x += w + 6
b += [
    t(411, 200, "3 shared ingredients: too similar. This is a fault.", 12.5, 700, RED),
    t(411, 222, "2 shared, for example chicken and rice: permitted.", 12.5, 400, INK2),
]
doc("plan-checks.svg", 760, 252, "The checks of a plan",
    "The code tests each dish, one at a time: no disliked food, not a one-star dish, not cooked in the last two weeks, cooked one time and eaten two times. "
    "A meal that uses your recipes has protein, vegetables and starch. "
    "Then it compares each dish with each other dish. Two dishes that share three ingredients are too similar.", b)

# ---------------------------------------------------------------- solver
b = [t(10, 22, "1   THE TARGET", 12, 700, ACCENT, spacing="0.08em")]
for y, name, rows in ((36, "Exercise this week", [("little", "2,000 kcal"), ("moderate", "2,250 kcal"), ("a lot", "2,500 kcal")]),
                      (172, "Goal this week", [("maintain", "− 0 kcal"), ("lose gently", "− 250 kcal"), ("lose steadily", "− 500 kcal")])):
    b += [box(10, y, 220, 96), t(24, y + 23, name, 14, 700)]
    for i, (l, r) in enumerate(rows):
        b += [t(24, y + 46 + i * 18, l, 12.5, 400, INK2), t(216, y + 46 + i * 18, r, 12.5, 600, INK, "end")]
b += [
    arrow([(24, 135), (24, 169)], BROWN, both=True),
    t(36, 156, "a lot + lose steadily = lose gently", 11.5, 600, BROWN),
    arrow([(230, 84), (268, 132)]),
    arrow([(230, 220), (268, 172)]),
    box(270, 112, 150, 80, CANVAS),
    t(345, 135, "Energy for one day", 13, 700, INK, "middle"),
    t(345, 155, "exercise − goal", 12, 400, INK2, "middle"),
    t(345, 175, "example: 2,250 − 0", 11.5, 400, INK2, "middle"),
    arrow([(420, 152), (468, 152)]),
    t(444, 143, "× 35%", 12, 700, INK, "middle"),
    box(470, 98, 280, 108, TINT, ACCENT),
    t(484, 122, "Target for one meal", 14, 700),
    t(484, 150, "790 kcal, at most 31 g of fat", 17, 800, INK),
    t(484, 172, "Never below 450 kcal.", 12, 400, INK2),
    t(484, 190, "Fat limit: 35% of the energy, or 30% to lose.", 12, 400, INK2),
    t(10, 306, "2   THE GRAMS", 12, 700, ACCENT, spacing="0.08em"),
    arrow([(560, 206), (560, 292), (275, 292), (275, 328)], ACCENT),
    t(418, 284, "the target", 11.5, 600, ACCENT, "middle"),
]
row = [(10, 150, "Ingredients", "grams, energy and fat", "#ffffff", False),
       (200, 150, "Solve", "the best grams", "#ffffff", False),
       (390, 160, "Near the target?", "10% above or below", BROWN_T, False),
       (600, 150, "Grams in the plan", "same dish, new amounts", GREEN_T, False)]
for x, w, name, sub, fill, _ in row:
    stroke = BROWN if fill == BROWN_T else GREEN if fill == GREEN_T else LINE
    b += [box(x, 330, w, 62, fill, stroke), t(x + w / 2, 355, name, 14, 700, INK, "middle"), t(x + w / 2, 374, sub, 11, 400, INK2, "middle")]
b += [
    arrow([(160, 361), (198, 361)]),
    arrow([(350, 361), (388, 361)]),
    arrow([(550, 361), (598, 361)], GREEN),
    t(574, 352, "yes", 12, 700, GREEN, "middle"),
    box(180, 420, 200, 46, CLAUDE_T, CLAUDE),
    t(280, 440, "Claude writes a better dish", 13, 700, INK, "middle"),
    t(280, 457, "2 times at most", 11.5, 400, INK2, "middle"),
    arrow([(470, 392), (470, 443), (382, 443)], RED),
    t(478, 424, "no", 12, 700, RED),
    arrow([(180, 443), (85, 443), (85, 394)], RED),
]
doc("solver.svg", 760, 478, "How the solver works",
    "The exercise and the goal of the week give the energy for one day. 35% of it is the target for one meal. "
    "The solver finds the best grams of each ingredient inside the limits. If a dish is not near the target, Claude writes a better dish, two times at most.", b)

# ---------------------------------------------------------------- recipes
b = []
for y, name in ((14, "Type it"), (132, "Paste a link"), (228, "Drop a PDF")):
    b += [box(10, y, 130, 50, BEIGE_T, BROWN), t(75, y + 30, name, 14, 700, INK, "middle")]
b += [t(265, 66, "The app finds the type", 11.5, 600, INK2, "middle"), t(460, 66, "A parser tool reads it", 11.5, 600, INK2, "middle")]
kinds = [("Video", "YouTube, Instagram, TikTok", "url-link-parser"), ("Web page", "all other links", "website-parser"), ("PDF link", "ends in .pdf", "pdf-parser")]
for i, (name, sub, tool) in enumerate(kinds):
    y = 75 + i * 60
    b += [box(185, y, 160, 44), t(265, y + 19, name, 13, 700, INK, "middle"), t(265, y + 35, sub, 11, 400, INK2, "middle"),
          box(390, y, 140, 44, CANVAS), t(460, y + 27, tool, 12.5, 600, INK, "middle", mono=True),
          arrow([(140, 157), (183, y + 22)]), arrow([(345, y + 22), (388, y + 22)]), arrow([(530, y + 22), (578, y + 22)])]
b += [
    arrow([(140, 253), (460, 253), (460, 241)]),
    arrow([(140, 39), (665, 39), (665, 73)]),
    box(580, 75, 170, 164, TINT, ACCENT),
    t(665, 100, "The form", 15, 700, INK, "middle"),
]
for i, field in enumerate(["name", "ingredients", "steps"]):
    y = 114 + i * 28
    b += [box(596, y, 138, 22, "#ffffff", LINE, sw=1, rx=5), t(606, y + 15, field, 11.5, 400, INK2)]
b += [
    t(665, 216, "You check the boxes", 12, 400, INK2, "middle"),
    arrow([(665, 239), (665, 270)]),
    box(580, 272, 170, 40, ACCENT, ACCENT),
    t(665, 297, "Add recipe", 14, 700, "#ffffff", "middle"),
    arrow([(665, 312), (665, 344)]),
    box(580, 346, 170, 62),
    t(665, 382, "1 JSON file", 14, 700, INK, "middle"),
    arrow([(580, 366), (532, 343)]),
    arrow([(580, 388), (532, 411)]),
    box(150, 314, 380, 54, GREEN_T, GREEN),
    t(164, 346, "recipes/individual_recepies/", 13, 700, INK, mono=True),
    box(150, 384, 380, 54, BEIGE_T, BROWN),
    t(164, 416, "recipes/other_recipes/", 13, 700, INK, mono=True),
]
doc("recipes.svg", 760, 452, "How a recipe gets into the app",
    "You type a recipe by hand, paste a link or drop a PDF. The app finds the type of a link: a video goes to url-link-parser, a web page to website-parser, "
    "a PDF to pdf-parser. The tool fills in the form. You check it and press Add recipe. The app saves one JSON file, in the folder for lunch and dinner recipes "
    "or in the folder for recipes with a category.", b)

# ---------------------------------------------------------------- nutrition
use(APP)
b = [
    t(120, 22, "EVERY MEAL", 12, 700, ACCENT, "middle", spacing="0.08em"),
    '<path d="M120,140 L120,50 A90,90 0 0 1 120,230 z" fill="#023e8a" stroke="#ffffff" stroke-width="2"/>',
    '<path d="M120,140 L120,230 A90,90 0 0 1 30,140 z" fill="#00b4d8" stroke="#ffffff" stroke-width="2"/>',
    '<path d="M120,140 L30,140 A90,90 0 0 1 120,50 z" fill="#caf0f8" stroke="#ffffff" stroke-width="2"/>',
    t(165, 136, "Vegetables", 13, 700, "#ffffff", "middle"), t(165, 154, "about half", 12, 400, "#ffffff", "middle"),
    t(82, 180, "Protein", 12, 700, INK, "middle"), t(82, 195, "a quarter", 11, 400, INK, "middle"),
    t(82, 106, "Starch", 12, 700, INK, "middle"), t(82, 121, "a quarter", 11, 400, INK, "middle"),
    t(120, 254, "The same plate at each setting", 11.5, 400, INK2, "middle"),
    t(250, 22, "WEIGHT GOAL: WHAT IS COOKED", 12, 700, ACCENT, spacing="0.08em"),
    t(250, 156, "EXERCISE: THE STARCHY PART", 12, 700, ACCENT, spacing="0.08em"),
]
goal = [("Maintain", ["all balanced dishes,", "also the rich ones"]), ("Lose gently", ["more vegetables,", "a clear protein food"]),
        ("Lose steadily", ["pulses, starch as a side,", "less fried food"])]
move = [("Little", ["below 2½ hours", "a modest portion"]), ("Moderate", ["2½ to 5 hours", "a normal portion"]), ("A lot", ["above 5 hours", "a larger portion, iron"])]
for y0, items, fill in ((34, goal, GREEN_T), (168, move, TINT)):
    for i, (name, lines) in enumerate(items):
        x = 250 + i * 170
        b += [box(x, y0, 154, 72, fill, GREEN if fill == GREEN_T else ACCENT), t(x + 77, y0 + 23, name, 14, 700, INK, "middle")]
        for j, line in enumerate(lines):
            b.append(t(x + 77, y0 + 42 + j * 15, line, 11.5, 400, INK2, "middle"))
        if i < 2:
            b.append(arrow([(x + 154, y0 + 36), (x + 168, y0 + 36)]))
b += [
    arrow([(667, 108), (667, 166)], BROWN, both=True),
    t(657, 134, "these two together:", 11.5, 600, BROWN, "end"),
    t(657, 149, "planned as Lose gently", 11.5, 600, BROWN, "end"),
    t(250, 262, "There is no level stronger than Lose steadily.", 11.5, 400, INK2),
]
doc("nutrition.svg", 760, 274, "What the planner is told",
    "Every meal is a plate with about half vegetables, a quarter protein and a quarter starchy carbohydrate. The weight goal has three levels: "
    "maintain, lose gently and lose steadily. Exercise has three levels: little, moderate and a lot. Lose steadily with a lot of exercise is planned as lose gently.", b)

# ---------------------------------------------------------------- spec
b = [t(10, 20, "THE BATCH RULE: COOK ONE TIME, EAT TWO TIMES", 12, 700, ACCENT, spacing="0.08em")]
for i, day in enumerate(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]):
    b.append(t(148 + i * 124, 46, day, 13, 700, INK, "middle"))
for r, meal in enumerate(["Lunch", "Dinner"]):
    y = 56 + r * 52
    b.append(t(10, y + 26, meal, 13, 700, INK2))
    spans = [(90, 240, TINT, ACCENT), (338, 240, GREEN_T, GREEN), (586, 116, BEIGE_T, BROWN)]
    for k, (x, w, fill, stroke) in enumerate(spans):
        n = r * 3 + k + 1
        b += [box(x, y, w, 42, fill, stroke), t(x + w / 2, y + 26, f"dish {n}" + (", for 2 days" if w > 200 else ""), 13, 600, INK, "middle")]
b.append(t(10, 196, "FEEDBACK: TWO CALLS TO CLAUDE", 12, 700, ACCENT, spacing="0.08em"))
steps = [("Your message", ["plain words"], "#ffffff"), ("Step A", ["Claude finds the", "meals and dislikes"], TINT), ("Save", ["the new dislikes", "in the database"], "#ffffff"),
         ("Step B", ["Claude changes", "only those meals"], TINT), ("Checks", ["the code tests", "each meal"], "#ffffff"), ("New plan", ["with a note of", "what was learned"], GREEN_T)]
for i, (name, lines, fill) in enumerate(steps):
    x = 10 + i * 127
    b += [box(x, 210, 105, 66, fill, GREEN if fill == GREEN_T else LINE), t(x + 52.5, 232, name, 14, 700, INK, "middle")]
    for j, line in enumerate(lines):
        b.append(t(x + 52.5, 249 + j * 15, line, 11.5, 400, INK2, "middle"))
    if i < 5:
        b.append(arrow([(x + 105, 243), (x + 125, 243)]))
b += [arrow([(443.5, 276), (443.5, 304)], BROWN, both=True),
      t(443.5, 320, "the code puts back each meal that was not in the request", 12, 600, BROWN, "middle")]
doc("spec.svg", 760, 332, "The two main rules of the specification",
    "The batch rule: Monday and Tuesday share one lunch and one dinner, Wednesday and Thursday share one lunch and one dinner, Friday has its own. "
    "Feedback uses two calls to Claude: step A finds the meals to change and the dislikes, the app saves the dislikes, step B changes only those meals, and the code checks the result.", b)

# ---------------------------------------------------------------- security
use(README)
b = [t(10, 20, "A REQUEST ON THE WAY IN", 12, 700, ACCENT, spacing="0.08em")]
gates = [
    (["A device on the", "same Wi-Fi"], "1  Address", ["listens on 127.0.0.1,", "not on the network"]),
    (["A false site name", "(DNS rebinding)"], "2  Host name", ["must be localhost", "or 127.0.0.1"]),
    (["Another website", "in your browser"], "3  Origin", ["must be a page", "of this app"]),
    (["A very large", "request"], "4  Size", ["must be below the", "limit of its route"]),
]
b += [box(10, 132, 112, 76, GREEN_T, GREEN), t(66, 165, "Your browser", 13, 700, INK, "middle"), t(66, 183, "on this computer", 11.5, 400, INK2, "middle"),
      arrow([(122, 170), (138, 170)], GREEN, sw=2)]
for i, (threat, name, lines) in enumerate(gates):
    x = 140 + i * 134
    cx = x + 60
    b.append(box(x, 34, 120, 52, RED_T, RED))
    for j, line in enumerate(threat):
        b.append(t(cx, 56 + j * 16, line, 11.5, 600, INK, "middle"))
    b += [arrow([(cx, 86), (cx, 130)], RED), t(cx + 8, 113, "stopped", 11.5, 600, RED),
          box(x, 132, 120, 76, TINT, ACCENT), t(cx, 155, name, 13, 700, INK, "middle")]
    for j, line in enumerate(lines):
        b.append(t(cx, 174 + j * 15, line, 11.5, 400, INK2, "middle"))
    b.append(arrow([(x + 120, 170), (x + 132 if i < 3 else 678, 170)], GREEN, sw=2))
b += [box(680, 132, 70, 76, ACCENT, ACCENT), t(715, 175, "The app", 14, 700, "#ffffff", "middle")]

b += [
    t(10, 248, "ON THE WAY OUT", 12, 700, ACCENT, spacing="0.08em"),
    box(10, 262, 220, 84, TINT, ACCENT),
    t(120, 288, "5  Recipe import", 13, 700, INK, "middle"),
    t(120, 308, "finds the address behind", 11.5, 400, INK2, "middle"),
    t(120, 323, "the name of each link", 11.5, 400, INK2, "middle"),
    arrow([(230, 283), (278, 283)], GREEN, sw=2),
    arrow([(230, 325), (278, 325)], RED),
    box(280, 264, 200, 38, GREEN_T, GREEN), t(380, 288, "A public address: read", 12, 600, INK, "middle"),
    box(280, 306, 200, 38, RED_T, RED), t(380, 330, "A private address: refused", 12, 600, INK, "middle"),
    box(520, 262, 230, 84, TINT, ACCENT),
    t(635, 288, "6  Safety headers", 13, 700, INK, "middle"),
    t(635, 308, "no other site can show the app,", 11.5, 400, INK2, "middle"),
    t(635, 323, "a page runs only its own code", 11.5, 400, INK2, "middle"),
]
doc("security.svg", 760, 358, "How the app is protected",
    "A request passes four checks before it reaches the app. The server listens only on the address of this computer, so a device on the same Wi-Fi is stopped. "
    "The host name must be localhost, so a site with a false name is stopped. The origin must be a page of this app, so another website in the browser is stopped. "
    "The size must be below the limit of its route. On the way out, the recipe import reads a link only if its address is public, and each answer has safety headers.", b)
