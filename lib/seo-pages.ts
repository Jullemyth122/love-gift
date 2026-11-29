// The guide pages search engines and AI answer engines read: one page per occasion or person (/flowers/<slug>) and a
// flower meanings guide (/flower-meanings). Everything here is shown on the page it belongs to, and the same words feed
// that page's structured data, the sitemap and /llms.txt, so none of them can say more than the page does.
// Every scene prompt is checked by scripts/seo.test.mjs to grow a real flower in the studio.
import type { Occasion } from "./gift.ts";
import { PLANS } from "./plans.ts";

export type QA = { question: string; answer: string };
export type Scene = { prompt: string; why: string };

export type OccasionPage = {
  slug: string;
  /** The <title>, before " | Aphrodite"; at most 60 characters, so the part that matters always shows in results. */
  title: string;
  /** The search result snippet; at most 160 characters. */
  description: string;
  /** What the hub and related links call it. */
  label: string;
  h1: string;
  /** The first paragraph: a direct, quotable answer to what someone searching for this wants to know. */
  answer: string;
  /** The studio's occasion this page opens with. */
  occasion: Occasion;
  scenes: Scene[];
  /** Short lines to start a love note with. */
  notes: string[];
  tips: string[];
  faqs: QA[];
  related: string[];
};

const { month } = PLANS;
const price = `$${month.usd} (${month.php})`;

export const occasionPages: OccasionPage[] = [
  {
    slug: "for-girlfriend",
    title: "Digital Flowers for Your Girlfriend",
    description: "Send your girlfriend a 3D bouquet of digital flowers with a love note, by link. Ideas for what flowers to choose and what to write.",
    label: "For your girlfriend",
    h1: "Digital flowers for your girlfriend",
    answer: "The best digital flowers for a girlfriend are the ones that show you know her: her favorite flower or color, a scene from a memory you share, and a short note in your own words. On Aphrodite you describe them, watch them grow in 3D, and send her a private link she can open on her phone.",
    occasion: "I love you",
    scenes: [
      { prompt: "Two dozen deep red roses at sunset with floating hearts", why: "The classic. Red roses say romantic love, and the sunset makes it feel like an evening together." },
      { prompt: "Soft pink peonies in a glass vase with butterflies", why: "Gentle and sweet. Pink reads as affection and admiration, and peonies feel lush and a little luxurious." },
      { prompt: "A single white rose under the stars with fireflies", why: "Quiet and intimate. One stem says you mean it, and a night sky makes it feel like a secret just for her." },
    ],
    notes: [
      "I was thinking about you, so I grew you a garden.",
      "You make ordinary days feel like this.",
      "For the girl who makes my world softer.",
    ],
    tips: [
      "Name her favorite flower. If you don't know it, pink peonies or red roses are a safe, lovely choice.",
      "Add a detail only you would know: the place you met, the color of her favorite dress, the time of day she texts you.",
      "Keep the note short and specific. One true sentence beats a long poem.",
    ],
    faqs: [
      { question: "What flowers should I send my girlfriend?", answer: "Red roses for romance, pink peonies or tulips for sweetness, and her own favorite flower above all. If she loves a color, name it: Aphrodite grows the flowers in the color you describe." },
      { question: "Is sending digital flowers to a girlfriend romantic?", answer: "Yes, when it's personal. A digital bouquet arrives instantly, never wilts while the link is open, and carries a note in your words. It's a lovely surprise on its own or alongside a real date." },
      { question: "Can I send my girlfriend flowers online without her address?", answer: "Yes. A digital bouquet is a private link, so you can send it by text, chat or email. She opens it in her browser with nothing to install." },
    ],
    related: ["monthsary", "anniversary", "long-distance", "i-miss-you"],
  },
  {
    slug: "for-boyfriend",
    title: "Digital Flowers for Your Boyfriend",
    description: "Yes, flowers for him. Send your boyfriend a 3D bouquet and a love note by link, with ideas for flowers and words he'll actually love.",
    label: "For your boyfriend",
    h1: "Digital flowers for your boyfriend",
    answer: "Flowers for a boyfriend work best when they're bold and a little playful: sunflowers, deep red roses or a lotus pond, in a scene that feels like him. Aphrodite grows them in 3D from your description and sends them with your love note, so he gets a surprise he can turn, zoom and keep opening.",
    occasion: "I love you",
    scenes: [
      { prompt: "Bright sunflowers in a meadow at golden hour", why: "Warm and cheerful without being too frilly. Sunflowers say loyalty and admiration." },
      { prompt: "Deep red roses by moonlight with fireflies", why: "Romantic but moody, which suits a late-night message." },
      { prompt: "Lotus flowers on a still pond with koi fish", why: "Calm and a little unexpected, for the boyfriend who has everything." },
    ],
    notes: [
      "Nobody ever sends you flowers, so here you go.",
      "Proud of you, today and always.",
      "You're my favorite person to talk to.",
    ],
    tips: [
      "Lean on color and setting rather than lots of flowers: a single bold color in a big landscape feels striking.",
      "Use your inside jokes in the note. Flowers plus humor is hard to beat.",
      "Send it on an ordinary day. Men rarely get flowers, so it lands even harder without an occasion.",
    ],
    faqs: [
      { question: "Is it weird to send flowers to a boyfriend?", answer: "Not at all. Most men rarely receive flowers, which is exactly why it means so much. Sunflowers, deep red roses or a calm lotus pond all feel right for him." },
      { question: "What flowers do guys like?", answer: "Bold, simple choices tend to land best: sunflowers, deep red roses, orchids or a single striking color. A scene he loves, like a sunset or a night sky, matters as much as the flower." },
      { question: "How do I send my boyfriend digital flowers?", answer: "Describe the flowers on Aphrodite, write your note, and wrap the gift. You get a private link to send him by text, chat or email." },
    ],
    related: ["for-girlfriend", "long-distance", "birthday", "good-night"],
  },
  {
    slug: "long-distance",
    title: "Long-Distance Relationship Gift: 3D Flowers",
    description: "A long-distance relationship gift that arrives instantly: a 3D bouquet and love note by link, in any time zone. Ideas for what to send and say.",
    label: "Long-distance love",
    h1: "A long-distance relationship gift that arrives tonight",
    answer: "A good long-distance relationship gift arrives on time, wherever they are, and feels like you're in the room. Digital flowers do both: you send a link, and it opens in their browser in any country, as a 3D bouquet with your love note. No shipping, no customs, no wilted petals.",
    occasion: "I miss you",
    scenes: [
      { prompt: "Lavender tulips by moonlight with fireflies", why: "Lavender reads as longing and devotion, and moonlight matches a late-night call across time zones." },
      { prompt: "Pink cherry blossoms at sunrise", why: "Set it at their morning so it greets them when they wake up." },
      { prompt: "Blue forget-me-nots in a meadow with butterflies", why: "The name says it all: don't forget me." },
    ],
    notes: [
      "Same moon, different skies. I'm looking at it too.",
      "Counting the days until I can hand you real ones.",
      "Distance means so little when you mean so much.",
    ],
    tips: [
      "Match their time of day: a sunrise scene for their morning, stars for their night.",
      "Mention the next time you'll see each other. Something to look forward to is the best part of the gift.",
      "Send it right before a call so you can watch them open it.",
    ],
    faqs: [
      { question: "What is a good gift for a long-distance relationship?", answer: "Something that arrives instantly and feels personal: a digital bouquet with a love note, a scheduled video call, a shared playlist, or a letter. Digital flowers work in any country and time zone, with nothing to ship." },
      { question: "Can I send flowers to someone in another country?", answer: "Yes. A digital bouquet is a link, so it reaches anyone with a phone or computer, anywhere in the world, the moment you send it." },
      { question: "How do I make my long-distance partner feel loved?", answer: "Small, regular gestures matter most: good morning and good night messages, surprises on ordinary days, and remembering the little things. Flowers with a note that mentions your next visit are a sweet way to say it." },
    ],
    related: ["i-miss-you", "good-night", "for-girlfriend", "monthsary"],
  },
  {
    slug: "monthsary",
    title: "Monthsary Gift Ideas: Digital Flowers & a Love Note",
    description: "Monthsary gift ideas for every month together: send a 3D bouquet and a love note by link. Flower ideas and what to write for your monthsary.",
    label: "Monthsary",
    h1: "Monthsary gift ideas that feel new every month",
    answer: "A monthsary is the monthly anniversary of a relationship, celebrated on the same date each month, especially in the Philippines. A sweet monthsary gift doesn't have to be expensive: a digital bouquet with a love note is quick to make, different every month, and lands right on the day.",
    occasion: "Happy monthsary",
    scenes: [
      { prompt: "Rose gold peonies and red roses with floating hearts", why: "A celebration look for a milestone month like the 6th or 11th." },
      { prompt: "Sampaguita and white roses in a glass vase", why: "Sampaguita, the Philippine national flower, stands for faithful love." },
      { prompt: "Pink tulips in a meadow with butterflies", why: "Light and happy, for an easy monthly surprise." },
    ],
    notes: [
      "Happy monthsary! Another month of choosing you.",
      "One more month, one more reason I'm grateful.",
      "Month by month, I keep falling for you.",
    ],
    tips: [
      "Change one thing each month: a new flower, a new color or a new setting, so every monthsary feels different.",
      "Count it in the note: \"Happy 7th monthsary\" makes it feel personal.",
      "Recreate a moment from that month, like a rainy day you spent together or a sunset you watched.",
    ],
    faqs: [
      { question: "What is a monthsary?", answer: "A monthsary is the monthly anniversary of a couple's relationship, celebrated on the same day each month. It's especially popular in the Philippines, where couples mark each month until their first anniversary and often beyond." },
      { question: "What is a good monthsary gift?", answer: "Something thoughtful and easy to vary every month: flowers, a love letter, a favorite meal or a small surprise. A digital bouquet with a note costs little, arrives on the day, and can look different every time." },
      { question: "How can I send monthsary flowers cheaply?", answer: `Designing on Aphrodite is free, and sending takes a pass from ${price}, which covers many gifts. The 3 month pass is made for monthsaries.` },
    ],
    related: ["anniversary", "for-girlfriend", "for-boyfriend", "valentines-day"],
  },
  {
    slug: "anniversary",
    title: "Anniversary Flowers Online: A 3D Bouquet",
    description: "Send anniversary flowers online as a 3D bouquet with a love note. Ideas by year, flower meanings, and what to write for your anniversary.",
    label: "Anniversary",
    h1: "Anniversary flowers, grown from your story",
    answer: "Anniversary flowers mean the most when they recall your story: the flowers from your first date, the color of the wedding, or the place you met. Aphrodite grows that scene in 3D from your words and sends it with a love note, so your anniversary bouquet looks like your relationship, not a florist's catalog.",
    occasion: "Happy anniversary",
    scenes: [
      { prompt: "Red roses and white lilies at sunset with lovebirds", why: "Red for passion, white for devotion, and lovebirds for the two of you." },
      { prompt: "Ivory roses and peonies in a glass vase with falling petals", why: "Soft and elegant, like a wedding bouquet remembered." },
      { prompt: "Deep red roses by a waterfall under the stars", why: "Grand and romantic for a big year." },
    ],
    notes: [
      "Happy anniversary to my favorite person.",
      "Every year with you is my favorite year.",
      "Thank you for choosing me, again and again.",
    ],
    tips: [
      "Recreate a memory: the flowers from your first date, or the evening you met.",
      "Mention a moment from this past year. It shows you were paying attention.",
      "Pair it with a plan: \"Dinner's at eight\" turns the bouquet into the start of the day.",
    ],
    faqs: [
      { question: "What flowers are best for an anniversary?", answer: "Red roses for passion, white roses or lilies for devotion, and peonies for a happy marriage. The most meaningful choice is often the flower from your wedding or first date." },
      { question: "Are there anniversary flowers for each year?", answer: "Traditionally yes: carnations for the first year, lily of the valley for the second, sunflowers for the third, hydrangeas for the fourth and daisies for the fifth are common choices. Lists vary, so pick the one that feels like you." },
      { question: "Can I send anniversary flowers on the same day?", answer: "Yes. A digital bouquet arrives the moment you send the link, so it's never late, even if you remember at midnight." },
    ],
    related: ["monthsary", "valentines-day", "for-girlfriend", "for-boyfriend"],
  },
  {
    slug: "birthday",
    title: "Birthday Flowers Online: Send a 3D Bouquet",
    description: "Send birthday flowers online in minutes: a colorful 3D bouquet and a birthday message by link. Birthday flower ideas and wishes to write.",
    label: "Birthday",
    h1: "Birthday flowers that arrive right on time",
    answer: "Birthday flowers should be bright, joyful and a little over the top: sunflowers, gerberas, tulips and a rainbow of color. With Aphrodite you can send a 3D birthday bouquet by link in a few minutes, with confetti or butterflies and a birthday message, so it arrives exactly when the day starts.",
    occasion: "Happy birthday",
    scenes: [
      { prompt: "A rainbow bouquet of gerberas and tulips with confetti", why: "As festive as a party, and every color at once." },
      { prompt: "Twenty one yellow sunflowers in a meadow", why: "Match the number to their age (up to 21) for a fun detail." },
      { prompt: "Pink and orange roses in a glass vase with butterflies", why: "Warm and cheerful, a safe pick for family or friends." },
    ],
    notes: [
      "Happy birthday! The world got lucky the day you arrived.",
      "Another year of you. Lucky us.",
      "Make a wish. I already got mine: you.",
    ],
    tips: [
      "Send it at midnight in their time zone to be the first to say happy birthday.",
      "Bright colors read as celebration: say \"rainbow\" or \"bright colors\".",
      "Add a birthday memory to the note, like last year's cake disaster.",
    ],
    faqs: [
      { question: "What flowers are good for a birthday?", answer: "Bright, cheerful flowers: sunflowers, gerberas, tulips, daisies and mixed rainbow bouquets. Their birth month flower is a thoughtful touch too." },
      { question: "Can I send birthday flowers online the same day?", answer: "Yes. A digital bouquet is sent as a link, so it arrives instantly, even on the day itself or at midnight." },
      { question: "What should I write on birthday flowers?", answer: "Something short and personal: a wish for their year, a memory you share, or why you're glad they were born. One honest line is enough." },
    ],
    related: ["congratulations", "for-girlfriend", "mothers-day", "thank-you"],
  },
  {
    slug: "valentines-day",
    title: "Valentine's Day Flowers Online: 3D Roses",
    description: "Valentine's Day flowers online: send 3D roses and a love note by link on February 14. Romantic flower ideas and Valentine's messages.",
    label: "Valentine's Day",
    h1: "Valentine's Day flowers, without the delivery rush",
    answer: "Valentine's Day is February 14, the busiest day of the year for flowers, when prices peak and deliveries run late. Digital Valentine's flowers skip all of that: you design a 3D bouquet of roses with a love note and send the link the moment you want it to arrive.",
    occasion: "Happy Valentine’s Day",
    scenes: [
      { prompt: "Two dozen red roses with floating hearts", why: "Exactly what Valentine's Day should look like." },
      { prompt: "Pink and red tulips at sunset with lovebirds", why: "Romantic, with a softer touch than roses." },
      { prompt: "Red roses in the snow under the stars", why: "Winter magic for a February evening." },
    ],
    notes: [
      "Be my Valentine, this year and every year.",
      "I'd choose you in every lifetime.",
      "You're the best thing that ever happened to me.",
    ],
    tips: [
      "Send it first thing on February 14 so it's the first message of the day.",
      "Pair digital flowers with a real date: the link can say where to meet.",
      "Red means romance, pink means sweetness. Mix them if you can't choose.",
    ],
    faqs: [
      { question: "What flowers are traditional for Valentine's Day?", answer: "Red roses are the classic Valentine's Day flower and stand for romantic love. Pink roses, red tulips and orchids are popular alternatives." },
      { question: "Can I send Valentine's flowers if I forgot to order?", answer: "Yes. A digital bouquet is ready in minutes and arrives by link instantly, so it's never too late on February 14." },
      { question: "Are digital flowers a good Valentine's gift?", answer: "They're a lovely gift on their own for a long-distance partner, and a sweet surprise in the morning before a date for everyone else. They also stay open to revisit after real flowers would wilt." },
    ],
    related: ["for-girlfriend", "for-boyfriend", "anniversary", "long-distance"],
  },
  {
    slug: "sorry",
    title: "I'm Sorry Flowers: Send an Apology Bouquet",
    description: "Say I'm sorry with flowers: send an apology bouquet in 3D with a heartfelt note, by link. What flowers mean sorry and what to write.",
    label: "I'm sorry",
    h1: "I'm sorry flowers, with words that mean it",
    answer: "The flowers that say sorry best are soft and sincere: white roses or tulips for peace, pink for gentle affection, and quiet settings like rain or dawn. The note matters most. Own what happened, say you're sorry plainly, and say what you'll do differently. Aphrodite sends both together by link.",
    occasion: "I’m sorry",
    scenes: [
      { prompt: "White tulips in the rain", why: "White asks for peace, and rain sets a quiet, honest tone." },
      { prompt: "Soft pink roses at dawn with a white dove", why: "A gentle new start: dawn, and a dove for peace." },
      { prompt: "A single white rose in a glass vase", why: "Simple and humble. No grand gesture, just sincerity." },
    ],
    notes: [
      "I got it wrong, and I'm sorry.",
      "You matter more to me than being right.",
      "I'm sorry. I'm listening, and I'll do better.",
    ],
    tips: [
      "Don't add excuses. \"I'm sorry I...\" is stronger than \"I'm sorry, but...\".",
      "Keep the scene calm: soft colors, gentle weather, no confetti.",
      "Give them space. The link stays open, so they can open it when they're ready.",
    ],
    faqs: [
      { question: "What flowers say I'm sorry?", answer: "White roses and white tulips are traditional apology flowers because white stands for peace and sincerity. Pink roses add gentle affection, and purple hyacinths are an old symbol of asking for forgiveness." },
      { question: "Do apology flowers actually work?", answer: "Flowers open the door, but the words do the work. Pair them with a sincere note that names what happened and what you'll change." },
      { question: "How do I send apology flowers online?", answer: "Describe the flowers on Aphrodite, write your apology in the note, and send the private link by message or email. They can open it whenever they're ready." },
    ],
    related: ["i-miss-you", "for-girlfriend", "for-boyfriend", "thank-you"],
  },
  {
    slug: "i-miss-you",
    title: "I Miss You Flowers: Send a Bouquet Online",
    description: "Send I miss you flowers online: a 3D bouquet and a heartfelt note by link, wherever they are. Flowers that say I miss you and what to write.",
    label: "I miss you",
    h1: "I miss you flowers, sent across the distance",
    answer: "Flowers that say I miss you are soft and a little wistful: lavender, forget-me-nots, tulips and moonlit scenes. A digital bouquet reaches them the moment you miss them, wherever they are, with a short note that tells them so.",
    occasion: "I miss you",
    scenes: [
      { prompt: "Lavender tulips in a glass vase", why: "Lavender carries a sense of longing and devotion." },
      { prompt: "Blue forget-me-nots by moonlight", why: "Forget-me-nots are the flower of remembrance." },
      { prompt: "White lilies on a moonlit pond with fireflies", why: "Still and dreamy, like thinking of someone late at night." },
    ],
    notes: [
      "If these flowers could hug you, they would.",
      "Everything reminds me of you today.",
      "Missing you is my least favorite hobby.",
    ],
    tips: [
      "Mention something small you miss: their laugh, their coffee order, their bad jokes.",
      "Night scenes feel like longing: try moonlight, stars or mist.",
      "Say when you'll see them next, if you know.",
    ],
    faqs: [
      { question: "What flower means I miss you?", answer: "Forget-me-nots are the classic flower of remembrance and missing someone. Lavender, purple tulips and zinnias are also associated with longing and thinking of someone far away." },
      { question: "How do I tell someone I miss them in a cute way?", answer: "Send something they can see and keep: a digital bouquet with a short, specific note about what you miss. Small details feel bigger than big words." },
      { question: "Can I send I miss you flowers to another country?", answer: "Yes. Digital flowers are a link, so they arrive instantly anywhere in the world." },
    ],
    related: ["long-distance", "good-night", "for-girlfriend", "for-boyfriend"],
  },
  {
    slug: "good-night",
    title: "Good Night Flowers: A Sweet Dreams Message",
    description: "Send good night flowers: a glowing 3D night scene with a sweet dreams message, by link. Cute good night ideas for someone you love.",
    label: "Good night",
    h1: "Good night flowers for sweet dreams",
    answer: "A good night message with flowers is a soft way to end someone's day: a glowing night scene with lilies, stars and fireflies, and a few words to sleep on. Aphrodite night scenes glow in the dark, so they look lovely opened in bed on a phone.",
    occasion: "Good night",
    scenes: [
      { prompt: "White lilies under the stars with fireflies", why: "The signature night scene: calm, glowing and dreamy." },
      { prompt: "Lavender orchids on a moonlit pond in the mist", why: "Soft and misty, like falling asleep." },
      { prompt: "Blue hydrangeas in the snow by moonlight", why: "Cozy winter calm for a cold night." },
    ],
    notes: [
      "Sweet dreams. I'll see you in mine.",
      "Good night to my favorite last thought of the day.",
      "Sleep well. Tomorrow I'll love you even more.",
    ],
    tips: [
      "Send it right before they sleep. Night scenes look best in a dark room.",
      "Keep the note short. This isn't the time for a long letter.",
      "Try a different sky now and then: stars one night, moonlight the next.",
    ],
    faqs: [
      { question: "What is a sweet way to say good night?", answer: "A short, warm message they can fall asleep to, like \"Sweet dreams, I'll see you in mine\", is even sweeter with a glowing night bouquet attached." },
      { question: "Can I send a good night message with flowers?", answer: "Yes. On Aphrodite, pick a night scene, write a short good night note, and send the link. It opens in their browser with nothing to install." },
      { question: "What flowers suit a night scene?", answer: "White lilies, orchids, lotuses and blue hydrangeas glow beautifully under stars and moonlight, especially with fireflies or mist." },
    ],
    related: ["long-distance", "i-miss-you", "for-girlfriend", "for-boyfriend"],
  },
  {
    slug: "thank-you",
    title: "Thank You Flowers Online: Send Your Gratitude",
    description: "Send thank you flowers online: a 3D bouquet and a note of thanks by link, for a friend, teacher, parent or partner. Ideas and what to write.",
    label: "Thank you",
    h1: "Thank you flowers for the people who show up",
    answer: "Thank you flowers are warm and bright: sunflowers, yellow roses, peonies and their favorite color. They suit anyone you're grateful to, from a partner to a friend, parent, teacher or coworker. On Aphrodite you send them by link with a note saying exactly what you're thankful for.",
    occasion: "Thank you",
    scenes: [
      { prompt: "Soft ocean blue peonies at golden hour", why: "Swap in their favorite color, and it's instantly personal." },
      { prompt: "Yellow roses and sunflowers in a glass vase", why: "Yellow is the color of friendship, warmth and gratitude." },
      { prompt: "Pink carnations in a meadow with a canary", why: "Pink carnations traditionally mean gratitude." },
    ],
    notes: [
      "Thank you for everything, seen and unseen.",
      "I notice everything you do, and I'm so grateful.",
      "You made a hard week so much easier. Thank you.",
    ],
    tips: [
      "Say exactly what you're thanking them for. Specific thanks feel twice as big.",
      "Their favorite color goes a long way.",
      "No occasion needed: a random thank you means the most.",
    ],
    faqs: [
      { question: "What flowers say thank you?", answer: "Pink carnations, yellow roses, sunflowers, sweet peas and hydrangeas all traditionally express gratitude. Their favorite flower or color is the most personal choice." },
      { question: "Who can I send thank you flowers to?", answer: "Anyone: a partner, friend, parent, teacher, nurse, coworker or neighbor. A digital bouquet only needs a link, so you can send it by message or email." },
      { question: "What should I write on thank you flowers?", answer: "Name the specific thing they did and how it helped you. \"Thank you for staying up with me before my exam\" means more than \"Thanks for everything\"." },
    ],
    related: ["mothers-day", "get-well-soon", "congratulations", "birthday"],
  },
  {
    slug: "get-well-soon",
    title: "Get Well Soon Flowers Online: A Bright Bouquet",
    description: "Send get well soon flowers online: a calm, bright 3D bouquet and a caring note by link. Allergy-free flowers that cheer someone up.",
    label: "Get well soon",
    h1: "Get well soon flowers, allergy-free",
    answer: "Get well soon flowers should be calm and bright: daffodils, daisies, sunflowers and soft morning light. Digital flowers are also allergy-free and allowed where real flowers often aren't, like hospital rooms and intensive care. Aphrodite sends a 3D bouquet with a caring note by link.",
    occasion: "Get well soon",
    scenes: [
      { prompt: "Soft yellow daffodils in a mason jar at sunrise", why: "Daffodils mean new beginnings, and sunrise feels hopeful." },
      { prompt: "White daisies and chamomile in a meadow with a robin", why: "Gentle and fresh, with a little bird for company." },
      { prompt: "Bright sunflowers in a glass vase with butterflies", why: "Pure cheer for a long recovery." },
    ],
    notes: [
      "Rest up. The world is waiting for you.",
      "Sending you sunshine until you're back on your feet.",
      "Get well soon. I miss your laugh.",
    ],
    tips: [
      "Keep it bright but calm: soft colors and morning light.",
      "Offer something real in the note, like groceries, a call or a visit.",
      "Send another one later in the week. Recovery is long, and attention fades fast.",
    ],
    faqs: [
      { question: "What are the best get well soon flowers?", answer: "Bright, cheerful flowers like sunflowers, daffodils, daisies and yellow roses. Avoid strong scents and pollen for real bouquets, which is why digital flowers are a popular alternative." },
      { question: "Can you send flowers to a hospital?", answer: "Many hospitals restrict real flowers, especially in intensive care, because of allergies and infection risk. Digital flowers open on a phone or tablet, so they work anywhere." },
      { question: "What do you write in a get well soon message?", answer: "Keep it warm and light: wish them rest, let them know you're thinking of them, and offer practical help if you can." },
    ],
    related: ["thank-you", "i-miss-you", "mothers-day", "congratulations"],
  },
  {
    slug: "mothers-day",
    title: "Mother's Day Flowers Online: A 3D Bouquet for Mom",
    description: "Send Mother's Day flowers online: a 3D bouquet for Mom with a heartfelt note, by link. Flowers moms love and what to write to her.",
    label: "Mother's Day",
    h1: "Mother's Day flowers for Mom, wherever she is",
    answer: "The best Mother's Day flowers are her favorites, plus a note that tells her what she means to you. Carnations are the traditional Mother's Day flower, and pink peonies, tulips and orchids are popular too. A digital bouquet reaches Mom anywhere, even if you live far apart.",
    occasion: "Happy Mother’s Day",
    scenes: [
      { prompt: "Pink carnations and peonies in a glass vase", why: "Carnations are the traditional Mother's Day flower." },
      { prompt: "Lavender orchids at golden hour with butterflies", why: "Elegant and long-lasting, like a mother's love." },
      { prompt: "Soft pink tulips in a meadow at sunrise", why: "Fresh and sweet, a spring classic." },
    ],
    notes: [
      "Thank you for everything, Mom. I love you.",
      "Everything good in me started with you.",
      "Happy Mother's Day to the woman who made me who I am.",
    ],
    tips: [
      "Use her favorite flower and color if you know them.",
      "Mention one memory with her. It'll mean more than any bouquet.",
      "Add a plan to call or visit in the note.",
    ],
    faqs: [
      { question: "What is the traditional Mother's Day flower?", answer: "The carnation, ever since the holiday began in the early 1900s. By tradition, pink or red carnations honor a mother who is living and white ones a mother who has passed." },
      { question: "When is Mother's Day?", answer: "In the United States, the Philippines and many other countries, Mother's Day is the second Sunday of May. In the UK it falls in March, three weeks before Easter." },
      { question: "Can I send Mother's Day flowers online if I live far away?", answer: "Yes. A digital bouquet is a link, so it reaches Mom anywhere in the world, on the day." },
    ],
    related: ["thank-you", "birthday", "get-well-soon", "christmas"],
  },
  {
    slug: "christmas",
    title: "Christmas Flowers Online: A Festive 3D Bouquet",
    description: "Send Christmas flowers online: a festive 3D bouquet in the snow with a holiday note, by link. Christmas flower ideas and greetings to write.",
    label: "Christmas",
    h1: "Christmas flowers in the snow",
    answer: "Christmas flowers are red, white and festive: red roses or amaryllis, white lilies, and a scene in the snow under the stars. A digital Christmas bouquet with a holiday note is a warm way to reach family, friends and loved ones far away, on Christmas Eve or Christmas morning.",
    occasion: "Merry Christmas",
    scenes: [
      { prompt: "Red amaryllis and white roses in the snow", why: "Amaryllis is a classic Christmas flower, and snow makes it feel festive." },
      { prompt: "White lilies under the stars with sparkles", why: "Quiet and magical, like Christmas Eve." },
      { prompt: "Deep red roses in a glass vase in the snow", why: "Romantic for a partner at Christmas." },
    ],
    notes: [
      "Merry Christmas! You're the best gift this year.",
      "Wishing you a warm, bright Christmas.",
      "All I want for Christmas is you.",
    ],
    tips: [
      "Snow and stars make any scene feel like the holidays.",
      "Stick to red and white for a classic Christmas look.",
      "Send it on Christmas Eve so it's waiting for them in the morning.",
    ],
    faqs: [
      { question: "What flowers are traditional at Christmas?", answer: "Poinsettias, red amaryllis, red roses, white lilies and holly are traditional Christmas flowers and plants, in the season's red, white and green." },
      { question: "Can I send Christmas flowers to family abroad?", answer: "Yes. A digital bouquet is a link, so it arrives instantly in any country, without holiday shipping delays." },
      { question: "What should I write in a Christmas flower message?", answer: "A warm holiday wish and one personal line, like a favorite memory from the year or why you're grateful for them." },
    ],
    related: ["valentines-day", "long-distance", "mothers-day", "thank-you"],
  },
  {
    slug: "congratulations",
    title: "Congratulations Flowers Online: Celebrate Them",
    description: "Send congratulations flowers online: a bright 3D bouquet and a proud note by link, for graduations, new jobs and big wins.",
    label: "Congratulations",
    h1: "Congratulations flowers for their big win",
    answer: "Congratulations flowers are big and bright: sunflowers, daisies, gerberas and lots of color. They suit graduations, new jobs, promotions, passed exams and every big win. Aphrodite sends a 3D celebration bouquet by link the moment you hear the news, with a note saying how proud you are.",
    occasion: "Congratulations",
    scenes: [
      { prompt: "A dozen sunflowers and daisies with falling petals", why: "Sunny and proud, a natural celebration." },
      { prompt: "A rainbow bouquet of gerberas with confetti", why: "Every color at once for the biggest news." },
      { prompt: "Orange roses at sunrise with sparkles", why: "Orange means enthusiasm and a bright new start." },
    ],
    notes: [
      "So proud of you! You earned every bit of this.",
      "I knew you could do it. Congratulations!",
      "Here's to you and everything that comes next.",
    ],
    tips: [
      "Send it the moment you hear the news. Speed is part of the gift.",
      "Mention how hard they worked, not just the result.",
      "Go big on color: say \"rainbow\" or \"bright colors\".",
    ],
    faqs: [
      { question: "What flowers mean congratulations?", answer: "Sunflowers, yellow roses, gerberas, orange roses and bright mixed bouquets all say celebration and pride." },
      { question: "Can I send graduation flowers online?", answer: "Yes. A digital bouquet arrives instantly by link, so you can send it the moment they walk the stage, even from far away." },
      { question: "What do you write in a congratulations message?", answer: "Say you're proud, mention the effort behind it, and wish them well for what's next. Keep it short and genuine." },
    ],
    related: ["birthday", "thank-you", "for-boyfriend", "for-girlfriend"],
  },
];

export const occasionBySlug = (slug: string) => occasionPages.find(p => p.slug === slug);

/* ---------- The flower meanings guide ---------- */

export type FlowerMeaning = { name: string; meaning: string; colors?: string; sendFor: string; prompt: string };

export const flowerMeanings: FlowerMeaning[] = [
  { name: "Rose", meaning: "Love in all its forms. The rose is the most famous symbol of romance, and its meaning changes with its color.", colors: "Red means romantic love and passion. Pink means admiration and sweetness. White means purity, peace and new beginnings. Yellow means friendship and joy. Orange means enthusiasm and desire.", sendFor: "Valentine's Day, anniversaries, I love you, apologies (white)", prompt: "Two dozen deep red roses with floating hearts" },
  { name: "Peony", meaning: "Romance, prosperity and a happy marriage. Peonies are lush, full blooms often chosen for weddings and twelfth anniversaries.", colors: "Pink peonies mean romance and good fortune. White peonies can mean shyness or an apology.", sendFor: "Anniversaries, weddings, monthsaries, thank you", prompt: "Soft pink peonies in a glass vase" },
  { name: "Tulip", meaning: "Perfect, deep love. Tulips are a spring flower that says love without the formality of roses.", colors: "Red tulips are a declaration of love. Pink means care and affection. Purple means royalty and devotion. Yellow means cheerful thoughts.", sendFor: "I love you, I miss you, Mother's Day, spring birthdays", prompt: "Lavender tulips by moonlight" },
  { name: "Sunflower", meaning: "Loyalty, adoration and happiness. Sunflowers turn to follow the sun, so they're a symbol of devotion and warmth.", sendFor: "Birthdays, congratulations, get well soon, friendship, boyfriends", prompt: "Bright sunflowers in a meadow at golden hour" },
  { name: "Lily", meaning: "Purity, devotion and renewal. White lilies are calm and elegant; stargazer lilies are bold and bright.", sendFor: "Good night, sympathy, anniversaries, Christmas", prompt: "White lilies under the stars with fireflies" },
  { name: "Lotus", meaning: "Purity, rebirth and enlightenment. The lotus rises clean from muddy water, so it stands for growth and new beginnings.", sendFor: "New chapters, encouragement, calm and thoughtful gifts", prompt: "Pink lotuses floating on a still pond with koi fish" },
  { name: "Daisy", meaning: "Innocence, cheer and loyal love. Daisies are simple and sunny, the flower of friendship and new starts.", sendFor: "Get well soon, friendship, just because, fifth anniversaries", prompt: "White daisies in a meadow with butterflies" },
  { name: "Orchid", meaning: "Love, luxury and strength. Orchids are exotic and long-lasting, a sophisticated choice.", sendFor: "Mother's Day, thank you, elegant romantic gifts", prompt: "Lavender orchids at golden hour" },
  { name: "Carnation", meaning: "Fascination and a mother's love. Carnations are the traditional Mother's Day flower and the first anniversary flower.", colors: "Pink carnations mean gratitude and a mother's love. Red means admiration. White means pure love and good luck.", sendFor: "Mother's Day, thank you, first anniversaries", prompt: "Pink carnations in a glass vase" },
  { name: "Hydrangea", meaning: "Heartfelt emotion and gratitude. Big rounded clusters make hydrangeas feel generous and abundant.", sendFor: "Thank you, apologies, fourth anniversaries", prompt: "Blue hydrangeas in the rain" },
  { name: "Cherry blossom", meaning: "The beauty and shortness of life. In Japan, sakura stand for renewal and treasuring the moment.", sendFor: "Long-distance love, new beginnings, spring", prompt: "Pink cherry blossoms at sunrise" },
  { name: "Forget-me-not", meaning: "Remembrance and true love. Its name is its message: don't forget me.", sendFor: "I miss you, long-distance relationships, farewells", prompt: "Blue forget-me-nots in a meadow" },
  { name: "Sampaguita", meaning: "Faithful love, purity and devotion. Sampaguita (Arabian jasmine) is the national flower of the Philippines and is often given as a promise of love.", sendFor: "Monthsaries, anniversaries, Filipino celebrations", prompt: "Sampaguita and white roses in a glass vase" },
  { name: "Hibiscus (gumamela)", meaning: "Delicate beauty and joy. Known as gumamela in the Philippines, hibiscus is a bright tropical flower that feels warm and welcoming.", sendFor: "Birthdays, summer greetings, just because", prompt: "Red hibiscus by a waterfall" },
  { name: "Daffodil", meaning: "New beginnings and hope. Daffodils are among the first flowers of spring.", sendFor: "Get well soon, encouragement, new jobs", prompt: "Yellow daffodils in a mason jar at sunrise" },
  { name: "Chrysanthemum", meaning: "Joy, optimism and long life. In many countries, chrysanthemums celebrate friendship and good health.", sendFor: "Thank you, friendship, birthdays", prompt: "Yellow chrysanthemums in a meadow" },
];

export type ColorMeaning = { color: string; meaning: string };

export const colorMeanings: ColorMeaning[] = [
  { color: "Red", meaning: "Romantic love, passion and desire. The color of Valentine's Day." },
  { color: "Pink", meaning: "Affection, admiration, sweetness and gratitude." },
  { color: "White", meaning: "Purity, peace, sincerity and new beginnings. Often used to say sorry." },
  { color: "Yellow", meaning: "Friendship, joy and warmth. The happiest color in a bouquet." },
  { color: "Orange", meaning: "Enthusiasm, energy and celebration." },
  { color: "Purple and lavender", meaning: "Devotion, admiration and a gentle longing for someone." },
  { color: "Blue", meaning: "Calm, trust and remembrance. Rare in nature, so it feels special." },
];

export const meaningsFaqs: QA[] = [
  { question: "What flower means I love you?", answer: "The red rose is the best-known flower for I love you. Red tulips are a declaration of love too, and pink peonies stand for romance." },
  { question: "What flower means sorry?", answer: "White roses and white tulips are traditional apology flowers, because white stands for peace and sincerity. Purple hyacinths are an old symbol of asking forgiveness." },
  { question: "What flower means friendship?", answer: "Yellow roses are the classic friendship flower. Sunflowers, daisies and chrysanthemums also express warmth and loyalty." },
  { question: "What does a single rose mean?", answer: "A single rose traditionally means love at first sight, or that you have one love only. Twelve roses ask \"be mine\", and two dozen say \"I'm yours\"." },
  { question: "What is the national flower of the Philippines?", answer: "The sampaguita (Arabian jasmine). Its small white flowers stand for purity and faithful love, and they're often given in garlands." },
];

export const MEANINGS_PATH = "/flower-meanings";
export const MEANINGS_TITLE = "Flower Meanings: What Every Flower & Color Means";
export const MEANINGS_DESCRIPTION = "What flowers mean, from red roses to sampaguita, and what each flower color says. A guide to choosing flowers for love, sorry, thanks and more.";

export const HUB_PATH = "/flowers";
export const HUB_TITLE = "Digital Flowers for Every Occasion and Person";
export const HUB_DESCRIPTION = "Digital flowers for your girlfriend, boyfriend, mom, monthsary, anniversary, birthday and more. Ideas, flower meanings and notes for each.";

/** Opens the studio on the homepage with this occasion and scene already filled in. */
export const studioLink = (occasion: Occasion, prompt: string) =>
  `/?${new URLSearchParams({ occasion, flowers: prompt }).toString()}#create`;

export const occasionPath = (slug: string) => `${HUB_PATH}/${slug}`;

/** The three steps every page explains, in the words of that occasion. */
export const sendSteps = (label: string) => [
  { name: "Describe the flowers", text: `Type the flowers, colors and setting you imagine for ${label.toLowerCase()}, or tap one of the ideas on this page. They grow in 3D as you type.` },
  { name: "Write your love note", text: "Write your note on the paper, font and ink you choose. It can be one line or a long letter." },
  { name: "Send the private link", text: "Wrap the gift, choose a pass, and send the link by message or email. They open it in their browser with nothing to install." },
];
