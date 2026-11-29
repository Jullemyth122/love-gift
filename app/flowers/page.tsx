// The hub for every occasion page, so each is one click from the homepage and from each other.
import Link from "next/link";
import { GuidePage, JsonLd, breadcrumbSchema, guideMetadata } from "../guide";
import { HUB_DESCRIPTION, HUB_PATH, HUB_TITLE, MEANINGS_PATH, occasionPages, occasionPath } from "../../lib/seo-pages.ts";
import { SITE_URL } from "../../lib/site.ts";

export const metadata = guideMetadata(HUB_TITLE, HUB_DESCRIPTION, HUB_PATH, ["digital flowers", "virtual bouquet", "online flowers for girlfriend", "monthsary gift", "anniversary flowers", "long distance relationship gift"]);

export default function OccasionsHub() {
  const crumbs = [{ name: "Aphrodite", path: "/" }, { name: "Occasions", path: HUB_PATH }];
  return (
    <GuidePage crumbs={crumbs}>
      <p className="eyebrow">DIGITAL FLOWERS</p>
      <h1>Digital flowers for every occasion</h1>
      <p className="guide-answer">Digital flowers are a 3D bouquet you send by link instead of through a florist. Describe the flowers in your own words, write a love note, and send it to anyone, anywhere, in minutes. Choose who or what it&apos;s for to see flower ideas, note ideas and answers for that moment.</p>
      <ul className="guide-hub">
        {occasionPages.map(p => (
          <li key={p.slug}>
            <Link href={occasionPath(p.slug)}><strong>{p.h1}</strong><span>{p.description}</span></Link>
          </li>
        ))}
        <li><Link href={MEANINGS_PATH}><strong>Flower meanings</strong><span>What every flower and color says, from red roses to sampaguita.</span></Link></li>
      </ul>
      <JsonLd graph={[
        breadcrumbSchema(crumbs),
        { "@type": "CollectionPage", "@id": `${SITE_URL}${HUB_PATH}`, url: `${SITE_URL}${HUB_PATH}`, name: HUB_TITLE, description: HUB_DESCRIPTION, isPartOf: { "@id": `${SITE_URL}/#website` } },
        { "@type": "ItemList", itemListElement: occasionPages.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.h1, url: `${SITE_URL}${occasionPath(p.slug)}` })) },
      ]} />
    </GuidePage>
  );
}
