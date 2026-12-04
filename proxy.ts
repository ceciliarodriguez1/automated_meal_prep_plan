// Runs before each page and each route. The checks are in lib/request-guard.ts.
import { NextResponse, type NextRequest } from "next/server";
import { checkRequest } from "@/lib/request-guard";

export function proxy(request: NextRequest) {
  const refusal = checkRequest(request.method, request.nextUrl.pathname, request.headers);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  return NextResponse.next();
}

export const config = {
  // The files of the app itself (scripts, styles, fonts) hold no data of the household.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
