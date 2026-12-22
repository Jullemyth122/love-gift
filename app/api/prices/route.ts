import { countryOfRequest, pricingFor } from "../../../lib/pricing.ts";
import { getLiveUsdRates } from "../../../lib/server/fx.ts";

// Real-time prices for whoever is asking, by the country of their internet address: the page shows these and
// checkout charges by the same live FX rates. Never cached at the edge because each visitor has their own country.
export async function GET(request: Request) {
  const { rates } = await getLiveUsdRates();
  return new Response(JSON.stringify(pricingFor(countryOfRequest(request), rates)), {
    headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", Vary: "x-vercel-ip-country" },
  });
}
