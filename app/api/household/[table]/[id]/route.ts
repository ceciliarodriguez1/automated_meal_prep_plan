import { BadRequest, deleteRow, isTable, listRows, updateRow } from "@/lib/household";
import { handle, parseId } from "@/lib/http";

type Ctx = { params: Promise<{ table: string; id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { table, id } = await params;
    if (!isTable(table)) throw new BadRequest("Unknown table.");
    updateRow(table, parseId(id), await req.json());
    return listRows(table);
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { table, id } = await params;
    if (!isTable(table)) throw new BadRequest("Unknown table.");
    deleteRow(table, parseId(id));
    return listRows(table);
  });
}
