import { validateCollage, type Collage } from './collage.ts';
import { validateMusic, type GiftMusic } from './music.ts';
export const gifts = ['roses', 'surprise', 'stars'] as const;
export const palettes = ['blush', 'rouge', 'ivory', 'lavender', 'azure'] as const;
export const moods = ['Just because', 'I love you', 'I’m sorry', 'I miss you', 'Thank you', 'Happy birthday', 'Happy anniversary', 'Let’s celebrate', 'A little encouragement', 'Get well soon', 'Good night',
 'Happy monthsary', 'Happy Valentine’s Day', 'Happy Mother’s Day', 'Happy Father’s Day', 'Congratulations', 'Happy graduation', 'Welcome, little one', 'Happy wedding day', 'Merry Christmas', 'Happy New Year', 'Thinking of you', 'Good luck', 'Farewell'] as const;
export type Occasion = typeof moods[number];
// Who the gift is for. It sets the words around the note (a love note for a partner, a note for a coworker), the
// closing line it starts with, and which occasions come first. Gifts without it read as they always have: from love.
export const recipients = ['partner', 'mom', 'dad', 'friend', 'sibling', 'grandparent', 'child', 'teacher', 'coworker', 'someone'] as const;
export type Recipient = typeof recipients[number];
export const recipientLabels: Record<Recipient, string> = { partner: 'My partner', mom: 'Mom', dad: 'Dad', friend: 'A friend', sibling: 'My sibling', grandparent: 'Grandparent', child: 'My child', teacher: 'Teacher', coworker: 'Coworker', someone: 'Someone else' };
/** The circle someone belongs to: the one you love, family, friends, or people you know through work or school. */
export type Circle = 'love' | 'family' | 'friend' | 'work';
export const circleOf = (r?: Recipient): Circle =>
 r === undefined || r === 'partner' ? 'love' : r === 'mom' || r === 'dad' || r === 'sibling' || r === 'grandparent' || r === 'child' ? 'family' : r === 'friend' || r === 'someone' ? 'friend' : 'work';
const closings: Record<Recipient, string> = { partner: 'With love,', mom: 'Love always,', dad: 'Love always,', sibling: 'Love always,', grandparent: 'Love always,', child: 'Love always,', friend: 'With love,', someone: 'With love,', teacher: 'With gratitude,', coworker: 'Warmly,' };
/** How the note closes before the sender's name, unless they write their own line. */
export const closingFor = (r?: Recipient) => (r ? closings[r] : 'With love,');
/** The words around the note, in the tone the relationship calls for. */
export function giftWords(r?: Recipient) {
 const circle = circleOf(r);
 return {
  /** What the note is called: "love note" for the people you love, "note" for friends and work. */
  note: circle === 'love' || circle === 'family' ? 'love note' : 'note',
  eyebrow: circle === 'love' ? 'A love note & flowers for you' : 'Flowers & a note for you',
  wrapped: circle === 'work' ? 'wrapped with care by' : 'wrapped with love by',
 };
}
// How the note looks. Every field is the sender's choice; gifts without it render as the classic card.
export const notePapers = ['classic', 'cream', 'blush', 'kraft', 'lined', 'midnight'] as const;
export const noteFonts = ['serif', 'script', 'hand', 'sans', 'type'] as const;
export const noteInks = ['auto', 'navy', 'black', 'rose', 'sepia', 'gold'] as const;
export const noteAligns = ['left', 'center', 'right'] as const;
export const noteSizes = ['s', 'm', 'l'] as const;
export type NoteStyle = { paper: typeof notePapers[number]; font: typeof noteFonts[number]; ink: typeof noteInks[number]; align: typeof noteAligns[number]; size: typeof noteSizes[number] };
export const defaultNoteStyle: NoteStyle = { paper: 'classic', font: 'serif', ink: 'auto', align: 'left', size: 'm' };
// The most any pass allows now; each pass's own limit is in plans.ts, and the server holds a gift to it when it's sent.
export const MESSAGE_WORDS_MAX = 7500;
// Gifts sent when passes held more (up to 35,000 words) still open: a link is checked against this, not today's passes.
export const OPENS_WORDS_MAX = 35000;
// Eight characters a word is roomy for real writing, and stops one endless "word" getting past the word limit.
export const MESSAGE_MAX = OPENS_WORDS_MAX * 8;
export const NOTE_LINE_MAX = 80;
// Scripts written without spaces between words (Chinese, Japanese, Thai, Lao, Khmer, Burmese): a whole sentence is one
// run of non-space characters, so each run is split into its real words.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const UNSPACED_ALL = new RegExp(UNSPACED.source, 'gu');
let wordSplitter: Intl.Segmenter | null | undefined;
function unspacedWords(run: string) {
 wordSplitter ??= typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
 if (wordSplitter) { let n = 0; for (const part of wordSplitter.segment(run)) if (part.isWordLike) n++; return Math.max(1, n); }
 // (No word splitter: about two characters a word.)
 return Math.max(1, Math.ceil((run.match(UNSPACED_ALL)?.length ?? 0) / 2));
}
/**
 * The words in a note, as every pass counts them. Never fewer than one per 16 bytes of text, so no single endless "word"
 * (a run of emoji, a pasted blob) can carry more than a note of real words would.
 */
export function countWords(text: string) {
 let words = 0;
 for (const run of text.match(/\S+/g) ?? []) words += UNSPACED.test(run) ? unspacedWords(run) : 1;
 return Math.max(words, Math.ceil(new TextEncoder().encode(text).length / 16));
}
/** Longer notes than this open in the reader; up to here they sit on the card in full. */
export const LONG_NOTE = 1000;
/** The start of a note, ended at a word, for places too small to hold all of it. */
export function noteExcerpt(message: string, length = LONG_NOTE) {
 if (message.length <= length) return message;
 const cut = message.slice(0, length), space = cut.search(/\s\S*$/);
 return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
/** "12 min read", "2.7 hour read": at an unhurried 220 words a minute. */
export function readingTime(words: number) {
 const minutes = Math.max(1, Math.round(words / 220));
 return minutes < 60 ? `${minutes} min read` : `${(minutes / 60).toFixed(1)} hour read`;
}
export type GiftData = { version: 1; gift: typeof gifts[number]; mood: string; to: string; from: string; message: string; bouquet?: typeof palettes[number]; flowers?: string; greeting?: string; signoff?: string; note?: NoteStyle; recipient?: Recipient;
 /** Photos that go with the flowers, kept in the sender's Google Drive (only their IDs are here). */
 collage?: Collage;
 /** A song that plays while it's open: a YouTube video's music, or a song file in the sender's Google Drive. */
 music?: GiftMusic };
// The opening and closing lines the recipient sees. Undefined means the sender never touched them.
export const noteGreeting = (d: Pick<GiftData, 'to' | 'greeting'>) => d.greeting ?? `Dear ${d.to},`;
export const noteSignoff = (d: Pick<GiftData, 'from' | 'signoff' | 'recipient'>) => d.signoff ?? `${closingFor(d.recipient)} ${d.from}`;
function validateNoteStyle(input: unknown): NoteStyle {
 if (!input || typeof input !== 'object') throw new Error('This note style is not supported.');
 const n = input as Record<string, unknown>;
 const pick = <T extends readonly string[]>(list: T, value: unknown) => {
  if (!list.includes(value as string)) throw new Error('This note style is not supported.');
  return value as T[number];
 };
 return { paper: pick(notePapers, n.paper), font: pick(noteFonts, n.font), ink: pick(noteInks, n.ink), align: pick(noteAligns, n.align), size: pick(noteSizes, n.size) };
}
export function validateGift(input: unknown): GiftData {
 if (!input || typeof input !== 'object') throw new Error('This gift link is incomplete.');
 const d = input as Record<string, unknown>;
 if (d.version !== 1 || !gifts.includes(d.gift as typeof gifts[number]) || !moods.includes(d.mood as typeof moods[number])) throw new Error('This gift link is not supported.');
 for (const key of ['to','from','message'] as const) {
  if (typeof d[key] !== 'string' || !(d[key] as string).trim() || (key !== 'message' && (d[key] as string).length > 40)) throw new Error('Add a recipient, your name, and a message to wrap your gift.');
 }
 if ((d.message as string).length > MESSAGE_MAX || ((d.message as string).match(/\S+/g)?.length ?? 0) > OPENS_WORDS_MAX) throw new Error(`Keep your note to ${MESSAGE_WORDS_MAX.toLocaleString('en-US')} words.`);
 if (d.bouquet !== undefined && !palettes.includes(d.bouquet as typeof palettes[number])) throw new Error('This bouquet style is not supported.');
 if (d.recipient !== undefined && !recipients.includes(d.recipient as Recipient)) throw new Error('This gift link is not supported.');
 if (d.flowers !== undefined && (typeof d.flowers !== 'string' || d.flowers.length > 300)) throw new Error('This flower description is not supported.');
 for (const key of ['greeting','signoff'] as const) {
  if (d[key] !== undefined && (typeof d[key] !== 'string' || (d[key] as string).length > NOTE_LINE_MAX)) throw new Error('Keep the opening and closing lines short.');
 }
 const flowers = typeof d.flowers === 'string' ? d.flowers.trim() : '';
 const collage = d.collage !== undefined ? validateCollage(d.collage) : undefined;
 const music = d.music !== undefined ? validateMusic(d.music) : undefined;
 return {version:1,gift:d.gift as GiftData['gift'],mood:d.mood as string,to:(d.to as string).trim(),from:(d.from as string).trim(),message:(d.message as string).trim(),...(d.bouquet !== undefined ? {bouquet:d.bouquet as GiftData['bouquet']} : {}),...(flowers ? {flowers} : {}),...(typeof d.greeting === 'string' ? {greeting:d.greeting.trim()} : {}),...(typeof d.signoff === 'string' ? {signoff:d.signoff.trim()} : {}),...(d.note !== undefined ? {note:validateNoteStyle(d.note)} : {}),...(d.recipient !== undefined ? {recipient:d.recipient as Recipient} : {}),...(collage ? {collage} : {}),...(music ? {music} : {})};
}
export function encodeGift(data: GiftData): string {
 const bytes = new TextEncoder().encode(JSON.stringify(validateGift(data)));
 return btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
// The longest encoded gift: every character of the note can take 3 bytes, the other fields fit in 3,000 (and a full
// photo collage in 9,000 more), and encoding adds a third.
const ENCODED_MAX = Math.ceil((MESSAGE_MAX * 3 + 12000) * 4 / 3);
export function decodeGift(value: string): GiftData {
 if (!value || value.length > ENCODED_MAX || !/^[\w-]+$/.test(value)) throw new Error('This gift link is damaged. Ask the sender for a fresh link.');
 try {
  const base = value.replaceAll('-','+').replaceAll('_','/');
  const binary = atob(base.padEnd(Math.ceil(base.length / 4) * 4,'='));
  return validateGift(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,c=>c.charCodeAt(0)))));
 } catch { throw new Error('This gift link is damaged. Ask the sender for a fresh link.'); }
}
