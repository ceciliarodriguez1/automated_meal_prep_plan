"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { api } from "@/lib/client";
import { Monogram, btn, btnInline, btnQuiet, caption, useLockPageScroll } from "@/components/ui";

/** How the image is placed in the circle: zoom 1 just fills it; x and y are the point of the image at its centre (0 to 1). */
type Crop = { zoom: number; x: number; y: number };
type Stored = { photo: string | null; source: string | null; crop: Crop | null };

const CENTRED: Crop = { zoom: 1, x: 0.5, y: 0.5 };
const MAX_ZOOM = 4;
/** The side of the square that is saved and shown, in pixels (shown at 80, so sharp on any screen). */
const SHOWN_SIZE = 256;
/** The longest side of the image kept for adjusting later. A phone photo is shrunk to this first. */
const SOURCE_SIZE = 800;
/** The side of the square the image is adjusted in, in pixels on screen. */
const STAGE = 256;

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** Keep the image covering the whole square: the centre point cannot come closer to an edge than half the square. */
function keepCovered(crop: Crop, width: number, height: number): Crop {
  const zoom = clamp(crop.zoom, 1, MAX_ZOOM);
  const scale = zoom / Math.min(width, height); // per pixel of the image, for a square of side 1
  const halfX = 0.5 / (width * scale);
  const halfY = 0.5 / (height * scale);
  return { zoom, x: clamp(crop.x, halfX, 1 - halfX), y: clamp(crop.y, halfY, 1 - halfY) };
}

/** Where the image goes in a square of the given side: its drawn size and the position of its top left corner. */
function place(crop: Crop, width: number, height: number, side: number) {
  const scale = (side / Math.min(width, height)) * crop.zoom;
  return { width: width * scale, height: height * scale, left: side / 2 - crop.x * width * scale, top: side / 2 - crop.y * height * scale };
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("That image could not be opened."));
    image.src = src;
  });

/** An image file as a data URL no longer than SOURCE_SIZE on its longest side, to keep for adjusting. */
async function shrink(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That image could not be opened.");
  });
  const scale = Math.min(1, SOURCE_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // WebP keeps a logo's see-through background and stays small; a browser that cannot write it gives PNG instead.
  return canvas.toDataURL("image/webp", 0.9);
}

/** The square that is shown: the image as placed, cut out at SHOWN_SIZE. */
function cut(image: HTMLImageElement, crop: Crop): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SHOWN_SIZE;
  const at = place(crop, image.naturalWidth, image.naturalHeight, SHOWN_SIZE);
  canvas.getContext("2d")!.drawImage(image, at.left, at.top, at.width, at.height);
  return canvas.toDataURL("image/webp", 0.9);
}

/**
 * The picture beside a name, or the initial when there is none.
 * - Pressing it shows it large. With no picture, pressing it opens the editor to choose one.
 * - Resting the pointer on it shows a grey "Edit" strip; so does reaching it with the keyboard.
 *   On a touch screen, where nothing can hover, Edit is in the large view.
 * - The editor sizes and centres the image, takes a new image, or removes the picture.
 */
export function Picture({ owner, name, letter, photo, onSaved }: {
  /** A person's id, or "everyone". */
  owner: number | "everyone";
  /** Whose picture it is, for screen readers: "Person1", "everyone". */
  name: string;
  /** Shown when there is no picture: their initial, or "All". */
  letter: string;
  photo: string | null | undefined;
  /** Called with the new square (or null) once it is saved. */
  onSaved: (photo: string | null) => void;
}) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<File | true | null>(null);
  const [over, setOver] = useState(false);

  return (
    <div className="group relative h-20 w-20 shrink-0">
      <button type="button" aria-label={photo ? `Show the picture of ${name} larger` : `Choose a picture for ${name}`}
        className={`block h-20 w-20 overflow-hidden rounded-full hover:ring-2 hover:ring-accent/30 ${over ? "ring-2 ring-accent" : ""}`}
        onClick={() => (photo ? viewer.current?.showModal() : setEditing(true))}
        // An image dropped on the circle goes straight to the editor.
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files[0]) setEditing(e.dataTransfer.files[0]);
        }}>
        {photo ? (
          // The name is beside it, so the picture needs no description of its own.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" draggable={false} className="h-20 w-20 rounded-full border border-separator bg-surface object-cover" />
        ) : (
          <Monogram size="huge" text={letter} />
        )}
      </button>
      {/* The grey strip across the bottom of the circle. Only where a pointer can hover, or for the keyboard. */}
      <button type="button" aria-label={`Edit the picture of ${name}`} onClick={() => setEditing(true)}
        className={
          "absolute inset-x-0 bottom-0 h-7 items-center justify-center bg-fill pb-1 text-small font-semibold text-ink " +
          // Cut to the edge of the 80px circle: its centre is 12px above the top of this 28px strip.
          "[clip-path:circle(2.5rem_at_50%_-0.75rem)] hidden focus-visible:flex [@media(hover:hover)]:group-hover:flex hover:bg-fill-hover"
        }>
        Edit
      </button>

      {/* Pressed: the picture, large. A press anywhere, or Escape, closes it. */}
      <dialog ref={viewer} aria-label={`Picture of ${name}`}
        className="m-auto bg-transparent p-0 backdrop:bg-scrim" onClick={() => viewer.current?.close()}>
        {photo && (
          <div className="flex flex-col items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt={`Picture of ${name}`} className="h-72 max-h-[80vw] w-72 max-w-[80vw] rounded-full border border-separator bg-surface object-cover" />
            <div className="flex gap-2">
              <button type="button" className={btnQuiet}
                onClick={(e) => {
                  e.stopPropagation();
                  viewer.current?.close();
                  setEditing(true);
                }}>
                Edit
              </button>
              <button type="button" className={btnQuiet} autoFocus>Close</button>
            </div>
          </div>
        )}
      </dialog>

      {editing && (
        <Editor owner={owner} name={name} first={editing === true ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setEditing(null);
            onSaved(next);
          }} />
      )}
    </div>
  );
}

/** Size and centre the image inside the circle, take a new image, or remove the picture. */
function Editor({ owner, name, first, onClose, onSaved }: {
  owner: number | "everyone";
  name: string;
  /** An image that was dropped on the circle, to start from. */
  first: File | null;
  onClose: () => void;
  onSaved: (photo: string | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<Crop>(CENTRED);
  // Whether there is a saved picture to remove.
  const [hadPicture, setHadPicture] = useState(false);
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);

  /** Start adjusting an image: a new one centred, or the saved one where it was left. */
  async function show(src: string, placed: Crop | null) {
    const loaded = await loadImage(src);
    setSource(src);
    setImage(loaded);
    setCrop(keepCovered(placed ?? CENTRED, loaded.naturalWidth, loaded.naturalHeight));
  }

  async function take(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setBusy(true);
    try {
      await show(await shrink(file), null);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useLockPageScroll();
  useEffect(() => {
    dialog.current?.showModal();
    let gone = false;
    (async () => {
      try {
        const stored = await api<Stored>(`/api/pictures/${owner}`);
        if (gone) return;
        setHadPicture(stored.photo !== null);
        if (first) await show(await shrink(first), null);
        // A picture saved before it could be adjusted has no larger image behind it: the square itself is used.
        else if (stored.photo) await show(stored.source ?? stored.photo, stored.source ? stored.crop : null);
      } catch (e) {
        if (!gone) setProblem((e as Error).message);
      } finally {
        if (!gone) setBusy(false);
      }
    })();
    return () => {
      gone = true;
    };
    // Runs once, when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (next: Crop) => image && setCrop(keepCovered(next, image.naturalWidth, image.naturalHeight));

  function dragStart(e: ReactPointerEvent<HTMLDivElement>) {
    if (!image) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop };
  }
  function dragMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current || !image) return;
    const from = drag.current;
    const at = place(from.crop, image.naturalWidth, image.naturalHeight, STAGE);
    move({ zoom: from.crop.zoom, x: from.crop.x - (e.clientX - from.x) / at.width, y: from.crop.y - (e.clientY - from.y) / at.height });
  }

  async function save(body: object) {
    setProblem(null);
    setBusy(true);
    try {
      onSaved((await api<Stored>(`/api/pictures/${owner}`, "PUT", body)).photo);
    } catch (e) {
      setProblem((e as Error).message);
      setBusy(false);
    }
  }

  const at = image ? place(crop, image.naturalWidth, image.naturalHeight, STAGE) : null;
  return (
    <dialog ref={dialog} aria-label={`Edit the picture of ${name}`} onClose={onClose}
      className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-card bg-surface p-5 text-ink backdrop:bg-scrim dark:border dark:border-separator sm:p-6">
      <div className="space-y-4">
        <h2 className="font-heading text-xl font-semibold text-ink">Picture</h2>

        {/* The square the image is moved about in. The circle is what will be shown; outside it is dimmed. */}
        <div
          role="group" tabIndex={image ? 0 : -1} aria-label="Drag to centre the picture, or use the arrow keys"
          className={`relative mx-auto h-64 w-64 max-w-full touch-none select-none overflow-hidden rounded-control bg-fill ${image ? "cursor-grab active:cursor-grabbing" : ""}`}
          onPointerDown={dragStart} onPointerMove={dragMove}
          onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
          onKeyDown={(e) => {
            const step = 0.02 / crop.zoom;
            const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
            if (!by) return;
            e.preventDefault();
            move({ zoom: crop.zoom, x: crop.x + by[0], y: crop.y + by[1] });
          }}>
          {source && at && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={source} alt="" draggable={false} className="absolute max-w-none"
              style={{ width: at.width, height: at.height, left: at.left, top: at.top }} />
          )}
          {image && (
            <div aria-hidden className="pointer-events-none absolute inset-0"
              style={{ background: "radial-gradient(circle closest-side, transparent calc(100% - 1px), var(--color-scrim) 100%)" }} />
          )}
          {!image && !busy && <p className={`${caption} flex h-full items-center justify-center`}>No picture yet</p>}
        </div>

        {image && (
          <label className="flex items-center gap-3 text-body font-semibold text-ink">
            Size
            <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={crop.zoom} disabled={busy}
              className="h-11 min-w-0 flex-1 accent-accent"
              onChange={(e) => move({ ...crop, zoom: Number(e.target.value) })} />
            <button type="button" className={btnInline} disabled={busy} onClick={() => move(CENTRED)}>Reset</button>
          </label>
        )}

        {problem && <p role="alert" className="rounded-control bg-danger-tint px-3 py-2 text-body text-danger">{problem}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnQuiet} disabled={busy} onClick={() => picker.current?.click()}>
            {image ? "Choose another…" : "Choose image…"}
          </button>
          {hadPicture && (
            <button type="button" className={`${btnInline} hover:text-danger`} disabled={busy}
              onClick={() => {
                if (window.confirm(`Remove the picture of ${name}?`)) save({ photo: null });
              }}>
              Remove picture
            </button>
          )}
        </div>
        <input ref={picker} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = ""; // so the same file can be chosen again
          }} />

        <div className="flex justify-end gap-2 border-t border-separator pt-4">
          <button type="button" className={btnQuiet} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className={btn} disabled={busy || !image}
            onClick={() => image && source && save({ photo: cut(image, crop), source, crop })}>
            {busy && image ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
