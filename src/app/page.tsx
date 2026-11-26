import { ensureDbReady } from "@/db/bootstrap";
import { Store } from "@/components/Store";
import { getPublicCatalog } from "@/lib/catalog";
import { getGatewayConfig } from "@/lib/famgateway";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const catalog = getPublicCatalog();
  // Browsing never depends on the database; only checkout availability does.
  let dbReady = false;
  try {
    dbReady = await ensureDbReady();
  } catch {
    dbReady = false;
  }
  const checkoutAvailable = dbReady && getGatewayConfig().mode !== "unconfigured";
  return <Store catalog={catalog} checkoutAvailable={checkoutAvailable} />;
}
