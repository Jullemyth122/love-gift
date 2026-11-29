import { countryOfRequest, pricingFor } from "../../../lib/pricing.ts";

// The prices for whoever is asking, by the country of their internet address: the page shows these. (The server
// charges by the same rule, so changing what the page shows changes nothing.) Never cached: each visitor has their own.
export async function GET(request: Request) {
  return new Response(JSON.stringify(pricingFor(countryOfRequest(request))), {
    headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", Vary: "x-vercel-ip-country" },
  });
}
