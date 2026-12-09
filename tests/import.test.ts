import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { cleanUrl, importPdfFile, importRecipe, needsLogin, problemText, toImported, toImportedFile, type CommandResult } from "@/lib/import-recipe";
import { linkKind } from "@/lib/link-kind";

const answer = {
  source_url: "https://www.youtube.com/watch?v=abc",
  text_sources: ["caption", "speech"],
  recipe: {
    name: "  One-Pan Creamy  Chicken Orzo ",
    ingredients: ["600 g chicken thighs", " salt ", ""],
    recipe: ["Brown the chicken.", "2. Add the orzo and the stock."],
    tags: ["chicken", "one-pan"],
    prep_minutes: 10,
    cook_minutes: null,
    serves: 4,
    nutrition: { calories_kcal: 512.34, protein_g: 38, carbohydrates_g: 44, fat_g: null },
  },
};
const ok = (json: unknown): CommandResult => ({ code: 0, stdout: JSON.stringify(json), stderr: "" });
const failed = (stderr: string): CommandResult => ({ code: 1, stdout: "", stderr });

describe("importing a recipe from a video link", () => {
  it("turns the importer's answer into the boxes of the form, and leaves empty what the video does not say", () => {
    expect(toImported(answer)).toEqual({
      name: "One-Pan Creamy Chicken Orzo",
      tags: "chicken, one-pan",
      serves: 4,
      prep_minutes: 10,
      cook_minutes: null,
      ingredients: "600 g chicken thighs\nsalt",
      recipe: "1. Brown the chicken.\n2. Add the orzo and the stock.",
      nutrition: { kcal: 512.3, fat_g: null, carbs_g: 44, protein_g: 38 },
    });
    const bare = toImported({ recipe: { name: "Soup", ingredients: ["leeks"], recipe: ["Boil."], tags: null, prep_minutes: null, cook_minutes: null, serves: null, nutrition: null } });
    expect(bare).toMatchObject({ tags: "", serves: null, prep_minutes: null, cook_minutes: null, nutrition: { kcal: null, fat_g: null, carbs_g: null, protein_g: null } });
    expect(toImported({ recipe: null })).toBeNull();
    expect(toImported("nonsense")).toBeNull();
  });

  it("takes only a web link", () => {
    expect(cleanUrl(" https://youtu.be/abc ")).toBe("https://youtu.be/abc");
    for (const bad of ["", "chicken soup", "--out=/tmp", "file:///etc/passwd", "javascript:alert(1)", 42]) expect(() => cleanUrl(bad)).toThrow("Paste the full link");
  });

  it("runs the command once for the link, without a browser login unless asked", async () => {
    const calls: Array<[string, string | null]> = [];
    const result = await importRecipe("https://www.youtube.com/watch?v=abc", false, async (url, browser) => {
      calls.push([url, browser]);
      return ok(answer);
    });
    expect(calls).toEqual([["https://www.youtube.com/watch?v=abc", null]]);
    expect(result).toMatchObject({ recipe: { name: "One-Pan Creamy Chicken Orzo" }, source_url: answer.source_url, text_sources: ["caption", "speech"] });
    expect(await importRecipe("https://x.example/v", false, async () => ok({ nothing: true }))).toEqual({
      recipe: null, kind: "website", needs_login: false, problem: "The importer did not return a recipe that can be read.",
    });
  });

  it("says so when the site asks for a login, and uses the browser login only on the second try", async () => {
    const wall = failed(
      "Error: Could not read the video. ERROR: [Instagram] DAbc: Requested content is not available, rate-limit reached or login required. Use --cookies-from-browser or --cookies for the authentication. If the video needs a login, try --cookies-from-browser chrome.\n",
    );
    expect(problemText(wall)).not.toContain("try --cookies-from-browser chrome");
    expect(needsLogin(problemText(wall))).toBe(true);
    const first = await importRecipe("https://www.instagram.com/reel/DAbc/", false, async () => wall);
    expect(first).toEqual({
      recipe: null, kind: "video", needs_login: true,
      problem: 'Instagram asks for a login before it shows this video. Log in to Instagram in your browser, then press "Try again with my browser login".',
    });
    const browsers: Array<string | null> = [];
    const second = await importRecipe("https://www.instagram.com/reel/DAbc/", true, async (_url, browser) => {
      browsers.push(browser);
      return ok(answer);
    });
    expect(browsers).toEqual(["chrome"]);
    expect(second.recipe?.name).toBe("One-Pan Creamy Chicken Orzo");
    const still = await importRecipe("https://www.instagram.com/reel/DAbc/", true, async () => wall);
    expect(still).toMatchObject({ recipe: null, needs_login: true });
    expect((still as { problem: string }).problem).toContain("Instagram still asks for a login. Open Instagram in Chrome");
  });

  it("passes on any other problem in the importer's own words", async () => {
    const result = await importRecipe("https://www.tiktok.com/@a/video/1", false, async () => failed("warning: something\nError: The video does not contain a full recipe.\n"));
    expect(result).toEqual({ recipe: null, kind: "video", needs_login: false, problem: "The video does not contain a full recipe." });
    expect(needsLogin("The video has no caption, no subtitles and no speech that we can read.")).toBe(false);
  });

  const file = {
    source: "https://food.example/orzo", id: 1, name: " Creamy  Orzo ", tags: ["quick", " chicken "], category: null,
    serves: 4, prep_minutes: 10, cook_minutes: 20, total_minutes: 30,
    ingredients: "1.5 lb chicken breasts\n\n 1 tsp  smoked paprika ", recipe: "1. Sear chicken\n2. Slice it.",
    nutrition: { kcal: 659, fat_g: null, saturated_fat_g: 3.21, carbs_g: null, sugar_g: null, fibre_g: 4, protein_g: null, salt_g: -1 },
    active: true,
  };

  it("tells a video, a web page and a PDF apart from the link alone", () => {
    for (const video of ["https://www.youtube.com/watch?v=abc", "https://youtu.be/abc", "https://m.youtube.com/shorts/x", "https://www.instagram.com/reel/DAbc/", "https://vm.tiktok.com/Z/"]) expect(linkKind(video)).toBe("video");
    for (const pdf of ["https://food.example/cards/soup.pdf", "https://food.example/a/Soup%20card.PDF?download=1#page=2"]) expect(linkKind(pdf)).toBe("pdf");
    for (const page of ["https://food.example/recipes/soup", "https://notyoutube.com.example/watch", "https://food.example/pdf-guide", "not a link"]) expect(linkKind(page)).toBe("website");
  });

  it("reads the answer of the web page and PDF tools, which is in the format of a recipe file", () => {
    expect(toImportedFile(file)).toEqual({
      name: "Creamy Orzo", tags: "quick, chicken", serves: 4, prep_minutes: 10, cook_minutes: 20, total_minutes: 30,
      ingredients: "1.5 lb chicken breasts\n1 tsp smoked paprika", recipe: "1. Sear chicken\n2. Slice it.",
      nutrition: { kcal: 659, fat_g: null, carbs_g: null, protein_g: null, saturated_fat_g: 3.2, sugar_g: null, fibre_g: 4, salt_g: null },
    });
    expect(toImportedFile({ ...file, name: "" })).toBeNull();
    expect(toImportedFile(null)).toBeNull();
  });

  it("uses the web page tool for a page and the PDF tool for a PDF, and never a browser login", async () => {
    const calls: Array<[string, string | null, string]> = [];
    const run = async (url: string, browser: string | null, kind: string) => {
      calls.push([url, browser, kind]);
      return { code: 0, stdout: JSON.stringify(file), stderr: "WARNING: The page text was cut.\nSaved nothing\n" };
    };
    const page = await importRecipe("https://food.example/orzo", true, run);
    expect(page).toMatchObject({ kind: "website", recipe: { name: "Creamy Orzo" }, source_url: "https://food.example/orzo", warnings: ["The page text was cut."] });
    expect(await importRecipe("https://food.example/orzo.pdf", false, run)).toMatchObject({ kind: "pdf", recipe: { name: "Creamy Orzo" } });
    expect(calls).toEqual([["https://food.example/orzo", null, "website"], ["https://food.example/orzo.pdf", null, "pdf"]]);
    const none = await importRecipe("https://food.example/blog", false, async () => failed("Error: The program found no recipe on the page.\n"));
    expect(none).toEqual({ recipe: null, kind: "website", needs_login: false, problem: "The program found no recipe on the page." });
  });

  it("gives a PDF behind a link with no .pdf in it to the PDF tool", async () => {
    const kinds: string[] = [];
    const result = await importRecipe("https://food.example/download?id=7", false, async (_url, _browser, kind) => {
      kinds.push(kind);
      return kind === "website" ? failed("Error: The content is application/pdf, not a web page. For a PDF, use pdf-parser.\n") : ok(file);
    });
    expect(kinds).toEqual(["website", "pdf"]);
    expect(result).toMatchObject({ kind: "pdf", recipe: { name: "Creamy Orzo" } });
  });

  it("reads a dropped PDF from a file of its own making, and removes that file afterwards", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\nnot really a pdf");
    let seen = "";
    const result = await importPdfFile(pdf, async (path, browser, kind) => {
      seen = path;
      // The tool is given a file that holds what was dropped, under a name made here.
      expect(path.endsWith("/recipe.pdf")).toBe(true);
      expect(readFileSync(path, "utf8")).toContain("%PDF-1.7");
      expect([browser, kind]).toEqual([null, "pdf"]);
      return ok(file);
    });
    expect(result).toMatchObject({ kind: "pdf", recipe: { name: "Creamy Orzo" }, source_url: "" });
    expect(existsSync(seen)).toBe(false);

    const refused = await importPdfFile(pdf, async (path) => {
      seen = path;
      return failed("Error: Refused: the PDF contains scripts.\n");
    });
    expect(refused).toEqual({ recipe: null, kind: "pdf", needs_login: false, problem: "Refused: the PDF contains scripts." });
    expect(existsSync(seen)).toBe(false);
  });

  it("gives each recipe of a PDF that has more than one", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\nnot really a pdf");
    const second = { ...file, name: "Lemon Chicken" };
    const list = [file, second, { name: "" }];
    const many = await importPdfFile(pdf, async () => ok(list));
    expect(many.recipe?.name).toBe("Creamy Orzo");
    expect(many).toMatchObject({ recipes: [{ name: "Creamy Orzo" }, { name: "Lemon Chicken" }] });
    expect((many as { recipes: unknown[] }).recipes).toHaveLength(2);
    // A list with one recipe fills the boxes as before.
    const one = await importPdfFile(pdf, async () => ok([file]));
    expect(one).toMatchObject({ recipe: { name: "Creamy Orzo" } });
    expect(one).not.toHaveProperty("recipes");
    const linked = await importRecipe("https://food.example/book.pdf", false, async () => ok(list));
    expect(linked).toMatchObject({ kind: "pdf", recipes: [{ name: "Creamy Orzo" }, { name: "Lemon Chicken" }] });
    expect(await importPdfFile(pdf, async () => ok([]))).toMatchObject({ recipe: null });
  });

  it("refuses a dropped file that is empty or not a PDF before any tool runs", async () => {
    const never = async () => {
      throw new Error("the tool must not run");
    };
    await expect(importPdfFile(new Uint8Array(), never)).rejects.toThrow("The file is empty.");
    await expect(importPdfFile(new TextEncoder().encode("<html>hello</html>"), never)).rejects.toThrow("This file is not a PDF.");
  });
});
