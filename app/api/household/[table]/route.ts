import { BadRequest, createRow, isTable, listRows } from "@/lib/household";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ table: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { table } = await params;
    if (!isTable(table)) throw new BadRequest("Unknown table.");
    return listRows(table);
  });
}

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { table } = await params;
    if (!isTable(table)) throw new BadRequest("Unknown table.");
    createRow(table, await req.json());
    return listRows(table);
  });
}
