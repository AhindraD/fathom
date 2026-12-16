import { getAccounts, reply, sessionOwner } from "@/lib/accounts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const address = await sessionOwner(request, store);
    return address ? reply({ address }) : reply({ error: "signed-out" }, 401);
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
