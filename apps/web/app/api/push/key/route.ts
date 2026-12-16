import { reply } from "@/lib/accounts";
import { pushConfig } from "@/lib/push-sender";

export const dynamic = "force-dynamic";

/** The public application server key a browser needs to subscribe. 503 when push is not configured. */
export async function GET() {
  const config = pushConfig();
  return config ? reply({ publicKey: config.publicKey }) : reply({ error: "unconfigured" }, 503);
}
