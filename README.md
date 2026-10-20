# Aphrodite — a little love, in flowers

A hackathon prototype for thoughtful digital gifting. Created in Full Stack Production/love-gift.

## Run locally

Requires Node 22.13+ and npm.

```sh
npm install
npm run dev -- --port 3017
```

Open http://localhost:3017. Run `npx tsc --noEmit` for type checks, `node --test scripts/gift.test.mjs` for gift-link validation, and `npm run build` for a production build.

## Working today

- An Aegean-blue landing page with a floating glass navigation bar, a live 3D hero (type a description and the bouquet re-colors as you type), an example gift, and a three-step composer.
- Free-form prompts are read against a vocabulary (`lib/lexicon.ts`, about 1,200 entries incl. plural forms, with typo tolerance) into a scene recipe (`lib/flower-spec.ts`): 7 flower shapes plus ~25 more flower names mapped onto the nearest shape; colors and shades; 6 settings (bouquet, glass vase, pond, waterfall, meadow, single stem); sky (day, dawn, sunset, moonlit night); weather (rain with splashes, clouds, snow, mist); effects (fireflies, shimmer, stars, hearts, petals); creatures (toad, 8 bird species, butterflies, koi); “flowing” motion; and a feeling that sets light, backdrop and note. Deterministic local parsing, not an AI service, so a recipient’s link regrows exactly what the sender saw. Grow it by adding words to the lexicon and builders in `components/three/`.
- Personal names, five occasions (including “I’m sorry”), and editable note suggestions.
- Sender and recipient email fields with validation. Email addresses stay out of the gift URL.
- Rendering (`components/three/environment.ts`, `water.ts`): a shader sky dome (gradient, sun or moon with corona, procedural twinkling stars), ground and fog that share one haze color so land meets sky without a seam, planar-reflection water with ripple distortion, Fresnel and sun glints, and a post stack of ambient occlusion (desktop hero only), highlight-only bloom, grading, vignette and grain. The sun or moon in the sky also drives the key light. The camera fits each scene's width to the canvas shape.
- Three GPU-rendered, draggable gifts. The bouquet is fully procedural (`components/three/`): spiral rose heads built from cupped, edge-rolled petals with velvet sheen and vein textures, compound leaves, baby’s breath, layered tissue wrap and a satin bow, lit by a studio environment with soft shadows. The hero stages it on a marble pedestal with drifting petals. No image assets are downloaded.
- Recipient reveal with personal names, message, replay, reduced-motion preference, and optional gentle motion.
- Copyable gift links with Unicode-safe payloads and strict input limits.
- An addressed email draft via `mailto:`. The sender reviews and sends it in their own email application; their supplied email is included as a reply contact in the message, and does not override the account used by the email application.
- WebMCP `configure_gift` stages the same visible form; it never sends anything.

## Scope and limitations

This is a frontend prototype, not a production payment or email system. Digital gifts are free. Paid gifts and automatic email delivery are not connected. There is no account database, purchase, order fulfillment, or delivery tracking. Names and notes are encoded, not encrypted, inside the URL fragment. Anyone who has a link and site access can read it. Links do not expire and cannot be revoked. Do not put confidential information in demo links. Browser/device GPU support varies; Three.js requires WebGL 2 and falls back to still artwork or an icon if initialization fails. Artwork and interactive gifts have different, deliberately stylized rendering styles.

The Sites preview is owner-private by default. A gift link does not grant site access. Review access before a recipient or judge demonstration. Localhost links only work on the device running the app.

## Stack

React 19, TypeScript, Vinext/Vite, Three.js, Radix UI, Tailwind. The starter includes unused optional server capabilities; no application database or credentials are required by this prototype. Hosting identity lives in `.openai/hosting.json`. Keep `.env` files untracked.

## Next implementation phase

1. Store gifts with random, unguessable IDs, expiration and deletion controls; keep personal content out of URLs.
2. Add server-side email delivery with a verified sending domain, consent, rate limits, and delivery failure handling.
3. Add a payment provider's hosted checkout in test mode. Validate prices on the server and fulfill only after signature-verified webhook events; use idempotency. Real products require merchant and fulfillment integrations.
4. Make recipient routes intentionally shareable, separate from creator accounts.
5. Test older phones, reduced motion, screen readers, device GPU failures, and slow connections before promising broad compatibility.

See HACKATHON.md for the pitch and a demo script.
