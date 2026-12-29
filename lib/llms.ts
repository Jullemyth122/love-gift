// What /llms.txt says: a plain summary of Aphrodite for AI assistants and answer engines (the llmstxt.org convention), built
// from the same plans, FAQ and guide pages the site shows, so its prices and answers can't drift from the site's.
import { formatWords, perWindow, planIds, PLANS } from "./plans.ts";
import { HUB_PATH, HUB_TITLE, MEANINGS_DESCRIPTION, MEANINGS_PATH, MEANINGS_TITLE, occasionPages, occasionPath } from "./seo-pages.ts";
import { faqs, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "./site.ts";

export function llmsText() {
  const link = (path: string) => `${SITE_URL}${path}`;
  return [
    `# ${SITE_NAME}: ${SITE_TITLE}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `${SITE_NAME} (${SITE_URL}) is a web app for sending digital flowers. You describe flowers, colors and a setting in your own words, they grow into an interactive 3D scene, and you send it with a personal love note as a private link. The recipient opens it in any browser, on a phone or computer, with no account and nothing to install. It is made in the Philippines and accepts GCash, Maya, QR Ph and PayPal.`,
    "",
    "## Pricing",
    "",
    "Designing a gift is free. Sending takes a pass, paid once; passes never renew by themselves.",
    "",
    ...planIds.map(id => {
      const p = PLANS[id];
      return `- ${p.label}: $${p.usd} (${p.php}). ${p.sends} gifts ${perWindow(p.perDays)}, each link open ${p.giftDays} days, notes up to ${formatWords(p.words)} words.`;
    }),
    "",
    "## Guides",
    "",
    `- [${HUB_TITLE}](${link(HUB_PATH)})`,
    `- [${MEANINGS_TITLE}](${link(MEANINGS_PATH)}): ${MEANINGS_DESCRIPTION}`,
    ...occasionPages.map(p => `- [${p.title}](${link(occasionPath(p.slug))}): ${p.answer}`),
    "",
    "## FAQ",
    "",
    ...faqs.flatMap(f => [`### ${f.question}`, "", f.answer, ""]),
    "## Optional",
    "",
    `- [Return, Refund, and Cancellation Policy](${link("/refund-policy")})`,
    `- [Terms and Conditions](${link("/terms")})`,
    `- [Privacy Policy](${link("/privacy")})`,
    `- [Data deletion](${link("/data-deletion")})`,
    "",
  ].join("\n");
}
