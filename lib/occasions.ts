// The occasions a gift can be for, in the order that suits who it's for, and a first line to start each note from.
import { circleOf, moods, type Circle, type Occasion, type Recipient } from "./gift.ts";

/**
 * A starting line for each occasion: `love` for a partner, `warm` for anyone else (family, friends, work), so a note to
 * Mom never opens with "my love". Where one line suits everyone, both are the same.
 */
export const starterLines: Record<Occasion, { love: string; warm: string }> = {
  "Just because": {
    love: "No special occasion. Just a little reminder that my world is more beautiful with you in it.",
    warm: "No special reason. I just wanted you to know how much you mean to me.",
  },
  "I love you": {
    love: "In a world full of everyone, I’m so glad I found you. I love you, today and every day after.",
    warm: "I don’t say it often enough: I love you, and I’m so lucky to have you.",
  },
  "I’m sorry": {
    love: "I got it wrong, and I’m sorry. You matter more to me than being right. These are for you, with all my heart.",
    warm: "I got it wrong, and I’m sorry. You mean more to me than being right.",
  },
  "I miss you": {
    love: "If these flowers could give you a hug, they would. Until then, here’s a little piece of my heart.",
    warm: "Missing you lots. These are a little hello until I see you again.",
  },
  "Thank you": {
    love: "Thank you for everything you do, the things everyone sees and the things nobody does. I notice, and I’m so grateful for you.",
    warm: "Thank you for everything you do, the things everyone sees and the things nobody does. I notice, and I’m so grateful for you.",
  },
  "Happy birthday": {
    love: "Happy birthday! Here’s to another year of you, and everything that makes you wonderful.",
    warm: "Happy birthday! Here’s to another year of you, and everything that makes you wonderful.",
  },
  "Happy anniversary": {
    love: "Another year, and I’d still choose you every single time. Happy anniversary, my love.",
    warm: "Happy anniversary! Here’s to all the years behind you and all the good ones still to come.",
  },
  "Let’s celebrate": {
    love: "Look at you. I’m so proud of you and everything it took to get here. These are for you.",
    warm: "Look at you. I’m so proud of you and everything it took to get here. These are for you.",
  },
  "A little encouragement": {
    love: "One day at a time, my love. I believe in you, and I’m right here beside you.",
    warm: "One day at a time. I believe in you, and I’m right here cheering you on.",
  },
  "Get well soon": {
    love: "Rest, heal, and take all the time you need. Sending you all my love until you’re back on your feet.",
    warm: "Rest, heal, and take all the time you need. Thinking of you and wishing you well.",
  },
  "Good night": {
    love: "Sleep well, my love. I’ll be thinking of you until morning.",
    warm: "Good night! Sleep well and sweet dreams.",
  },
  "Happy monthsary": {
    love: "Happy monthsary, love. Another month of you, and I’m still falling.",
    warm: "Happy monthsary! Wishing you both many more happy months together.",
  },
  "Happy Valentine’s Day": {
    love: "Happy Valentine’s Day to my favorite person. Every day with you feels like this one.",
    warm: "Happy Valentine’s Day! Sending you a little love, because you deserve all of it.",
  },
  "Happy Mother’s Day": {
    love: "Happy Mother’s Day! Thank you for every bit of love you give, every single day.",
    warm: "Happy Mother’s Day! Thank you for every bit of love you’ve given me. I hope today gives some of it back.",
  },
  "Happy Father’s Day": {
    love: "Happy Father’s Day! Thank you for being the steady, loving heart of our home.",
    warm: "Happy Father’s Day! Thank you for always being there: for the advice, the patience, and the love.",
  },
  "Congratulations": {
    love: "Congratulations, love! You worked so hard for this, and I couldn’t be prouder of you.",
    warm: "Congratulations! You worked so hard for this, and I couldn’t be prouder of you.",
  },
  "Happy graduation": {
    love: "Happy graduation, love! Look how far you’ve come. I’m so proud to be beside you.",
    warm: "Happy graduation! Look how far you’ve come. The world is lucky to have you.",
  },
  "Welcome, little one": {
    love: "Welcome to the world, little one. Our hearts just got so much bigger.",
    warm: "Welcome to the world, little one! Congratulations on your beautiful new addition.",
  },
  "Happy wedding day": {
    love: "Happy wedding day, my love. I’d choose you again in every lifetime.",
    warm: "Congratulations on your wedding day! Wishing you a lifetime of love and laughter together.",
  },
  "Merry Christmas": {
    love: "Merry Christmas, my love. You’re the best gift I could ever ask for.",
    warm: "Merry Christmas! Wishing you a season full of warmth, rest and joy.",
  },
  "Happy New Year": {
    love: "Happy New Year, love. Here’s to another year of us.",
    warm: "Happy New Year! Wishing you a year full of good things.",
  },
  "Thinking of you": {
    love: "Thinking of you today and sending you all my love. I’m here, whenever you need me.",
    warm: "Thinking of you and sending you strength. I’m here, whenever you need me.",
  },
  "Good luck": {
    love: "Good luck, love! You’re more ready than you know, and I’m cheering for you all the way.",
    warm: "Good luck! You’re more ready than you know, and I’m cheering for you all the way.",
  },
  "Farewell": {
    love: "Distance won’t change a thing. I’ll miss you every day until I see you again.",
    warm: "Farewell, and good luck on your next adventure! You’ll be missed.",
  },
};

/** The line to start from for this occasion and person. */
export const starterLine = (occasion: Occasion, recipient?: Recipient) => starterLines[occasion][circleOf(recipient) === "love" ? "love" : "warm"];

/** The occasions that come first for each circle; the rest follow under "More occasions". */
const firstFor: Record<Circle, Occasion[]> = {
  love: ["Just because", "I love you", "Happy anniversary", "Happy monthsary", "I miss you", "I’m sorry", "Happy birthday", "Happy Valentine’s Day", "Good night"],
  family: ["Just because", "Happy birthday", "Thank you", "I miss you", "Get well soon", "Congratulations", "Merry Christmas", "I love you", "Thinking of you"],
  friend: ["Just because", "Happy birthday", "Congratulations", "Thank you", "I miss you", "A little encouragement", "Get well soon", "Good luck", "Thinking of you"],
  work: ["Thank you", "Congratulations", "Happy birthday", "Good luck", "Farewell", "Get well soon", "Happy graduation", "Merry Christmas", "Thinking of you"],
};
/** A few people have occasions of their own that belong right at the front. */
const ownFor: Partial<Record<Recipient, Occasion[]>> = {
  mom: ["Happy Mother’s Day"], dad: ["Happy Father’s Day"], child: ["Happy graduation"], teacher: ["Thank you", "Happy graduation"],
  partner: ["I love you"],
};
/** How many occasions show before "More occasions". */
export const FIRST_OCCASIONS = 9;

/** Every occasion, the most fitting for this person first. */
export function occasionsFor(recipient?: Recipient): Occasion[] {
  return [...new Set([...(recipient ? ownFor[recipient] ?? [] : []), ...firstFor[circleOf(recipient)], ...moods])];
}
