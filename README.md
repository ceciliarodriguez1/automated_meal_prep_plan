<h1 align="center">Weekly Meal Planner</h1>

<p align="center">
  <b>Plan lunch and dinner for the week with Claude.</b><br>
  It runs on your own computer, for one household.
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-black">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-blue">
  <img alt="243 tests" src="https://img.shields.io/badge/tests-243%20passing-brightgreen">
  <img alt="No API key" src="https://img.shields.io/badge/API%20key-not%20needed-brightgreen">
  <img alt="Runs on your computer" src="https://img.shields.io/badge/hosting-none-informational">
</p>

<p align="center">
  <a href="#what-it-does">What it does</a> &nbsp;|&nbsp;
  <a href="#quick-start">Quick start</a> &nbsp;|&nbsp;
  <a href="#the-pages">The pages</a> &nbsp;|&nbsp;
  <a href="#how-it-is-built">How it is built</a> &nbsp;|&nbsp;
  <a href="#how-a-plan-is-made">How a plan is made</a> &nbsp;|&nbsp;
  <a href="#the-solver">The solver</a> &nbsp;|&nbsp;
  <a href="#recipes">Recipes</a> &nbsp;|&nbsp;
  <a href="#security">Security</a>
</p>

---

## What it does

```
who is home  +  your recipes  +  your rules  -->  Claude  -->  10 meals for the week
```

Each dish is cooked one time and eaten two times. The app also gives one shopping list.

## Quick start

You need [Node.js 20+](https://nodejs.org/) and [Claude Code](https://claude.com/claude-code).

```sh
npm install
claude          # one time only: log in, then exit
npm run dev
```

Open <http://localhost:3000>.

The app uses your Claude Code login. You do not need an API key.

## The pages

<p align="center">
  <img src="docs/pages.svg?v=4" alt="The pages of the app. Household and Rules give data to the Plan page. Recipes and Other recipes give meals and sides. Accepted plans go to History, and the stars come back." width="720">
</p>

## How it is built

<p align="center">
  <img src="docs/built.svg?v=4" alt="The parts of the app. Pages call routes. Routes call the service. The service keeps data in a database and in recipe files, and makes the plan with Claude, the checks and the solver." width="720">
</p>

Only two things leave your computer: the request to Claude, and a link or a PDF that a parser tool reads.

## How a plan is made

<p align="center">
  <img src="docs/plan.svg?v=4" alt="Memory goes to Claude. Claude writes ten meals. The code checks them. The solver sets the grams. You read the draft, give feedback and accept." width="720">
</p>

There are three loops:

- **Top loop:** the code finds a fault and sends it to Claude. This happens one time only. A fault that stays becomes a warning on the plan.
- **Middle loop:** you tick meals and write feedback. Claude changes only those meals.
- **Bottom loop:** an accepted plan goes to the history. The next plan learns from it.

### The checks

<p align="center">
  <img src="docs/plan-checks.svg?v=5" alt="The code tests each dish, one at a time. A meal that uses your recipes must have protein, vegetables and starch. Then it compares each dish with each other dish. Two dishes that share three ingredients are too similar." width="720">
</p>

The first check includes the plate. A meal that uses your recipes must have protein, vegetables and starch. If a recipe does not have all three, Claude adds a second recipe or plain sides.

The second check keeps the week varied. It reads the ingredient words of two dishes and counts the words that are in both.

## The solver

The solver sets the **grams** of each ingredient. Its aim is that one portion is near the energy target and below the fat limit. It never adds or removes an ingredient.

<p align="center">
  <img src="docs/solver.svg?v=4" alt="The exercise and the goal of the week give the energy for one day. 35% of it is the target for one meal. The solver finds the best grams. If a dish is not near the target, Claude writes a better dish, two times at most." width="720">
</p>

### Example

Chicken, broccoli, rice and olive oil. The dish starts at 897 kcal. The target is 790 kcal.

<p align="center">
  <img src="docs/solver-example.svg?v=4" alt="A graph of rice against olive oil. The solver moves from 90 g of rice and 30 g of oil to 90 g of rice and 18 g of oil." width="640">
</p>

A decrease of fat costs less than a decrease of starch. So the solver changes the oil from 30 g to **18 g** and keeps the rice. The result is **792 kcal**.

## Recipes

<p align="center">
  <img src="docs/recipes.svg?v=4" alt="You type a recipe, paste a link or drop a PDF. A parser tool reads a video, a web page or a PDF and fills in the form. You press Add recipe. The app saves one JSON file in one of two folders." width="720">
</p>

The three parser tools are separate projects on the same computer. The app saves nothing until you press **Add recipe**.

## Security

The app has no login, because it is for one computer. Six protections keep other people and other websites out.

<p align="center">
  <img src="docs/security.svg?v=4" alt="A request passes four checks before it reaches the app: the address, the host name, the origin and the size. A device on the same Wi-Fi, a site with a false name, another website and a very large request are stopped. The recipe import reads only public addresses. Each answer has safety headers." width="720">
</p>

For more safety on a public Wi-Fi:

- Set the firewall of your computer to on.
- Stop the app with `Ctrl+C` when you do not use it.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE). You can use and change the app for purposes that are not commercial. You cannot sell it or use it in a business.

## More information

| File | Content |
|:--|:--|
| [docs/REFERENCE.md](docs/REFERENCE.md) | Each page and its controls, as pictures |
| [MEAL_PLANNER_SPEC.md](MEAL_PLANNER_SPEC.md) | The full specification |
| [STYLE_GUIDE.md](STYLE_GUIDE.md) | The colours, the text styles and each part of the pages, as pictures |
| [NUTRITION_EVIDENCE.md](NUTRITION_EVIDENCE.md) | The sources for the nutrition figures |
