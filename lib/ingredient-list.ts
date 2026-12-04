// A general list of cooking ingredients, in British names and the singular, so a
// disliked ingredient can be chosen from a list even when it is in none of the
// household's recipes. Add to it freely: one ingredient between each pair of commas.
export const COMMON_INGREDIENTS: readonly string[] = `
anchovy, apple, apricot, artichoke, asparagus, aubergine, avocado,
bacon, baked beans, bamboo shoots, banana, barley, basil, bay leaf, bean sprouts, beef, beef mince, beetroot, black beans,
black olives, black pepper, black pudding, blackberry, blue cheese, blueberry, borlotti beans, bread, breadcrumbs, brie,
broad beans, broccoli, brown rice, brussels sprouts, buckwheat, bulgur wheat, burrata, butter, butter beans, butternut squash,
cabbage, camembert, cannellini beans, capers, caraway, cardamom, carrot, cashew, cauliflower, cavolo nero, celeriac, celery,
chard, cheddar, cherry, cherry tomato, chestnut, chicken, chicken breast, chicken liver, chicken thigh, chickpeas, chicory,
chilli, chilli flakes, chives, chocolate, chorizo, cinnamon, clam, clove, cockles, coconut, coconut milk, cod, coriander,
corned beef, cottage cheese, courgette, couscous, crab, cranberry, cream, cream cheese, crème fraîche, cucumber, cumin,
curry paste, curry powder, custard,
dates, dill, duck,
edamame, egg, egg noodles, endive,
fennel, feta, fig, fish sauce, flageolet beans, flour,
gammon, garlic, gherkin, ginger, gnocchi, goat's cheese, gochujang, gooseberry, gorgonzola, grapefruit, grapes, green beans,
green olives, green pepper, gruyère,
haddock, halloumi, ham, harissa, hazelnut, herring, honey, horseradish, hummus,
jalapeño, jerusalem artichoke,
kale, ketchup, kidney, kidney beans, kimchi, kiwi, kohlrabi,
lamb, lamb mince, leek, lemon, lemongrass, lentils, lettuce, lime, liver, lobster,
mackerel, mango, mangetout, maple syrup, marmite, mascarpone, mayonnaise, melon, milk, mint, miso, monkfish, mozzarella,
mushroom, mussels, mustard,
nectarine, noodles, nutmeg,
oats, octopus, okra, olive oil, olives, onion, orange, oregano, orzo, oyster, oyster sauce,
pak choi, pancetta, paneer, papaya, paprika, parmesan, parsley, parsnip, passata, pasta, peach, peanut, peanut butter, pear,
pearl barley, peas, pecan, pepperoni, peppers, pesto, pickle, pine nuts, pineapple, pistachio, plaice, plum, polenta,
pomegranate, pork, pork belly, pork mince, potato, prawns, prosciutto, prune, pumpkin, pumpkin seeds,
quinoa, quorn,
rabbit, radicchio, radish, raisins, raspberry, red cabbage, red kidney beans, red onion, red pepper, red wine, rhubarb,
rice, rice noodles, ricotta, rocket, rosemary, runner beans,
saffron, sage, salami, salmon, sardines, sauerkraut, sausage, scallops, sea bass, seaweed, sesame, sesame oil, shallot,
smoked mackerel, smoked salmon, soy sauce, spinach, spring greens, spring onion, squid, steak, stilton, strawberry,
sugar snap peas, sultanas, sun-dried tomato, swede, sweet potato, sweetcorn,
tahini, tarragon, tempeh, thyme, tinned tomatoes, tofu, tomato, tomato purée, tortilla, trout, tuna, turkey, turkey mince,
turmeric, turnip,
vanilla, veal, venison, vinegar,
walnut, wasabi, watercress, watermelon, white beans, white fish, white wine, wild rice,
yam, yellow pepper, yoghurt
`
  .split(",")
  .map((item) => item.replace(/\s+/g, " ").trim())
  .filter(Boolean);
