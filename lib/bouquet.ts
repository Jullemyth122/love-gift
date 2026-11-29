import { closingFor, type GiftData } from "./gift.ts";

export const bouquetNames = {
  blush: "Blush roses · a soft little love",
  rouge: "Red roses · a wholehearted love",
  ivory: "Ivory roses · a quiet kind of love",
  lavender: "Lavender roses · a love like no other",
  azure: "Ocean roses · a love as deep as the sea",
} as const;
export type BouquetPalette = keyof typeof bouquetNames;

export function bouquetFromPrompt(prompt: string): BouquetPalette {
  const colors: Record<string, BouquetPalette> = {
    red: "rouge", crimson: "rouge", burgundy: "rouge", rouge: "rouge",
    white: "ivory", cream: "ivory", ivory: "ivory",
    purple: "lavender", lilac: "lavender", lavender: "lavender",
    pink: "blush", blush: "blush", peach: "blush",
    blue: "azure", azure: "azure", ocean: "azure", sea: "azure", navy: "azure",
  };
  const match = prompt.toLowerCase().match(/\b(red|crimson|burgundy|rouge|white|cream|ivory|purple|lilac|lavender|pink|blush|peach|blue|azure|ocean|sea|navy)\b/);
  return match ? colors[match[1]] : "blush";
}

export function createEmailDraft({ gift, link, senderEmail, recipientEmail }: {
  gift: GiftData; link: string; senderEmail: string; recipientEmail: string;
}): string {
  const sender = senderEmail.trim();
  const recipient = recipientEmail.trim();
  const validEmail = (value: string) => value.length <= 254 && /^[^\s@,;<>?&#]+@[^\s@,;<>?&#]+\.[^\s@,;<>?&#]+$/.test(value);
  if (!validEmail(sender) || !validEmail(recipient)) throw new Error("Add a valid email address for you and your recipient.");
  const subject = `A few flowers, just for you, ${gift.to}`;
  const body = `Hi ${gift.to},\n\nI made you a little something. Your flowers and a note from me are waiting here:\n\n${link}\n\n${closingFor(gift.recipient)}\n${gift.from}\n${sender}\n\nMade with Aphrodite`;
  return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function createGmailDraft({ gift, link, senderEmail, recipientEmail }: {
  gift: GiftData; link: string; senderEmail?: string; recipientEmail?: string;
}): string {
  const sender = (senderEmail ?? "").trim();
  const recipient = (recipientEmail ?? "").trim();
  const subject = `A few flowers, just for you, ${gift.to}`;
  const signoff = sender ? `${gift.from}\n${sender}` : gift.from;
  const body = `Hi ${gift.to},\n\nI made you a little something. Your flowers and a note from me are waiting here:\n\n${link}\n\n${closingFor(gift.recipient)}\n${signoff}\n\nMade with Aphrodite`;
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
     ...(recipient ? { to: recipient } : {}),
    su: subject,
    body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}
