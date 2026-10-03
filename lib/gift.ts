export const gifts = ['roses', 'surprise', 'stars'] as const;
export const moods = ['Just because', 'A little encouragement', 'Let’s celebrate', 'I miss you'] as const;
export type GiftData = { version: 1; gift: typeof gifts[number]; mood: string; to: string; from: string; message: string };
export function validateGift(input: unknown): GiftData {
 if (!input || typeof input !== 'object') throw new Error('This gift link is incomplete.');
 const d = input as Record<string, unknown>;
 if (d.version !== 1 || !gifts.includes(d.gift as typeof gifts[number]) || !moods.includes(d.mood as typeof moods[number])) throw new Error('This gift link is not supported.');
 for (const key of ['to','from','message'] as const) {
  if (typeof d[key] !== 'string' || !(d[key] as string).trim() || (d[key] as string).length > (key === 'message' ? 500 : 40)) throw new Error('Add a recipient, your name, and a message to wrap your gift.');
 }
 return {version:1,gift:d.gift as GiftData['gift'],mood:d.mood as string,to:(d.to as string).trim(),from:(d.from as string).trim(),message:(d.message as string).trim()};
}
export function encodeGift(data: GiftData): string {
 const bytes = new TextEncoder().encode(JSON.stringify(validateGift(data)));
 return btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decodeGift(value: string): GiftData {
 if (!value || value.length > 6000 || !/^[\w-]+$/.test(value)) throw new Error('This gift link is damaged. Ask the sender for a fresh link.');
 try {
  const base = value.replaceAll('-','+').replaceAll('_','/');
  const binary = atob(base.padEnd(Math.ceil(base.length / 4) * 4,'='));
  return validateGift(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,c=>c.charCodeAt(0)))));
 } catch { throw new Error('This gift link is damaged. Ask the sender for a fresh link.'); }
}
