// How Aphrodite describes itself to search engines and link previews. Prices and limits come from the plans, so the
// answers here can't drift from what the site actually charges. Everything here is shown on the page or true of it:
// search engines penalize structured data that says more than the visible page does.
import { formatWords, planIds, PLANS, timedPlanIds, type PlanId } from "./plans.ts";
import { HUB_PATH, MEANINGS_PATH, occasionPages, occasionPath } from "./seo-pages.ts";

/** The one public address. Moving to a custom domain means changing this line. */
export const SITE_URL = "https://aphrodite-gift.vercel.app";
export const SITE_NAME = "Aphrodite";
export const SITE_TITLE = "Send Digital Flowers & a 3D Bouquet Online";
export const SITE_DESCRIPTION = `Grow digital flowers in 3D from your own words, then send a virtual bouquet with a personal love note by link. Free to design, passes from $${PLANS.month.usd}.`;

/** What people search for when they want what Aphrodite makes. */
export const SITE_KEYWORDS = [
  "digital flowers", "virtual bouquet", "3D flowers", "send flowers online", "online bouquet", "e-flowers",
  "digital bouquet", "love note", "love letter online", "flowers for girlfriend", "flowers for boyfriend",
  "anniversary gift", "monthsary gift", "monthsary gift ideas", "long distance relationship gift", "virtual gift",
  "send roses online", "online love letter", "romantic gift online", "gift for girlfriend", "gift for long distance girlfriend",
  "I miss you gift", "I'm sorry flowers", "apology gift", "good night message for her", "Valentine's Day flowers online",
  "birthday flowers online", "Mother's Day flowers online", "digital gift for loved ones", "last minute gift",
  "flower meanings", "send flowers to the Philippines", "e-card with flowers", "3D love gift",
];

/** The share picture: a real Aphrodite bouquet, grown in 3D on the site (app/opengraph-image.jpg). */
export const SITE_IMAGE = `${SITE_URL}/opengraph-image.jpg`;
export const SITE_LOGO = `${SITE_URL}/icons/icon-512.png`;

/** Every page search engines should find. Gifts are private and never listed. */
export const publicPaths = ["/", "/refund-policy", "/privacy", "/terms", "/data-deletion"];

/** The guide pages: the occasions hub, one page per occasion, and the flower meanings guide (see seo-pages.ts). */
export const guidePaths = [HUB_PATH, ...occasionPages.map(p => occasionPath(p.slug)), MEANINGS_PATH];

/**
 * AI search and answer engines, welcomed by name in robots.txt so Aphrodite can be cited in their answers. A crawler
 * that finds its own name obeys only that group, so robots.ts gives them the same rule as everyone else.
 */
export const aiCrawlers = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "bingbot", "CCBot"];

const { month, quarter, year, lifetime } = PLANS;
const list = (items: string[]) => `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** The FAQ's question about cost, answered with the prices a visitor pays (by default, the usual ones with pesos). */
export const COST_QUESTION = "How much does it cost to send digital flowers?";
export const costAnswer = (prices: { usd: Record<PlanId, string>; peso: boolean; local?: { currency: string; prices: Record<PlanId, string> } | null } = { usd: { month: month.usd, quarter: quarter.usd, year: year.usd, lifetime: lifetime.usd }, peso: true }) =>
  `Designing is always free. Sending takes a pass: ${list(timedPlanIds.map(id => {
    const loc = prices.local?.prices[id] ?? (prices.peso ? PLANS[id].php : null);
    return `${PLANS[id].label} for $${prices.usd[id]}${loc ? ` (${loc})` : ""}`;
  }))}. A pass is paid once and never renews by itself.`;

export const faqs = [
  {
    question: "What are digital flowers?",
    answer: "Digital flowers are a bouquet you send online instead of through a florist. On Aphrodite you describe the flowers, colors and setting in your own words, and they grow into a 3D scene that the person you love can turn, zoom and keep opening.",
  },
  {
    question: "How do I send a virtual bouquet to someone?",
    answer: "Describe their flowers, write your love note, and wrap your gift. Sign in and choose a pass, and you get a private link to share however you like: a message, an email, or a Gmail draft we prepare for you.",
  },
  {
    question: "Does the person receiving the flowers need an account?",
    answer: "No. They open your link in their browser, on a phone or a computer. There is nothing to install and nothing to sign in to.",
  },
  {
    question: COST_QUESTION,
    answer: costAnswer(),
  },
  {
    question: "How can I pay?",
    answer: "You can pay across Asia and worldwide with Visa, Mastercard, Apple Pay, Google Pay, Alipay, WeChat Pay, KakaoPay, or UPI (via Polar.sh), as well as PayPal, and GCash, Maya or QR Ph in the Philippines.",
  },
  {
    question: "How long can my love note be?",
    answer: `As long as your heart needs. Notes hold up to ${formatWords(month.words)} words on the ${month.label} pass, ${formatWords(quarter.words)} words on the ${quarter.label} pass, and ${formatWords(year.words)} words on the ${year.label} and ${lifetime.label} passes. Long notes open in a full-screen reader on the paper you chose.`,
  },
  {
    question: "How long does the gift link stay open?",
    answer: `${month.giftDays} days on the ${month.label} pass, ${quarter.giftDays} days on the ${quarter.label} pass, ${year.giftDays} days on the ${year.label} pass, and ${lifetime.giftDays} days on the ${lifetime.label} pass. After that the link closes and the gift is deleted. A gift you wrap but never send is deleted after 6 hours.`,
  },
  {
    question: "What occasions can I send flowers for?",
    answer: "Any at all: a birthday, an anniversary or monthsary, an apology, a thank you, a get well soon, a good night, or just because. Choose an occasion and it sets the mood of the scene.",
  },
  {
    question: "What is a good gift for a long-distance girlfriend or boyfriend?",
    answer: "Something that arrives instantly and feels personal. A digital bouquet with a love note reaches them in any country and time zone the moment you send it, with nothing to ship, and they can keep opening it while the link is open.",
  },
  {
    question: "Are digital flowers better than real flowers?",
    answer: "They're different. Real flowers smell lovely but need delivery, can arrive late and wilt in a week. Digital flowers arrive instantly anywhere, cost far less, are allergy-free, and grow exactly the scene you describe. Many people send them on their own, or alongside real flowers and a date.",
  },
  {
    question: "Can I send flowers online to someone in the Philippines or abroad?",
    answer: "Yes. A digital bouquet is a link, so it reaches anyone with a phone or computer, in the Philippines, across Asia, or anywhere else. You can pay with Card, Apple Pay, Google Pay, Asian wallets (Alipay, WeChat Pay, KakaoPay, UPI via Polar.sh), PayPal, GCash, Maya, or QR Ph.",
  },
];

/** What the homepage is, for search engines. Only ever built from constants, but escaped as the Next.js guide advises. */
export const homeSchema = () => JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: { "@type": "ImageObject", url: SITE_LOGO, width: 512, height: 512 },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      alternateName: "Aphrodite Gift",
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "WebApplication",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      image: SITE_IMAGE,
      screenshot: SITE_IMAGE,
      publisher: { "@id": `${SITE_URL}/#organization` },
      keywords: SITE_KEYWORDS.join(", "),
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires a browser with WebGL",
      offers: planIds.map(id => ({ "@type": "Offer", name: `${PLANS[id].label} pass`, price: PLANS[id].usd, priceCurrency: "USD", url: `${SITE_URL}/#pricing` })),
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
    },
  ],
}).replace(/</g, "\\u003c");
