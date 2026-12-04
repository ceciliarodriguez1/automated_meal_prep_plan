import { describe, expect, it } from "vitest";
import { addShopping, formatAmount, parseAmount, shoppingName, sortShopping, type ShoppingItem } from "../lib/shopping";

describe("shopping list order", () => {
  it("leaves out an amount at the start", () => {
    expect(shoppingName("500g mince")).toBe("mince");
    expect(shoppingName("500 grams of Mince")).toBe("Mince");
    expect(shoppingName("2 kg potatoes")).toBe("potatoes");
    expect(shoppingName("1.5 kilograms carrots")).toBe("carrots");
    expect(shoppingName("250ml cream")).toBe("cream");
    expect(shoppingName("1 L milk")).toBe("milk");
    expect(shoppingName("2l oat milk")).toBe("oat milk");
    expect(shoppingName("2 x Tinned tomatoes")).toBe("Tinned tomatoes");
    expect(shoppingName("6 eggs")).toBe("eggs");
  });

  it("does not take the start of a word for a unit", () => {
    expect(shoppingName("2 lemons")).toBe("lemons");
    expect(shoppingName("3 garlic bulbs")).toBe("garlic bulbs");
    expect(shoppingName("Grapes")).toBe("Grapes");
    expect(shoppingName("500g")).toBe("500g");
  });

  it("sorts by what the item is, whatever the capitals", () => {
    const list = ["Yoghurt", "500g mince", "apples", "2 L milk", "Bananas", "1 kg Carrots"].map((text) => ({ text }));
    expect(sortShopping(list).map((item) => item.text)).toEqual(["apples", "Bananas", "1 kg Carrots", "2 L milk", "500g mince", "Yoghurt"]);
  });
});

describe("shopping list amounts", () => {
  it("reads an amount: a number, then a unit if there is one", () => {
    expect(parseAmount("500g")).toEqual({ qty: 500, unit: "g" });
    expect(parseAmount("500 Grams")).toEqual({ qty: 500, unit: "g" });
    expect(parseAmount("1,5 kg")).toEqual({ qty: 1.5, unit: "kg" });
    expect(parseAmount("2 l")).toEqual({ qty: 2, unit: "L" });
    expect(parseAmount("2 tins")).toEqual({ qty: 2, unit: "tins" });
    expect(parseAmount("3")).toEqual({ qty: 3, unit: "" });
    expect(parseAmount("1/2")).toEqual({ qty: 0.5, unit: "" });
    expect(parseAmount("a bunch")).toEqual({ qty: null, unit: "a bunch" });
    expect(parseAmount("  ")).toEqual({ qty: null, unit: "" });
  });

  it("adds up the same item with the same unit, whatever the capitals", () => {
    let list: ShoppingItem[] = [];
    const add = (name: string, amount = "") => (list = addShopping(list, name, amount, `id${list.length}`));
    add("Mince", "500g");
    add("mince", "250 grams");
    add("MINCE", "1 kg"); // another unit: its own line
    add("Eggs", "6");
    add("eggs", "6");
    add("Tomatoes", "2 tins");
    add("tomatoes", "1 Tin");
    add("Milk");
    add("milk"); // nothing to add up: still one line
    add("Milk", "2 l"); // an amount against none: its own line
    expect(list.map((item) => [item.text, formatAmount(item)])).toEqual([
      ["Mince", "750 g"],
      ["MINCE", "1 kg"],
      ["Eggs", "12"],
      ["Tomatoes", "3 tins"],
      ["Milk", ""],
      ["Milk", "2 L"],
    ]);
  });

  it("does not add to an item that is already ticked", () => {
    const list = addShopping([{ id: "a", text: "Rice", done: true, qty: 500, unit: "g" }], "rice", "250g", "b");
    expect(list.map((item) => [item.done, formatAmount(item)])).toEqual([[true, "500 g"], [false, "250 g"]]);
  });
});
