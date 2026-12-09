import { ImportError, MAX_PDF_BYTES, importPdfFile } from "@/lib/import-recipe";

// Reading a scanned PDF can take minutes.
export const maxDuration = 600;

// POST /api/recipes/import/file   multipart form with one part, "file": a PDF from this computer.
// Runs the pdf-parser project on it and returns one recipe for the boxes of the "New recipe"
// form (with `recipes` when the PDF has more than one), or { recipe: null, problem, needs_login: false }. The file is kept only while it is
// read. Nothing is saved.
export async function POST(req: Request) {
  try {
    // Refused before the body is read, when the browser says how large it is.
    if (Number(req.headers.get("content-length") ?? 0) > MAX_PDF_BYTES + 1024 * 1024) throw new ImportError("The file is larger than 50 MB.");
    let file: FormDataEntryValue | null = null;
    try {
      file = (await req.formData()).get("file");
    } catch {
      throw new ImportError("No file was sent.");
    }
    if (!(file instanceof File)) throw new ImportError("No file was sent.");
    if (file.size > MAX_PDF_BYTES) throw new ImportError("The file is larger than 50 MB.");
    return Response.json(await importPdfFile(new Uint8Array(await file.arrayBuffer())));
  } catch (error) {
    if (error instanceof ImportError) return Response.json({ error: error.message }, { status: 400 });
    console.error(error);
    return Response.json({ error: "Something went wrong on the server. See the terminal for details." }, { status: 500 });
  }
}
