import test from 'node:test';
import assert from 'node:assert/strict';
import {countWords,encodeGift,decodeGift,MESSAGE_MAX,MESSAGE_WORDS_MAX,noteExcerpt,readingTime,validateGift} from '../lib/gift.ts';
import {bouquetFromPrompt,createEmailDraft} from '../lib/bouquet.ts';
import {colorFor,describeSpec,flowerSpec,specForGift} from '../lib/flower-spec.ts';
import {allSamples,randomSample,occasionIdeas,toggleExtra,hasExtra,guideGroups} from '../lib/samples.ts';
import {moods} from '../lib/gift.ts';
import {readConcepts} from '../lib/lexicon.ts';
const gift={version:1,gift:'roses',mood:'Just because',to:'Alex',from:'Jamie',message:'Mahal kita 🌸 — 今日もありがとう'};
test('a Unicode message survives a share link round trip',()=>assert.deepEqual(decodeGift(encodeGift(gift)),gift));
test('unsupported gift types and missing fields fail',()=>{assert.throws(()=>validateGift({...gift,gift:'money'}));assert.throws(()=>validateGift({...gift,to:' '}));assert.throws(()=>validateGift({...gift,message:'x'.repeat(MESSAGE_MAX+1)}));});
test('a note can run to the longest pass, and not one word further',()=>{
 const words=n=>Array(n).fill('love').join(' ');
 const longest={...gift,message:words(MESSAGE_WORDS_MAX)};
 assert.equal(countWords(longest.message),MESSAGE_WORDS_MAX);
 assert.equal(decodeGift(encodeGift(longest)).message,longest.message);
 // (Gifts sent when passes held up to 35,000 words still open; past that, no link is valid.)
 assert.equal(countWords(decodeGift(encodeGift({...gift,message:words(35000)})).message),35000);
 assert.throws(()=>validateGift({...gift,message:words(35001)}),/Keep your note to 7,500 words/);
 // The heaviest text there is still fits through the link's own size check.
 const heavy={...gift,message:'♥'.repeat(MESSAGE_MAX)};
 assert.equal(decodeGift(encodeGift(heavy)).message,heavy.message);
});
test('counting words copes with blank lines and tabs',()=>{assert.equal(countWords(''),0);assert.equal(countWords('  one\n\ntwo\tthree  '),3);});
test('notes without spaces between words are counted word by word, and no endless word slips past',()=>{
 // Chinese, Japanese and Thai write whole sentences without spaces: each is still many words, not one.
 assert.ok(countWords('我爱你，你是我的一切，每一天都想你')>=8);
 assert.ok(countWords('あなたのことが大好きです。毎日会いたいです。')>=6);
 assert.ok(countWords('ฉันรักเธอมากที่สุดในโลก')>=5);
 // Spaced languages count as before.
 assert.equal(countWords('I love you, Mahal kita, je t’aime'),7);
 // A 100,000-character Japanese note is far past every pass, though it has no spaces at all.
 assert.ok(countWords('愛してる'.repeat(25000))>7500);
 // One endless "word" counts at least one word per 16 bytes.
 assert.ok(countWords('♥'.repeat(48000))>=9000);
});
test('an excerpt ends at a word, and short notes stay whole',()=>{
 assert.equal(noteExcerpt('short note',100),'short note');
 assert.equal(noteExcerpt('the quick brown fox',12),'the quick…');
 assert.equal(noteExcerpt('x'.repeat(20),5),'xxxxx…');
});
test('reading time reads naturally from a page to a novella',()=>{assert.equal(readingTime(10),'1 min read');assert.equal(readingTime(2200),'10 min read');assert.equal(readingTime(35000),'2.6 hour read');});
test('damaged and oversized links fail safely',()=>{for(const bad of ['!','a','a'.repeat(6001),'eyJ2ZXJzaW9uIjoyfQ'])assert.throws(()=>decodeGift(bad));});
test('normalization strips unknown fields and trims names',()=>assert.deepEqual(validateGift({...gift,to:' Alex ',extra:'ignored'}),gift));
test('all gift types survive a round trip',()=>{for(const type of ['roses','surprise','stars'])assert.equal(decodeGift(encodeGift({...gift,gift:type})).gift,type);});
test('recipient links preserve the bouquet palette without email addresses',()=>{
 for(const bouquet of ['blush','rouge','ivory','lavender','azure']){
  const decoded=decodeGift(encodeGift({...gift,bouquet,senderEmail:'sender@example.com',recipientEmail:'recipient@example.com'}));
  assert.equal(decoded.bouquet,bouquet);
  assert.equal('senderEmail' in decoded,false);
  assert.equal('recipientEmail' in decoded,false);
 }
 assert.throws(()=>validateGift({...gift,bouquet:'invalid'}));
});
test('a description matches a supported rose color without matching partial words',()=>{
 assert.equal(bouquetFromPrompt('Deep RED roses for you'),'rouge');
 assert.equal(bouquetFromPrompt('Cream roses for a new beginning'),'ivory');
 assert.equal(bouquetFromPrompt('Lilac roses because I miss you'),'lavender');
 assert.equal(bouquetFromPrompt('Pink roses to say thank you'),'blush');
 assert.equal(bouquetFromPrompt('Ocean blue roses, like the sea'),'azure');
 assert.equal(bouquetFromPrompt('A bluebird on the windowsill'),'blush');
 assert.equal(bouquetFromPrompt('A hundred flowers for my beloved'),'blush');
});
test('email draft addresses the recipient and preserves Unicode and the complete gift URL',()=>{
 const link='https://example.com/#gift='+encodeGift({...gift,bouquet:'lavender'});
 const draft=createEmailDraft({gift:{...gift,to:'Alex & María'},link,senderEmail:' sender+gift@example.com ',recipientEmail:' alex@example.com '});
 const parsed=new URL(draft);
 assert.equal(decodeURIComponent(parsed.pathname),'alex@example.com');
 assert.equal(parsed.searchParams.get('subject'),'A few flowers, just for you, Alex & María');
 assert.ok(parsed.searchParams.get('body').includes(link));
 assert.ok(parsed.searchParams.get('body').includes('sender+gift@example.com'));
 assert.equal(parsed.searchParams.has('bcc'),false);
});
test('email draft rejects missing addresses and injected recipients or headers',()=>{
 for(const invalid of ['', 'not-an-email', 'a@example.com,b@example.com', 'a@example.com?bcc=b@example.com', 'a@example.com\r\nBcc:b@example.com']){
  assert.throws(()=>createEmailDraft({gift,link:'https://example.com/',senderEmail:'sender@example.com',recipientEmail:invalid}));
  assert.throws(()=>createEmailDraft({gift,link:'https://example.com/',senderEmail:invalid,recipientEmail:'recipient@example.com'}));
 }
});
test('a free-form flower description survives the share link and stays bounded',()=>{
 const flowers='Deep red with a colorful like a lotus that makes it so beautiful in a pond.';
 assert.equal(decodeGift(encodeGift({...gift,flowers})).flowers,flowers);
 assert.equal('flowers' in decodeGift(encodeGift({...gift,flowers:'   '})),false);
 assert.throws(()=>validateGift({...gift,flowers:'x'.repeat(301)}));
 assert.throws(()=>validateGift({...gift,flowers:42}));
});
test('the prompt reader understands flowers, colors, setting, count and feeling',()=>{
 const lotus=flowerSpec('Deep red with a colorful like a lotus that makes it so beautiful in a pond.');
 assert.deepEqual([lotus.kinds,lotus.colors,lotus.colorful,lotus.shade,lotus.setting,lotus.mood],[['lotus'],['red'],true,'deep','pond','serene']);
 const sorry=flowerSpec('Deep red roses — I’m sorry, and I love you.');
 assert.deepEqual([sorry.kinds,sorry.setting,sorry.mood],[['rose'],'bouquet','apology']);
 const dozen=flowerSpec('A dozen sunflowers and daisies to celebrate you!');
 assert.deepEqual([dozen.kinds,dozen.count,dozen.mood],[['sunflower','daisy'],12,'joy']);
 assert.equal(flowerSpec('A single ivory rose').setting,'single');
 assert.equal(flowerSpec('Lavender tulips in a glass vase').setting,'vase');
 assert.deepEqual(flowerSpec('white water lilies and pink lilies').kinds,['lotus','lily']);
 assert.equal(flowerSpec('One day at a time, pink roses').setting,'bouquet');
 assert.equal(flowerSpec('pink roses','I miss you').mood,'longing');
 assert.equal(flowerSpec('pink roses').seed,flowerSpec('Pink   roses').seed);
});
test('colorful prompts keep the named color dominant and add accents',()=>{
 const spec=flowerSpec('red and colorful tulips');
 const colors=[0,1,2,3].map(i=>colorFor(spec,'tulip',i));
 assert.equal(colors[0],'red'); assert.equal(colors[2],'red'); assert.notEqual(colors[1],'red');
});
test('old links without a description still grow their rose palette',()=>{
 const spec=specForGift({bouquet:'azure',mood:'Just because'});
 assert.deepEqual([spec.kinds,spec.colors],[['rose'],['blue']]);
 assert.ok(describeSpec(spec).title.includes('ocean blue roses'));
});
test('every sample prompt grows a real scene with a named flower, named robots, a Christmas gift or the sea, never a silent fallback',()=>{
 for(const prompt of allSamples){
  const flowers=readConcepts(prompt).filter(m=>m.concept.group==='flower');
  const robots=flowerSpec(prompt).creatures.filter(c=>c.kind==='robot');
  // (A Christmas gift is a scene of its own: the present on its snow, flowers only if named.)
  const present=readConcepts(prompt).some(m=>m.concept.group==='present');
  // (So is the sea: with no flower named, its fish are the gift.)
  const sea=flowerSpec(prompt).setting==='underwater';
  assert.ok(flowers.length>0||robots.length>0||present||sea,`no flower, robot, Christmas gift or sea understood in: ${prompt}`);
 }
 assert.ok(allSamples.length>=80);
 assert.equal(new Set(allSamples).size,allSamples.length); // no prompt listed twice
 assert.notEqual(randomSample(allSamples[0]),allSamples[0]);
});
test('mesh toon changes how a scene is drawn, never what grows',()=>{
 for(const [toon,plain] of [['Mesh toon red roses in a glass vase','Red roses in a glass vase'],['A cartoon heart box of pink and red roses','A heart box of pink and red roses'],['Cel shaded sunflowers in a meadow at sunset','Sunflowers in a meadow at sunset'],['Toon style Wall-E giving Eve a red rose','Wall-E giving Eve a red rose']]){
  const {style,seed,...drawn}=flowerSpec(toon),{seed:_,...lifelike}=flowerSpec(plain);
  assert.equal(style,'toon',toon);
  assert.deepEqual(drawn,lifelike,toon);
  assert.ok(describeSpec(flowerSpec(toon)).tags.includes('Mesh toon'));
 }
 // Everyday words that look like style words leave the usual lifelike look alone.
 for(const plain of ['Red roses in cotton paper','Pink roses in a glass vase','A single sunflower at golden hour'])assert.equal(flowerSpec(plain).style,undefined,plain);
 for(const spec of guideGroups.find(g=>g.title==='Mesh toon').prompts.map(p=>flowerSpec(p)))assert.equal(spec.style,'toon');
});
test('christmas gifts: twelve designs on snow, the boxes full of flowers, ordinary words unchanged',()=>{
 const designs={snowflake:'A snowflake christmas gift',tartan:'A tartan tower',candystripe:'A candy stripe hat box',starry:'A starry night gift',kraft:'A kraft and pine christmas gift',knit:'A nordic knit gift',santa:'A santa suit gift',snowman:'A snowman gift',reindeer:'A reindeer gift',ornament:'An ornament hexagon',gingerbread:'A gingerbread house',sack:"Santa's sack of presents"};
 for(const [id,prompt] of Object.entries(designs)){
  const spec=flowerSpec(prompt);
  assert.equal(spec.setting,'christmas',prompt); assert.equal(spec.present,id,prompt);
  // At night with snow falling, the way the designs are shown. A gift wrapped as a box opens full of flowers (red
  // roses unless others are named); one dressed as something stands alone on its snow.
  assert.equal(spec.sky,'night',prompt); assert.ok(spec.weather.includes('snow'),prompt);
  if(['snowflake','tartan','candystripe','starry','kraft','knit','ornament'].includes(id)){assert.ok(spec.count>1,prompt); assert.deepEqual(spec.colors,['red'],prompt);}
  else assert.equal(spec.count,0,prompt);
  assert.ok(!spec.unbox,prompt);
 }
 assert.equal(flowerSpec('A christmas gift').present,'snowflake');
 assert.equal(flowerSpec('A christmas gift box').unbox,undefined); // "gift box" inside it isn't the surprise box
 // Flowers named lie in the snow around it, in their own colors; the sky said wins.
 const roses=flowerSpec('A snowman christmas gift with five red roses at sunset');
 assert.equal(roses.count,5); assert.deepEqual(roses.flowers[0].colors,['red']); assert.equal(roses.sky,'sunset');
 assert.equal(describeSpec(roses).title,'A snowman Christmas gift with red roses');
 // In a box: a bouquet packed inside, or one long-stemmed flower; a number said is kept.
 assert.equal(describeSpec(flowerSpec('A tartan tower of pink peonies')).title,'A tartan tower Christmas gift of pink peonies');
 assert.equal(describeSpec(flowerSpec('A starry night gift with a single red rose')).title,'A starry night Christmas gift with a single red rose');
 assert.equal(flowerSpec('A candy stripe hat box with twenty white roses').count,20);
 // A color before a wrapped one colors its paper (a second its ribbon); a dressed-up one keeps its own colors.
 const green=flowerSpec('A green and gold snowflake gift');
 assert.equal(green.wrap.name,'green'); assert.equal(green.ribbon.name,'gold');
 assert.equal(flowerSpec('A red reindeer gift').wrap,undefined);
 // "Christmas" alone, and everyday words that also name a design, leave every other scene as it was.
 for(const plain of ['Merry christmas red roses','Pink roses in plaid wrapping','Roses in kraft wrapping','A tall vase of tulips','Red velvet roses','Starry night roses','A dozen roses in a hat box','Roses wrapped in brown paper','Sunflowers in a rustic bouquet'])
  assert.notEqual(flowerSpec(plain).setting,'christmas',plain);
 for(const spec of guideGroups.find(g=>g.title==='Christmas gifts').prompts.map(p=>flowerSpec(p)))assert.equal(spec.setting,'christmas');
});
test('every guide prompt shows what its theme is about',()=>{
 const group=title=>guideGroups.find(g=>g.title===title).prompts.map(p=>flowerSpec(p));
 for(const spec of group('WALL-E & EVE'))assert.ok(spec.creatures.some(c=>c.kind==='robot'));
 assert.ok(group('WALL-E & EVE').filter(s=>s.moves?.length).length>=8); // most show a move
 for(const spec of group('Robots & friends'))assert.ok(spec.creatures.some(c=>c.kind==='robot')&&spec.creatures.some(c=>c.kind!=='robot'));
 for(const spec of group('Creatures'))assert.ok(spec.creatures.length>0);
 for(const spec of group('Wrapping & ribbon'))assert.ok((spec.wrap||spec.pattern)&&spec.ribbon); // (a film needs no color: frosted, clear)
 for(const spec of group('Sky, weather & magic'))assert.ok(spec.sky!=='day'||spec.weather.length||spec.effects.length);
 // Koi need water: robots with koi stand by a pond instead of on the bare sand.
 const koi=flowerSpec('Wall-E and Eve by a lotus pond with koi fish');
 assert.equal(koi.bare,undefined); assert.equal(koi.setting,'pond');
 assert.equal(flowerSpec('wall-e with koi fish').bare,undefined);
 // One species, counted once.
 assert.deepEqual(flowerSpec('three blue morpho butterflies').creatures.map(c=>[c.species,c.count]),[['morpho',3]]);
});
test('labels read naturally: frogs, plurals and mixed wildflowers',()=>{
 assert.ok(describeSpec(flowerSpec('lotus with a frog')).tags.includes('A frog'));
 assert.ok(describeSpec(flowerSpec('three butterflies over daisies')).tags.includes('3 butterflies'));
 assert.ok(describeSpec(flowerSpec('koi under lotuses')).tags.includes('3 koi'));
 const wild=flowerSpec('wildflowers with a bluebird');
 assert.deepEqual([wild.setting,wild.colorful],['meadow',true]);
});
test('a color right before a creature belongs to the creature, not the flowers',()=>{
 const spec=flowerSpec('red butterflies over pink roses');
 assert.deepEqual(spec.colors,['pink']);
 assert.deepEqual(spec.creatures.map(c=>[c.species,c.tint,c.count]),[['butterfly','red',3]]);
 assert.ok(describeSpec(spec).tags.includes('3 red butterflies'));
 const two=flowerSpec('a red butterfly and a yellow butterfly with white tulips');
 assert.deepEqual(two.creatures.map(c=>c.tint),['red','yellow']);
 assert.deepEqual(two.colors,['white']);
 assert.equal(flowerSpec('a deep blue frog on a lily pad').creatures[0].tint,'blue');
 assert.equal(flowerSpec('a blue butterfly').creatures[0].species,'morpho'); // a real species, not a tint
 assert.equal(flowerSpec('monarch butterflies').creatures[0].species,'monarch');
});
test('every occasion chip grows a real scene, sets a real occasion, and each extra changes what grows',()=>{
 for(const idea of occasionIdeas){
  assert.ok(moods.includes(idea.occasion),`unknown occasion: ${idea.occasion}`);
  assert.ok(readConcepts(idea.text).some(m=>m.concept.group==='flower'),`no flower understood in: ${idea.text}`);
  const before=describeSpec(flowerSpec(idea.text,idea.occasion)).tags.join('|');
  for(const extra of idea.extras){
   const added=toggleExtra(idea.text,extra);
   assert.ok(hasExtra(added,extra),`${extra} not added to: ${idea.text}`);
   assert.notEqual(describeSpec(flowerSpec(added,idea.occasion)).tags.join('|'),before,`"${extra}" changes nothing in: ${idea.text}`);
   assert.equal(toggleExtra(added,extra),idea.text,`"${extra}" does not come back out cleanly`);
  }
 }
});
test('extras go before the words, so the description still reads as a sentence',()=>{
 assert.equal(toggleExtra('Deep red roses with floating hearts — I love you.','at sunset'),'Deep red roses with floating hearts at sunset — I love you.');
 assert.equal(toggleExtra('Pink lotuses on a pond.','with a frog'),'Pink lotuses on a pond with a frog.');
 assert.equal(toggleExtra('','with a frog'),'with a frog');
});

test('a fully custom note keeps its own lines, line breaks, and design',()=>{
 const custom={...gift,message:'line one\n\nline two',greeting:'Hey you 💌',signoff:'— J',note:{paper:'kraft',font:'hand',ink:'sepia',align:'center',size:'l'}};
 assert.deepEqual(decodeGift(encodeGift(custom)),custom);
 assert.deepEqual(validateGift({...custom,greeting:'',signoff:''}),{...custom,greeting:'',signoff:''});
});
test('note design and lines are validated',()=>{
 assert.throws(()=>validateGift({...gift,note:{paper:'gold-leaf',font:'serif',ink:'auto',align:'left',size:'m'}}));
 assert.throws(()=>validateGift({...gift,note:{paper:'cream'}}));
 assert.throws(()=>validateGift({...gift,greeting:'x'.repeat(81)}));
 assert.throws(()=>validateGift({...gift,signoff:7}));
});
test('WALL-E and EVE appear exactly as named, and naming only them grows no arrangement',()=>{
 const robots=p=>flowerSpec(p).creatures.filter(c=>c.kind==='robot').map(c=>c.species);
 assert.deepEqual(robots('Wall-E'),['WALL-E']);
 assert.deepEqual(robots('eve'),['EVE']);
 assert.deepEqual(robots('eve and wall-e'),['WALL-E','EVE']);
 assert.deepEqual(robots('robots'),['WALL-E','EVE']);
 assert.deepEqual(robots('red roses on christmas eve'),[]);
 for(const p of ['Wall-E','eve','Wall-E giving a tiny red rose to Eve','wall-e with sunflowers'])assert.equal(flowerSpec(p).bare,true,p);
 for(const p of ['wall-e with a bouquet of red roses','a dozen tulips for eve','eve in a meadow'])assert.equal(flowerSpec(p).bare,undefined,p);
 assert.equal(describeSpec(flowerSpec('Wall-E')).title,'WALL-E');
 assert.equal(describeSpec(flowerSpec('Wall-E giving a tiny red rose to Eve')).scene,'WALL-E offers EVE a red rose');
 assert.equal(flowerSpec('eve').holder,undefined);
 assert.equal(flowerSpec('eve with a pink tulip').holder,'EVE');
 assert.equal(flowerSpec('Eve holding flower and falling petals of white').holder,'EVE');
 assert.equal(describeSpec(flowerSpec('eve holding a flower')).scene,'EVE holds a red rose');
});
test('robot moves belong to the robot they are said about',()=>{
 const moves=p=>(flowerSpec(p).moves??[]).map(m=>`${m.robot}:${m.move}`);
 assert.deepEqual(moves('Wall-E with falling petals while spinning himself'),['WALL-E:spin']);
 assert.deepEqual(moves('Eve flying around'),['EVE:fly']);
 assert.deepEqual(moves('Wall-E spinning and Eve flying'),['WALL-E:spin','EVE:fly']);
 assert.deepEqual(moves('eve and wall-e dancing'),['EVE:dance','WALL-E:dance']);
 assert.deepEqual(moves('dancing wall-e'),['WALL-E:dance']);
 assert.deepEqual(moves('Wall-E flying'),[]); // only EVE flies
 assert.deepEqual(moves('wall-e and eve, she flies around him'),['EVE:fly']);
 assert.deepEqual(moves('butterflies flying in a meadow'),[]); // no robot, no move
 assert.equal(describeSpec(flowerSpec('Wall-E spinning and Eve flying')).scene,'WALL-E offers EVE a red rose and spins, EVE flies around');
 assert.equal(describeSpec(flowerSpec('wall-e and eve dancing')).scene,'WALL-E offers EVE a red rose, WALL-E & EVE dance');
 assert.ok(describeSpec(flowerSpec('eve waving')).tags.includes('Waving'));
 assert.deepEqual(moves('Wall-E jumping'),['WALL-E:jump']);
 assert.deepEqual(moves('shy Wall-E and happy Eve'),['WALL-E:shy','EVE:happy']); // a feeling right before a name is that robot's
 assert.deepEqual(moves('Wall-E is sad and Eve is surprised'),['WALL-E:sad','EVE:surprised']);
 assert.deepEqual(moves('Eve in love'),['EVE:love']);
 assert.equal(flowerSpec('Eve in love').mood,'passion'); assert.equal(flowerSpec('happy Wall-E').mood,'joy');
 assert.deepEqual(moves('red roses upside down'),[]);
 assert.deepEqual(moves('Eve ^_^'),['EVE:laugh']); assert.deepEqual(moves('Wall-E -_-'),['WALL-E:unimpressed']);
 assert.deepEqual(moves('Eve :P'),['EVE:playful']); assert.deepEqual(moves('Eve T_T'),['EVE:sad']);
 assert.deepEqual(moves('Eve <3 Wall-E'),['EVE:love']); // the robot right before a feeling has it
 assert.deepEqual(moves('Eve inlove with wall-e flower'),['EVE:love']);
 assert.deepEqual(moves('sleepy Eve and angry Wall-E'),['EVE:sleepy','WALL-E:angry']);
 assert.equal(flowerSpec('red roses at 3:00 pm').count,15); // a time is not an emoticon
});
test('a color named with the wrapping or ribbon dresses the bouquet, not the flowers',()=>{
 const s=flowerSpec('white roses wrapped in black paper with a gold ribbon');
 assert.deepEqual(s.colors,['white']);
 assert.equal(s.wrap.name,'black');
 assert.equal(s.ribbon.name,'gold'); assert.equal(s.ribbon.metallic,true);
 assert.equal(describeSpec(s).scene,'Wrapped in black paper and tied with a gold ribbon');
 assert.equal(flowerSpec('red tulips with a ribbon in navy').ribbon.name,'navy');
 assert.equal(flowerSpec('roses with soft pink tissue').wrap.name,'soft pink');
 assert.equal(flowerSpec('sunflowers in kraft paper').wrap.name,'kraft');
 assert.equal(flowerSpec('red roses with a ribbon').ribbon,undefined);
 assert.equal(flowerSpec('pink roses').wrap,undefined);
});
test('a colored bouquet is its wrapping when the flowers have their own color, and "wrapper" means the wrap',()=>{
 const blue=flowerSpec('Blue Bouquet with a Blue Flower');
 assert.equal(blue.wrap.name,'blue'); assert.deepEqual(blue.colors,['blue']);
 const mixed=flowerSpec('blue bouquet with red roses');
 assert.equal(mixed.wrap.name,'blue'); assert.deepEqual(mixed.colors,['red']);
 assert.equal(flowerSpec('red bouquet of roses').wrap,undefined); // one color: the roses are red
 assert.equal(flowerSpec('black bouquet with white lilies').wrap.name,'black');
 assert.equal(flowerSpec('sunflowers in a navy wrapper tied with a white ribbon').wrap.name,'navy');
 assert.equal(flowerSpec('pink tulips with a white wrapper and a gold ribbon').ribbon.name,'gold');
});
test('every Feelings & faces prompt gives a robot a feeling, emoji included',()=>{
 const feelingsList=['happy','sad','shy','love','surprised','laugh','unimpressed','playful','sleepy','angry'];
 const prompts=guideGroups.find(g=>g.title==='Feelings & faces').prompts;
 const shown=new Set();
 for(const p of prompts){const own=(flowerSpec(p).moves??[]).filter(m=>feelingsList.includes(m.move));assert.ok(own.length,p);own.forEach(m=>shown.add(m.move));}
 for(const f of feelingsList)assert.ok(shown.has(f),`no example for ${f}`); // every feeling has an example
});
test('each flower keeps the colors said with it, instead of every flower sharing every color',()=>{
 const own=(prompt,name)=>{const s=flowerSpec(prompt);const f=s.flowers.find(x=>x.name[0]===name);return [0,1,2,3].map(i=>colorFor(s,f.kind,i,f));};
 assert.deepEqual(own('Pink cauliflower and red lotus and violet peonies','lotus'),['red','red','red','red']);
 assert.deepEqual(own('Pink cauliflower and red lotus and violet peonies','peony'),['lavender','lavender','lavender','lavender']);
 assert.deepEqual(own('Red roses and white lilies at sunset','lily'),['white','white','white','white']);
 assert.deepEqual(own('Pink and orange roses in a glass vase','rose'),['pink','orange','pink','orange']);
 assert.deepEqual(own('red dahlias and pink peonies','peony'),['pink','pink','pink','pink']); // two kinds sharing a stem shape
 assert.deepEqual(own('Red roses and daisies','daisy'),['white','white','white','white']); // a flower with no color said keeps its own
 assert.deepEqual(own('Roses and lilies in pink and white','lily'),['pink','white','pink','white']); // colors said on their own go to all
 assert.equal(describeSpec(flowerSpec('Pink cauliflower and red lotus and violet peonies')).title,'A bouquet of red lotuses & lavender peonies');
 assert.equal(describeSpec(flowerSpec('Pink cauliflower and red lotus in a bouquet')).title,'A bouquet of red lotuses'); // a color on no flower isn't named
 assert.equal(describeSpec(flowerSpec('Deep red roses')).title,'A bouquet of deep red roses');
});
test('a branching stem grows several blooms on one plant',()=>{
 for(const prompt of ['Three white daisies on one branching stem','A branch of pink cherry blossoms','A daisy plant','Two roses on a single stem']){
  const s=flowerSpec(prompt);
  assert.equal(s.setting,'spray',prompt);
  assert.ok(s.count>=2&&s.count<=6,prompt);
 }
 assert.equal(flowerSpec('Three white daisies on one branching stem').count,3);
 assert.equal(describeSpec(flowerSpec('Three white daisies on one branching stem')).title,'A branching stem of ivory daisies');
 assert.equal(flowerSpec('A single red rose').setting,'single'); // one flower stays one flower
 assert.equal(flowerSpec('Spray roses in a glass vase').setting,'vase'); // spray roses are a kind of rose
});
test('the flowers people send and search for are all understood, each by its own name',()=>{
 // Florist staples, wedding and garden favorites, tropical flowers and the flowers of the Philippines.
 const popular=['rose','spray rose','tulip','lily','calla lily','stargazer','peony','hydrangea','orchid','phalaenopsis','carnation','daisy','gerbera','sunflower','chrysanthemum','ranunculus','anemone','lisianthus','freesia','alstroemeria','sweet pea',"baby's breath",'gypsophila','iris','daffodil','narcissus','hyacinth','magnolia','camellia','gardenia','jasmine','dahlia','zinnia','cosmos','aster','marigold','poppy','anthurium','protea','king protea','bird of paradise','strelitzia','heliconia','hibiscus','plumeria','frangipani','lotus','water lily','cherry blossom','sakura','forget-me-not','bluebell','snapdragon','delphinium','larkspur','foxglove','lupine','gladiolus','stock flowers','statice','waxflower','scabiosa','astilbe','celosia','craspedia','eryngium','thistle','veronica','yarrow','clematis','bougainvillea','azalea','rhododendron','begonia','geranium','petunia','pansy','primrose','snowdrop','crocus','tuberose','amaryllis','gloxinia','cyclamen','honeysuckle','morning glory','edelweiss','bleeding heart','columbine','hellebore','nigella','sweet william','dianthus','cornflower','chamomile','calendula','echinacea','black-eyed susan','oleander','allium','mimosa','waling-waling','sampaguita','gumamela','ilang-ilang','ylang-ylang','santan','ixora','kalachuchi','dama de noche','rosal','cattleya','dendrobium','vanda','cymbidium','oncidium','lavender sprigs','lilacs','violets','fuchsias','wisterias','heathers','periwinkles'];
 const missing=popular.filter(name=>!readConcepts(name).some(m=>m.concept.group==='flower'&&!m.fuzzy));
 assert.deepEqual(missing,[],`not understood: ${missing.join(', ')}`);
 // Philippine names stay themselves in the scene's title.
 assert.equal(describeSpec(flowerSpec('Waling-waling and sampaguita')).title,'A bouquet of waling-waling & sampaguita');
 assert.equal(describeSpec(flowerSpec('A single red gumamela')).title,'A single red gumamela');
});
test('a color that is also a flower is the flower only when no other flower is named',()=>{
 for(const [prompt,name] of [['A bouquet of lavender','lavender'],['Lilac at sunset','lilac'],['Violet in a glass vase','violet'],['Wisteria by moonlight','wisteria']]){
  assert.equal(flowerSpec(prompt).flowers[0].name[0],name,prompt);
 }
 const tulips=flowerSpec('Lavender tulips');
 assert.equal(tulips.flowers[0].name[0],'tulip');
 assert.equal(colorFor(tulips,'tulip',0,tulips.flowers[0]),'lavender');
 assert.equal(flowerSpec('Pink roses with lavender wrapping').flowers[0].name[0],'rose');
 assert.equal(describeSpec(flowerSpec('A bouquet of lavender')).title,'A bouquet of lavender'); // said once, not twice
 assert.equal(flowerSpec('Red at sunset').flowers[0].name[0],'rose'); // a plain color still means roses in it
});
test('spike flowers grow as a tall spike of florets, not a round head',()=>{
 for(const prompt of ['lavender sprigs','snapdragons','delphiniums','hyacinths','gladioli','lupines','foxgloves','stock flowers'])assert.equal(flowerSpec(prompt).flowers[0].form,'spike',prompt);
});
test('the shuffle and the ideas show every flower shape and every place the studio can grow',()=>{
 const specs=allSamples.map(p=>flowerSpec(p));
 const shapes=new Set(specs.flatMap(s=>s.flowers.map(f=>f.form??f.kind)));
 for(const shape of ['rose','peony','tulip','lotus','sunflower','daisy','lily','hydrangea','carnation','dahlia','orchid','blossom','poppy','hibiscus','daffodil','spike','twig','phalaenopsis','protea','wisteria','gypsophila'])assert.ok(shapes.has(shape),`no idea grows a ${shape}`);
 const places=new Set(specs.map(s=>s.setting));
 for(const place of ['bouquet','vase','pond','waterfall','meadow','single','spray'])assert.ok(places.has(place),`no idea grows a ${place}`);
 const group=title=>guideGroups.find(g=>g.title===title).prompts.map(p=>flowerSpec(p));
 for(const spec of group('Tall spike flowers'))assert.ok(spec.flowers.some(f=>f.form==='spike'||f.form==='wisteria')); // wisteria's chains hang
 const philippine=['sampaguita','waling-waling','santan','gumamela','kalachuchi','ilang-ilang','dama de noche','rosal','bougainvillea','cattleya','vanda'];
 for(const spec of group('Philippine flowers'))assert.ok(spec.flowers.some(f=>philippine.includes(f.name[0])));
 for(const spec of group('Single flowers & branches'))assert.ok(['single','spray'].includes(spec.setting));
});

/* ---------- Surprises: a gift box and bursts, only when the description asks ---------- */
test('a surprise box opens only when the words ask for one, and always bursts with something',()=>{
 const asked=flowerSpec('Unboxing the surprise of cherry blossom flowers with explosions of flower');
 assert.equal(asked.unbox,true);
 assert.deepEqual(asked.bursts,['petals']);
 assert.ok(asked.flowers.some(f=>f.name[0]==='cherry blossom'),'the flowers named still grow');
 for(const plain of ['Pink roses in a glass vase','Golden sunflowers in a meadow with butterflies','Wall-E surprised by a red rose','Two dozen deep red roses with floating hearts at sunset']){
  const spec=flowerSpec(plain);
  assert.equal(spec.unbox,undefined,`no box asked for in: ${plain}`);
  assert.equal(spec.bursts,undefined,`no burst asked for in: ${plain}`);
 }
 assert.deepEqual(flowerSpec('A surprise gift box of sunflowers').bursts,['petals']);
 assert.deepEqual(flowerSpec('a pop-up box of tulips with a burst of confetti').bursts,['confetti']);
});
test('what bursts is what the words say, and an effect carried by a burst bursts instead of floating',()=>{
 assert.deepEqual(flowerSpec('Red roses bursting with little hearts').bursts,['hearts']);
 assert.deepEqual(flowerSpec('Red roses bursting with little hearts').effects,[]);
 assert.deepEqual(flowerSpec('An explosion of pink peonies and bubbles').bursts,['petals','bubbles']);
 assert.deepEqual(flowerSpec('roses with a burst of sparkles').bursts,['sparkles']);
 assert.deepEqual(flowerSpec('roses with a confetti explosion').bursts,['confetti']);
 assert.deepEqual(flowerSpec('Floating hearts and pink roses').effects,['hearts'],'hearts on their own still float');
 const scene=describeSpec(flowerSpec('Unboxing a surprise box of red roses with a shower of hearts'));
 assert.match(scene.scene,/^Out of a surprise box, in a burst of hearts/);
 assert.ok(scene.tags.includes('Surprise box')&&scene.tags.includes('Heart burst'));
});

test('colors said with the box color the box, not the flowers',()=>{
 const box=p=>{const b=flowerSpec(p).box;return b?[b.paper.name,b.ribbon?.name].filter(Boolean).join('+'):'';};
 assert.equal(box('a red gift box with pink roses'),'red');
 assert.equal(box('pink roses in a gold surprise box'),'gold');
 assert.equal(box('a black and gold gift box of red roses'),'black+gold');
 assert.equal(box('a gift box in red and gold with white lilies'),'red+gold');
 assert.equal(box('Unboxing a mint green box of daisies'),'mint green','two color words together are one color');
 assert.equal(box('a deep purple surprise box'),'deep purple');
 assert.equal(box('red roses in a gift box'),'','the flowers keep their color');
 assert.equal(box('a box in pink roses'),'');
 assert.equal(box('Unboxing the surprise of red gardenia and peony with explosions of pink flower'),'');
 const lavender=flowerSpec('unboxing a lavender box of sunflowers');
 assert.equal(lavender.box.paper.name,'lavender');
 assert.equal(colorFor(lavender,'sunflower',0),'yellow','the sunflowers stay yellow');
 assert.equal(flowerSpec('red roses in a gift box').flowers[0].colors?.[0],'red');
 assert.equal(flowerSpec('pink roses in a bloom box').unbox,undefined,'a bloom box is a bouquet, not a surprise');
 const told=describeSpec(flowerSpec('a black and gold gift box of red roses'));
 assert.match(told.scene,/^Out of a black & gold surprise box/);
 assert.ok(told.tags.includes('Black & gold surprise box'));
});

/* ---------- Who it's for, and the occasions ---------- */
test('who a gift is for survives its link, sets the closing line, and nothing else is accepted',async()=>{
 const {noteSignoff,giftWords,recipients}=await import('../lib/gift.ts');
 for(const recipient of recipients) assert.equal(decodeGift(encodeGift({...gift,recipient})).recipient,recipient);
 assert.equal('recipient' in decodeGift(encodeGift(gift)),false,'old gifts stay as they were');
 assert.throws(()=>validateGift({...gift,recipient:'boss'}));
 assert.equal(noteSignoff({from:'Jamie'}),'With love, Jamie');
 assert.equal(noteSignoff({from:'Jamie',recipient:'mom'}),'Love always, Jamie');
 assert.equal(noteSignoff({from:'Jamie',recipient:'coworker'}),'Warmly, Jamie');
 assert.equal(noteSignoff({from:'Jamie',recipient:'coworker',signoff:'Cheers, J'}),'Cheers, J');
 assert.equal(giftWords('teacher').note,'note');
 assert.equal(giftWords().note,'love note');
});
test('every occasion has a mood, a line for a partner and for anyone else, and comes up for everyone',async()=>{
 const {occasionMoods}=await import('../lib/flower-spec.ts');
 const {starterLines,starterLine,occasionsFor}=await import('../lib/occasions.ts');
 const {recipients}=await import('../lib/gift.ts');
 for(const occasion of moods){
  assert.ok(occasionMoods[occasion],`${occasion} has no mood`);
  assert.ok(starterLines[occasion]?.love&&starterLines[occasion]?.warm,`${occasion} has no starter line`);
  assert.doesNotMatch(starterLines[occasion].warm,/my love\b/i,`${occasion}: the line for anyone says "my love"`);
 }
 for(const recipient of [undefined,...recipients]){
  const list=occasionsFor(recipient);
  assert.deepEqual([...list].sort(),[...moods].sort(),`every occasion is offered for ${recipient}`);
 }
 assert.equal(occasionsFor('mom')[0],'Happy Mother’s Day');
 assert.equal(occasionsFor('dad')[0],'Happy Father’s Day');
 assert.notEqual(starterLine('Good night','mom'),starterLine('Good night','partner'));
});
test('the moonlit pond: its words grow one flower that opens at night, any kind, never robots or a box',()=>{
 for(const prompt of['A pink lotus on a moonlit pond','a red rose on a pond at night','sunflower with fireflies on a pond','white daisy, glowing pond','a pink lotus opening on a moonlit pond','lawa ng alitaptap, red tulip']){
  const s=flowerSpec(prompt);
  assert.equal(s.setting,'moonpond',prompt);
  assert.equal(s.sky,'night',prompt);
  assert.equal(s.count,1,prompt);
  assert.ok(s.effects.includes('fireflies'),prompt);
 }
 // Its words never swallow the flower: the rose is still a rose.
 assert.deepEqual(flowerSpec('a red rose on a moonlit pond').kinds,['rose']);
 assert.deepEqual(flowerSpec('a white lily on a moonlit pond').kinds,['lily']);
 // "Three lotuses" still grows one: the little flowers come with the photos, one for each.
 assert.equal(flowerSpec('three lotuses on a moonlit pond').count,1);
 // WALL-E and EVE can't stand on its water, and a box can't land on it: the classic pond keeps everything named.
 const robots=flowerSpec('WALL-E and EVE by a moonlit pond');
 assert.equal(robots.setting,'pond'); assert.equal(robots.creatures.filter(c=>c.kind==='robot').length,2);
 assert.equal(flowerSpec('a surprise box of lotuses on a moonlit pond').setting,'pond');
 // Only its own phrases choose it: a pond under a full moon is the classic pond at night.
 assert.equal(flowerSpec('pink lotuses on a pond under a full moon').setting,'pond'); assert.equal(flowerSpec('pink lotuses on a pond under a full moon').sky,'night');
 const words=describeSpec(flowerSpec('A pink lotus on a moonlit pond'));
 assert.equal(words.title,'Pink lotus on a moonlit pond');
 assert.ok(!words.tags.includes('By moonlight'));
 assert.ok(words.tags.includes('Moonlit pond'));
});
test('Snowman comes when named, and holds what the words give him: one stem, or a little bouquet in both arms',()=>{
 const cast=p=>flowerSpec(p).creatures.filter(c=>c.kind==='robot').map(c=>c.species);
 assert.deepEqual(cast('Snowman'),['Snowman']);
 assert.deepEqual(cast('snowman and eve and wall-e'),['WALL-E','EVE','Snowman']); // always listed in the same order
 assert.deepEqual(cast('a talking snowman with a red rose'),['Snowman']);
 // With gift, present or box, "snowman" is the Christmas snowman design, and the snowman himself can stand beside one.
 assert.deepEqual(cast('a snowman gift'),[]); assert.deepEqual(cast('a snowman'),['Snowman']); assert.deepEqual(cast('olaf'),[]); // (he's gone) assert.equal(flowerSpec('a snowman gift').present,'snowman');
 const beside=flowerSpec('a snowman christmas gift with snowman');
 assert.deepEqual(cast('a snowman christmas gift with snowman'),['Snowman']); assert.equal(beside.present,'snowman'); assert.equal(beside.bare,undefined);
 // One stem: named, "a single" one, or just told to hold a flower (a red rose).
 for(const p of ['Snowman holding a sunflower','Snowman holding a single red rose','Snowman with a pink tulip','snowman giving a daisy']){
  const s=flowerSpec(p); assert.equal(s.bare,true,p); assert.equal(s.holder,'Snowman',p); assert.equal(s.carry,undefined,p);
 }
 assert.equal(flowerSpec('Snowman').holder,undefined);
 assert.equal(describeSpec(flowerSpec('Snowman holding a flower')).scene,'The snowman holds a red rose');
 assert.equal(describeSpec(flowerSpec('Snowman')).title,'Snowman');
 // A plain bouquet, or a number of flowers and no other place: he hugs it. Its wrapping and ribbon still dress it.
 let s=flowerSpec('Snowman with a bouquet of red roses');
 assert.equal(s.bare,true); assert.equal(s.carry,'bunch'); assert.equal(s.count,9); assert.equal(s.holder,'Snowman');
 assert.equal(describeSpec(s).scene,'The snowman holds a bouquet of red roses');
 assert.ok(describeSpec(s).tags.includes('Bouquet in his arms · 9'));
 s=flowerSpec('Snowman with seven sunflowers'); assert.equal(s.carry,'bunch'); assert.equal(s.count,7);
 s=flowerSpec('Snowman holding twenty roses'); assert.equal(s.count,15); // no more than he can get his arms round
 s=flowerSpec('snowman hugging a bouquet of pink tulips wrapped in black paper with a gold ribbon');
 assert.equal(s.carry,'bunch'); assert.equal(s.wrap.name,'black'); assert.equal(s.ribbon.name,'gold');
 // Any other place is grown as usual, and he stands in it (with a stem only when told to hold, give or smell one).
 s=flowerSpec('Snowman in a meadow of sunflowers'); assert.equal(s.bare,undefined); assert.equal(s.setting,'meadow'); assert.equal(s.holder,undefined); assert.equal(s.carry,undefined);
 s=flowerSpec('pink peonies in a glass vase with Snowman'); assert.equal(s.bare,undefined); assert.equal(s.setting,'vase'); assert.equal(s.carry,undefined);
 assert.equal(flowerSpec('Snowman smelling the flowers beside a glass vase of pink peonies').holder,'Snowman');
 assert.equal(flowerSpec('a dozen roses in a hat box with snowman').setting,'flowerbox');
 // WALL-E brings the flower himself, so with him Snowman's hands stay free and the bouquet is grown as usual.
 s=flowerSpec('Wall-E and Snowman with a bouquet of roses'); assert.equal(s.carry,undefined); assert.equal(s.holder,'WALL-E'); assert.equal(s.bare,undefined);
 s=flowerSpec('Eve and Snowman with a bouquet of roses'); assert.equal(s.carry,'bunch'); assert.equal(s.holder,'Snowman');
 // He can't stand on the moonlit pond's water either.
 assert.equal(flowerSpec('Snowman by a moonlit pond').setting,'pond');
 // Koi bring their pond, and he stands beside it.
 assert.equal(flowerSpec('Snowman with koi fish').bare,undefined);
});
test('with a surprise box, Snowman told to hold or give something is the surprise inside it',()=>{
 let s=flowerSpec('A surprise gift with Snowman holding a single pink tulip');
 assert.equal(s.unbox,true); assert.equal(s.bare,true); assert.equal(s.holder,'Snowman'); assert.equal(s.carry,undefined);
 s=flowerSpec('Surprise box with Snowman holding a bouquet of red roses and confetti');
 assert.equal(s.unbox,true); assert.equal(s.bare,true); assert.equal(s.carry,'bunch'); assert.deepEqual(s.bursts,['confetti']);
 assert.equal(describeSpec(s).scene,'Out of a surprise box, in a burst of confetti, the snowman holds a bouquet of red roses');
 // Otherwise the box holds the flowers, as it always does, and he stands beside it.
 s=flowerSpec('Unboxing a surprise bouquet of pink roses with Snowman');
 assert.equal(s.unbox,true); assert.equal(s.bare,undefined); assert.equal(s.carry,undefined); assert.equal(s.setting,'bouquet');
 s=flowerSpec('A gift box of tulips with Wall-E and Snowman'); assert.equal(s.bare,undefined);
});
test('Snowman does every move the robots do but fly, and his own moves are only his',()=>{
 const moves=p=>(flowerSpec(p).moves??[]).map(m=>`${m.robot}:${m.move}`);
 assert.deepEqual(moves('Snowman likes warm hugs'),['Snowman:hug']);
 assert.deepEqual(moves('happy Snowman falls apart then takes a bow'),['Snowman:happy','Snowman:fallapart','Snowman:bow']);
 assert.deepEqual(moves('Snowman and Eve dancing'),['Snowman:dance','EVE:dance']);
 assert.deepEqual(moves('Snowman flying'),[]); // only EVE flies
 assert.deepEqual(moves('Snowman and Eve flying'),['EVE:fly']);
 assert.deepEqual(moves('Wall-E giving Eve a tiny red rose'),[]); // giving, hugging and the rest are Snowman's
 assert.deepEqual(moves('Eve hugging Wall-E'),[]);
 assert.deepEqual(moves('Wall-E and Eve with Snowman clapping'),['Snowman:clap']);
 assert.deepEqual(moves('shy Snowman blows a kiss :*'),['Snowman:shy','Snowman:kiss']);
 assert.deepEqual(moves('Snowman sneezing his head off at a daisy'),['Snowman:sneeze']);
 assert.deepEqual(moves('snowman smelling the flowers'),['Snowman:sniff']);
 assert.deepEqual(moves('Snowman melting, sad Eve'),['Snowman:melt','EVE:sad']);
 assert.equal(describeSpec(flowerSpec('Wall-E and Eve with Snowman clapping')).scene,'WALL-E offers EVE a red rose, the snowman claps');
 // Melting for someone is wholehearted, but only when he is there to melt.
 assert.equal(flowerSpec('Snowman melting for you').mood,'passion');
 assert.equal(flowerSpec('red roses, melting for you').mood,'tender');
 // Without him, his words change nothing in a scene.
 for(const [a,b] of [['Red roses for you','Red roses'],['Pink tulips in a glass vase, a big hug','Pink tulips in a glass vase'],['Sunflowers in a meadow in summer','Sunflowers in a meadow'],['Wall-E giving Eve a rose','Wall-E and Eve with a rose']]){
  const strip=s=>({...s,seed:0});
  assert.deepEqual(strip(flowerSpec(a)),strip(flowerSpec(b)),a);
 }
 // His personal flurry: only his, and it comes with a summer day.
 const summer=flowerSpec('Snowman in summer'); assert.equal(summer.flurry,true); assert.equal(summer.sky,'day');
 assert.equal(flowerSpec('red roses in summer').flurry,undefined);
 assert.equal(flowerSpec('Snowman at night with his own personal flurry').sky,'night');
 assert.ok(describeSpec(summer).tags.includes('Personal flurry'));
 // Everyday words one typo from his moves stay everyday words.
 for(const p of ['roses for our meeting','photos hanging by the roses','thanks for helping me'])assert.equal(readConcepts(p).some(m=>m.concept.group==='action'),false,p);
});
test('every Snowman prompt in the guide names him, and between them they show all his own moves',()=>{
 const own=['hug','melt','sneeze','sniff','kiss','bow','clap','fallapart','give'], shown=new Set();
 for(const title of ['Snowman','Snowman in every scene'])for(const p of guideGroups.find(g=>g.title===title).prompts){
  const s=flowerSpec(p);
  assert.ok(s.creatures.some(c=>c.species==='Snowman'),p);
  (s.moves??[]).filter(m=>m.robot==='Snowman').forEach(m=>shown.add(m.move));
 }
 for(const move of own)assert.ok(shown.has(move),`no example for ${move}`);
 const scenes=guideGroups.find(g=>g.title==='Snowman in every scene').prompts.map(p=>flowerSpec(p));
 assert.ok(scenes.filter(s=>s.unbox&&s.bare).length>=2); // he is the surprise in the box
 assert.ok(scenes.some(s=>s.setting==='christmas')&&scenes.some(s=>s.setting==='meadow')&&scenes.some(s=>s.setting==='pond')&&scenes.some(s=>s.setting==='heartbox')&&scenes.some(s=>s.setting==='vase'));
 assert.ok(scenes.some(s=>s.creatures.filter(c=>c.kind==='robot').length===3)); // all three in a row
});
test('a bouquet can be dressed in a printed paper or a film, in the colors said with it',()=>{
 const pink=flowerSpec('pink snapdragons in pink gingham with a green ribbon');
 assert.equal(pink.pattern,'gingham'); assert.equal(pink.wrap.name,'pink'); assert.equal(pink.ribbon.name,'green'); assert.deepEqual(pink.colors,['pink']);
 assert.equal(describeSpec(pink).scene,'Wrapped in pink gingham paper and tied with a green ribbon');
 // Two colors with a print: the one that isn't white is the paper's, a second non-white one its accent.
 const red=flowerSpec('red roses in red and white gingham');
 assert.equal(red.wrap.name,'red & white'); assert.equal(red.wrapAccent,undefined); assert.deepEqual(red.colors,['red']);
 const navy=flowerSpec('peonies in navy and gold stripes');
 assert.equal(navy.pattern,'stripe'); assert.equal(navy.wrap.hex,'#1d3765'); assert.equal(navy.wrapAccent.name,'gold'); assert.deepEqual(navy.colors,[]);
 for(const [prompt,pattern] of [['sunflowers in yellow gingham paper','gingham'],['roses in checkered wrapping','gingham'],['Pink roses in plaid wrapping','plaid'],
  ['tulips in tartan paper','plaid'],['gerberas in blue polka dot paper','polka'],['roses in a polka-dotted wrap','polka'],['hydrangeas in striped paper','stripe'],
  ['lilies in pinstripe wrapping','stripe'],['white roses in frosted paper','frosted'],['roses in translucent wrap','frosted'],['peonies in organza','frosted'],
  ['red roses in clear cellophane','clear'],['tulips in cellophane','clear'],['roses in a transparent wrap','clear']])
  assert.equal(flowerSpec(prompt).pattern,pattern,prompt);
 // A print with no color named borrows the flowers' own (it's drawn so); the description names just the print.
 assert.equal(flowerSpec('sunflowers in gingham').wrap,undefined);
 assert.equal(describeSpec(flowerSpec('red roses in clear cellophane')).scene,'Wrapped in clear cellophane');
 assert.equal(describeSpec(flowerSpec('roses in frosted paper')).tags.includes('Frosted wrap'),true);
 // Words that mean something else on their own stay what they were.
 for(const plain of ['frosted roses in the snow','a clear night sky with roses','roses on a clear day','a milky way of stars over tulips','pink roses'])
  assert.equal(flowerSpec(plain).pattern,undefined,plain);
 const cat=flowerSpec('an orange striped cat with roses');
 assert.equal(cat.creatures[0].tint,'orange'); assert.equal(cat.wrap,undefined);
});
test('a bouquet can be slim, or laid on its side; filled with greenery or eucalyptus; tied with twine or a long ribbon',()=>{
 assert.equal(flowerSpec('a slim bouquet of white tulips with a lilac ribbon').wrapShape,'slim');
 assert.equal(flowerSpec('a tall and slim bouquet of roses').wrapShape,'slim');
 assert.equal(flowerSpec('pink lilies laid on its side in lilac paper').wrapShape,'lying');
 assert.equal(flowerSpec('red roses lying down').wrapShape,'lying');
 assert.equal(flowerSpec('a presentation bouquet of calla lilies').wrapShape,'lying');
 assert.equal(describeSpec(flowerSpec('pink lilies laid on its side')).title,'A bouquet of pink lilies, laid on its side');
 assert.equal(describeSpec(flowerSpec('a slim bouquet of tulips')).title,'A slim bouquet of tulips');
 // Someone else lying down is just that.
 assert.equal(flowerSpec('a cat lying down by red roses').wrapShape,undefined);
 assert.equal(flowerSpec('roses with eucalyptus').filler,'eucalyptus');
 assert.equal(flowerSpec('tulips with just greenery').filler,'greenery');
 assert.equal(flowerSpec("roses with no baby's breath").filler,'greenery');
 assert.equal(flowerSpec('peonies with greenery and eucalyptus').filler,'eucalyptus');
 assert.equal(describeSpec(flowerSpec('roses with eucalyptus')).scene,'With eucalyptus');
 const twine=flowerSpec('hydrangeas in blue paper tied with red twine');
 assert.equal(twine.tie,'twine'); assert.equal(twine.ribbon.name,'red'); assert.equal(twine.wrap.name,'blue');
 assert.equal(describeSpec(twine).scene,'Wrapped in blue paper and tied with red twine');
 // Kraft paper is tied with twine, unless a ribbon is asked for.
 assert.equal(flowerSpec('sunflowers in kraft paper').tie,'twine');
 assert.equal(flowerSpec('Sunflowers in kraft paper with a green ribbon').tie,undefined);
 const long=flowerSpec('roses with a long gold ribbon');
 assert.equal(long.tie,'long'); assert.equal(long.ribbon.name,'gold');
 assert.equal(describeSpec(long).scene,'Tied with a long, trailing gold ribbon');
 assert.equal(flowerSpec('tulips with trailing ribbons').tie,'long');
 assert.equal(flowerSpec('roses with a ribbon').tie,undefined);
});
test('florist shapes (Korean, diamond fold, paper cone, gathered), a sleeve over the stems, and the studio wall',()=>{
 assert.equal(flowerSpec('blue hydrangeas in light blue paper, korean style').wrapShape,'flared');
 assert.equal(flowerSpec('orange gerberas in polka dot paper, diamond fold').wrapShape,'diamond');
 assert.equal(flowerSpec('red roses in red gingham, a paper cone').wrapShape,'cone');
 assert.equal(flowerSpec('sunflowers in yellow gingham, gathered paper').wrapShape,'gathered');
 assert.equal(describeSpec(flowerSpec('blue hydrangeas korean style')).title,'A Korean-style bouquet of ocean blue hydrangeas');
 assert.equal(describeSpec(flowerSpec('red roses in a paper cone')).title,'A petite bouquet of red roses in a paper cone');
 // A petite cone holds about seven, unless a number is said.
 assert.equal(flowerSpec('red roses in a paper cone').count,7);
 assert.equal(flowerSpec('twelve red roses in a paper cone').count,12);
 // The cone bouquet and cone cup are still their own crafted styles.
 assert.equal(flowerSpec('a paper cone bouquet of roses').setting,'conebouquet');
 assert.equal(flowerSpec('pink snapdragons in pink gingham, paper to the bottom').sleeve,true);
 assert.equal(flowerSpec('roses laid on its side, paper to the bottom').sleeve,undefined);
 // The studio: asked for (its color said before it), or with any florist style; never for the plain bouquet.
 assert.equal(flowerSpec('red roses').studio,undefined);
 assert.equal(flowerSpec('red roses in pink paper').studio,undefined);
 assert.deepEqual(flowerSpec('red roses in red gingham').studio,{});
 assert.deepEqual(flowerSpec('pink lilies laid on its side').studio,{});
 const wall=flowerSpec('pink snapdragons against a blue wall');
 assert.equal(wall.studio.color.name,'blue'); assert.equal(wall.colors.includes('blue'),false);
 assert.equal(flowerSpec('white tulips on a sage backdrop').studio.color.name,'sage');
 // Only a hand-tied bouquet, by day, in clear weather; and "a wall of roses" is the roses.
 assert.equal(flowerSpec('red roses in red gingham at night').studio,undefined);
 assert.equal(flowerSpec('red roses in red gingham in the rain').studio,undefined);
 assert.equal(flowerSpec('roses in a vase against a pink wall').studio,undefined);
 assert.equal(flowerSpec('a wall of roses').studio,undefined);
 assert.equal(describeSpec(wall).tags.includes('Blue studio wall'),true);
});

test('gifts given with the flowers: each by its words, in the color said with it, never a color the flowers lose',()=>{
 const g=s=>(flowerSpec(s).gifts??[]).map(x=>x.kind+(x.color?':'+x.color.name:''));
 assert.deepEqual(g('red roses with a box of chocolates and a teddy bear'),['chocolates','teddy']);
 assert.deepEqual(g('roses with chocolates'),['chocolates']);
 assert.deepEqual(g('pink peonies with pink macarons and a love letter'),['macarons:pink','letter']);
 assert.deepEqual(g('a white teddy bear with red roses'),['teddy:white']);
 assert.deepEqual(flowerSpec('a white teddy bear with red roses').colors,['red']);
 assert.deepEqual(g('red roses with an engagement ring — will you marry me'),['ring']);
 assert.deepEqual(g('sunflowers with heart balloons and a birthday cake'),['balloons','cake']);
 assert.deepEqual(g('pink tulips with perfume and candles'),['perfume','candles']);
 // Champagne alone is the drink; before a flower it's a color.
 assert.deepEqual(g('white roses with champagne and candles'),['candles','champagne']);
 assert.equal(flowerSpec('champagne roses').gifts,undefined);
 assert.deepEqual(flowerSpec('champagne roses').colors,['white']);
 // "A ring of roses" is the roses; "chocolate" alone is still a color.
 assert.equal(flowerSpec('a ring of roses').gifts,undefined);
 assert.equal(flowerSpec('roses with a chocolate ribbon').ribbon.name,'chocolate');
 assert.equal(describeSpec(flowerSpec('red roses with a box of chocolates and a teddy bear')).scene,'With a heart box of chocolates & a teddy bear');
 assert.ok(describeSpec(flowerSpec('red roses with candles')).tags.includes('Candlelight'));
});
test('paper: a pop-up book (drawn unless another style is said), the drawn style, and folded paper gifts',()=>{
 const f=flowerSpec('red roses in a pop-up book');
 assert.equal(f.popup,true); assert.equal(f.style,'sketch'); assert.equal(f.setting,'bouquet');
 assert.equal(flowerSpec('pink roses in a pop-up book in watercolor').style,'watercolor');
 assert.equal(flowerSpec('a paper diorama of white lilies').popup,true);
 // Not round flowers growing outdoors, and the book is its own place and its own opening.
 // A pond (meadow, waterfall) opens as a painted nature room, drawn only when the words ask.
 assert.equal(flowerSpec('roses on a pond in a pop-up book').popup,true);
 assert.equal(flowerSpec('roses on a pond in a pop-up book').style,undefined);
 assert.equal(flowerSpec('pink roses on a wooden table in a pop-up book').surface,undefined);
 assert.equal(flowerSpec('unboxing roses in a pop-up book').unbox,undefined);
 // "A pop-up gift" is still the surprise box.
 assert.equal(flowerSpec('a pop-up gift of roses').unbox,true);
 assert.equal(flowerSpec('a pop-up gift of roses').popup,undefined);
 assert.equal(flowerSpec('sunflowers in a vase, hand-drawn').style,'sketch');
 assert.equal(flowerSpec('a doodle of daisies').style,'sketch');
 assert.equal(flowerSpec('cartoon roses').style,'toon');
 const g=s=>(flowerSpec(s).gifts??[]).map(x=>x.kind+(x.color?':'+x.color.name:''));
 assert.deepEqual(g('white lilies with an origami heart, a jar of lucky stars and paper cranes'),['paperheart','luckystars','cranes']);
 assert.deepEqual(g('roses with a pink paper boat'),['boat:pink']);
 assert.deepEqual(g('tulips with origami'),['cranes']);
 // A bird of paradise is still the flower.
 assert.equal(flowerSpec('crane flowers').gifts,undefined);
 const d=describeSpec(flowerSpec('pink tulips in a vase in a pop-up book with paper cranes'));
 assert.ok(d.tags.includes('Pop-up book') && d.tags.includes('Drawn') && d.tags.includes('Paper cranes'));
 assert.match(d.scene,/^In a pop-up paper book/);
 // The toon room: the same book, its room real 3D furniture in mesh toon. By name, or the book said with mesh toon.
 for(const p of['pink roses in a toon room','red roses in a dollhouse','tulips in a mesh toon pop-up book','sunflowers in a pop-up book, mesh toon']){
  const r=flowerSpec(p); assert.equal(r.popup,true,p); assert.equal(r.room,true,p); assert.equal(r.style,'toon',p);
 }
 assert.equal(flowerSpec('red roses in a pop-up book').room,undefined);
 assert.ok(describeSpec(flowerSpec('pink roses in a toon room')).tags.includes('Toon room'));
 assert.equal(flowerSpec('roses on a pond in a dollhouse').room,undefined);
});

test('pop-up books combine with every setting, sky, weather, gift, place and style',()=>{
 const wild=['pond','meadow','waterfall'];
 const bases=[['pink roses in a pop-up book','bouquet'],['pink roses in a toon room','bouquet'],['pink roses in a dollhouse','bouquet'],['tulips in a glass vase in a pop-up book','vase'],
  ['a heart box of roses in a pop-up book','heartbox'],['a single red rose in a pop-up book','single'],['a snowflake christmas gift in a pop-up book','christmas'],
  ['a cone cup of pink roses in a pop-up book','conecup'],['pink lotuses on a pond in a pop-up book','pond'],['tulips in a meadow in a pop-up book','meadow'],
  ['irises beneath a waterfall in a pop-up book','waterfall'],['a pink lotus on a moonlit pond in a pop-up book','pond']];
 const extras=['',' at sunset',' by moonlight',' in the rain',' in falling snow',' with a teddy bear and paper cranes',' with a jar of lucky stars',' with confetti',' on a wooden table',' in watercolor',' with butterflies',' with fireflies',' with floating hearts'];
 for(const [base,setting] of bases)for(const extra of extras){
  const prompt=base+extra, s=flowerSpec(prompt);
  assert.equal(s.popup,true,prompt);
  assert.equal(s.setting,setting,prompt);
  assert.equal(s.surface,undefined,prompt); // the book is its own place
  assert.equal(s.unbox,undefined,prompt);  // and its own opening
  if(wild.includes(setting)){ assert.equal(s.room,undefined,prompt); if(!/watercolor/.test(extra))assert.equal(s.style,undefined,prompt); }
  else if(/toon room|dollhouse/.test(base)){ assert.equal(s.room,true,prompt); assert.equal(s.style,/watercolor/.test(extra)?'watercolor':'toon',prompt); }
  else assert.equal(s.style,/watercolor/.test(extra)?'watercolor':'sketch',prompt);
  if(/sunset/.test(extra))assert.equal(s.sky,'sunset',prompt);
  if(/moonlight/.test(extra))assert.equal(s.sky,'night',prompt);
  if(/teddy/.test(extra))assert.deepEqual(s.gifts.map(g=>g.kind),['teddy','cranes'],prompt);
  if(/lucky stars/.test(extra))assert.deepEqual(s.gifts.map(g=>g.kind),['luckystars'],prompt);
  if(/confetti/.test(extra))assert.ok(s.bursts.includes('confetti'),prompt);
  const d=describeSpec(s);
  assert.ok(d.tags.some(t=>['Pop-up book','Toon room','Nature pop-up book'].includes(t)),prompt);
 }
 // WALL-E and EVE named with the book join it, as they do when a bouquet is named with it.
 { const r=flowerSpec('Wall-E and Eve dancing in a pop-up book'); assert.equal(r.popup,true); assert.equal(r.bare,undefined); assert.deepEqual(r.creatures.map(c=>c.species),['WALL-E','EVE']); }
});

test('real places to set the flowers down: a bouquet lies there, a vase stands, a standing shape stands',()=>{
 const p=s=>{const x=flowerSpec(s);return [x.setting,x.surface,x.wrapShape??''].join(' ');};
 assert.equal(p('red roses on a wooden table'),'bouquet table lying');
 assert.equal(p('white tulips in a glass vase by the window'),'vase window ');
 assert.equal(p('pink peonies on a picnic blanket'),'bouquet picnic lying');
 assert.equal(p('sunflowers at the beach'),'bouquet beach lying');
 assert.equal(p('pink roses on the bed'),'bouquet bed lying');
 assert.equal(p('pink roses at a café'),'bouquet marble lying');
 assert.equal(p('white roses on a garden bench'),'bouquet bench lying');
 assert.equal(p('roses lying on the table'),'bouquet table lying');
 assert.equal(p('blue hydrangeas korean style on a wooden table'),'bouquet table flared');
 // Set down somewhere real, it's no longer in the studio; a place nobody said leaves the bouquet as it always was.
 assert.equal(flowerSpec('red roses in red gingham on a wooden table').studio,undefined);
 assert.equal(flowerSpec('red roses').surface,undefined);
 assert.equal(flowerSpec('red roses in a meadow at the beach').surface,undefined);
 assert.equal(describeSpec(flowerSpec('red roses on a wooden table')).title,'A bouquet of red roses on a wooden table');
 assert.equal(describeSpec(flowerSpec('white tulips in a glass vase by the window')).title,'Ivory tulips in a glass vase by a sunny window');
});
test('morning dew and watercolor are their own words',()=>{
 assert.deepEqual(flowerSpec('pink roses with morning dew').effects,['dew']);
 assert.deepEqual(flowerSpec('dewy white peonies').effects,['dew']);
 assert.deepEqual(flowerSpec('roses').effects,[]);
 assert.equal(flowerSpec('a watercolor bouquet of pink peonies').style,'watercolor');
 assert.equal(flowerSpec('hand-painted lavender in a glass vase').style,'watercolor');
 assert.equal(flowerSpec('a cartoon bouquet').style,'toon');
 assert.ok(describeSpec(flowerSpec('a watercolor bouquet of roses')).tags.includes('Watercolor'));
});
test('painted, oil and gouache are their own words, and combine the right way',()=>{
 const style=p=>flowerSpec(p).style;
 // plain painting words follow the sun; a named medium is kept
 for(const p of['painted red roses','an impressionist meadow of poppies','red roses with visible brushstrokes','a painting of pink tulips','painterly lilies in a vase'])assert.equal(style(p),'painted',p);
 for(const p of['an oil painting of red roses','red roses, oil on canvas','sunflowers painted in oils','impasto peonies'])assert.equal(style(p),'oil',p);
 for(const p of['a gouache bouquet of tulips','tulips in gouache','a gouache painting of lilies'])assert.equal(style(p),'gouache',p);
 // watercolor keeps its own words (and wins over plain "painted"); toon said first stays toon
 assert.equal(style('hand-painted lavender in a glass vase'),'watercolor');
 assert.equal(style('roses painted in watercolor'),'watercolor');
 assert.equal(style('a cartoon oil painting of roses'),'toon');
 assert.equal(style('an oil painting of roses in toon style'),'oil');
 // and the rest of the prompt still reads as before
 const s=flowerSpec('Lavender irises beneath a waterfall, painted in oils');
 assert.equal(s.setting,'waterfall'); assert.equal(s.style,'oil');
 const r=flowerSpec('Eve waving at dawn in gouache');
 assert.ok(r.bare); assert.equal(r.sky,'dawn'); assert.equal(r.style,'gouache');
 assert.equal(flowerSpec('Daisies on a picnic blanket, oil on canvas').surface,'picnic');
 assert.equal(flowerSpec('Impressionist sunflowers in a meadow at sunset').setting,'meadow');
 assert.ok(describeSpec(flowerSpec('an oil painting of roses')).tags.includes('Oil painting'));
 assert.ok(describeSpec(flowerSpec('tulips in gouache')).tags.includes('Gouache'));
 assert.ok(describeSpec(flowerSpec('painted roses')).tags.includes('Painted'));
});

test('characters join a scene that asks for more than them, and never replace it',()=>{
 // The prompt from the studio: the book, the tulips and the origami all stay, WALL-E and EVE with them, a rose in WALL-E's hand.
 const s=flowerSpec('Pink tulips in a pop-up book with paper cranes with origami hearts with a paper boat, Eve flying around, Wall-E giving Eve a rose');
 assert.equal(s.bare,undefined); assert.equal(s.popup,true);
 assert.deepEqual(s.gifts.map(g=>g.kind),['cranes','paperheart','boat']);
 assert.deepEqual(s.creatures.map(c=>c.species),['WALL-E','EVE']);
 assert.equal(s.holder,'WALL-E'); assert.equal(s.flowers[s.held].kind,'rose');
 assert.deepEqual(s.moves,[{robot:'EVE',move:'fly'}]);
 // A gift, a place or wrapping with them: a bouquet they stand beside.
 for(const extra of ['with a teddy bear','on a wooden table','at the beach','in kraft paper','Korean style','with a navy bow','in a toon room']){
  for(const who of ['Wall-E giving Eve a rose','Eve flying around','robots dancing']){
   const prompt=`Pink tulips ${extra}, ${who}`, x=flowerSpec(prompt);
   assert.equal(x.bare,undefined,prompt); assert.ok(x.creatures.some(c=>c.kind==='robot'),prompt);
  }
 }
 // On their own, with only flowers, a feeling or the sky, they're still the whole scene.
 for(const prompt of ['Wall-E giving Eve a tiny red rose','Eve flying around holding a white rose','Robots dancing by moonlight with fireflies','Wall-E and Eve watching the sunset'])
  assert.equal(flowerSpec(prompt).bare,true,prompt);
 // The snowman: wrapping is the bouquet in his arms; a gift or a place, a scene he stands in.
 assert.equal(flowerSpec('Pink tulips in a paper cone, a snowman holding a sunflower').carry,'bunch');
 { const x=flowerSpec('Pink tulips with perfume, a snowman holding a sunflower'); assert.equal(x.bare,undefined); assert.equal(x.holder,'Snowman'); assert.equal(x.flowers[x.held].kind,'sunflower'); assert.deepEqual(x.gifts.map(g=>g.kind),['perfume']); }
});

test('the flower in a hand is the one named with the giving or holding',()=>{
 const held=p=>{const s=flowerSpec(p);return s.flowers[s.held??0].kind;};
 assert.equal(held('Pink tulips, Wall-E giving Eve a rose'),'rose');
 assert.equal(held('Wall-E giving Eve a sunflower, red roses'),'sunflower');
 assert.equal(held('Eve holding a white rose, pink tulips'),'rose');
 assert.match(describeSpec(flowerSpec('Pink tulips, Wall-E giving Eve a rose')).scene,/offers EVE a red rose/);
});

test('a comma or a "with" ends a phrase: a color or a drink never jumps across one',()=>{
 const tags=p=>describeSpec(flowerSpec(p)).tags;
 assert.ok(tags('Pink tulips in falling snow, white lilies').includes('In falling snow'));
 assert.ok(tags('Pink tulips with champagne, daisies').includes('Champagne'));
 assert.ok(tags('Pink tulips with champagne, hand-tied bouquet').includes('Champagne'));
 { const t=tags('Pink tulips with champagne with butterflies'); assert.ok(t.includes('Champagne')); assert.ok(t.includes('3 butterflies')); }
 { const t=tags('Pink tulips in pink gingham with butterflies'); assert.ok(t.includes('Pink gingham wrap')); assert.ok(t.includes('3 butterflies')); }
 // (still read together when they belong together)
 assert.ok(tags('roses with champagne').includes('Champagne'));
 assert.equal(flowerSpec('champagne roses').gifts,undefined);
 assert.ok(tags('a bouquet with 3 red butterflies').includes('3 red butterflies'));
 assert.ok(tags('Pink tulips, a long, trailing ribbon').includes('Long ribbon'));
});
test('cats, kittens and blocky people: coats, outfits and sizes read as said',()=>{
 const sp=p=>flowerSpec(p).creatures.map(c=>`${c.species}:${c.count}${c.size?':'+c.size:''}`).join(',');
 assert.equal(sp('a calico cat with daisies'),'calico cat:1');
 assert.equal(sp('two kittens with chamomile'),'kitten:2');
 assert.equal(sp('a big blocky boy with red roses'),'blocky boy:1:large');
 assert.equal(sp('two tiny blocky knights with tulips'),'blocky knight:2:small');
 assert.equal(sp('a medium sized kitten with daisies'),'kitten:1:medium');
 // As tall as the flowers: big, and "the bouquet" there is the comparison, not a place asked for.
 const tall=flowerSpec('pink tulips in a vase with a blocky boy as tall as the bouquet');
 assert.equal(tall.setting,'vase'); assert.equal(tall.creatures[0].size,'large');
 assert.equal(sp('a bouquet-sized blocky knight with roses'),'blocky knight:1:large');
 assert.equal(describeSpec(flowerSpec('a large black cat with roses')).scene,'With a big black cat');
 // A size before the flowers is theirs, never a character's.
 assert.equal(sp('a small bouquet of roses with a cat'),'cat:1');
});
test('chips joined with commas or "with" keep every part',()=>{
 // "a blocky couple with koi" is a couple and koi, not a couple of koi.
 assert.equal(flowerSpec('white lilies with a blocky couple with koi fish').creatures.find(c=>c.kind==='koi').count,3);
 assert.equal(flowerSpec('a couple of koi in a pond').creatures[0].count,2);
 // Champagne before a place said with its preposition is the drink.
 assert.deepEqual((flowerSpec('golden sunflowers with champagne in a glass vase').gifts??[]).map(g=>g.kind),['champagne']);
 assert.deepEqual(flowerSpec('champagne roses in a vase').gifts,undefined);
 // After a comma, "laid on its side" is the bouquet, not the cat before it.
 assert.equal(flowerSpec('soft pink peonies with a ginger cat, laid on its side').wrapShape,'lying');
 assert.equal(flowerSpec('a cat lying down by red roses').wrapShape,undefined);
 // Another flower named besides the one in a hand is a scene the robots join, not one they replace.
 const joined=flowerSpec('lavender tulips, Wall-E giving Eve a rose');
 assert.equal(joined.bare,undefined); assert.equal(joined.holder,'WALL-E'); assert.ok(joined.flowers.some(f=>f.kind==='tulip'));
 assert.equal(flowerSpec('Wall-E giving Eve a rose').bare,true);
});
test('blocky costumes have their words, and a cat by water or beside a person stays a cat',()=>{
 const sp=p=>flowerSpec(p).creatures.map(c=>c.species).join(',');
 for(const [p,want] of [['a blocky bunny with tulips','blocky bunny'],['a pixel puppy with roses','blocky puppy'],['a blocky devil with roses','blocky devil'],['a blocky bear with roses','blocky bear'],['a blocky frog by a pond of lotus','blocky frog'],['a blocky strawberry girl with daisies','blocky strawberry girl'],['a blocky sleepyhead with lilies','blocky sleepyhead'],['a blocky witch with sunflowers','blocky witch']]) assert.equal(sp(p),want,p);
 // "a blocky bear with a teddy bear": the person and the gift, both.
 const bear=flowerSpec('a blocky bear with a teddy bear and roses');
 assert.equal(bear.creatures[0].species,'blocky bear'); assert.deepEqual(bear.gifts.map(g=>g.kind),['teddy']);
});
test('under the sea: its words take the scene below the water; only fish (and any flowers) go down there',()=>{
 for(const prompt of['fish underwater','a school of fish','pink roses under the sea','beneath the waves at sunset','sa ilalim ng dagat','a coral reef with tulips']){
  assert.equal(flowerSpec(prompt).setting,'underwater',prompt);
 }
 // No flower named: the fish are the whole gift.
 const fish=flowerSpec('a school of fish under the sea');
 assert.equal(fish.count,0);
 assert.equal(describeSpec(fish).title,'A school of fish under the sea');
 // Flowers named stand on the sand.
 const roses=flowerSpec('red roses under the sea');
 assert.equal(roses.count,12); assert.deepEqual(roses.kinds,['rose']);
 // Nothing from dry land: no cat, robot, person, gift or weather underwater.
 for(const prompt of['a cat underwater with fish','WALL-E and EVE under the sea','a blocky girl under the sea with a teddy bear','fish underwater in the rain']){
  const s=flowerSpec(prompt);
  assert.equal(s.setting,'underwater',prompt);
  assert.deepEqual(s.creatures,[],prompt); assert.ok(!s.bare,prompt); assert.ok(!s.gifts,prompt); assert.deepEqual(s.weather,[],prompt);
 }
 // A color said with the fish is theirs, not a flower ("pink fish" isn't pinks).
 const pink=flowerSpec('a school of pink fish under the sea');
 assert.equal(pink.fish,'pink'); assert.equal(pink.count,0);
 // A plain fish still means koi in a pond.
 assert.equal(flowerSpec('fish in a pond').setting,'pond');
});
