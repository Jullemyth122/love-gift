// One guide page per occasion or person: digital flowers for a girlfriend, a monthsary, a long-distance partner and
// so on. Each opens with a direct answer (what answer engines quote), then ideas that open the studio pre-filled.
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuidePage, JsonLd, breadcrumbSchema, guideMetadata } from "../../guide";
import { HUB_PATH, MEANINGS_PATH, occasionBySlug, occasionPages, occasionPath, sendSteps, studioLink } from "../../../lib/seo-pages.ts";
import { PLANS } from "../../../lib/plans.ts";
import { SITE_NAME, SITE_URL } from "../../../lib/site.ts";

export const dynamicParams = false;

export function generateStaticParams() {
  return occasionPages.map(p => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const page = occasionBySlug((await params).slug);
  if (!page) return {};
  return guideMetadata(page.title, page.description, occasionPath(page.slug), [page.h1.toLowerCase(), `${page.label.toLowerCase()} flowers`, "digital flowers", "virtual bouquet", "love note"]);
}

export default async function OccasionGuide({ params }: { params: Promise<{ slug: string }> }) {
  const page = occasionBySlug((await params).slug);
  if (!page) notFound();
  const path = occasionPath(page.slug);
  const url = `${SITE_URL}${path}`;
  const steps = sendSteps(page.label);
  const crumbs = [{ name: "Aphrodite", path: "/" }, { name: "Occasions", path: HUB_PATH }, { name: page.label, path }];
  const related = page.related.flatMap(slug => occasionBySlug(slug) ?? []);

  return (
    <GuidePage crumbs={crumbs}>
      <article>
        <p className="eyebrow">DIGITAL FLOWERS · {page.label.toUpperCase()}</p>
        <h1>{page.h1}</h1>
        <p className="guide-answer">{page.answer}</p>
        <Link className="primary-button" href={studioLink(page.occasion, page.scenes[0].prompt)}>Design their flowers, free</Link>

        <section aria-labelledby="ideas">
          <h2 id="ideas">Flower ideas for {page.label.toLowerCase()}</h2>
          <ul className="guide-scenes">
            {page.scenes.map(s => (
              <li key={s.prompt}>
                <p className="guide-scene-prompt">“{s.prompt}”</p>
                <p>{s.why}</p>
                <Link href={studioLink(page.occasion, s.prompt)}>Grow this in 3D →</Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="write">
          <h2 id="write">What to write in your note</h2>
          <ul className="guide-notes">{page.notes.map(n => <li key={n}>“{n}”</li>)}</ul>
        </section>

        <section aria-labelledby="tips">
          <h2 id="tips">Tips to make it personal</h2>
          <ul>{page.tips.map(t => <li key={t}>{t}</li>)}</ul>
        </section>

        <section aria-labelledby="how">
          <h2 id="how">How to send {page.label.toLowerCase()} flowers online</h2>
          <ol className="guide-steps">{steps.map(s => <li key={s.name}><strong>{s.name}.</strong> {s.text}</li>)}</ol>
          <p>Designing is free. Sending takes a pass from ${PLANS.month.usd} ({PLANS.month.php}), paid once with GCash, Maya, QR Ph or PayPal. Not sure which flower to pick? See <Link href={MEANINGS_PATH}>what each flower means</Link>.</p>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq">Questions people ask</h2>
          <div className="faq-list">
            {page.faqs.map(f => <details key={f.question} open><summary>{f.question}</summary><p>{f.answer}</p></details>)}
          </div>
        </section>

        <section aria-labelledby="more">
          <h2 id="more">More flower ideas</h2>
          <ul className="guide-related">{related.map(r => <li key={r.slug}><Link href={occasionPath(r.slug)}>{r.h1}</Link></li>)}</ul>
        </section>
      </article>

      <JsonLd graph={[
        breadcrumbSchema(crumbs),
        { "@type": "WebPage", "@id": url, url, name: page.title, description: page.description, inLanguage: "en", isPartOf: { "@id": `${SITE_URL}/#website` }, about: `${page.label} flowers`, mainEntity: { "@id": `${url}#faq` } },
        { "@type": "HowTo", name: `How to send ${page.label.toLowerCase()} flowers online`, step: steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text })), tool: { "@type": "HowToTool", name: SITE_NAME } },
        { "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: page.faqs.map(f => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) },
      ]} />
    </GuidePage>
  );
}
