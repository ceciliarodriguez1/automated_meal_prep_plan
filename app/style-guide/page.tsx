import { Avatar, Badge, Check, Chip, Monogram, MixBar, Segmented, Stars, Stepper, Switch } from "@/components/ui";
import { TAG_PLACES, colourOf, placeColour, tagColours, tagOutline } from "@/lib/tag-colour";

const EXAMPLE_TAGS = tagColours(["fish", "chicken", "soup"]);
import { btn, btnDanger, btnInline, btnMove, pillAdd, pillOff, pillOn, btnQuiet, btnReject, btnTinted, caption, card, cardButton, eyebrow, helpText, homeAway, homeBoth, homeDinner, homeLunch, homeSwatch, input, pageTitle, sectionTitle, subTitle, tag, textLink, originCard, pickFace, pickMove, pickNo, pickYes } from "@/components/styles";

export const metadata = { title: "Style guide · Weekly Meal Planner" };

/** [name, Tailwind class, light value, dark value, what it is for] */
const COLOURS: Array<{ group: string; role: string; items: Array<[string, string, string, string]> }> = [
  {
    group: "Surfaces and lines",
    role: "Pale ocean blues. Canvas is the page, Surface is cards, fields and meal boxes, Fill is grey buttons and labels.",
    items: [
      ["Canvas", "bg-canvas", "#EEF8FB", "#030A26"],
      ["Surface", "bg-surface", "#FFFFFF", "#0A1740"],
      ["Fill", "bg-fill", "#DCECF3", "#13265C"],
      ["Separator", "bg-separator", "#C3E6F1", "#1F3570"],
      ["Control", "bg-control", "#457B9D", "#5F8FC0"],
    ],
  },
  {
    group: "Text",
    role: "Ink for everything you read. Ink 2 for help text, captions and table headers.",
    items: [
      ["Ink", "bg-ink", "#03045E", "#F1FAEE"],
      ["Ink 2", "bg-ink-2", "#35607F", "#A8DADC"],
    ],
  },
  {
    group: "Accent",
    role: "Ocean blue, for the main action, selection and links only. Tint is a ticked meal, a tinted button and the current page.",
    items: [
      ["Accent", "bg-accent", "#0077B6", "#48CAE4"],
      ["Tint", "bg-tint", "#CAF0F8", "#0B3D73"],
    ],
  },
  {
    group: "Feedback boxes",
    role: "The two boxes under the plan, and nothing else. They have square corners.",
    items: [
      ["Box week", "bg-box-week", "#A7E8F5", "#0F4C5C"],
      ["Box avoid", "bg-box-avoid", "#FF7F50", "#8A3A22"],
      ["Box week field", "bg-box-week-field", "#E3F8FC", "#155868"],
      ["Box avoid field", "bg-box-avoid-field", "#FFE3D8", "#903F26"],
    ],
  },
  {
    group: "Signals",
    role: "Each means one thing: green is accepted, red is rejected, deleting or an error, amber is a warning to check, and the ocean teal line marks a meal written by hand.",
    items: [
      ["Positive", "bg-positive", "#14665A", "#7FE0C4"],
      ["Danger", "bg-danger", "#B00F1C", "#FF9AA2"],
      ["Caution", "bg-caution", "#7A5208", "#F2C55C"],
      ["Edited", "bg-edited", "#DCCBAA", "#DCCBAA"],
      ["Edited tint", "bg-edited-tint", "#F3ECDC", "#3D3523"],
    ],
  },
  {
    group: "Who is home?",
    role: "One ocean blue at three strengths: pale for lunch, bright for dinner, deep for both. Not home has no fill.",
    items: [
      ["Home lunch", "bg-home-lunch", "#CAF0F8", "#16356F"],
      ["Home dinner", "bg-home-dinner", "#00B4D8", "#006DA8"],
      ["Home both", "bg-home-both", "#023E8A", "#90E0EF"],
    ],
  },
  {
    group: "Plate",
    role: "The same three strengths, on the Guidance page only: deep for vegetables, bright for protein, pale for starchy carbohydrate.",
    items: [
      ["Plate veg", "bg-plate-veg", "#023E8A", "#90E0EF"],
      ["Plate protein", "bg-plate-protein", "#00B4D8", "#006DA8"],
      ["Plate starch", "bg-plate-starch", "#CAF0F8", "#16356F"],
    ],
  },
  {
    group: "Stars",
    role: "A chosen star is yellow with a darker yellow outline. One that is not chosen has the Fill grey inside and a yellow outline.",
    items: [
      ["Star", "bg-star", "#F5C518", "#F5C518"],
      ["Star line", "bg-star-line", "#8A6100", "#B98900"],
      ["Star off line", "bg-star-off-line", "#B98900", "#D9A400"],
    ],
  },
  {
    group: "Mix bar",
    role: "One blue at two strengths: previous meals (strong) and new meals (soft).",
    items: [
      ["Mix 1", "bg-mix-1", "#023E8A", "#90E0EF"],
      ["Mix 2", "bg-mix-2", "#90E0EF", "#0353A4"],
    ],
  },
  {
    group: "Switch",
    role: "The round knob of a switch is white in light and in dark. The track is Fill press when off and Accent when on.",
    items: [["Switch thumb", "bg-switch-thumb", "#FFFFFF", "#FFFFFF"]],
  },
];

const row = "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-separator py-3 first:border-t-0";

export default function StyleGuidePage() {
  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className={pageTitle}>Style guide</h1>
        <p className={helpText}>
          A pale ocean-blue page with white cards and deep navy text, so the week&apos;s plan is the one thing with
          character. The stronger blue is kept for the main action, selection and links. The page follows the light or dark setting of your device. The tokens
          are defined once in <code>app/globals.css</code>.
        </p>
      </div>

      <section className={`${card} space-y-6`}>
        <h2 className={sectionTitle}>Colour</h2>
        {COLOURS.map(({ group, role, items }) => (
          <div key={group} className="space-y-2">
            <div>
              <h3 className={subTitle}>{group}</h3>
              <p className={helpText}>{role}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {items.map(([name, bg, light, dark]) => (
                <div key={name} className="space-y-1">
                  <div className={`${bg} h-12 rounded-control border border-separator`} />
                  <p className="text-caption font-semibold text-ink">{name}</p>
                  <p className={caption}>Light {light}</p>
                  <p className={caption}>Dark {dark}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className={`${card} space-y-2`}>
        <h2 className={sectionTitle}>Type</h2>
        <p className={helpText}>
          The device&apos;s own sans-serif for the tool, and Source Serif 4 for the things of the kitchen: the page
          title, the day names of the plan, recipe names and people&apos;s monograms.
        </p>
        <div>
          <div className={row}><span className={pageTitle}>Week of 16 November 2026</span><span className={helpText}>Page title · Source Serif 600 · 32/38</span></div>
          <div className={row}><span className="font-heading text-meal font-semibold text-ink">Monday</span><span className={helpText}>Day name in the plan · Source Serif 600 · 17/24</span></div>
          <div className={row}><span className="font-heading text-xl font-semibold text-ink">Salmon Orzo</span><span className={helpText}>Recipe name · Source Serif 600 · 20/28</span></div>
          <div className={row}><span className={sectionTitle}>This week&apos;s plan</span><span className={helpText}>Section title · Sans 600 · 20/28</span></div>
          <div className={row}><span className={subTitle}>Want something different?</span><span className={helpText}>Sub-heading · Sans 600 · 17/24</span></div>
          <div className={row}><span className="text-meal text-ink">Chicken fajita bowls with peppers, onions and brown rice</span><span className={helpText}>Meal text · Sans 400 · 17/24</span></div>
          <div className={row}><span className={helpText}>Changes apply to the next plan you generate.</span><span className={helpText}>Body and help text · Sans 400 · 15/22</span></div>
          <div className={row}><span className={eyebrow}>Lunch</span><span className={helpText}>Column headers · Sans 600 · 13/18</span></div>
          <div className={row}><span className={caption}>Someone new at the table.</span><span className={helpText}>Caption · Sans 400 · 13/18</span></div>
        </div>
      </section>

      <section className={`${card} space-y-5`}>
        <h2 className={sectionTitle}>Shape and space</h2>
        <p className={helpText}>Rounded corners in three sizes. No shadows.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <div className="h-14 rounded-card border border-separator bg-canvas" />
            <p className="text-caption font-semibold text-ink">16px</p>
            <p className={caption}>Cards</p>
          </div>
          <div className="space-y-1">
            <div className="h-14 rounded-control border border-separator bg-canvas" />
            <p className="text-caption font-semibold text-ink">10px</p>
            <p className={caption}>Buttons, fields, meal boxes, message boxes</p>
          </div>
          <div className="space-y-1">
            <div className="h-14 rounded-tag border border-separator bg-canvas" />
            <p className="text-caption font-semibold text-ink">6px</p>
            <p className={caption}>Labels</p>
          </div>
        </div>
        <div>
          <p className={`${helpText} mb-2`}>Spacing steps (4px base): 4, 8, 12, 16, 24, 32.</p>
          <div className="flex items-end gap-3">
            {[4, 8, 12, 16, 24, 32].map((n) => (
              <div key={n} className="space-y-1 text-center">
                <div className="bg-control" style={{ width: n, height: n }} />
                <p className={caption}>{n}</p>
              </div>
            ))}
          </div>
          <p className={`${helpText} mt-3`}>
            8 between related items, 16 between groups inside a card, 24 for card padding and between a card&apos;s
            sections, 32 between cards.
          </p>
        </div>
      </section>

      <section className={`${card} space-y-5`}>
        <h2 className={sectionTitle}>Components</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button className={btn}>Filled</button>
          <button className={btnTinted}>Tinted</button>
          <button className={btnQuiet}>Grey</button>
          <button className={btnReject}>Destructive</button>
          <button className={btnDanger}>Delete</button>
          <button className={btn} disabled>Disabled</button>
          <button type="button" className={textLink}>Text link</button>
        </div>
        <div className="space-y-2">
          <h3 className={subTitle}>Card size picker</h3>
          <p className={helpText}>
            Above the recipe cards, at the right of the search field: one, three or five cards in a row. The Tint plate
            slides to the picture that is pressed, and the cards glide to their new size and place.
          </p>
          <div className="relative inline-grid grid-cols-3 rounded-control bg-fill p-1">
            <span aria-hidden className="absolute bottom-1 left-1 top-1 w-[calc((100%-0.5rem)/3)] translate-x-full rounded-tag bg-tint" />
            {[1, 3, 5].map((bars) => (
              <span key={bars} className={`relative inline-flex h-7 w-11 items-center justify-center ${bars === 3 ? "text-accent-hover" : "text-ink-2"}`}>
                <svg aria-hidden viewBox="0 0 22 12" className="h-3 w-[1.375rem]" fill="currentColor">
                  {Array.from({ length: bars }, (_, n) => {
                    const width = (22 - 2 * (bars - 1)) / bars;
                    return <rect key={n} x={n * (width + 2)} y={0} width={width} height={12} rx={1.5} />;
                  })}
                </svg>
              </span>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <h3 className={subTitle}>The buttons of an opened recipe</h3>
          <p className={helpText}>
            A recipe opens as a sheet over the dimmed page; these buttons stay at its bottom. Always in this order, at
            the right: &quot;Move to&quot;, Delete, Save. &quot;Move to&quot; opens the system list of categories; once a
            place is chosen it is Tinted and names the place, and Save confirms the move and closes the sheet. Delete
            (never the Filled button) asks first. A recipe that leaves the list leaves a line in its place.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-control border border-separator p-4">
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {["‹", "›"].map((arrow) => (
                <button key={arrow} type="button" aria-label={arrow === "‹" ? "Previous recipe" : "Next recipe"}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none text-ink-2 hover:bg-fill hover:text-ink pointer-coarse:h-11 pointer-coarse:w-11">
                  <span aria-hidden>{arrow}</span>
                </button>
              ))}
              <button className={btnQuiet}>Close</button>
              <button className={`${btnQuiet} gap-1.5`}>Move to <svg aria-hidden viewBox="0 0 10 14" className="h-3.5 w-2.5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M2 5.5 5 2.5l3 3M2 8.5l3 3 3-3" /></svg></button>
              <button className={`${btnTinted} gap-1.5`}>Move to: Desserts <svg aria-hidden viewBox="0 0 10 14" className="h-3.5 w-2.5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M2 5.5 5 2.5l3 3M2 8.5l3 3 3-3" /></svg></button>
              <button className={btnReject}>Delete</button>
              <button className={btn}>Save</button>
            </div>
          </div>
          <div className={`${helpText} flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card border border-dashed border-control p-5`}>
            <span className="min-w-0 flex-1 basis-48">&quot;Lemon Posset&quot; is now under Desserts. The planner no longer uses it.</span>
            <button type="button" className={textLink}>Undo</button>
            <button type="button" className={textLink}>Open Other recipes</button>
            <button type="button" className={textLink}>Hide</button>
          </div>
          <p className={helpText}>
            Tag colours (Recipes page only): the line round a recipe card has the colour of its tag. No tag: the
            Separator line. Two tags: the line in two equal parts. Each tag is named on the card, with a dot of its
            colour. There are 24 colours: twelve hues, each in a dark tone and a light tone.
          </p>
          <div className="flex flex-wrap gap-1.5" aria-hidden>
            {Array.from({ length: TAG_PLACES }, (_, place) => (
              <span key={place} className="inline-block h-3 w-3 rounded-full" style={{ background: placeColour(place) }} />
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[["Plum Tarte Tatin"], ["Fish Pie", "fish"], ["Chicken Noodle Soup", "chicken", "soup"]].map(([name, ...tags]) => (
              <div key={name} className={`${cardButton} flex flex-col gap-3 ${tags.length > 0 ? "border-2!" : ""}`}
                style={tags.length > 0 ? { background: tagOutline(tags, EXAMPLE_TAGS) ?? undefined, borderColor: "transparent" } : undefined}>
                <span className="font-heading text-meal font-semibold text-ink">{name}</span>
                <span className="flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <span key={t} className={`${tag} gap-1.5`}>
                      <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colourOf(EXAMPLE_TAGS, t) }} />
                      {t}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
          <p className={helpText}>
            A category on the Other recipes page: its name opens and closes it. Closed, then open.
          </p>
          <div>
            {[false, true].map((open) => (
              <div key={String(open)}>
                <button type="button" aria-expanded={open}
                  className={`-ml-2 inline-flex min-h-9 items-center gap-2 rounded-control px-2 ${sectionTitle} hover:bg-fill pointer-coarse:min-h-11`}>
                  <span aria-hidden className={`inline-block text-ink-2 ${open ? "rotate-90" : ""}`}>›</span>
                  {open ? "Desserts" : "Bread"}
                  <span className={`${caption} font-normal tabular-nums`}>{open ? 8 : 4}</span>
                </button>
              </div>
            ))}
          </div>
          <p className={helpText}>
            Import from a link, in the &quot;New recipe&quot; form: the link field, Import, and the place to drop a PDF from the
            computer. The second row shows that place while a file is held over the panel.
          </p>
          <div className="space-y-2 rounded-control bg-fill p-3">
            <span className="block text-caption font-semibold text-ink">Import from a link</span>
            {[false, true].map((on) => (
              <div key={String(on)} className="flex flex-wrap gap-2">
                <input className={`${input} min-w-0 flex-1 basis-64 text-caption!`} aria-label="Link" readOnly />
                <button className={btnTinted} disabled>Import</button>
                <span className={`inline-flex min-h-9 items-center gap-2 rounded-control border px-3 text-caption font-semibold pointer-coarse:min-h-11 ${on ? "border-accent bg-tint text-accent-hover" : "border-dashed border-control text-ink-2"}`}>
                  <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 1.75H4.5a1 1 0 0 0-1 1v10.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V5.25L9 1.75Z" />
                    <path d="M9 1.75v3.5h3.5" />
                  </svg>
                  {on ? "Drop the PDF" : "Drop a PDF or choose one"}
                </span>
              </div>
            ))}
          </div>
          <p className={helpText}>
            The top part of an opened recipe has its name and its place, and no button. The menu of a card opens with a
            right click, at the pointer.
          </p>
          <div className="flex items-center justify-between gap-3 rounded-control border border-separator p-4">
            <span className="font-heading text-xl font-semibold text-ink">Lemon Posset</span>
            <span className={`${caption} tabular-nums`}>3 of 427</span>
          </div>
          <div className="w-56 rounded-control border border-control bg-surface p-1 text-ink">
            {["Open", "Select"].map((name) => (
              <button key={name} type="button" className="flex min-h-8 w-full items-center rounded-tag px-3 text-left text-body hover:bg-fill pointer-coarse:min-h-11">{name}</button>
            ))}
            <div className="mt-1 border-t border-separator pt-1">
              <p className={`${caption} px-3 py-1 font-semibold`}>Move to</p>
              {["Bread", "Desserts"].map((name) => (
                <button key={name} type="button" className="flex min-h-8 w-full items-center rounded-tag px-3 text-left text-body hover:bg-fill pointer-coarse:min-h-11">{name}</button>
              ))}
            </div>
            <div className="mt-1 border-t border-separator pt-1">
              <button type="button" className="flex min-h-8 w-full items-center rounded-tag px-3 text-left text-body text-danger hover:bg-fill pointer-coarse:min-h-11">Delete…</button>
            </div>
          </div>
          <p className={helpText}>
            Selecting several recipes: &quot;Select&quot;, or a press held on a card for half a second, puts a round mark on every card. A press ticks a card. The bar
            stays at the bottom of the window and holds the only two actions, &quot;Move to&quot; and Delete; the Filled
            button shows after a place is chosen.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {[true, false].map((on) => (
              <div key={String(on)} className={`${cardButton} ${originCard.previous} flex items-start justify-between gap-3 ${on ? "border-accent! bg-tint!" : ""}`}>
                <span className="font-heading text-meal font-semibold text-ink">{on ? "Lemon Posset" : "Plum Tarte Tatin"}</span>
                <span aria-hidden className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] ${on ? "border-accent bg-accent text-on-accent" : "border-control bg-surface"}`}>
                  {on && (
                    <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2.5 6.5 5 9l4.5-5.5" />
                    </svg>
                  )}
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-control bg-surface px-4 py-3">
            <p className="text-body font-semibold text-ink">1 selected</p>
            <button type="button" className={textLink}>Select all</button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button className={btnTinted}>Move to: Desserts <span aria-hidden>▾</span></button>
              <button className={btnReject}>Delete</button>
              <button className={btn}>Move 1 recipe</button>
              <button className={btnQuiet}>Done</button>
            </div>
          </div>
        </div>
        <p className={helpText}>
          Filled is the main action, one per card. Tinted is the second most likely action. Grey is everything else.
          Destructive is grey with red text. Every button goes a step darker on hover and when pressed. Buttons are
          36px tall with a mouse and 44px on a touch screen.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="draft">Draft</Badge>
          <Badge tone="accepted">Accepted</Badge>
          <Badge tone="rejected">Rejected</Badge>
          <Badge tone="new">New</Badge>
        </div>
        <div className="grid gap-3 rounded-control bg-canvas p-3 sm:grid-cols-2 sm:p-4">
          <div className="relative flex items-start gap-1 rounded-control border border-edited bg-surface py-3 pl-3.5 pr-2 pb-8 text-meal ring-1 ring-edited">
            <span className="block min-w-0 flex-1">Meal box, written by hand: lemon and caper chicken with broccoli and new potatoes</span>
            <button type="button" className={`${btnInline} -mt-0.5`}>Edit</button>
            <button type="button" className={`${btnMove} absolute bottom-1.5 right-2`}>Move</button>
          </div>
          <div className="rounded-control border border-mix-1 bg-surface px-3.5 py-3 text-meal ring-1 ring-mix-1">
            Meal box, previous meal: salmon with green beans and new potatoes
          </div>
          <div className="rounded-control border border-mix-2 bg-surface px-3.5 py-3 text-meal ring-1 ring-mix-2">
            Meal box, new dish: harissa cod with chickpeas and spinach
          </div>
          <div className="rounded-control border border-mix-1 bg-tint px-3.5 py-3 text-meal ring-1 ring-mix-1">
            Meal box, previous meal, selected: turkey chilli with peppers and sweet potato
          </div>
          <div className="rounded-control border border-edited bg-edited-tint px-3.5 py-3 text-meal ring-1 ring-edited">
            Meal box, written by hand and selected
          </div>
          <div className="rounded-control border border-dashed border-control px-3.5 py-3 text-meal text-ink-2">
            Nobody home
          </div>
          <div className={`${card} ${originCard.previous} text-meal`}>Recipe card, old recipe: saved, or found under “Old recipes”</div>
          <div className={`${card} ${originCard.new} text-meal`}>Recipe card, new recipe: found under “New recipes”</div>
          <div className="rounded-control border border-accent bg-surface px-3.5 py-3 text-meal opacity-80 ring-2 ring-accent/30">
            Meal box, picked up: it follows the pointer
          </div>
          <div className="rounded-control border border-separator bg-surface px-3.5 py-3 text-meal outline-2 outline-offset-2 outline-dashed outline-accent">
            Meal box, where the carried one would land
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button type="button" className={homeAway}>Not home</button>
          <button type="button" className={homeLunch}>Lunch</button>
          <button type="button" className={homeDinner}>Dinner</button>
          <button type="button" className={homeBoth}>Both</button>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-body text-ink-2">
          <li className="flex items-center gap-2"><span className={`${homeSwatch} border-dashed border-control`} />Not home</li>
          <li className="flex items-center gap-2"><span className={`${homeSwatch} border-transparent bg-home-lunch`} />Home for lunch</li>
          <li className="flex items-center gap-2"><span className={`${homeSwatch} border-transparent bg-home-dinner`} />Home for dinner</li>
          <li className="flex items-center gap-2"><span className={`${homeSwatch} border-transparent bg-home-both`} />Home for both</li>
        </ul>
        <p className={helpText}>
          The boxes of &quot;Who is home?&quot; and their legend. Each press steps a box to the next answer. The
          answer is written in the box, so the colour is never the only sign.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Monogram text="C" />
          <Monogram text="All" />
          <Avatar name="Person2" />
          <Avatar size="medium" name="Person2" />
          <Chip>Chip: lemon caper chicken</Chip>
          <Chip>aubergine</Chip>
          <span className={tag}>tag: quick</span>
          <span className={pillOn}><span aria-hidden className="mr-1">✓</span>Pill, on</span>
          <span className={pillOff}>Pill, off</span>
          <span className={pillAdd}><span aria-hidden className="mr-1">+</span>Add</span>
        </div>
        <p className={helpText}>
          A monogram stands beside a person&apos;s name. A chip is one remembered favourite or dislike; on the
          Household page each has a small × to remove it. A tag is a recipe&apos;s tag.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={`${cardButton} flex flex-col gap-3`}>
            <span className="font-heading text-xl font-semibold text-ink">Recipe card: Salmon Orzo</span>
            <span className={caption}>Serves 3 · 3 ingredients · 3 steps</span>
            <span className="text-body text-ink-2">3 salmon fillets, 250 g orzo, 1 lemon</span>
            <span className="flex flex-wrap gap-1.5"><span className={tag}>pasta</span><span className={tag}>quick</span></span>
          </div>
          <div className="flex flex-col justify-center gap-1 rounded-card border border-dashed border-control p-5">
            <span className={subTitle}>Add a person</span>
            <span className={caption}>A dashed card is an empty place to add something.</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-6">
          <Check label="Tick box on its own" checked />
          <Check label="Tick box with a label" checked={false}>Tick box with a label</Check>
        </div>
        <Segmented label="Example of a segmented control" value="b"
          options={[{ value: "a", label: "Little", detail: "second line" }, { value: "b", label: "Chosen", detail: "second line" }, { value: "c", label: "A lot", detail: "second line" }]} />
        <MixBar mix={{ previous: 55, fresh: 45 }} />
        <div className="flex flex-wrap items-center gap-x-8 gap-y-1">
          <Switch label="Switch, on" checked />
          <Switch label="Switch, off" checked={false} />
        </div>
        <Stepper label="Serves" value={3} />
        <div className="space-y-2">
          <h3 className={subTitle}>Glass, and the page behind a sheet</h3>
          <p className={helpText}>
            Glass is only for controls that float over the page: the bar of the search and the tag filter, and the
            menus in the header, the &quot;Move to&quot; menu and the menu of a recipe card. In the &quot;Move to&quot; menu the chosen place has a tick, and lines divide the groups. It is Surface at 80% over a blur of 32px, so text under it is a soft shape and not words. Its words are one colour.
            Behind a sheet (New recipe, an opened recipe, the picture editor, the dish picker) the page is dimmed
            with Scrim, blurred, and does not scroll. With &quot;Reduce transparency&quot; or &quot;Increase
            contrast&quot; there is no blur and the glass is the plain Surface.
          </p>
          <div className="rounded-card bg-[linear-gradient(135deg,var(--color-tint),var(--color-box-avoid-field),var(--color-positive-tint))] p-4">
            <div className="flex flex-wrap items-center gap-2 rounded-card border border-separator p-3 glass">
              <span className={`${tag}`}>Glass bar</span>
              <span className={helpText}>The colours of the page show through, blurred.</span>
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <h3 className={subTitle}>Loading circle</h3>
          <p className={helpText}>
            For a wait that can pass a few seconds: a turning ring, the words that say what is happening, and the
            seconds so far. With &quot;reduce motion&quot; the ring stands still.
          </p>
          <p className="flex items-center gap-2.5 text-body text-ink-2">
            <span className="spinner" aria-hidden="true" />
            <span>Reading the video. This can take a minute or more.</span>
            <span className="tabular-nums">12 s</span>
          </p>
        </div>
        <div className="space-y-2">
          <h3 className={subTitle}>Dish picker</h3>
          <p className={helpText}>
            Opens over the dimmed page (Scrim) when the same meal is changed a third time. One card, two sides: the
            front shows one dish, the reverse a tick list. The card turns round in 400ms, and follows the finger in a
            swipe. Red, a cross and &quot;Another&quot; ask for a different dish; green, a tick and
            &quot;Choose&quot; put the dish in the plan.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-col items-center gap-1">
              <span className={pickNo} aria-hidden="true">✕</span>
              <span className={caption}>Another</span>
            </div>
            <div className={`${pickFace} h-[26rem] w-72 border-control`}>
              <p className={eyebrow}>Friday dinner</p>
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                <p className="font-heading text-xl font-semibold text-ink">Baked cod with green beans and new potatoes</p>
                <p className={caption}>Dish 3 of 10</p>
              </div>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className={pickYes} aria-hidden="true">✓</span>
              <span className={caption}>Choose</span>
            </div>
            <div className={`${pickFace} h-[26rem] w-72 border-control`}>
              <h4 className={subTitle}>What do you fancy?</h4>
              <p className={caption}>Tick one or more. Nothing here is remembered after you choose a dish.</p>
              <div className="mt-1 flex-1">
                <div><Check label="Chicken" checked>Chicken</Check></div>
                <div><Check label="White fish" checked={false}>White fish</Check></div>
                <div><Check label="Eggs" checked={false}>Eggs</Check></div>
              </div>
              <span className={`${btn} w-full`}>✓&nbsp;Show dishes</span>
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <h3 className={subTitle}>Recipe cards of a PDF</h3>
          <p className={helpText}>
            Open in place of the New recipe sheet when a PDF has two or more recipes. The style is that of the dish
            picker. The round buttons, a swipe and the arrow keys change the recipe. &quot;All&quot; or a pinch shows
            each recipe as a small card.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-col items-center gap-1">
              <span className={pickMove} aria-hidden="true">‹</span>
              <span className={caption}>Previous</span>
            </div>
            <div className={`${pickFace} h-[26rem] w-80 gap-3 border-control`}>
              <div className="flex items-start justify-between gap-2">
                <p className={eyebrow}>Recipe 2 of 5</p>
                <span className={btnQuiet}>All 5</span>
              </div>
              <div className="space-y-1">
                <p className="font-heading text-xl font-semibold text-ink">Lemon chicken</p>
                <p className={caption}>Serves 2 · 25 min</p>
              </div>
              <div className="flex-1 space-y-1">
                <h4 className={subTitle}>Ingredients</h4>
                <ul className="space-y-0.5 text-caption text-ink">
                  <li>2 chicken breasts</li>
                  <li>1 lemon</li>
                  <li>1 tbsp olive oil</li>
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className={btnQuiet}>Remove</span>
                <span className={btn}>Add recipe</span>
              </div>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className={pickMove} aria-hidden="true">›</span>
              <span className={caption}>Next</span>
            </div>
            <div className={`${pickFace} w-80 gap-4 border-control`}>
              <h4 className={subTitle}>5 recipes</h4>
              <div className="grid grid-cols-2 gap-3">
                {["Lentil soup", "Lemon chicken", "Tomato rice", "Baked cod"].map((name, n) => (
                  <div key={name} className={`${cardButton} flex min-h-24 flex-col gap-1 p-3! ${n === 1 ? "border-control!" : ""}`}>
                    <span className={eyebrow}>{n + 1}</span>
                    <span className="font-heading text-base font-semibold text-ink">{name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-1">
          <Stars name="Example: three stars" value={3} />
          <Stars name="Example: not rated" value={null} />
        </div>
        <ul className="divide-y divide-separator">
          <li className="grid gap-x-8 gap-y-3 md:grid-cols-[2fr_3fr]">
            <div className="space-y-2">
              <h3 className={subTitle}>Ingredients row: Salmon Orzo with green beans</h3>
              <p className={caption}>Monday dinner, Tuesday dinner</p>
              <Stepper label="Serves" value={6} />
            </div>
            <ul className="gap-x-8 text-body text-ink sm:columns-2">
              {["400 g orzo", "4 salmon fillets", "300 g green beans, trimmed", "1 lemon, zest and juice", "2 garlic cloves, crushed", "1 tbsp olive oil"].map((line) => (
                <li key={line} className="break-inside-avoid py-0.5">{line}</li>
              ))}
            </ul>
          </li>
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className={input} placeholder="Text field" readOnly />
          <p className="rounded-control bg-caution-tint px-4 py-3 text-body text-caution">Warning message</p>
          <p className="rounded-control bg-danger-tint px-4 py-3 text-body text-danger">Error message</p>
        </div>
      </section>
    </div>
  );
}
