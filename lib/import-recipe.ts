// "Import from a link" on the Recipes page. The work is done by three other projects on this
// computer, one for each kind of link:
//   url-link-parser   a YouTube, Instagram or TikTok video (caption, subtitles or speech)
//   website-parser    a recipe web page
//   pdf-parser        a PDF
// The kind is read from the link (lib/link-kind.ts). Here the command of that project is run
// once for the link, and its answer is put into the boxes of the "New recipe" form.
//
// Nothing is saved here: the household looks at the boxes and presses "Add recipe" as usual.
// A value the source does not give stays empty (null); nothing is guessed.
import { spawn } from "node:child_process";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KIND_WORDS, linkKind, type LinkKind } from "./link-kind";

export class ImportError extends Error {}

/** A recipe as it goes into the boxes of the form. null means the video does not say. */
export interface ImportedRecipe {
  name: string;
  tags: string;
  serves: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  /** Only a web page or a PDF gives it; a video does not. */
  total_minutes?: number | null;
  /** One ingredient per line. */
  ingredients: string;
  /** One numbered step per line. */
  recipe: string;
  /** A video gives the first four values at most; a web page or a PDF can give all eight. */
  nutrition: {
    kcal: number | null; fat_g: number | null; carbs_g: number | null; protein_g: number | null;
    saturated_fat_g?: number | null; sugar_g?: number | null; fibre_g?: number | null; salt_g?: number | null;
  };
}

/** What the page gets: a recipe, or why there is none. */
export type ImportResult =
  | {
      recipe: ImportedRecipe;
      /** Only for a PDF with more than one recipe: each recipe, in the order of the PDF. `recipe` is the first. */
      recipes?: ImportedRecipe[];
      source_url: string; text_sources: string[]; kind?: LinkKind; warnings?: string[];
    }
  | { recipe: null; problem: string; needs_login: boolean; kind?: LinkKind };

/** What the command gave back. */
export interface CommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
}
export type RunCommand = (url: string, browser: string | null, kind: LinkKind) => Promise<CommandResult>;

/** The project that reads each kind of link: its setting in .env.local and its command. */
const TOOLS: Record<LinkKind, { project: string; setting: string; command: string }> = {
  video: { project: "url-link-parser", setting: "RECIPE_IMPORTER_DIR", command: "recipe-import" },
  website: { project: "website-parser", setting: "WEBSITE_PARSER_DIR", command: "website-parser" },
  pdf: { project: "pdf-parser", setting: "PDF_PARSER_DIR", command: "pdf-parser" },
};

/** The command may download the sound of the video and turn the speech into text, which is slow. */
const TIMEOUT_MS = 10 * 60 * 1000;

/** Where the project for this kind of link is on this computer. Set in .env.local, which is never committed. */
function toolDir(kind: LinkKind): string {
  const tool = TOOLS[kind];
  const dir = (process.env[tool.setting] ?? "").trim();
  if (!dir) throw new ImportError(`The tool that reads ${KIND_WORDS[kind]} is not set up. Put the folder of ${tool.project} in .env.local as ${tool.setting}, and restart.`);
  return dir;
}

/** The browser whose login is used when a site asks for one. */
export function loginBrowser(): string {
  return (process.env.RECIPE_IMPORTER_BROWSER ?? "").trim().toLowerCase() || "chrome";
}

/**
 * The addresses that are not on the public internet: this computer, the network it is on,
 * and the ranges kept for special use. A link to one of them is never read, so a link cannot
 * make a tool fetch something from this computer or from a device next to it.
 */
const PRIVATE = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as Array<[string, number]>) PRIVATE.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 127], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001:db8::", 32], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as Array<[string, number]>) PRIVATE.addSubnet(net, bits, "ipv6");

/** True for an address of this computer or of a private network. An IPv4 address inside an IPv6 one is read as IPv4. */
export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  const plain = mapped ? mapped[1] : address;
  const family = isIP(plain);
  if (family === 0) return true; // not an address at all
  if (family === 6 && /^::ffff:/i.test(plain)) return true; // an IPv4 address written in another form
  return PRIVATE.check(plain, family === 4 ? "ipv4" : "ipv6");
}

/** Names that never lead to the public internet. */
const LOCAL_NAME = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|home\.arpa|corp)$/i;

const NOT_PUBLIC = "This link does not lead to the public internet. Paste a link to a public web page.";

/**
 * Before a tool reads a link: find the addresses behind its name, and refuse the link if one
 * of them is private. A name can be made to point at this computer, so the name alone says nothing.
 */
export async function assertPublicLink(link: string, resolve: (host: string) => Promise<string[]> = async (host) => (await lookup(host, { all: true })).map((found) => found.address)): Promise<void> {
  const host = new URL(link).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new ImportError(NOT_PUBLIC);
    return;
  }
  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    throw new ImportError("The site of this link was not found. Check the link.");
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new ImportError(NOT_PUBLIC);
}

/** Run `uv run <command> <url>` in the folder of the tool. No shell: the link is one argument. */
const runImporter: RunCommand = async (url, browser, kind) => {
  const dir = toolDir(kind);
  // A dropped PDF comes as a file made by this app. All else is a link, and must be public.
  if (/^https?:/i.test(url)) await assertPublicLink(url);
  // Only the video tool can use the login of a browser. The PDF tool reads each recipe of a PDF.
  const options = kind === "video" && browser ? ["--cookies-from-browser", browser] : kind === "pdf" ? ["--all"] : [];
  const args = ["run", "--project", dir, TOOLS[kind].command, ...options, "--", url];
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.UV_BIN || "uv", args, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new ImportError(kind === "video" ? "The video took longer than 10 minutes to read. Try again, or try a shorter video." : `Reading ${KIND_WORDS[kind]} took longer than 10 minutes. Try again.`));
    }, TIMEOUT_MS);
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        new ImportError(
          error.code === "ENOENT"
            ? `Could not start the importer: "uv" or the folder in ${TOOLS[kind].setting} was not found. Check .env.local, or set UV_BIN to the full path of uv.`
            : `Could not start the importer: ${error.message}`,
        ),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
};

/** A link to a web page, and nothing that could be read as an option of the command. */
export function cleanUrl(input: unknown): string {
  const text = typeof input === "string" ? input.trim() : "";
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new ImportError("Paste the full link, starting with https://.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ImportError("Paste the full link, starting with https://.");
  // A name and password in a link are not for a recipe page.
  if (url.username || url.password) throw new ImportError("Paste the link without a user name or a password in it.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // The name must have a dot ("food.example"), and must not be this computer or a private network.
  if (isIP(host) ? isPrivateAddress(host) : !host.includes(".") || LOCAL_NAME.test(host.replace(/\.$/, ""))) throw new ImportError(NOT_PUBLIC);
  return url.toString();
}

const HINT = /\s*If the video needs a login, try --cookies-from-browser \w+\.?/i;

/** The importer's own words for a failure, without its command-line hint and yt-dlp's prefix. */
export function problemText(result: CommandResult): string {
  const lines = result.stderr.split("\n").map((line) => line.trim()).filter(Boolean);
  const said = [...lines].reverse().find((line) => line.startsWith("Error:")) ?? lines[lines.length - 1] ?? "";
  return said.replace(/^Error:\s*/, "").replace(HINT, "").replace(/ERROR:\s*/g, "").replace(/\s+/g, " ").trim().slice(0, 400);
}

/** True when the site would not show the video to someone who is not logged in. */
export function needsLogin(problem: string): boolean {
  return /log ?in|logged in|sign in|cookies|authenticat|rate-limit|private|empty media response|not available|restricted|confirm your age|you'?re not a bot/i.test(problem);
}

const siteOf = (url: string): string => {
  const host = new URL(url).hostname.replace(/^www\./, "");
  if (/instagram\./.test(host)) return "Instagram";
  if (/tiktok\./.test(host)) return "TikTok";
  if (/youtube\.|youtu\.be/.test(host)) return "YouTube";
  return host;
};

const whole = (value: unknown, max: number): number | null => {
  const n = typeof value === "number" ? Math.round(value) : Number.NaN;
  return Number.isFinite(n) && n > 0 && n <= max ? n : null;
};
const amount = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 5000 ? Math.round(value * 10) / 10 : null);
const lines = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.replace(/\s+/g, " ").trim()).filter(Boolean) : [];

/**
 * The importer's JSON as the boxes of the form. The importer uses this app's names for the
 * recipe, except inside "nutrition" (calories_kcal, carbohydrates_g), which are matched here.
 * It gives four nutrition values; the form's other four, and the total time, stay empty.
 */
export function toImported(json: unknown): ImportedRecipe | null {
  const recipe = typeof json === "object" && json !== null ? (json as { recipe?: unknown }).recipe : null;
  if (typeof recipe !== "object" || recipe === null) return null;
  const r = recipe as Record<string, unknown>;
  const name = typeof r.name === "string" ? r.name.replace(/\s+/g, " ").trim() : "";
  if (!name) return null;
  const n = typeof r.nutrition === "object" && r.nutrition !== null ? (r.nutrition as Record<string, unknown>) : {};
  return {
    name,
    tags: lines(r.tags).join(", "),
    serves: whole(r.serves, 99),
    prep_minutes: whole(r.prep_minutes, 1440),
    cook_minutes: whole(r.cook_minutes, 1440),
    ingredients: lines(r.ingredients).join("\n"),
    // Numbered, like the steps of the recipes already in the folder.
    recipe: lines(r.recipe).map((step, i) => (/^\d+[.)]\s/.test(step) ? step : `${i + 1}. ${step}`)).join("\n"),
    nutrition: {
      kcal: amount(n.kcal ?? n.calories_kcal),
      fat_g: amount(n.fat_g),
      carbs_g: amount(n.carbs_g ?? n.carbohydrates_g),
      protein_g: amount(n.protein_g),
    },
  };
}

const text = (value: unknown): string => (typeof value === "string" ? value : lines(value).join("\n")).split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");

/**
 * The answer of website-parser or pdf-parser as the boxes of the form. These two give the
 * recipe in the format of this app's recipe files: ingredients and steps as text with one item
 * on a line, the total time, and eight nutrition values.
 */
export function toImportedFile(json: unknown): ImportedRecipe | null {
  if (typeof json !== "object" || json === null) return null;
  const r = json as Record<string, unknown>;
  const name = typeof r.name === "string" ? r.name.replace(/\s+/g, " ").trim() : "";
  if (!name) return null;
  const n = typeof r.nutrition === "object" && r.nutrition !== null ? (r.nutrition as Record<string, unknown>) : {};
  return {
    name,
    tags: (typeof r.tags === "string" ? r.tags.split(",") : lines(r.tags)).map((tag) => tag.trim()).filter(Boolean).join(", "),
    serves: whole(r.serves, 99),
    prep_minutes: whole(r.prep_minutes, 1440),
    cook_minutes: whole(r.cook_minutes, 1440),
    total_minutes: whole(r.total_minutes, 2880),
    ingredients: text(r.ingredients),
    recipe: text(r.recipe),
    nutrition: {
      kcal: amount(n.kcal), fat_g: amount(n.fat_g), carbs_g: amount(n.carbs_g), protein_g: amount(n.protein_g),
      saturated_fat_g: amount(n.saturated_fat_g), sugar_g: amount(n.sugar_g), fibre_g: amount(n.fibre_g), salt_g: amount(n.salt_g),
    },
  };
}

/** The most recipes that one PDF gives: the same limit as pdf-parser has. */
export const MAX_PDF_RECIPES = 40;

/**
 * The answer of the web page tool (one recipe) or of the PDF tool (a list of recipes) as the
 * result for the page, or null when no recipe in it can be read.
 */
function fileRecipes(stdout: string): Pick<Extract<ImportResult, { recipe: ImportedRecipe }>, "recipe" | "recipes"> | null {
  let json: unknown = null;
  try {
    json = JSON.parse(stdout);
  } catch {
    return null;
  }
  const found = (Array.isArray(json) ? json.slice(0, MAX_PDF_RECIPES) : [json]).map(toImportedFile).filter((recipe) => recipe !== null);
  if (found.length === 0) return null;
  return found.length > 1 ? { recipe: found[0], recipes: found } : { recipe: found[0] };
}

/** What a tool said on the way to a recipe that it did give: shown under the boxes. */
const warningsOf = (result: CommandResult): string[] =>
  result.stderr.split("\n").map((line) => line.trim()).filter((line) => /^WARNING:/i.test(line)).map((line) => line.replace(/^WARNING:\s*/i, "").slice(0, 300)).slice(0, 5);

/** The web page tool got something that is not a page, and says that it is a PDF. */
const isPdfAfterAll = (problem: string) => /use pdf-parser/i.test(problem);

/**
 * Read the recipe behind one link, with the tool for its kind: a video, a web page or a PDF. `useLogin` reads the video with the login of the household's
 * browser, for a site that asked for one the first time: this is only done when asked for.
 */
export async function importRecipe(urlInput: unknown, useLogin = false, run: RunCommand = runImporter): Promise<ImportResult> {
  const url = cleanUrl(urlInput);
  let kind = linkKind(url);
  const browser = useLogin && kind === "video" ? loginBrowser() : null;
  let result = await run(url, browser, kind);
  // A PDF whose link does not end in ".pdf": the web page tool names it, and the PDF tool reads it.
  if (kind === "website" && result.code !== 0 && isPdfAfterAll(problemText(result))) {
    kind = "pdf";
    result = await run(url, null, kind);
  }

  if (kind !== "video") {
    if (result.code !== 0) return { recipe: null, kind, needs_login: false, problem: problemText(result) || "The importer stopped without saying why." };
    const found = fileRecipes(result.stdout);
    if (!found) return { recipe: null, kind, needs_login: false, problem: "The importer did not return a recipe that can be read." };
    return { ...found, kind, source_url: url, text_sources: [], warnings: warningsOf(result) };
  }

  if (result.code === 0) {
    let json: unknown = null;
    try {
      json = JSON.parse(result.stdout);
    } catch {
      /* handled below */
    }
    const recipe = toImported(json);
    if (!recipe) return { recipe: null, kind, problem: "The importer did not return a recipe that can be read.", needs_login: false };
    const about = json as { source_url?: unknown; text_sources?: unknown };
    return { recipe, kind, source_url: typeof about.source_url === "string" ? about.source_url : url, text_sources: lines(about.text_sources) };
  }

  const said = problemText(result) || "The importer stopped without saying why.";
  const site = siteOf(url);
  const name = browser ? browser.charAt(0).toUpperCase() + browser.slice(1) : "";
  if (needsLogin(said)) {
    return browser
      ? { recipe: null, kind, needs_login: true, problem: `${site} still asks for a login. Open ${site} in ${name}, check that you are logged in there, and try again. (${said})` }
      : { recipe: null, kind, needs_login: true, problem: `${site} asks for a login before it shows this video. Log in to ${site} in your browser, then press "Try again with my browser login".` };
  }
  return { recipe: null, kind, needs_login: false, problem: said };
}

/** The same limit as pdf-parser has for a file. */
export const MAX_PDF_BYTES = 50 * 1024 * 1024;

/**
 * Read each recipe of a PDF that was dropped on the page. The file is written to a folder of its
 * own in the system's temporary folder, under a name made here (never the name it came with),
 * read by pdf-parser, and removed again, whatever the outcome. pdf-parser refuses a PDF that is
 * damaged, encrypted, or that holds scripts or attached files.
 */
export async function importPdfFile(bytes: Uint8Array, run: RunCommand = runImporter): Promise<ImportResult> {
  const kind: LinkKind = "pdf";
  if (bytes.length === 0) throw new ImportError("The file is empty.");
  if (bytes.length > MAX_PDF_BYTES) throw new ImportError("The file is larger than 50 MB.");
  // A PDF starts with "%PDF". Some files have a few bytes before it.
  if (!Buffer.from(bytes.subarray(0, 1024)).includes("%PDF")) throw new ImportError("This file is not a PDF. Only a PDF can be read.");

  const folder = await mkdtemp(join(tmpdir(), "recipe-pdf-"));
  try {
    const path = join(folder, "recipe.pdf");
    await writeFile(path, bytes, { mode: 0o600 });
    const result = await run(path, null, kind);
    if (result.code !== 0) return { recipe: null, kind, needs_login: false, problem: problemText(result) || "The importer stopped without saying why." };
    const found = fileRecipes(result.stdout);
    if (!found) return { recipe: null, kind, needs_login: false, problem: "The importer did not return a recipe that can be read." };
    return { ...found, kind, source_url: "", text_sources: [], warnings: warningsOf(result) };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
