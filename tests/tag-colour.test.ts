import { describe, expect, it } from "vitest";
import { TAG_PLACES, colourOf, placeColour, tagColours, tagOutline, tagPlace } from "@/lib/tag-colour";

const IN_USE = ["fish", "chicken", "beef", "soup", "lamb", "pork", "pud", "pasta", "salad", "cake", "cocktail", "veg", "mexican", "starter/snack", "curry", "flatbread/roll", "bread", "rice"];
const hueOf = (colour: string) => Number(colour.match(/ ([\d.]+)\)$/)![1]);
const toneOf = (colour: string) => (colour.includes("--tag-l-2") ? 2 : 1);

describe("the colour of a tag", () => {
  it("has a place that is the same for the same name, whatever its capitals and spaces", () => {
    expect(tagPlace("Fish")).toBe(tagPlace(" fish "));
    for (const tag of [...IN_USE, "a", "zzz", "crème"]) {
      expect(tagPlace(tag)).toBeGreaterThanOrEqual(0);
      expect(tagPlace(tag)).toBeLessThan(TAG_PLACES);
    }
  });

  it("is never a red, and two hues that are neighbours have different tones", () => {
    for (let place = 0; place < TAG_PLACES; place += 1) {
      expect(hueOf(placeColour(place))).toBeGreaterThanOrEqual(40);
      expect(hueOf(placeColour(place))).toBeLessThanOrEqual(345);
    }
    for (let hue = 0; hue < 11; hue += 1) expect(toneOf(placeColour(hue))).not.toBe(toneOf(placeColour(hue + 1)));
    expect(new Set(Array.from({ length: TAG_PLACES }, (_, place) => placeColour(place))).size).toBe(TAG_PLACES);
  });

  it("gives every tag in use a colour of its own: another tone, or a hue at least 27.5 degrees away", () => {
    const colours = tagColours(IN_USE);
    const list = [...colours.values()];
    expect(new Set(list).size).toBe(IN_USE.length);
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        if (toneOf(list[i]) === toneOf(list[j])) expect(Math.abs(hueOf(list[i]) - hueOf(list[j]))).toBeGreaterThanOrEqual(27.5);
      }
    }
  });

  it("keeps the colour of a tag when its capitals change, and shares colours only above 24 tags", () => {
    const colours = tagColours(["Fish", "soup", " FISH "]);
    expect(colours.size).toBe(2);
    expect(colourOf(colours, "FISH")).toBe(colours.get("fish"));
    expect(colourOf(colours, "not there")).toBe(placeColour(tagPlace("not there")));
    const many = tagColours(Array.from({ length: 30 }, (_, i) => `tag ${i}`));
    expect(many.size).toBe(30);
    expect(new Set(many.values()).size).toBe(TAG_PLACES);
  });

  it("draws one colour all round for one tag, and equal parts for two or three", () => {
    const colours = tagColours(["fish", "soup", "a", "b", "c", "d", "e"]);
    expect(tagOutline([], colours)).toBeNull();
    expect(tagOutline(["", "  "], colours)).toBeNull();
    expect(tagOutline(["fish"], colours)).toContain(`${colours.get("fish")} 0% 100%`);
    const two = tagOutline(["fish", "Soup", "FISH"], colours)!;
    expect(two).toContain(`${colours.get("fish")} 0% 50%, ${colours.get("soup")} 50% 100%`);
    const many = tagOutline(["a", "b", "c", "d", "e"], colours)!;
    expect(many).toContain(`${colours.get("c")} 67% 100%`);
    expect(many).not.toContain(colours.get("d")!);
  });
});
