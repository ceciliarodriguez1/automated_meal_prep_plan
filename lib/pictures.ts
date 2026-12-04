// The picture shown beside a person's name, or on the Everyone card, and what is
// needed to adjust it again later.
//
// Two things are kept for each picture:
//   - the picture as shown: a small square image (people.photo, or the setting "everyone_photo")
//   - the image it was cut from, with how it was sized and centred (table "pictures"),
//     so "Edit" can carry on from where it was left instead of starting from the small square.
// All are data URLs in the database. None of it is ever given to the planner.
import { getDb, listPeople } from "./db";
import { BadRequest, everyonePhoto, setEveryonePhoto, updateRow } from "./household";

/** How the image is placed in the circle: zoom 1 just fills it; x and y are the point of the image at its centre (0 to 1). */
export interface Crop {
  zoom: number;
  x: number;
  y: number;
}

export const MAX_ZOOM = 4;
/** The longest image the editor may send to be kept for later adjusting (about 600 KB). The page shrinks it first. */
const MAX_SOURCE_LENGTH = 800_000;

export interface Picture {
  /** The square as shown, or null when the initial (or "All") is shown. */
  photo: string | null;
  /** The image it was cut from. Null for a picture saved before it could be adjusted: the square itself is used. */
  source: string | null;
  crop: Crop | null;
}

/** "everyone", or a person's id. Anything else is refused. */
function ownerOf(input: string): { key: string; personId: number | null } {
  if (input === "everyone") return { key: "everyone", personId: null };
  const id = Number(input);
  if (!Number.isInteger(id) || !listPeople().some((p) => p.id === id)) throw new BadRequest("Unknown person.");
  return { key: `person:${id}`, personId: id };
}

function cleanCrop(input: unknown): Crop {
  const c = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const number = (v: unknown, low: number, high: number, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : fallback;
  return { zoom: number(c.zoom, 1, MAX_ZOOM, 1), x: number(c.x, 0, 1, 0.5), y: number(c.y, 0, 1, 0.5) };
}

export function getPicture(owner: string): Picture {
  const { key, personId } = ownerOf(owner);
  const photo = personId === null ? everyonePhoto() : (listPeople().find((p) => p.id === personId)?.photo ?? null);
  const row = getDb().prepare("SELECT source, crop FROM pictures WHERE owner = ?").get(key) as { source: string; crop: string } | undefined;
  if (!photo || !row) return { photo, source: null, crop: null };
  let crop: Crop | null = null;
  try {
    crop = cleanCrop(JSON.parse(row.crop));
  } catch {
    /* an unreadable crop just means the editor starts centred */
  }
  return { photo, source: row.source, crop };
}

/**
 * Save a picture: the square to show, the image it was cut from, and how it was
 * placed. With photo null the picture is removed and the initial comes back.
 */
export function setPicture(owner: string, body: { photo?: unknown; source?: unknown; crop?: unknown }): Picture {
  const { key, personId } = ownerOf(owner);
  const db = getDb();
  if (body.photo === null || body.photo === "" || body.photo === undefined) {
    if (personId === null) setEveryonePhoto(null);
    else updateRow("people", personId, { photo: null });
    db.prepare("DELETE FROM pictures WHERE owner = ?").run(key);
    return getPicture(owner);
  }
  const source = body.source;
  if (typeof source !== "string" || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(source)) {
    throw new BadRequest("The picture must be a PNG, JPEG or WebP image.");
  }
  if (source.length > MAX_SOURCE_LENGTH) throw new BadRequest("That picture is too large.");
  // The square is checked by the same rules as before; nothing is written if it is refused.
  if (personId === null) setEveryonePhoto(body.photo);
  else updateRow("people", personId, { photo: body.photo });
  db.prepare("INSERT INTO pictures (owner, source, crop) VALUES (?, ?, ?) ON CONFLICT(owner) DO UPDATE SET source = excluded.source, crop = excluded.crop")
    .run(key, source, JSON.stringify(cleanCrop(body.crop)));
  return getPicture(owner);
}

/** Called when a person is removed, so the image kept for adjusting does not outlive them. */
export function forgetPicture(personId: number): void {
  getDb().prepare("DELETE FROM pictures WHERE owner = ?").run(`person:${personId}`);
}
