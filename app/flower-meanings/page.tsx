// A guide to what flowers and their colors mean: the questions people ask before choosing flowers, answered directly.
import Link from "next/link";
import { GuidePage, JsonLd, breadcrumbSchema, guideMetadata } from "../guide";
import { colorMeanings, flowerMeanings, HUB_PATH, MEANINGS_DESCRIPTION, MEANINGS_PATH, MEANINGS_TITLE, meaningsFaqs, studioLink } from "../../lib/seo-pages.ts";
import { SITE_NAME, SITE_URL } from "../../lib/site.ts";

export const metadata = guideMetadata(MEANINGS_TITLE, MEANINGS_DESCRIPTION, MEANINGS_PATH, ["flower meanings", "rose color meanings", "what flowers mean", "flower for love", "flower for sorry", "sampaguita meaning"]);

const anchor = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

export default function FlowerMeanings() {
  const crumbs = [{ name: "Aphrodite", path: "/" }, { name: "Flower meanings", path: MEANINGS_PATH }];
  const url = `${SITE_URL}${MEANINGS_PATH}`;
  return (
    <GuidePage crumbs={crumbs}>
      <article>
        <p className="eyebrow">THE LANGUAGE OF FLOWERS</p>
        <h1>Flower meanings: what every flower and color says</h1>
        <p className="guide-answer">Every flower carries a traditional meaning, and its color changes the message. Red roses mean romantic love, white flowers mean peace and sincerity, yellow means friendship, and pink means admiration. Use this guide to choose flowers that say exactly what you mean, then grow them in 3D and send them with a note.</p>

        <nav className="guide-toc" aria-label="Flowers in this guide">
          {flowerMeanings.map(f => <a key={f.name} href={`#${anchor(f.name)}`}>{f.name}</a>)}
          <a href="#colors">Colors</a>
        </nav>

        <section aria-labelledby="flowers">
          <h2 id="flowers">Flower meanings, flower by flower</h2>
          {flowerMeanings.map(f => (
            <section key={f.name} id={anchor(f.name)} className="guide-meaning">
              <h3>What does a {f.name.toLowerCase().replace(/ \(.*\)/, "")} mean?</h3>
              <p>{f.meaning}</p>
              {f.colors && <p>{f.colors}</p>}
              <p><strong>Send it for:</strong> {f.sendFor}.</p>
              <Link href={studioLink("Just because", f.prompt)}>Grow “{f.prompt}” in 3D →</Link>
            </section>
          ))}
        </section>

        <section aria-labelledby="colors">
          <h2 id="colors">What flower colors mean</h2>
          <dl className="guide-colors">
            {colorMeanings.map(c => <div key={c.color}><dt>{c.color}</dt><dd>{c.meaning}</dd></div>)}
          </dl>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq">Flower meaning questions</h2>
          <div className="faq-list">
            {meaningsFaqs.map(f => <details key={f.question} open><summary>{f.question}</summary><p>{f.answer}</p></details>)}
          </div>
        </section>

        <p>Meanings come from the Victorian language of flowers and from traditions around the world, and they vary by culture. The meaning that matters most is the one you give them in your note. Looking for ideas by occasion? See <Link href={HUB_PATH}>digital flowers for every occasion</Link>.</p>
      </article>

      <JsonLd graph={[
        breadcrumbSchema(crumbs),
        { "@type": "Article", "@id": url, url, headline: MEANINGS_TITLE, description: MEANINGS_DESCRIPTION, inLanguage: "en", author: { "@id": `${SITE_URL}/#organization` }, publisher: { "@id": `${SITE_URL}/#organization` }, isPartOf: { "@id": `${SITE_URL}/#website` }, image: `${SITE_URL}/opengraph-image.jpg`, about: flowerMeanings.map(f => ({ "@type": "Thing", name: f.name })) },
        { "@type": "DefinedTermSet", name: `${SITE_NAME} flower meanings`, hasDefinedTerm: flowerMeanings.map(f => ({ "@type": "DefinedTerm", name: f.name, description: f.meaning, url: `${url}#${anchor(f.name)}` })) },
        { "@type": "FAQPage", mainEntity: meaningsFaqs.map(f => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) },
      ]} />
    </GuidePage>
  );
}
