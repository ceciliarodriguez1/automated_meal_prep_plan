<h1 align="center">Weekly Meal Planner: build specification</h1>

<p align="center">
  <b>The first specification of the app (version 1).</b><br>
  One household, no login, on your own computer.
</p>

<p align="center">
  <a href="#goal">Goal</a> &nbsp;|&nbsp;
  <a href="#household">Household</a> &nbsp;|&nbsp;
  <a href="#data">Data</a> &nbsp;|&nbsp;
  <a href="#screens">Screens</a> &nbsp;|&nbsp;
  <a href="#claude">Claude</a> &nbsp;|&nbsp;
  <a href="#checks">Checks</a> &nbsp;|&nbsp;
  <a href="#tests">Tests</a>
</p>

---

The app does more now than this document asks for. For the app as it is today, read the [README](README.md).

<p align="center">
  <img src="docs/spec.svg" alt="The batch rule: Monday and Tuesday share a lunch and a dinner, Wednesday and Thursday share a lunch and a dinner, Friday has its own. Feedback uses two calls to Claude and the code checks the result." width="760">
</p>

## Goal

A web app for one household. The app does three things:

- It makes a plan of lunches and dinners for Monday to Friday with Claude.
- It accepts feedback in plain words.
- It remembers the dislikes of each person, and it never suggests them again.

Version 1 has no shopping list, no nutrition numbers, no weekends and no login.

## Tech stack

| Part | Decision |
|:--|:--|
| Framework | Next.js (App Router) and TypeScript |
| Database | SQLite with `better-sqlite3`, in the file `data/mealplanner.db` |
| AI | The Anthropic SDK. All calls run on the server |
| API key | `ANTHROPIC_API_KEY` in `.env.local`. The browser never gets it |
| Model | One constant, `MODEL`, in `lib/ai.ts` |

## Household

A seed script adds three people and seven rules on the first run. You can change them in the app.

| id | Name | Lunch at home | Dinner at home |
|:-:|:--|:--|:--|
| 1 | Person1 | no | yes |
| 2 | Person2 | yes | yes |
| 3 | Person3 | yes | yes |

| # | Rule |
|:-:|:--|
| 1 | Person2 is celiac. Each meal is gluten-free. A pasta or bread dish has the note "1 portion gluten-free, 2 portions regular" |
| 2 | Each meal has vegetables, protein and a carbohydrate |
| 3 | A lunch is for the people who eat lunch at home. A dinner is for the people who are home that evening |
| 4 | Monday to Friday only |
| 5 | The batch rule: cook one time, eat two times. Monday and Tuesday share a dish. Wednesday and Thursday share a dish. Friday has its own dish |
| 6 | Never use an ingredient or a dish from a dislikes list |
| 7 | Use the household recipes for about two thirds of the meals. The other meals are new ideas in the same style |

## Data

| Table | Content |
|:--|:--|
| `people` | Name, lunch at home, dinner at home |
| `rules` | Text, and on or off |
| `recipes` | Name, notes, tags |
| `dislikes` | Person, item, reason, source |
| `plans` | Week, status, the people at home, the ten meals |
| `feedback_log` | Each feedback message and its interpretation |

A plan always has these ten meals:

```
mon_lunch  mon_dinner
tue_lunch  tue_dinner
wed_lunch  wed_dinner
thu_lunch  thu_dinner
fri_lunch  fri_dinner
```

A dislike with no person applies to all people.

## Screens

| Screen | Content |
|:--|:--|
| Plan (`/`) | Select the week and the people at home. Generate a plan, copy it, send feedback and accept it |
| Household (`/household`) | Change the people, the rules, the recipes and the dislikes |
| History (`/history`) | Read the plans of past weeks |

The plan is shown and copied in this format:

```
*Monday lunch:* xx
*Monday dinner:* xx

*Tuesday lunch:* xx
*Tuesday dinner:* xx
```

One function, `renderPlan()` in `lib/render.ts`, makes this text. Claude never writes it.

## Claude

The code is in `lib/ai.ts`. It builds the system prompt from the database for each call. As a result, a new dislike applies immediately.

The system prompt contains the people, the rules, the recipes, the dislikes and the batch rule. Claude answers with JSON only.

**A new plan**

1. Send the week and the people at home.
2. Check the answer. See [Checks](#checks).
3. If a check fails, send the faults to Claude one time.
4. If a check fails again, show the plan with a warning.
5. Save the plan as a draft.

**Feedback**

1. Step A: Claude reads the message. It gives the meals to change and the new dislikes.
2. Save the new dislikes.
3. Step B: Claude writes the plan again. It changes only the listed meals.
4. Check the answer.
5. Put back each meal that was not in the list.

If the feedback names one meal of a pair, the two meals change. If the feedback states no dislike, the app saves no dislike.

## Checks

The code is in `lib/validate.ts`. It runs after each answer from Claude.

| # | Check |
|:-:|:--|
| 1 | The plan has exactly ten meals, and no meal is empty |
| 2 | The paired meals have the same text |
| 3 | No meal contains a disliked item |
| 4 | A pasta or bread dish has the gluten note |
| 5 | A meal with no vegetables, protein or carbohydrate gets a warning |

## Tests

Do these tests by hand.

| # | Action | Result |
|:-:|:--|:--|
| 1 | Generate a plan | The plan has ten meals. The paired meals are the same |
| 2 | Send "I don't like Tuesday and Wednesday's dinner" | The dinners of Monday to Thursday change. The other meals do not change |
| 3 | Send "Person2 doesn't like aubergine" | The app saves the dislike. Aubergine is not in the next plans |
| 4 | Send "No more mushrooms" | The dislike goes to the user. The Household page shows it |
| 5 | Remove one person from Wednesday dinner | The request to Claude says so. The plan obeys the batch rule |
| 6 | Start the app again | The dislikes, the recipes and the plans are still there |
