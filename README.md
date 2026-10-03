# Bloom, with love

A hackathon prototype for thoughtful digital gifting. Created in Full Stack Production/love-gift.

## Run locally

Requires Node 22.13+ and npm.

```sh
npm install
npm run dev -- --port 3017
```

Open http://localhost:3017. Run `npx tsc --noEmit` for type checks, `node --test scripts/gift.test.mjs` for gift-link validation, and `npm run build` for a production build.

## Working today

- Responsive gift studio with four intentions and message suggestions.
- Three GPU-rendered, draggable gifts: a stylized rose bouquet, ribbon-wrapped gift box, and golden star.
- Original bouquet artwork for the default studio and no-WebGL fallback.
- Recipient reveal with personal names, message, replay, reduced-motion preference, and optional gentle motion.
- Copyable gift links with Unicode-safe payloads and strict input limits.
- Email draft via `mailto:`. The sender reviews and sends it in their own email application.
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
