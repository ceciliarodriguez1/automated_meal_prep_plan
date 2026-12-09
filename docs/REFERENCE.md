<h1 align="center">Weekly Meal Planner: reference</h1>

<p align="center">
  <b>Each page and its controls.</b><br>
  For an introduction, read the <a href="../README.md">README</a>.
</p>

<p align="center">
  <a href="#plan">Plan</a> &nbsp;|&nbsp;
  <a href="#household">Household</a> &nbsp;|&nbsp;
  <a href="#rules">Rules</a> &nbsp;|&nbsp;
  <a href="#recipes">Recipes</a> &nbsp;|&nbsp;
  <a href="#other-recipes">Other recipes</a> &nbsp;|&nbsp;
  <a href="#find-a-recipe">Find a recipe</a> &nbsp;|&nbsp;
  <a href="#history">History</a> &nbsp;|&nbsp;
  <a href="#guidance">Guidance</a>
</p>

---

A number in a circle refers to the table below the picture. The people and the dishes are examples.

<p align="center">
  <img src="ref-nav.svg" alt="The header has the name of the app and four entries: Plan, Household, Recipes and Find a recipe. The entry Recipes is open and shows a menu with two rows: Lunch and dinner, and Other recipes." width="720">
</p>

## Plan

`/` · `app/page.tsx`

### The choices of the week

<p align="center">
  <img src="ref-plan.svg" alt="The Plan page. Below the title are the buttons to change the week. The card Who is home has a table with one box for each person and day, a slider for previous and new meals, the Solver switch, the goal, the exercise, a box for food to use up and the button Generate plan." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | Week buttons | Change the week |
| 2 | Person and day box | Not home, Lunch, Dinner or Both |
| 3 | **Reset** | Gives the usual answers again |
| 4 | **Solver** | Also sets the grams of each ingredient |
| 5 | Slider | Share of previous meals and new meals |
| 6 | Goal and exercise | Change the type of dishes |
| 7 | Use-up box | Food that you have |
| 8 | **Generate plan** | Makes a draft plan |

### The plan

<p align="center">
  <img src="ref-plan-meals.svg" alt="The card This week's plan has a status label and the buttons Copy as text, Reject plan and Accept plan. Each day has a lunch box and a dinner box with the dish, its stars and the buttons Edit and Move. Below are the feedback boxes This week only and Always avoid, the Ingredients card and the Shopping list card." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | Status label | Draft, Accepted or Rejected |
| 2 | Line round a meal | Navy: previous meal. Light blue: new dish. Sand: written by hand |
| 3 | Press on a meal | Selects it. Two quick presses copy the dish |
| 4 | **Edit** | Type the dish. Enter saves, Escape cancels |
| 5 | **Move** | Then **Swap here** on a different meal. You can also drag |
| 6 | Stars | A rating from 1 to 5 |
| 7 | Feedback boxes | **This week only** saves nothing. **Always avoid** saves a dislike |
| 8 | **Change meals** | Changes only the selected meals |
| 9 | Ingredients | Each recipe of yours that a meal uses |
| 10 | Shopping list | One list for each week, in this browser |

### The dish picker

The third change of a meal opens this card.

<p align="center">
  <img src="ref-picker.svg" alt="A card on the dimmed page shows one dish. A red button at the left asks for another dish. A green button at the right chooses the dish. The other side of the card has a list of main proteins with tick boxes and the button Show dishes." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | **Another** | A different dish. Also swipe left or ← |
| 2 | **Choose** | Puts the dish in the meal. Also swipe right or → |
| 3 | × | Closes the card and keeps the meal |
| 4 | **Show dishes** | Ten dishes at most with the ticked proteins |

## Household

`/household` · `app/household/page.tsx`

<p align="center">
  <img src="ref-household.svg" alt="The Household page. One card for each person has the picture, the name, the pills Lunch and Dinner, and three groups: Favourite meals, Disliked ingredients and Disliked recipes. One more card is for everyone. A dashed box adds a person." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | Picture | Press to see it large or to edit it |
| 2 | Name | Type over it. Enter saves |
| 3 | **Lunch**, **Dinner** | The usual answers for "Who is home?" |
| 4 | **+ Add** | Opens a box with a list |
| 5 | **Remove** | Removes the person, after a question |
| 6 | List | Tick rows, then press **Add** |
| 7 | Everyone | Dislikes for all meals |
| 8 | **Add a person** | Type a name and press **Add** |

## Rules

`/rules` · `app/rules/page.tsx`

<p align="center">
  <img src="ref-rules.svg" alt="The Rules page. The rules are in cards, one card for each category, in two columns. Each rule has a number, its text, the word Move, a pill that shows On or Off, and a cross. A card at the bottom has a box for a new rule and the button Add rule." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | Category name | Type over it |
| 2 | × of a category | Its rules go to **Other** |
| 3 | Rule | Press the text and type |
| 4 | **Move** | Puts the rule in a different category |
| 5 | **On** / **Off** | The planner uses only the rules that are on |
| 6 | × of a rule | Deletes the rule, after a question |
| 7 | **Add rule** | Adds a rule to **Other** |

## Recipes

`/recipes` · `components/recipes-view.tsx`

<p align="center">
  <img src="ref-recipes.svg" alt="The Recipes page. Below the title is the number of recipes and the button New recipe. A glass bar has the search box, the button Select, three buttons for the size of the cards and one pill for each tag. Each recipe is a card with its name, stars, facts, ingredients and tags." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | **New recipe** | Opens the form |
| 2 | **Select** | Selects two or more recipes |
| 3 | Card size | One, three or five in a row |
| 4 | Tag pills | Recipes with each chosen tag. Also **No tag** and **Not active** |
| 5 | Card | Press to open the recipe |
| 6 | Stars | A rating from 1 to 5 |
| 7 | Glass bar | Search, **Select**, card size and pills |

### New recipe

<p align="center">
  <img src="ref-new-recipe.svg" alt="The New recipe sheet on the dimmed page. It starts with a box for a link, the button Import and a dashed box for a PDF. Then come the groups About, Ingredients, Recipe, Nutrition and Rating. The buttons Close and Add recipe are at the bottom right." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | Top line | The page of the new recipe |
| 2 | Link and **Import** | Reads a video, a web page or a PDF |
| 3 | PDF box | A PDF of 50 MB at most. A PDF with two or more recipes opens one card for each recipe. **‹** and **›** change the recipe. **All** shows all recipes as small cards |
| 4 | **Add recipe** | Saves the recipe. Only the name is necessary |

### An opened recipe

<p align="center">
  <img src="ref-recipe-actions.svg" alt="An opened recipe is a sheet on the dimmed page with the name, the stars and the same groups as the New recipe sheet. The group About also has the label Plate and three tick boxes: Protein, Vegetables and Starch. The row at the bottom has the tick Active, two arrows and the buttons Close, Move to, Delete and Save. A bar for selected recipes has Select all, Move to, Delete and Done. A right click on a card opens a menu." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | Position | The place of the recipe in the list |
| 2 | **Plate** | The parts that the recipe has. The planner adds a part that is missing. Lunch and dinner recipes only |
| 3 | **Active** | With no tick, the planner does not use the recipe |
| 4 | ‹ › | The previous or the next recipe |
| 5 | **Move to** | A category of Other recipes |
| 6 | **Delete** | Deletes the recipe and its file |
| 7 | **Save** | Saves and closes |
| 8 | Selection bar | **Move to**, **Delete**, **Done** |
| 9 | Message | Shows for 5 seconds, with **Undo** after a move |
| 10 | Menu | A right click on a card |

## Other recipes

`/other-recipes` · `components/recipes-view.tsx`

<p align="center">
  <img src="ref-other-recipes.svg" alt="The Other recipes page has the same glass bar as the Recipes page, with one pill for each category. The categories are in two columns. Each has a name and a number of recipes. An open category shows its recipe cards, with no tags." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | Category pills | Show only one category |
| 2 | **Open all categories** | Opens or closes all categories |
| 3 | Category name | Opens or closes the category |
| 4 | Number | The recipes in the category |

The planner never plans these recipes as a meal. It can add a side, a dip, a sauce or a dressing to a meal.

## Find a recipe

`/find-recipe` · `app/find-recipe/page.tsx`

<p align="center">
  <img src="ref-find-recipe.svg" alt="The Find a recipe page. A card has a box for what you feel like, the choice Old recipes or New recipes and the button to find recipes. Each recipe found is a card with its name, stars, tags, the buttons Copy as text and Save, a cross, the ingredients with a Serves control and the numbered steps." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | **Old recipes** / **New recipes** | Dishes that you had, or dishes that you did not make before |
| 2 | **Find recipes** | Gives three recipes |
| 3 | Line round a card | Navy: old. Light blue: new |
| 4 | **Copy as text**, **Save** | Save adds the recipe to the Recipes page |
| 5 | × | Removes the card from the page |
| 6 | **Serves** | From 1 to 12. The amounts change |

## History

`/history` · `app/history/page.tsx`

<p align="center">
  <img src="ref-history.svg" alt="The History page. A control at the top right changes between Weeks and All dishes. A row has the choices Accepted, Drafts and Rejected, and the dates From and To. Each week is a card with its status, the button Copy as text, a cross and the ten meals with their stars." width="720">
</p>

| # | Control | Function |
|:-:|:--|:--|
| 1 | **Weeks** / **All dishes** | Plans by week, or each dish from A to Z |
| 2 | Status choices | Accepted, Drafts, Rejected |
| 3 | **From**, **To** | The weeks between two dates |
| 4 | Month | Opens or closes its weeks |
| 5 | × | Deletes the plan, after a question. The stars stay |
| 6 | Meals | You cannot change them here |

## Guidance

`/guidance` · `app/guidance/page.tsx`

<p align="center">
  <img src="ref-guidance.svg" alt="The Guidance page. A table of nine plates. The columns are the exercise levels Little, Moderate and A lot. The rows are the goals Maintain, Lose gently and Lose steadily. Each plate shows the share of vegetables or salad, protein and starchy carbohydrate." width="720">
</p>

Callout 1: with a lot of exercise, **Lose steadily** is planned as **Lose gently**.
