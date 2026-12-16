import { readSol } from "@/lib/sol-read";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await readSol(), { headers: { "Cache-Control": "no-store" } });
}
