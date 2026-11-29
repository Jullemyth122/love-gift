# What Aphrodite understands

Every word the 3D studio reads from a prompt, generated from `lib/lexicon.ts` (run `node scripts/vocabulary.mjs` to refresh).
Plurals are understood automatically ("rose" also means "roses"), and small typos in longer words are forgiven.
Lavender, lilac, violet, heather, wisteria, periwinkle and fuchsia are colors too: "lavender tulips" are lavender-colored, while "a bouquet of lavender" (no other flower named) grows the flower.

## At a glance

| Group | Things | Words |
|---|---|---|
| Flowers | 128 | 490 |
| Colors | 7 | 98 |
| Shades | 2 | 21 |
| Mixed colors | 1 | 16 |
| Wrapping-only colors | 4 | 32 |
| Wrapping and ribbon | 2 | 34 |
| Places and bouquet styles | 13 | 322 |
| Sky and time of day | 4 | 32 |
| Weather | 4 | 57 |
| Effects in the air | 6 | 80 |
| Creatures and characters | 30 | 191 |
| Motion | 1 | 12 |
| Moves and feelings | 24 | 465 |
| Holding | 1 | 13 |
| The snowman's personal flurry | 1 | 25 |
| Moods | 6 | 105 |
| Christmas gifts | 13 | 1265 |
| Drawing style | 6 | 171 |
| Surprise box | 1 | 44 |
| Pop-up paper book | 2 | 90 |
| Photo collages | 6 | 108 |
| Bursts | 6 | 89 |
| **All** | **308** | **3760** (10379 counting plurals) |

## Flowers (128 · 490 words)

The flowers that grow. Shape is how it's drawn; color is its natural color when no color is said.

| Flower | Drawn as | Words that mean it | Try |
|---|---|---|---|
| rose | rose | rose, roses, rosebud, rosebuds, garden rose, spray rose, long stem rose, english rose, rosa | `A bouquet of roses` |
| camellia | rose, pink | camellia, camellias | `A bouquet of camellias` |
| gardenia | rose, white | gardenia, gardenias | `A bouquet of gardenias` |
| lisianthus | rose, lavender | lisianthus, eustoma | `A bouquet of lisianthus` |
| peony | peony | peony, peonies, paeonia, peonie | `A bouquet of peonies` |
| carnation | frilled carnation, pink | carnation, carnations, dianthus | `A bouquet of carnations` |
| ranunculus | peony, orange | ranunculus, buttercup, buttercups | `A bouquet of ranunculus` |
| dahlia | pointed-petal dahlia, red | dahlia, dahlias | `A bouquet of dahlias` |
| hydrangea | cluster of tiny florets, blue | hydrangea, hydrangeas | `A bouquet of hydrangeas` |
| chrysanthemum | pointed-petal dahlia, yellow | chrysanthemum, chrysanthemums, mum, mums | `A bouquet of chrysanthemums` |
| marigold | frilled carnation, orange | marigold, marigolds | `A bouquet of marigolds` |
| tulip | tulip cup | tulip, tulips, tulipa | `A bouquet of tulips` |
| poppy | open cup (poppy), red | poppy, poppies | `A bouquet of poppies` |
| crocus | tulip cup, lavender | crocus, crocuses | `A bouquet of crocuses` |
| freesia | tulip cup, yellow | freesia, freesias | `A bouquet of freesias` |
| lotus | lotus | lotus, lotuses, water lily, water lilies, waterlily, waterlilies, nymphaea, lotus flower, lotus flowers | `A bouquet of lotuses` |
| magnolia | lotus, pink | magnolia, magnolias | `A bouquet of magnolias` |
| sunflower | sunflower | sunflower, sunflowers, helianthus | `A bouquet of sunflowers` |
| daisy | daisy | daisy, daisies, oxeye | `A bouquet of daisies` |
| wildflower | daisy, grows in a meadow, mixed colors | wildflower, wildflowers, wild flowers, wild flower | `A bouquet of wildflowers` |
| gerbera | daisy, orange | gerbera, gerberas, gerbera daisy, gerbera daisies | `A bouquet of gerberas` |
| chamomile | daisy, white | chamomile, chamomiles | `A bouquet of chamomiles` |
| cosmos | daisy, pink | cosmos | `A bouquet of cosmos` |
| zinnia | daisy, red | zinnia, zinnias | `A bouquet of zinnias` |
| aster | daisy, lavender | aster, asters | `A bouquet of asters` |
| sampaguita | flowering stem of small blossoms, white | sampaguita, sampaguitas, arabian jasmine | `A bouquet of sampaguita` |
| gumamela | hibiscus, red | gumamela, gumamelas | `A bouquet of gumamela` |
| kalachuchi | flowering branch, white | kalachuchi, calachuchi | `A bouquet of kalachuchi` |
| jasmine | flowering stem of small blossoms, white | jasmine, jasmines | `A bouquet of jasmines` |
| cherry blossom | flowering branch, pink | cherry blossom, cherry blossoms, sakura, blossom, blossoms, plum blossom, plum blossoms | `A bouquet of cherry blossoms` |
| forget-me-not | flowering stem of small blossoms, blue | forget-me-not, forget-me-nots, forget me not, forget me nots, forgetmenot | `A bouquet of forget-me-nots` |
| lily | lily trumpet | lily, lilies, lilium, stargazer, stargazers, calla, callas, calla lily, calla lilies, easter lily | `A bouquet of lilies` |
| orchid | arching spray of orchid blooms, lavender | orchid, orchids, phalaenopsis | `A bouquet of orchids` |
| iris | undefined, blue | iris, irises, iris flower, iris flowers, bearded iris, dutch iris, dutch irises, flag iris | `A bouquet of irises` |
| hibiscus | hibiscus, red | hibiscus, hibiscuses | `A bouquet of hibiscus` |
| daffodil | daffodil trumpet, yellow | daffodil, daffodils, narcissus | `A bouquet of daffodils` |
| amaryllis | lily trumpet, red | amaryllis, amaryllises | `A bouquet of amaryllises` |
| hyacinth | tall spike of florets, blue | hyacinth, hyacinths, hyacinthus, grape hyacinth, grape hyacinths, muscari | `A bouquet of hyacinths` |
| snapdragon | tall spike of florets, pink | snapdragon, snapdragons, antirrhinum, antirrhinums | `A bouquet of snapdragons` |
| delphinium | tall spike of florets, blue | delphinium, delphiniums | `A bouquet of delphiniums` |
| larkspur | tall spike of florets, blue | larkspur, larkspurs, consolida | `A bouquet of larkspurs` |
| foxglove | tall spike of florets, pink | foxglove, foxgloves, digitalis | `A bouquet of foxgloves` |
| lupine | tall spike of florets, lavender | lupine, lupines, lupin, lupins, lupinus | `A bouquet of lupines` |
| gladiolus | tall spike of florets, red | gladiolus, gladioli, gladiola, gladiolas, gladioluses, glads, sword lily, sword lilies | `A bouquet of gladioli` |
| stock | tall spike of florets, pink | stock flower, stock flowers, matthiola, gillyflower, gillyflowers | `A bouquet of stock flower` |
| veronica | tall spike of florets, blue | veronica, veronicas, speedwell, speedwells | `A bouquet of veronicas` |
| salvia | tall spike of florets, blue | salvia, salvias, sage flower, sage flowers | `A bouquet of salvias` |
| celosia | tall spike of florets, red | celosia, celosias, cockscomb, cockscombs, plume celosia | `A bouquet of celosias` |
| amaranthus | tall spike of florets, red | amaranthus, amaranth, amaranths, love-lies-bleeding | `A bouquet of amaranthus` |
| astilbe | tall spike of florets, pink | astilbe, astilbes | `A bouquet of astilbes` |
| liatris | tall spike of florets, lavender | liatris, blazing star, blazing stars | `A bouquet of liatris` |
| bluebell | tall spike of florets, blue | bluebell, bluebells, hyacinthoides | `A bouquet of bluebells` |
| tuberose | tall spike of florets, white | tuberose, tuberoses, polianthes | `A bouquet of tuberoses` |
| bottlebrush | tall spike of florets, red | bottlebrush, bottlebrushes, callistemon | `A bouquet of bottlebrushes` |
| banksia | tall spike of florets, orange | banksia, banksias | `A bouquet of banksias` |
| lavender | tall spike of florets, lavender | lavenders, lavender flower, lavender flowers, lavender sprig, lavender sprigs, sprig of lavender, sprigs of lavender, lavender stems, lavender bunch, english lavender, french lavender, lavandula | `A bouquet of lavenders` |
| lilac | tall spike of florets, lavender | lilacs, lilac flower, lilac flowers, lilac branch, lilac branches, lilac blossom, lilac blossoms, syringa | `A bouquet of lilacs` |
| heather | tall spike of florets, pink | heathers, heather flowers, calluna, erica | `A bouquet of heathers` |
| wisteria | hanging wisteria chains, lavender | wisterias, wisteria flowers, wisteria vine, wisteria vines | `A bouquet of wisterias` |
| baby's breath | spray of baby's breath, white | baby's breath, babys breath, baby breath, gypsophila | `A bouquet of baby's breath` |
| geranium | cluster of tiny florets, red | geranium, geraniums, pelargonium, pelargoniums | `A bouquet of geraniums` |
| lantana | cluster of tiny florets, orange | lantana, lantanas | `A bouquet of lantanas` |
| santan | cluster of tiny florets, orange | santan, ixora, ixoras, jungle geranium | `A bouquet of santan` |
| yarrow | cluster of tiny florets, yellow | yarrow, yarrows, achillea | `A bouquet of yarrows` |
| verbena | cluster of tiny florets, lavender | verbena, verbenas | `A bouquet of verbenas` |
| alyssum | cluster of tiny florets, white | alyssum, sweet alyssum | `A bouquet of alyssum` |
| craspedia | cluster of tiny florets, yellow | craspedia, craspedias, billy buttons, billy button, billy ball, billy balls | `A bouquet of craspedias` |
| sea holly | cluster of tiny florets, blue | sea holly, sea hollies, eryngium, eryngiums | `A bouquet of sea hollies` |
| thistle | cluster of tiny florets, lavender | thistle, thistles | `A bouquet of thistles` |
| mimosa | cluster of tiny florets, yellow | mimosa, mimosas, acacia, acacias, wattle, wattles, golden wattle | `A bouquet of mimosas` |
| allium | cluster of tiny florets, lavender | allium, alliums, ornamental onion | `A bouquet of alliums` |
| phlox | cluster of tiny florets, pink | phlox | `A bouquet of phlox` |
| viburnum | cluster of tiny florets, white | viburnum, viburnums, snowball bush, snowball flower, snowball flowers | `A bouquet of viburnums` |
| protea | king protea, pink | protea, proteas, king protea, king proteas, sugarbush | `A bouquet of proteas` |
| pincushion protea | pointed-petal dahlia, orange | pincushion protea, pincushion proteas, leucospermum, pincushion, pincushions | `A bouquet of pincushion proteas` |
| anemone | open cup (poppy), white | anemone, anemones, windflower, windflowers | `A bouquet of anemones` |
| petunia | open cup (poppy), lavender | petunia, petunias | `A bouquet of petunias` |
| pansy | open cup (poppy), lavender | pansy, pansies | `A bouquet of pansies` |
| morning glory | open cup (poppy), blue | morning glory, morning glories, ipomoea | `A bouquet of morning glories` |
| hellebore | open cup (poppy), white | hellebore, hellebores, christmas rose, christmas roses, lenten rose, lenten roses | `A bouquet of hellebores` |
| nasturtium | open cup (poppy), orange | nasturtium, nasturtiums | `A bouquet of nasturtiums` |
| gloxinia | open cup (poppy), lavender | gloxinia, gloxinias | `A bouquet of gloxinias` |
| waling-waling | arching spray of orchid blooms, pink | waling-waling, waling waling, vanda sanderiana | `A bouquet of waling-waling` |
| cattleya | arching spray of orchid blooms, lavender | cattleya, cattleyas | `A bouquet of cattleyas` |
| dendrobium | arching spray of orchid blooms, lavender | dendrobium, dendrobiums | `A bouquet of dendrobiums` |
| vanda | arching spray of orchid blooms, lavender | vanda, vandas | `A bouquet of vandas` |
| cymbidium | arching spray of orchid blooms, pink | cymbidium, cymbidiums | `A bouquet of cymbidiums` |
| oncidium | arching spray of orchid blooms, yellow | oncidium, oncidiums, dancing lady orchid, dancing lady orchids | `A bouquet of oncidiums` |
| sweet pea | orchid, pink | sweet pea, sweet peas, sweetpea, sweetpeas, lathyrus | `A bouquet of sweet peas` |
| cyclamen | orchid, pink | cyclamen, cyclamens | `A bouquet of cyclamens` |
| columbine | orchid, lavender | columbine, columbines, aquilegia | `A bouquet of columbines` |
| bleeding heart | orchid, pink | bleeding heart, bleeding hearts, dicentra | `A bouquet of bleeding hearts` |
| anthurium | orchid, red | anthurium, anthuriums, flamingo flower, flamingo flowers, flamingo lily, flamingo lilies | `A bouquet of anthuriums` |
| bird of paradise | orchid, orange | bird of paradise, birds of paradise, strelitzia, strelitzias, crane flower, crane flowers | `A bouquet of birds of paradise` |
| heliconia | orchid, red | heliconia, heliconias, lobster claw, lobster claws | `A bouquet of heliconias` |
| fuchsia | orchid, pink | fuchsias, fuchsia flower, fuchsia flowers | `A bouquet of fuchsias` |
| alstroemeria | lily trumpet, pink | alstroemeria, alstroemerias, peruvian lily, peruvian lilies, alstro, lily of the incas | `A bouquet of alstroemerias` |
| ilang-ilang | lily trumpet, yellow | ilang-ilang, ilang ilang, ylang-ylang, ylang ylang, cananga | `A bouquet of ilang-ilang` |
| honeysuckle | lily trumpet, yellow | honeysuckle, honeysuckles, lonicera | `A bouquet of honeysuckles` |
| dama de noche | lily trumpet, white | dama de noche, night-blooming jasmine, night blooming jasmine, lady of the night | `A bouquet of dama de noche` |
| snowdrop | tulip cup, white | snowdrop, snowdrops, galanthus | `A bouquet of snowdrops` |
| leucadendron | tulip cup, red | leucadendron, leucadendrons, conebush | `A bouquet of leucadendrons` |
| plumeria | flowering branch, white | plumeria, plumerias, frangipani, frangipanis | `A bouquet of plumerias` |
| waxflower | flowering branch, white | waxflower, waxflowers, wax flower, wax flowers, chamelaucium | `A bouquet of waxflowers` |
| statice | flowering stem of small blossoms, lavender | statice, limonium, sea lavender | `A bouquet of statice` |
| bougainvillea | flowering branch, pink | bougainvillea, bougainvilleas, bougainvilla, bougainvillaea | `A bouquet of bougainvilleas` |
| azalea | flowering branch, pink | azalea, azaleas | `A bouquet of azaleas` |
| rhododendron | flowering branch, pink | rhododendron, rhododendrons | `A bouquet of rhododendrons` |
| primrose | flowering stem of small blossoms, yellow | primrose, primroses, primula, primulas | `A bouquet of primroses` |
| impatiens | flowering stem of small blossoms, pink | impatiens, busy lizzie | `A bouquet of impatiens` |
| oleander | flowering branch, pink | oleander, oleanders, nerium | `A bouquet of oleanders` |
| forsythia | flowering branch, yellow | forsythia, forsythias | `A bouquet of forsythias` |
| clematis | open cup (poppy), lavender | clematis | `A bouquet of clematis` |
| nigella | flowering stem of small blossoms, blue | nigella, nigellas, love-in-a-mist, love in a mist | `A bouquet of nigellas` |
| violet | flowering stem of small blossoms, lavender | violets, violet flower, violet flowers, african violet, african violets, viola, violas, sweet violet, sweet violets | `A bouquet of violets` |
| periwinkle | flowering stem of small blossoms, lavender | periwinkles, periwinkle flower, periwinkle flowers, vinca, vincas | `A bouquet of periwinkles` |
| calendula | daisy, orange | calendula, calendulas, pot marigold, pot marigolds | `A bouquet of calendulas` |
| coneflower | daisy, pink | coneflower, coneflowers, echinacea, echinaceas, purple coneflower, purple coneflowers | `A bouquet of coneflowers` |
| scabiosa | daisy, lavender | scabiosa, scabiosas, pincushion flower, pincushion flowers, scabious | `A bouquet of scabiosas` |
| edelweiss | daisy, white | edelweiss | `A bouquet of edelweiss` |
| feverfew | daisy, white | feverfew, feverfews | `A bouquet of feverfews` |
| marguerite | daisy, white | marguerite, marguerites, shasta daisy, shasta daisies, argyranthemum | `A bouquet of marguerites` |
| passion flower | daisy, lavender | passion flower, passion flowers, passionflower, passionflowers, passiflora | `A bouquet of passion flowers` |
| black-eyed susan | sunflower, yellow | black-eyed susan, black-eyed susans, black eyed susan, black eyed susans, rudbeckia, rudbeckias | `A bouquet of black-eyed susans` |
| cornflower | frilled carnation, blue | cornflower, cornflowers, bachelor's button, bachelor's buttons, bachelors button, bachelors buttons, centaurea | `A bouquet of cornflowers` |
| sweet william | frilled carnation, pink | sweet william, sweet williams | `A bouquet of sweet williams` |
| begonia | rose, pink | begonia, begonias | `A bouquet of begonias` |
| rosal | rose, white | rosal | `A bouquet of rosal` |

## Colors (7 · 98 words)

A color said right before a flower is that flower's color ("red roses and white lilies"). Said on its own, it colors every flower.

| Means | Words that mean it | Try |
|---|---|---|
| red | red, crimson, scarlet, burgundy, ruby, rouge, wine, cherry, maroon, vermilion, garnet, blood red, cranberry, cardinal red, oxblood | `red roses` |
| pink | pink, blush, fuchsia, magenta, rosy, rose gold, salmon, bubblegum, flamingo, hot pink, baby pink, dusty pink, millennial pink | `pink roses` |
| white | white, ivory, cream, snow white, pearl, pearly, silver, champagne, alabaster, porcelain, milky, snowy white, bridal | `white roses` |
| lavender | purple, lavender, lilac, violet, mauve, plum, amethyst, orchid purple, periwinkle, wisteria, heather, grape | `purple roses` |
| blue | blue, azure, ocean, navy, sky blue, sapphire, indigo, teal, turquoise, aqua, cyan, cobalt, cerulean, denim, ocean blue, sea blue, midnight blue, baby blue, powder blue | `blue roses` |
| yellow | yellow, gold, golden, lemon, sunny, butter, buttery, honey, mustard, canary yellow, sunshine, saffron, blonde | `yellow roses` |
| orange | orange, peach, peachy, coral, apricot, sunset orange, tangerine, amber, copper, terracotta, rust, marmalade, mango | `orange roses` |

## Shades (2 · 21 words)

Makes the colors deeper or softer.

| Means | Words that mean it | Try |
|---|---|---|
| deep | deep, dark, rich, bold, velvet, velvety, intense, dramatic, moody, jewel | `deep red roses` |
| soft | soft, pale, light, pastel, baby, faded, delicate, muted, dusty, gentle, whisper | `soft red roses` |

## Mixed colors (1 · 16 words)

Mixes extra colors in with the ones named.

| Means | Words that mean it | Try |
|---|---|---|
| colorful | colorful, colourful, rainbow, mixed, multicolor, multicolored, multicolour, multicoloured, multi-color, vibrant, bright colors, all the colors, every color, kaleidoscope, confetti colors, assorted | `colorful roses` |

## Wrapping-only colors (4 · 32 words)

Colors flowers don't come in. They color the wrapping paper or the ribbon.

| Means | Words that mean it | Try |
|---|---|---|
| black | black, jet black, onyx, ebony, noir | `Pink roses with black wrapping` |
| gray | gray, grey, charcoal, slate, graphite, smoke, smoky | `Pink roses with gray wrapping` |
| brown | brown, kraft, chocolate, mocha, coffee, caramel, tan, beige, nude, taupe, sand, latte | `Pink roses with brown wrapping` |
| green | green, emerald, sage, mint, olive, forest green, jade, pistachio | `Pink roses with green wrapping` |

## Wrapping and ribbon (2 · 34 words)

A color right before it (or "in gold" after it) colors it instead of the flowers.

| Means | Words that mean it | Try |
|---|---|---|
| wrap | wrap, wraps, wrapping, wrapping paper, paper, tissue, tissue paper, cover, covering, sleeve, kraft paper, packaging, korean wrap, korean wrapping, wrapper, bouquet wrapper, bouquet wrap, bouquet wrapping, bouquet paper, florist paper, flower paper, wrap paper, paper wrap, cloth wrap, wrapping cloth, balot | `Pink roses with a gold wrap` |
| ribbon | ribbon, ribbons, bow, bows, satin ribbon, silk ribbon, velvet ribbon, lace ribbon | `Pink roses with a gold ribbon` |

## Places and bouquet styles (13 · 322 words)

Where the flowers grow, or how they are presented: a hand-tied bouquet (the default), a vase, a pond, a meadow, or a crafted style (a photo bouquet, a paper cone bouquet, a cup of paper cones, a round hat box, a heart-shaped box). Lotuses alone, or koi, bring a pond.

| Means | Words that mean it | Try |
|---|---|---|
| photobouquet | photo bouquet, photos bouquet, photo flower bouquet, photo and flower bouquet, photos and flowers bouquet, bouquet of photos, bouquet of our photos, bouquet of my photos, bouquet of pictures, bouquet of our pictures, picture bouquet, pictures bouquet, polaroid bouquet, polaroids bouquet, bouquet of polaroids, memory bouquet, memories bouquet, bouquet of memories, bouquet of our memories, photocard bouquet, photo card bouquet, photo-card bouquet, bouquet with polaroids, bouquet full of photos, bouquet filled with photos, photo collage bouquet, collage bouquet, scrapbook bouquet, keepsake bouquet, love photo bouquet, couple photo bouquet, our photo bouquet, personalized photo bouquet, custom photo bouquet, picture flower bouquet, selfie bouquet, anniversary photo bouquet, birthday photo bouquet | `Red roses in a photo bouquet` |
| conebouquet | cone bouquet, cones bouquet, paper cone bouquet, paper cones bouquet, rolled paper bouquet, rolled cone bouquet, cone wrapped bouquet, cone-wrapped bouquet, flower cone bouquet, a flower cone bouquet, cones of flowers, flowers in cones, flowers in paper cones, paper cone flowers, korean cone bouquet, fan bouquet, fan-shaped bouquet, fan shaped bouquet, fanned bouquet, cone fan bouquet, crafted bouquet, handcrafted bouquet, deluxe bouquet, premium bouquet, luxury paper bouquet, statement bouquet, grand bouquet, showpiece bouquet | `Pink roses in a cone bouquet` |
| conecup | cone cup, cones cup, cup of cones, cup of paper cones, paper cone cup, cones in a cup, paper cones in a cup, flower cup, flowers cup, cup bouquet, bouquet cup, bouquet in a cup, flowers in a cup, cup of flowers, heart paper bouquet, heart print bouquet, heart print cones, printed paper bouquet, made with love cup | `Pink roses in a cone cup` |
| flowerbox | flower box, flowers box, box of flowers, box of blooms, bloom box, blooms box, hat box, hatbox, hat-box, flower hat box, flower hatbox, round box, round flower box, round hat box, luxury flower box, luxury box, luxury hat box, flower box arrangement, flowers in a box, blooms in a box, flowers in a hatbox, box arrangement, boxed flowers, boxed arrangement, boxed bouquet, bouquet in a box, keepsake box of flowers, cylinder box, floral box, floral hat box, preserved flower box, forever flower box, eternal flower box, infinity box, a flower box, a flowers box, a flower hat box, a flower hatbox, a flower box arrangement, with a flower box, in a flower box | `Red roses in a flower box` |
| heartbox | heart box, heart-shaped box, heart shaped box, heart flower box, heart-shaped flower box, heart shaped flower box, heart box of flowers, heart of flowers box, flowers in a heart, heart-shaped arrangement, heart shaped arrangement, heart arrangement, heart-shaped bouquet, heart shaped bouquet, heart bouquet, flower heart, heart of flowers, heart made of flowers, heart of blooms, heart-shaped hat box, heart hat box, heart hatbox, heart luxury box, luxury heart box, valentine box, valentine's box, valentines box, love box, a heart box, a heart-shaped box, a heart shaped box, a heart flower box, a heart of flowers, a flower heart | `Pink roses in a heart box` |
| moonpond | moonlit pond, moonlight pond, moonlit lake, moonlit water, moonlit lagoon, moon pond, moonpond, pond of the moon, midnight pond, night pond, nighttime pond, pond at night, lake at night, pond at midnight, pond by moonlight, pond in the moonlight, pond under the moon, pond under the stars, starlit pond, starry pond, pond of stars, glowing pond, luminous pond, enchanted pond, magic pond, magical pond, fairy pond, dream pond, dreamy pond, secret pond, hidden pond, quiet pond at night, still pond at night, mirror pond, reflecting pond, reflection pond, firefly pond, pond of fireflies, pond with fireflies, fireflies on a pond, fireflies on the pond, fireflies over the pond, fireflies over a pond, lantern pond, pond of lanterns, pond of memories, memory pond, memories on a pond, floating memories, glowing bud, glowing buds, blooming bud, opening bud, bud that blooms, bud that opens, flower that blooms, flower that opens, flower opening, opening flower, unfolding flower, unfolding petals, petals unfolding, petals opening, opening petals, blooming flower, glowing flower, glowing flowers, flower of light, heart of light, lawa sa gabi, lawa ng alitaptap, alitaptap sa lawa | `A pink lotus on a moonlit pond` |
| pond | pond, lake, pool, lagoon, river, stream, on water, on the water, floating, float, floats, lily pad, lily pads, lilypad, marsh, swamp, puddle | `Pink lotuses on a pond` |
| waterfall | waterfall, waterfalls, falls, cascade, cascades, cascading, rapids, spring, cliff, rocks | `Pink roses by a waterfall` |
| meadow | meadow, meadows, field, fields, garden, gardens, grass, grassy, hill, hillside, prairie, growing, planted, in bloom, countryside, lawn, park | `Pink roses in a meadow` |
| vase | vase, jar, vessel, in glass, in a glass, glass vase, mason jar, pitcher, bottle | `Pink roses in a vase` |
| single | single, lone, solitary, just one, only one, one stem, a stem | `A single pink rose` |
| spray | spray, sprays, sprig, sprigs, branch, branches, branching, branched, flowering branch, flower branch, plant, plants, cluster, clusters, on one stem, on a single stem, on the same stem, on one branch, one branch | `Pink daisies on a spray` |
| bouquet | bouquet, bunch, wrapped, armful, bundle, arrangement, posy, nosegay, hand-tied, hand tied, bloom box | `Pink roses in a bouquet` |

## Sky and time of day (4 · 32 words)

| Means | Words that mean it | Try |
|---|---|---|
| night | night, nighttime, midnight, moon, moonlight, moonlit, lunar, nocturnal, after dark, full moon, crescent | `Pink roses night` |
| sunset | sunset, dusk, golden hour, twilight, evening, sundown, afterglow | `Pink roses sunset` |
| dawn | dawn, sunrise, morning, daybreak, first light, early morning | `Pink roses dawn` |
| day | daylight, daytime, noon, afternoon, sunshine day, sunlit, sunny day, summer day | `Pink roses daylight` |

## Weather (4 · 57 words)

| Means | Words that mean it | Try |
|---|---|---|
| rain | rain, raining, rainy, rainfall, raindrop, raindrops, drizzle, drizzling, shower, showers, downpour, monsoon, storm, stormy, pouring, falling rain, rainstorm, thunderstorm, wet | `Pink roses rain` |
| clouds | cloud, clouds, cloudy, overcast, cumulus, puffy, heavenly, heaven, sky, skies, in the sky, above the clouds | `Pink roses cloud` |
| snow | snow, snowing, snowy, snowflake, snowflakes, winter, wintry, frost, frosty, blizzard, flurries, christmas, christmas eve | `Pink roses snow` |
| mist | mist, misty, fog, foggy, haze, hazy, dreamy, dreamlike, ethereal, ghostly, steam, vapor, cloud of mist | `Pink roses mist` |

## Effects in the air (6 · 80 words)

| Means | Words that mean it | Try |
|---|---|---|
| fireflies | firefly, fireflies, lightning bug, lightning bugs, glowworm, glowworms, glow bugs, fairy lights, alitaptap, mga alitaptap | `Pink roses firefly` |
| shimmer | shimmer, shimmering, shimmers, sparkle, sparkles, sparkling, sparkly, glitter, glittering, glimmer, glimmering, glisten, glistening, twinkle, twinkling, magic, magical, enchanted, fairy, fairytale, glowing, glow, luminous, radiant, shining, shiny, dazzling, gleaming, stardust | `Pink roses shimmer` |
| stars | star, stars, starry, starlight, starlit, constellation, constellations, galaxy, milky way, shooting star, shooting stars, cosmos sky | `Pink roses star` |
| hearts | hearts, heart shaped, heart-shaped, little hearts, floating hearts | `Pink roses hearts` |
| petals | petals, falling petals, petal rain, petal shower, scattered petals | `Pink roses petals` |
| dew | dew, dewy, dew drops, dewdrops, dew drop, dewdrop, morning dew, with dew, fresh dew, dew-kissed, dew kissed, water drops, water droplets, droplets, raindrops on the petals, rain drops on the petals, wet petals, glistening with dew, hamog | `Pink roses dew` |

## Creatures and characters (30 · 191 words)

Butterflies, birds, frogs, koi, cats, and the characters that come when named: WALL-E, EVE and the snowman. A color right before a creature colors it ("a red butterfly", "a white cat"). Cats (a Siamese, a Maine Coon, a Persian, or a mix of the three for a plain "cat") stand beside the flowers, sniff and bat at them, and play with any butterfly there, rearing up to swat at it. the snowman stands alone, beside one robot, or at the end of the row with both; "a snowman" alone stays the Christmas snowman gift.

| Means | Words that mean it | Try |
|---|---|---|
| toad (toad) | toad, toads, tadpole | `Pink roses with toad` |
| frog (toad) | frog, frogs, froggy, froggie, tree frog, bullfrog, ribbit, palaka | `Pink roses with frog` |
| nightingale (bird) | nightingale, nightingales | `Pink roses with nightingale` |
| songbird (bird) | bird, birds, songbird, songbirds, sparrow, sparrows, wren, finch, finches, birdie, warbler, lark | `Pink roses with bird` |
| lovebird (bird) | lovebird, lovebirds, love bird, love birds | `Pink roses with lovebird` |
| robin (bird) | robin, robins | `Pink roses with robin` |
| bluebird (bird) | bluebird, bluebirds, blue jay, jay, kingfisher | `Pink roses with bluebird` |
| cardinal (bird) | cardinal, cardinals | `Pink roses with cardinal` |
| canary (bird) | canary, canaries, goldfinch | `Pink roses with canary` |
| dove (bird) | dove, doves, white dove, pigeon, peace dove | `Pink roses with dove` |
| hummingbird (bird) | hummingbird, hummingbirds, humming bird | `Pink roses with hummingbird` |
| butterfly (butterfly) | butterfly, butterflies, papillon, paru-paro | `Pink roses with butterfly` |
| monarch (butterfly) | monarch, monarchs, orange butterfly, orange butterflies, monarch butterfly, monarch butterflies | `Pink roses with monarch` |
| morpho (butterfly) | morpho, morphos, blue morpho, blue morpho butterfly, morpho butterfly, blue butterfly, blue butterflies | `Pink roses with morpho` |
| eggfly (butterfly) | eggfly, eggfly butterfly, black butterfly, black butterflies | `Pink roses with eggfly` |
| violet (butterfly) | purple butterfly, purple butterflies, pink butterfly, pink butterflies, violet butterfly | `Pink roses with purple butterfly` |
| moth (butterfly) | moth, moths | `Pink roses with moth` |
| koi (koi) | koi, koi fish, carp, goldfish, fish, fishes | `Pink roses with koi` |
| cat (cat) | cat, cats, kitty, kitties, kitten, kittens, kitty cat, kitty cats, pussycat, pussycats, tabby, tabbies, tabby cat, tabby cats, house cat, pet cat, pusa, mga pusa, kuting, muning, ming-ming | `Pink roses with cat` |
| siamese (cat) | siamese, siamese cat, siamese cats, siamese kitten, siamese kittens, thai cat | `Pink roses with siamese` |
| maine-coon (cat) | maine coon, maine coons, maine coon cat, maine coon cats, maine coon kitten, maine coon kittens, coon cat | `Pink roses with maine coon` |
| persian (cat) | persian, persian cat, persian cats, persian kitten, persian kittens | `Pink roses with persian` |
| black (cat) | black cat, black cats, black kitten, black kittens, itim na pusa | `Pink roses with black cat` |
| gray (cat) | gray cat, grey cat, gray cats, grey cats, gray kitten, grey kitten, gray kittens, grey kittens, russian blue | `Pink roses with gray cat` |
| ginger (cat) | ginger cat, ginger cats, ginger kitten, ginger kittens, orange tabby, orange tabbies | `Pink roses with ginger cat` |
| brown (cat) | brown cat, brown cats, brown kitten, brown kittens, brown tabby | `Pink roses with brown cat` |
| pair (robot) | robots, robot couple, robot love, robot lovers, wall-e and eve, walle and eve | `robots in a meadow of pink roses` |
| WALL-E (robot) | wall-e, wall-e's, walle, wall e, robot, little robot | `wall-e in a meadow of pink roses` |
| EVE (robot) | eve, eve's, eve robot | `eve in a meadow of pink roses` |
| Snowman (character) | snowman, snowman's, snowmen, snow man, snow men, the snowman, little snowman, cute snowman, jolly snowman, friendly snowman, funny snowman, talking snowman, living snowman, walking snowman, summer snowman, snowman friend, snowman buddy, snow buddy, snow friend, snowman who hugs, hugging snowman, warm hugs snowman, cozy snowman, knitted snowman, snowman with a scarf, snowman in a scarf, snowman with mittens, taong niyebe, taong yelo | `snowman in a meadow of pink roses` |

## Motion (1 · 12 words)

Sets the flowers drifting or flowing.

| Means | Words that mean it | Try |
|---|---|---|
| flowing | flowing, flow, flows, drifting, drift, drifts, swirling, carried, gliding, sailing, streaming, tumbling | `Pink lotuses on a pond, flowing` |

## Moves and feelings (24 · 465 words)

What WALL-E, EVE and the snowman do and feel. A move belongs to whoever is named next to it ("EVE flying, WALL-E dancing"). Only EVE flies. Hugging, melting, sneezing (his head pops off), smelling a flower, blowing a kiss, bowing, clapping, falling apart and giving are the snowman's own: without him in the prompt they change nothing.

| Means | Words that mean it | Try |
|---|---|---|
| fly | fly, flying, flies, flew, flight, fly around, flying around, flies around, soar, soaring, soars, zoom, zooming, zooms, swoop, swooping, loop, loops, looping, flying in circles, circling, lumilipad, lipad | `WALL-E and EVE fly in a meadow of pink roses` |
| spin | spin, spins, spinning, spun, spin around, spinning around, twirl, twirls, twirling, twirled, whirl, whirling, pirouette, turning around, turns around, turn around, rotating, umiikot, ikot | `WALL-E and EVE spin in a meadow of pink roses` |
| dance | dance, dances, dancing, danced, dancer, dancers, boogie, grooving, groove, sway, swaying, sways, sayaw, sumasayaw, define dancing | `WALL-E and EVE dance in a meadow of pink roses` |
| wave | wave, waves, waving, waved, wave hello, waving hello, say hi, says hi, saying hi, say hello, says hello, saying hello, hello, kaway, kumakaway | `WALL-E and EVE wave in a meadow of pink roses` |
| jump | jump, jumps, jumping, jumped, hop, hops, hopping, hopped, leap, leaps, leaping, bounce, bounces, bouncing, jump for joy, jumping for joy, tumalon, tumatalon, talon | `WALL-E and EVE jump in a meadow of pink roses` |
| happy | happy, happily, excited, excitedly, overjoyed, ecstatic, giddy, thrilled, delighted, gleeful, masaya, tuwang-tuwa, natutuwa | `WALL-E and EVE happy in a meadow of pink roses` |
| sad | sad, sadly, crying, cries, cry, teary, tearful, sulking, sulks, upset, lonely, heartbroken, gloomy, malungkot, umiiyak, lungkot | `WALL-E and EVE sad in a meadow of pink roses` |
| shy | shy, shyly, bashful, blushing, timid, flustered, nahihiya, hiya, mahiyain | `WALL-E and EVE shy in a meadow of pink roses` |
| love | in love, lovestruck, love struck, love-struck, heart eyes, smitten, falling in love, fell in love, lovey dovey, lovey-dovey, kilig, inlove, inlab | `WALL-E and EVE in love in a meadow of pink roses` |
| laugh | laugh, laughs, laughing, laughed, giggle, giggles, giggling, chuckle, chuckles, chuckling, haha, hahaha, hehe, lol, tawa, tumatawa, natatawa | `WALL-E and EVE laugh in a meadow of pink roses` |
| unimpressed | unimpressed, not impressed, bored, meh, deadpan, not amused, poker face, straight face, blank stare, bagot, nababagot | `WALL-E and EVE unimpressed in a meadow of pink roses` |
| playful | playful, playfully, wink, winks, winking, winked, cheeky, silly, goofy, teasing, tease, teases, mischievous, tongue out, sticking out tongue, kindat, pilyo, pilya | `WALL-E and EVE playful in a meadow of pink roses` |
| sleepy | sleepy, tired, drowsy, asleep, sleeping, napping, yawning, yawns, yawn, zzz, half asleep, antok, inaantok, pagod | `WALL-E and EVE sleepy in a meadow of pink roses` |
| angry | angry, angrily, mad, furious, grumpy, annoyed, irritated, pouting, pout, pouts, fuming, galit, nagagalit, inis, naiinis | `WALL-E and EVE angry in a meadow of pink roses` |
| surprised | surprised, shocked, amazed, astonished, startled, stunned, gasp, gasps, gasping, nagulat, gulat | `WALL-E and EVE surprised in a meadow of pink roses` |
| hug | hug, hugs, hugging, hugged, warm hug, warm hugs, likes warm hugs, i like warm hugs, loves warm hugs, big hug, big hugs, bear hug, group hug, free hugs, cuddle, cuddles, cuddling, cuddly, embrace, embraces, embracing, open arms, arms wide open, arms wide, snuggle, snuggles, snuggling, yakap, yumayakap, payakap, akap, mahigpit na yakap | `A snowman hug with a red rose` |
| melt | melt, melts, melting, melted, melty, worth melting for, melting for you, melts for you, melt for you, melting with love, melts with love, melting away, melts away, into a puddle, melts into a puddle, melting into a puddle, heart melting, heart melts, melting heart, thaw, thaws, thawing, natutunaw, tunaw, natunaw, natutunaw sa kilig | `A snowman melt with a red rose` |
| sneeze | sneeze, sneezes, sneezing, sneezed, achoo, ah-choo, atchoo, hachoo, a-choo, hay fever, allergy, allergies, allergic, head pops off, head flies off, head falls off, loses his head, losing his head, lost his head, sneezes his head off, sneezing his head off, bless you, bahing, bumabahing, hatsing, hatsu | `A snowman sneeze with a red rose` |
| sniff | sniff, sniffs, sniffing, sniffed, smell, smells, smelling, smelled, smell the flowers, smells the flowers, smelling the flowers, smell the flower, smells the flower, smelling the flower, smell the roses, smelling the roses, stop and smell, whiff, inhale, inhales, inhaling, breathes in, breathing in, nose in the flowers, amoy, inaamoy, umaamoy, singhot | `A snowman sniff with a red rose` |
| kiss | blow a kiss, blows a kiss, blowing a kiss, blew a kiss, blowing kisses, blows kisses, blow kisses, flying kiss, flying kisses, air kiss, air kisses, kissing, kissy, smooch, smooches, smooching, mwah, muah, mwuah, xoxo, peck, halik, humahalik, pahalik | `A snowman blow a kiss with a red rose` |
| bow | bowing, bowed, bows down, bow down, bowing down, take a bow, takes a bow, taking a bow, took a bow, curtsy, curtsies, curtsying, curtsey, bows politely, bowing politely, bows like a gentleman, like a gentleman, gentleman, gentlemanly, gallant, at your service, tips his hat, yumuyuko, yuko, nagmamano, magalang | `A snowman bowing with a red rose` |
| clap | clap, claps, clapping, clapped, clap hands, clapping hands, claps his hands, applaud, applauds, applauding, applause, round of applause, cheering, cheering on, cheers on, bravo, encore, standing ovation, high five, palakpak, pumapalakpak, palakpakan | `A snowman clap with a red rose` |
| fallapart | falls apart, fall apart, falling apart, fell apart, falls to pieces, fall to pieces, falling to pieces, in pieces, comes apart, coming apart, came apart, tumbles apart, goes to pieces, pulls himself together, pull yourself together, puts himself together, puts himself back together, rearranges himself, all over the place, head rolls, juggles his head, impaled, nagkahiwa-hiwalay, nagkalat, nagkandahulog | `A snowman falls apart with a red rose` |
| give | give, gives, giving, gave, offer, offers, offering, offered, hand over, hands over, handing, handing over, hands you, presenting, for you, this is for you, these are for you, here you go, from me to you, bigay, binibigay, nagbibigay, ibinibigay, para sa iyo, para sayo, para sa'yo, alay, handog | `A snowman give with a red rose` |

## Holding (1 · 13 words)

A character holding a flower. The snowman holds one stem ("a snowman holding a sunflower", "a single red rose"), or hugs a little bouquet in both arms when the prompt asks for a plain bouquet or a number of flowers ("a snowman with a bouquet of red roses", "a snowman holding seven tulips"). Told to hold or give something with a surprise box, he is the surprise inside it.

| Means | Words that mean it | Try |
|---|---|---|
| hold | hold, holds, holding, held, carry, carries, carrying, flower, a flower, with a flower, holding a flower, hawak, may hawak | `EVE hold a sunflower` |

## The snowman's personal flurry (1 · 25 words)

Only with the snowman: his own little snow cloud floats over his head and snows just on him, wherever he is (and the sky is a summer's day unless another is said).

| Means | Words that mean it | Try |
|---|---|---|
| flurry | personal flurry, own personal flurry, my own personal flurry, his own personal flurry, own flurry, his own flurry, flurry cloud, snow cloud, little snow cloud, own snow cloud, own little cloud, personal snow cloud, personal cloud, tiny snowstorm, summer, in summer, summertime, summer time, loves summer, dreams of summer, summer sun, summer vacation, beach day, tag-init, tag-araw | `A snowman holding a sunflower, personal flurry` |

## Moods (6 · 105 words)

The feeling of the scene (it also comes from the occasion you pick).

| Means | Words that mean it | Try |
|---|---|---|
| apology | sorry, apology, apologize, apologise, apologies, forgive, forgive me, forgiveness, mistake, my mistake, regret, my fault, make it up, make up, i was wrong, pasensya, patawad | `Pink roses sorry` |
| longing | miss, miss you, missing, far, far away, distance, long distance, apart, longing, away from, until i see, homesick, wish you were here, across the miles, miles | `Pink roses miss` |
| passion | love you, i love, in love, passion, passionate, romance, romantic, desire, kiss, kisses, my heart, forever, valentine, valentines, sweetheart, soulmate, darling, beloved, adore, mahal kita, anniversary, marry me, proposal | `Pink roses love you` |
| gratitude | thank, thanks, thank you, grateful, gratitude, appreciate, appreciation, salamat, thankful | `Pink roses thank` |
| joy | congrats, congratulations, celebrate, celebration, birthday, proud, happy, joy, joyful, cheer, cheerful, hooray, graduation, graduate, promotion, yay, party, fun, new year's eve, new years eve, new year | `Pink roses congrats` |
| serene | calm, peace, peaceful, serene, still, quiet, gentle, tranquil, beautiful, dream, dreaming, rest, relax, healing, get well, breathe, soothing, zen, hope, hopeful | `Pink roses calm` |

## Christmas gifts (13 · 1265 words)

A Christmas gift on a little plate of snow, under a navy winter sky with snow falling (another sky said wins). Twelve designs: snowflake, tartan tower, candy stripe hat box, starry night, kraft & pine, Nordic knit, Santa suit, snowman, reindeer, ornament hexagon, gingerbread house, Santa's sack. The seven wrapped as boxes arrive closed, then open like an explosion box (the lid pops off, every side falls flat onto the snow, gold sparkles rise, and a hand-tied bouquet wrapped to match grows up in the middle; a recipient taps to open), of the flowers named (red roses unless others are named, or one long stem for "a single" one), with holly and pine round the rim; the five dressed as something stand alone, or with any flowers named lying in the snow round them. A color said right before a wrapped one colors its paper, a second its ribbon ("a red and gold christmas gift"). "Christmas" alone still only means snow.

| Means | Words that mean it | Try |
|---|---|---|
| sack | santa's sack, santas sack, santa sack, santa's bag, santas bag, santa bag, sack of presents, sack of gifts, bag of presents, bag of gifts, sack full of presents, sack full of gifts, gift sack, present sack, toy sack, christmas sack, xmas sack, santa's gift sack, santa's toy sack, santa's sack gift, santa's sack present, santa's sack box, santa's sack gift box, santa's sack present box, santa's sack christmas gift, santa's sack christmas present, santa's sack christmas box, santa's sack xmas gift, santa's sack xmas present, santa's sack xmas box, santa's sack holiday gift, santa's sack holiday present, santa's sack pamasko, santa sack gift, santa sack present, santa sack box, santa sack gift box, santa sack present box, santa sack christmas gift, santa sack christmas present, santa sack christmas box, santa sack xmas gift, santa sack xmas present, santa sack xmas box, santa sack holiday gift, santa sack holiday present, santa sack pamasko, sack gift, sack present, sack box, sack gift box, sack present box, sack christmas gift, sack christmas present, sack christmas box, sack christmas gift box, sack xmas gift, sack xmas present, sack xmas box, sack holiday gift, sack holiday present, sack pamasko, burlap christmas gift, burlap christmas present, burlap christmas box, burlap christmas gift box, burlap xmas gift, burlap xmas present, burlap xmas box, burlap holiday gift, burlap holiday present, burlap pamasko, bag christmas gift, bag christmas present, bag christmas box, bag christmas gift box, bag xmas gift, bag xmas present, bag xmas box, bag holiday gift, bag holiday present, bag pamasko | `A santa's sack with red roses` |
| santa | santa, santa claus, santa clause, santa suit, santa's suit, santa outfit, santa hat, father christmas, saint nick, st nick, kris kringle, santa costume, santa belt, santa gift, santa present, santa box, santa gift box, santa present box, santa christmas gift, santa christmas present, santa christmas box, santa christmas gift box, santa xmas gift, santa xmas present, santa xmas box, santa holiday gift, santa holiday present, santa pamasko, santa's gift, santa's present, santa's box, santa's gift box, santa's present box, santa's christmas gift, santa's christmas present, santa's christmas box, santa's christmas gift box, santa's xmas gift, santa's xmas present, santa's xmas box, santa's holiday gift, santa's holiday present, santa's pamasko, santa claus gift, santa claus present, santa claus box, santa claus gift box, santa claus present box, santa claus christmas gift, santa claus christmas present, santa claus christmas box, santa claus xmas gift, santa claus xmas present, santa claus xmas box, santa claus holiday gift, santa claus holiday present, santa claus pamasko, santa suit gift, santa suit present, santa suit box, santa suit gift box, santa suit present box, santa suit christmas gift, santa suit christmas present, santa suit christmas box, santa suit xmas gift, santa suit xmas present, santa suit xmas box, santa suit holiday gift, santa suit holiday present, santa suit pamasko, santa hat gift, santa hat present, santa hat box, santa hat gift box, santa hat present box, santa hat christmas gift, santa hat christmas present, santa hat christmas box, santa hat xmas gift, santa hat xmas present, santa hat xmas box, santa hat holiday gift, santa hat holiday present, santa hat pamasko, red suit christmas gift, red suit christmas present, red suit christmas box, red suit xmas gift, red suit xmas present, red suit xmas box, red suit holiday gift, red suit holiday present, red suit pamasko, belt and buckle pamasko | `A santa with red roses` |
| snowman | snowman christmas gift, snowman christmas present, snowman gift, snowman present, snowman box, snowman gift box, snowman present box, snowman christmas box, snowman christmas gift box, snowman xmas gift, snowman xmas present, snowman xmas box, snowman holiday gift, snowman holiday present, snowman pamasko, snow man gift, snow man present, snow man box, snow man gift box, snow man present box, snow man christmas gift, snow man christmas present, snow man christmas box, snow man xmas gift, snow man xmas present, snow man xmas box, snow man holiday gift, snow man holiday present, snow man pamasko, top hat christmas gift, top hat christmas present, top hat christmas box, top hat xmas gift, top hat xmas present, top hat xmas box, top hat holiday gift, top hat holiday present, top hat pamasko, carrot nose christmas gift, carrot nose christmas present, carrot nose christmas box, carrot nose xmas gift, carrot nose xmas present, carrot nose xmas box, carrot nose holiday gift, carrot nose holiday present, carrot nose pamasko | `A snowman christmas gift with red roses` |
| reindeer | reindeer, reindeers, raindeer, rein deer, reindeer with antlers, reindeer gift, reindeer present, reindeer box, reindeer gift box, reindeer present box, reindeer christmas gift, reindeer christmas present, reindeer christmas box, reindeer christmas gift box, reindeer xmas gift, reindeer xmas present, reindeer xmas box, reindeer holiday gift, reindeer holiday present, reindeer pamasko, antler gift, antler present, antler box, antler gift box, antler present box, antler christmas gift, antler christmas present, antler christmas box, antler christmas gift box, antler xmas gift, antler xmas present, antler xmas box, antler holiday gift, antler holiday present, antler pamasko, antlers gift, antlers present, antlers box, antlers gift box, antlers present box, antlers christmas gift, antlers christmas present, antlers christmas box, antlers christmas gift box, antlers xmas gift, antlers xmas present, antlers xmas box, antlers holiday gift, antlers holiday present, antlers pamasko, deer christmas gift, deer christmas present, deer christmas box, deer christmas gift box, deer xmas gift, deer xmas present, deer xmas box, deer holiday gift, deer holiday present, deer pamasko, jingle bell christmas gift, jingle bell christmas present, jingle bell christmas box, jingle bell xmas gift, jingle bell xmas present, jingle bell xmas box, jingle bell holiday gift, jingle bell holiday present, jingle bell pamasko | `A reindeer with red roses` |
| gingerbread | gingerbread, gingerbread house, ginger bread house, ginger bread, gingerbread cottage, gingerbread home, candy house, cookie house, christmas cottage, christmas house, candy cottage, gingerbread gift, gingerbread present, gingerbread box, gingerbread gift box, gingerbread present box, gingerbread christmas gift, gingerbread christmas present, gingerbread christmas box, gingerbread christmas gift box, gingerbread xmas gift, gingerbread xmas present, gingerbread xmas box, gingerbread holiday gift, gingerbread holiday present, gingerbread pamasko, gingerbread house gift, gingerbread house present, gingerbread house box, gingerbread house gift box, gingerbread house present box, gingerbread house christmas gift, gingerbread house christmas present, gingerbread house christmas box, gingerbread house xmas gift, gingerbread house xmas present, gingerbread house xmas box, gingerbread house holiday gift, gingerbread house holiday present, gingerbread house pamasko, cookie christmas gift, cookie christmas present, cookie christmas box, cookie christmas gift box, cookie xmas gift, cookie xmas present, cookie xmas box, cookie holiday gift, cookie holiday present, cookie pamasko, cottage christmas gift, cottage christmas present, cottage christmas box, cottage christmas gift box, cottage xmas gift, cottage xmas present, cottage xmas box, cottage holiday gift, cottage holiday present, cottage pamasko, house christmas gift, house christmas present, house christmas box, house christmas gift box, house xmas gift, house xmas present, house xmas box, house holiday gift, house holiday present, house pamasko | `A gingerbread with red roses` |
| ornament | ornament hexagon, hexagon ornament, christmas ornament, christmas ornaments, christmas bauble, christmas baubles, xmas ornament, bauble box, ornament box, ornament gift, ornament present, ornament gift box, ornament present box, ornament christmas gift, ornament christmas present, ornament christmas box, ornament christmas gift box, ornament xmas gift, ornament xmas present, ornament xmas box, ornament holiday gift, ornament holiday present, ornament pamasko, ornaments gift, ornaments present, ornaments box, ornaments gift box, ornaments present box, ornaments christmas gift, ornaments christmas present, ornaments christmas box, ornaments christmas gift box, ornaments xmas gift, ornaments xmas present, ornaments xmas box, ornaments holiday gift, ornaments holiday present, ornaments pamasko, bauble gift, bauble present, bauble gift box, bauble present box, bauble christmas gift, bauble christmas present, bauble christmas box, bauble christmas gift box, bauble xmas gift, bauble xmas present, bauble xmas box, bauble holiday gift, bauble holiday present, bauble pamasko, baubles gift, baubles present, baubles box, baubles gift box, baubles present box, baubles christmas gift, baubles christmas present, baubles christmas box, baubles christmas gift box, baubles xmas gift, baubles xmas present, baubles xmas box, baubles holiday gift, baubles holiday present, baubles pamasko, ornament hexagon gift, ornament hexagon present, ornament hexagon box, ornament hexagon gift box, ornament hexagon present box, ornament hexagon christmas gift, ornament hexagon christmas present, ornament hexagon christmas box, ornament hexagon xmas gift, ornament hexagon xmas present, ornament hexagon xmas box, ornament hexagon holiday gift, ornament hexagon holiday present, ornament hexagon pamasko, hexagon christmas gift, hexagon christmas present, hexagon christmas box, hexagon christmas gift box, hexagon xmas gift, hexagon xmas present, hexagon xmas box, hexagon holiday gift, hexagon holiday present, hexagon pamasko, hexagonal christmas gift, hexagonal christmas present, hexagonal christmas box, hexagonal christmas gift box, hexagonal xmas gift, hexagonal xmas present, hexagonal xmas box, hexagonal holiday gift, hexagonal holiday present, hexagonal pamasko, hex christmas gift, hex christmas present, hex christmas box, hex christmas gift box, hex xmas gift, hex xmas present, hex xmas box, hex holiday gift, hex holiday present, hex pamasko | `A ornament hexagon with red roses` |
| knit | nordic knit, fair isle knit, christmas sweater, ugly sweater, ugly christmas sweater, xmas sweater, knitted sweater, knit gift, knit present, knit box, knit gift box, knit present box, knit christmas gift, knit christmas present, knit christmas box, knit christmas gift box, knit xmas gift, knit xmas present, knit xmas box, knit holiday gift, knit holiday present, knit pamasko, knitted gift, knitted present, knitted box, knitted gift box, knitted present box, knitted christmas gift, knitted christmas present, knitted christmas box, knitted christmas gift box, knitted xmas gift, knitted xmas present, knitted xmas box, knitted holiday gift, knitted holiday present, knitted pamasko, nordic knit gift, nordic knit present, nordic knit box, nordic knit gift box, nordic knit present box, nordic knit christmas gift, nordic knit christmas present, nordic knit christmas box, nordic knit xmas gift, nordic knit xmas present, nordic knit xmas box, nordic knit holiday gift, nordic knit holiday present, nordic knit pamasko, sweater gift, sweater present, sweater box, sweater gift box, sweater present box, sweater christmas gift, sweater christmas present, sweater christmas box, sweater christmas gift box, sweater xmas gift, sweater xmas present, sweater xmas box, sweater holiday gift, sweater holiday present, sweater pamasko, fair isle gift, fair isle present, fair isle box, fair isle gift box, fair isle present box, fair isle christmas gift, fair isle christmas present, fair isle christmas box, fair isle xmas gift, fair isle xmas present, fair isle xmas box, fair isle holiday gift, fair isle holiday present, fair isle pamasko, fair-isle gift, fair-isle present, fair-isle box, fair-isle gift box, fair-isle present box, fair-isle christmas gift, fair-isle christmas present, fair-isle christmas box, fair-isle christmas gift box, fair-isle xmas gift, fair-isle xmas present, fair-isle xmas box, fair-isle holiday gift, fair-isle holiday present, fair-isle pamasko, pom-pom gift, pom-pom present, pom-pom box, pom-pom gift box, pom-pom present box, pom-pom christmas gift, pom-pom christmas present, pom-pom christmas box, pom-pom christmas gift box, pom-pom xmas gift, pom-pom xmas present, pom-pom xmas box, pom-pom holiday gift, pom-pom holiday present, pom-pom pamasko, pom pom gift, pom pom present, pom pom box, pom pom gift box, pom pom present box, pom pom christmas gift, pom pom christmas present, pom pom christmas box, pom pom xmas gift, pom pom xmas present, pom pom xmas box, pom pom holiday gift, pom pom holiday present, pom pom pamasko, pompom gift, pompom present, pompom box, pompom gift box, pompom present box, pompom christmas gift, pompom christmas present, pompom christmas box, pompom christmas gift box, pompom xmas gift, pompom xmas present, pompom xmas box, pompom holiday gift, pompom holiday present, pompom pamasko, nordic christmas gift, nordic christmas present, nordic christmas box, nordic christmas gift box, nordic xmas gift, nordic xmas present, nordic xmas box, nordic holiday gift, nordic holiday present, nordic pamasko, woolly christmas gift, woolly christmas present, woolly christmas box, woolly christmas gift box, woolly xmas gift, woolly xmas present, woolly xmas box, woolly holiday gift, woolly holiday present, woolly pamasko, wool christmas gift, wool christmas present, wool christmas box, wool christmas gift box, wool xmas gift, wool xmas present, wool xmas box, wool holiday gift, wool holiday present, wool pamasko, knitting christmas gift, knitting christmas present, knitting christmas box, knitting christmas gift box, knitting xmas gift, knitting xmas present, knitting xmas box, knitting holiday gift, knitting holiday present, knitting pamasko | `A nordic knit with red roses` |
| kraft | kraft and pine, kraft & pine, kraft n pine, pine and kraft, kraft and pine gift, kraft and pine present, kraft and pine box, kraft and pine pamasko, christmas tree gift, christmas tree present, christmas tree box, christmas tree gift box, christmas tree present box, christmas tree christmas gift, christmas tree christmas present, christmas tree christmas box, christmas tree xmas gift, christmas tree xmas present, christmas tree xmas box, christmas tree holiday gift, christmas tree holiday present, christmas tree pamasko, kraft christmas gift, kraft christmas present, kraft christmas box, kraft christmas gift box, kraft xmas gift, kraft xmas present, kraft xmas box, kraft holiday gift, kraft holiday present, kraft pamasko, kraft paper christmas gift, kraft paper christmas present, kraft paper christmas box, kraft paper xmas gift, kraft paper xmas present, kraft paper xmas box, kraft paper holiday gift, kraft paper holiday present, kraft paper pamasko, brown paper christmas gift, brown paper christmas present, brown paper christmas box, brown paper xmas gift, brown paper xmas present, brown paper xmas box, brown paper holiday gift, brown paper holiday present, brown paper pamasko, pine christmas gift, pine christmas present, pine christmas box, pine christmas gift box, pine xmas gift, pine xmas present, pine xmas box, pine holiday gift, pine holiday present, pine pamasko, pine tree christmas gift, pine tree christmas present, pine tree christmas box, pine tree xmas gift, pine tree xmas present, pine tree xmas box, pine tree holiday gift, pine tree holiday present, pine tree pamasko, pine trees christmas gift, pine trees christmas present, pine trees christmas box, pine trees xmas gift, pine trees xmas present, pine trees xmas box, pine trees holiday gift, pine trees holiday present, pine trees pamasko, tree print christmas gift, tree print christmas present, tree print christmas box, tree print xmas gift, tree print xmas present, tree print xmas box, tree print holiday gift, tree print holiday present, tree print pamasko, rustic christmas gift, rustic christmas present, rustic christmas box, rustic christmas gift box, rustic xmas gift, rustic xmas present, rustic xmas box, rustic holiday gift, rustic holiday present, rustic pamasko, baker's twine christmas gift, baker's twine christmas present, baker's twine christmas box, baker's twine xmas gift, baker's twine xmas present, baker's twine xmas box, baker's twine holiday gift, baker's twine holiday present, baker's twine pamasko, bakers twine christmas gift, bakers twine christmas present, bakers twine christmas box, bakers twine xmas gift, bakers twine xmas present, bakers twine xmas box, bakers twine holiday gift, bakers twine holiday present, bakers twine pamasko, twine christmas gift, twine christmas present, twine christmas box, twine christmas gift box, twine xmas gift, twine xmas present, twine xmas box, twine holiday gift, twine holiday present, twine pamasko | `A kraft and pine with red roses` |
| starry | star topper, star-topped gift, star topped gift, starry night gift, starry night present, starry night box, starry night gift box, starry night present box, starry night christmas gift, starry night christmas present, starry night christmas box, starry night xmas gift, starry night xmas present, starry night xmas box, starry night holiday gift, starry night holiday present, starry night pamasko, gold star gift, gold star present, gold star box, gold star gift box, gold star present box, gold star christmas gift, gold star christmas present, gold star christmas box, gold star xmas gift, gold star xmas present, gold star xmas box, gold star holiday gift, gold star holiday present, gold star pamasko, gold stars gift, gold stars present, gold stars box, gold stars gift box, gold stars present box, gold stars christmas gift, gold stars christmas present, gold stars christmas box, gold stars xmas gift, gold stars xmas present, gold stars xmas box, gold stars holiday gift, gold stars holiday present, gold stars pamasko, star-topped present, star-topped box, star-topped gift box, star-topped present box, star-topped christmas gift, star-topped christmas present, star-topped christmas box, star-topped christmas gift box, star-topped xmas gift, star-topped xmas present, star-topped xmas box, star-topped holiday gift, star-topped holiday present, star-topped pamasko, star topped present, star topped box, star topped gift box, star topped present box, star topped christmas gift, star topped christmas present, star topped christmas box, star topped xmas gift, star topped xmas present, star topped xmas box, star topped holiday gift, star topped holiday present, star topped pamasko, star topper gift, star topper present, star topper box, star topper gift box, star topper present box, star topper christmas gift, star topper christmas present, star topper christmas box, star topper xmas gift, star topper xmas present, star topper xmas box, star topper holiday gift, star topper holiday present, star topper pamasko, starry christmas gift, starry christmas present, starry christmas box, starry christmas gift box, starry xmas gift, starry xmas present, starry xmas box, starry holiday gift, starry holiday present, starry pamasko, star christmas gift, star christmas present, star christmas box, star christmas gift box, star xmas gift, star xmas present, star xmas box, star holiday gift, star holiday present, star pamasko, stars christmas gift, stars christmas present, stars christmas box, stars christmas gift box, stars xmas gift, stars xmas present, stars xmas box, stars holiday gift, stars holiday present, stars pamasko, navy and gold pamasko | `A star topper with red roses` |
| candystripe | candy stripe, candy stripes, candy-stripe, candy striped, candy-striped, candy stripe hat box, candy cane, candy canes, peppermint stripe, peppermint stripes, candy cane stripes, candy stripe gift, candy stripe present, candy stripe box, candy stripe gift box, candy stripe present box, candy stripe christmas gift, candy stripe christmas present, candy stripe christmas box, candy stripe xmas gift, candy stripe xmas present, candy stripe xmas box, candy stripe holiday gift, candy stripe holiday present, candy stripe pamasko, candy-stripe gift, candy-stripe present, candy-stripe box, candy-stripe gift box, candy-stripe present box, candy-stripe christmas gift, candy-stripe christmas present, candy-stripe christmas box, candy-stripe christmas gift box, candy-stripe xmas gift, candy-stripe xmas present, candy-stripe xmas box, candy-stripe holiday gift, candy-stripe holiday present, candy-stripe pamasko, candy striped gift, candy striped present, candy striped box, candy striped gift box, candy striped present box, candy striped christmas gift, candy striped christmas present, candy striped christmas box, candy striped xmas gift, candy striped xmas present, candy striped xmas box, candy striped holiday gift, candy striped holiday present, candy striped pamasko, candy cane gift, candy cane present, candy cane box, candy cane gift box, candy cane present box, candy cane christmas gift, candy cane christmas present, candy cane christmas box, candy cane xmas gift, candy cane xmas present, candy cane xmas box, candy cane holiday gift, candy cane holiday present, candy cane pamasko, peppermint gift, peppermint present, peppermint box, peppermint gift box, peppermint present box, peppermint christmas gift, peppermint christmas present, peppermint christmas box, peppermint christmas gift box, peppermint xmas gift, peppermint xmas present, peppermint xmas box, peppermint holiday gift, peppermint holiday present, peppermint pamasko, candy stripe hat gift, candy stripe hat present, candy stripe hat pamasko, striped christmas gift, striped christmas present, striped christmas box, striped christmas gift box, striped xmas gift, striped xmas present, striped xmas box, striped holiday gift, striped holiday present, striped pamasko, stripe christmas gift, stripe christmas present, stripe christmas box, stripe christmas gift box, stripe xmas gift, stripe xmas present, stripe xmas box, stripe holiday gift, stripe holiday present, stripe pamasko, stripes christmas gift, stripes christmas present, stripes christmas box, stripes christmas gift box, stripes xmas gift, stripes xmas present, stripes xmas box, stripes holiday gift, stripes holiday present, stripes pamasko, round christmas gift, round christmas present, round christmas box, round christmas gift box, round xmas gift, round xmas present, round xmas box, round holiday gift, round holiday present, round pamasko, cylinder christmas gift, cylinder christmas present, cylinder christmas box, cylinder christmas gift box, cylinder xmas gift, cylinder xmas present, cylinder xmas box, cylinder holiday gift, cylinder holiday present, cylinder pamasko, hat box christmas gift, hat box christmas present, hat box christmas box, hat box xmas gift, hat box xmas present, hat box xmas box, hat box holiday gift, hat box holiday present, hat box pamasko, hatbox christmas gift, hatbox christmas present, hatbox christmas box, hatbox christmas gift box, hatbox xmas gift, hatbox xmas present, hatbox xmas box, hatbox holiday gift, hatbox holiday present, hatbox pamasko | `A candy stripe with red roses` |
| tartan | tartan tower, plaid tower, tartan gift, tartan present, tartan box, tartan gift box, tartan present box, tartan christmas gift, tartan christmas present, tartan christmas box, tartan christmas gift box, tartan xmas gift, tartan xmas present, tartan xmas box, tartan holiday gift, tartan holiday present, tartan pamasko, plaid gift, plaid present, plaid box, plaid gift box, plaid present box, plaid christmas gift, plaid christmas present, plaid christmas box, plaid christmas gift box, plaid xmas gift, plaid xmas present, plaid xmas box, plaid holiday gift, plaid holiday present, plaid pamasko, tartan tower gift, tartan tower present, tartan tower box, tartan tower gift box, tartan tower present box, tartan tower christmas gift, tartan tower christmas present, tartan tower christmas box, tartan tower xmas gift, tartan tower xmas present, tartan tower xmas box, tartan tower holiday gift, tartan tower holiday present, tartan tower pamasko, buffalo plaid gift, buffalo plaid present, buffalo plaid box, buffalo plaid gift box, buffalo plaid present box, buffalo plaid christmas gift, buffalo plaid christmas present, buffalo plaid christmas box, buffalo plaid xmas gift, buffalo plaid xmas present, buffalo plaid xmas box, buffalo plaid holiday gift, buffalo plaid holiday present, buffalo plaid pamasko, tall christmas gift, tall christmas present, tall christmas box, tall christmas gift box, tall xmas gift, tall xmas present, tall xmas box, tall holiday gift, tall holiday present, tall pamasko, tower christmas gift, tower christmas present, tower christmas box, tower christmas gift box, tower xmas gift, tower xmas present, tower xmas box, tower holiday gift, tower holiday present, tower pamasko, checkered christmas gift, checkered christmas present, checkered christmas box, checkered christmas gift box, checkered xmas gift, checkered xmas present, checkered xmas box, checkered holiday gift, checkered holiday present, checkered pamasko, scottish christmas gift, scottish christmas present, scottish christmas box, scottish christmas gift box, scottish xmas gift, scottish xmas present, scottish xmas box, scottish holiday gift, scottish holiday present, scottish pamasko | `A tartan tower with red roses` |
| snowflake | snowflake classic, classic snowflake, snowflake paper, snowflake wrapping, snowflake wrapped, snowflake gift, snowflake present, snowflake box, snowflake gift box, snowflake present box, snowflake christmas gift, snowflake christmas present, snowflake christmas box, snowflake christmas gift box, snowflake xmas gift, snowflake xmas present, snowflake xmas box, snowflake holiday gift, snowflake holiday present, snowflake pamasko, snowflakes gift, snowflakes present, snowflakes box, snowflakes gift box, snowflakes present box, snowflakes christmas gift, snowflakes christmas present, snowflakes christmas box, snowflakes christmas gift box, snowflakes xmas gift, snowflakes xmas present, snowflakes xmas box, snowflakes holiday gift, snowflakes holiday present, snowflakes pamasko, snowflake print gift, snowflake print present, snowflake print box, snowflake print gift box, snowflake print present box, snowflake print christmas gift, snowflake print christmas present, snowflake print christmas box, snowflake print xmas gift, snowflake print xmas present, snowflake print xmas box, snowflake print holiday gift, snowflake print holiday present, snowflake print pamasko, snowflake classic gift, snowflake classic present, snowflake classic box, snowflake classic gift box, snowflake classic present box, snowflake classic christmas gift, snowflake classic christmas present, snowflake classic christmas box, snowflake classic xmas gift, snowflake classic xmas present, snowflake classic xmas box, snowflake classic holiday gift, snowflake classic holiday present, snowflake classic pamasko, classic christmas gift, classic christmas present, classic christmas box, classic christmas gift box, classic xmas gift, classic xmas present, classic xmas box, classic holiday gift, classic holiday present, classic pamasko, classic red christmas gift, classic red christmas present, classic red christmas box, classic red xmas gift, classic red xmas present, classic red xmas box, classic red holiday gift, classic red holiday present, classic red pamasko | `A snowflake classic with red roses` |
| christmas gift (snowflake unless a design is named) | christmas gift, christmas present, christmas box, christmas gift box, christmas present box, christmas package, christmas parcel, wrapped christmas gift, xmas gift, xmas present, xmas box, xmas gift box, holiday gift, holiday present, holiday gift box, noel gift, yuletide gift, christmas surprise, pamasko, regalong pamasko, regalo sa pasko, regalo pamasko, aginaldo, pasko gift, noche buena gift, christmas regalo | `A christmas gift with red roses` |

## Drawing style (6 · 171 words)

How the whole scene is drawn. Mesh toon draws it as an inked storybook: flat cel-shaded color in a few soft steps, an ink outline around every shape, on warm paper by day. Drawn (sketch, hand-drawn, doodle) draws it like an illustrator: blue ink lines round every shape, flat pastel color, the shade hatched in fine ink lines, on pale paper. Watercolor, painted, oil and gouache paint it. Each works with any prompt and never changes what grows.

| Means | Words that mean it | Try |
|---|---|---|
| toon | toon, mesh toon, meshtoon, mesh-toon, toon mesh, toon style, toon-style, in toon, toon look, toon shaded, toon-shaded, toon shading, toon shader, 3d toon, toon 3d, cartoon, cartoon style, cartoon-style, cartoony, cartoonish, in cartoon, as a cartoon, like a cartoon, cartoon look, cel shaded, cel-shaded, cel shading, cel style, cell shaded, cell-shaded, cell shading, storybook, storybook style, story book, picture book, illustrated, illustration style, hand inked, inked, ink outline, ink outlines, outlined, comic style, comic book, comic-book, anime style, kawaii, cute 3d, sticker style, kartun, cartoon na | `toon pink roses in a glass vase` |
| sketch | sketch, sketched, sketchy, sketch style, a sketch, drawing, drawings, a drawing, drawn, like a drawing, as a drawing, drawing style, drawn style, hand drawn, hand-drawn, hand drawing, hand sketched, hand-sketched, doodle, doodles, doodle style, doodled, pen drawing, ink drawing, ink sketch, pen and ink, line drawing, line art, lineart, pencil drawing, pencil sketch, 2d, 2d style, 2d drawing, 2d art, flat 2d, illustration, an illustration, drawn illustration, drawn in ink, blue ink, isometric drawing, drawing ng, guhit, drowing | `sketch pink roses in a glass vase` |
| watercolor | watercolor, watercolour, water color, water colour, watercolors, watercolours, watercolor painting, watercolour painting, aquarelle, hand painted, hand-painted, pastel painting, watercolor style, watercolour style, in watercolor, in watercolour, watercolor wash, ink and wash | `watercolor pink roses in a glass vase` |
| painted | painted, painting, a painting, painterly, like a painting, as a painting, painted style, painting style, painted scene, painted world, painted landscape, landscape painting, impressionist, impressionism, impressionist painting, impressionistic, brushstrokes, brush strokes, brushstroke, brush stroke, brushwork, fine art, art painting, acrylic, acrylic painting, acrylics, ipininta, pininta, parang painting | `painted pink roses in a glass vase` |
| oil | oil painting, oil paint, oil paints, oil painted, oil-painted, in oil, in oils, oil on canvas, on canvas, painted on canvas, impasto, thick paint, thick brushstrokes, oil style, classic oil painting, old master, old masters, oil painting style | `oil painting pink roses in a glass vase` |
| gouache | gouache, gouache painting, in gouache, gouache style, poster paint, matte paint, matte painting, tempera, storybook painting, painted storybook | `gouache pink roses in a glass vase` |

## Surprise box (1 · 44 words)

Only when asked for: the gift arrives in a wrapped box that drops in and pops open (the lid flies off, the sides fall flat) as the flowers rise out of it. The recipient taps it open. A box always bursts with something: the flowers' own petals unless the words say what. Colors said with the box color it: "a red gift box" (red paper, gold ribbon), "a black and gold surprise box" (black paper, gold ribbon), "a gift box in lavender".

| Means | Words that mean it | Try |
|---|---|---|
| unbox | unboxing, unbox, unboxed, unboxes, gift box, giftbox, gift-box, present box, surprise box, surprise gift, surprise present, surprise package, surprise, pop-up box, pop up box, popup box, pop-up gift, pop up gift, popup gift, explosion box, exploding box, magic box, mystery box, jack in the box, jack-in-the-box, out of a box, out of the box, from a box, from the box, inside a box, in a box, in a gift box, wrapped present, a present, opening a present, open the box, opening the box, open the gift, opening the gift, sorpresa, box, boxes, gift boxes, kahon | `Pink roses, unboxing` |

## Pop-up paper book (2 · 90 words)

The gift as a pop-up paper book, tied shut with a satin ribbon: it opens all the way round its spine, two of its leaves becoming the walls of a little hand-drawn room (a window with curtains, frames, a shelf, a garland), its paper floor unfolding between them and paper cut-outs folding up, the flowers and gifts standing inside. Drawn in ink unless another style is said. The recipient taps it open. Not for flowers growing outdoors (a pond, a meadow, a waterfall). Toon room words (or the book said with mesh toon) build the room from real 3D furniture in mesh toon instead: a bed, a desk and chair, a plant, a floor lamp, a rug, a window with curtains, a shelf and a clock.

| Means | Words that mean it | Try |
|---|---|---|
| popup | pop-up book, pop up book, popup book, pop-up books, pop-up card, pop up card, popup card, pop-up paper, pop up paper, popup paper, paper pop-up, paper pop up, paper popup, pop-up, popup, pop-up scene, pop up scene, pop-up room, pop up room, pop-out book, pop out book, carousel book, star book, tunnel book, paper diorama, diorama, dioramas, paper room, paper house, paper world, papercraft, paper craft, paper-craft, paper crafts, paper art, paper cutout, paper cut-out, paper cut out, paper cuts, paper theater, paper theatre, made of paper, out of paper, all paper, in a book, inside a book, storybook pop-up, kirigami, paper sculpture, paper gift | `Pink roses in a pop-up book` |
| room | toon room, toon rooms, 3d room, 3d toon room, mesh toon room, meshtoon room, toon pop-up book, toon pop up book, 3d pop-up book, 3d pop up book, mesh toon pop-up book, mesh toon pop up book, dollhouse, doll house, dollhouse room, doll house room, dolls house, mini room, tiny room, little room, small room, cozy room, cosy room, cutaway room, cut-away room, room diorama, isometric room, toy room, game room style, sim room, sims room, life sim room, bedroom diorama, toon bedroom, 3d bedroom, miniature room, room box, roombox, toon house, toy house | `Pink roses in a toon room` |

## Photo collages (6 · 108 words)

How your photos are arranged with the flowers, when the gift has a photo collage: tucked into the flowers on florist picks, a halo floating around them, polaroids on fairy lights, a heart of photos, or a scrapbook board. With no photos added, these words change nothing.

| Means | Words that mean it | Try |
|---|---|---|
| lights | photo string, string of photos, polaroid string, polaroids on a string, photos on a string, hanging photos, hanging polaroids, hanging pictures, photo garland, polaroid garland, photos on fairy lights, polaroids on fairy lights, pictures on fairy lights, photos on string lights, polaroids on string lights, photo lights, clothespin photos, photos with clothespins, photos with fairy lights, polaroids with fairy lights, our photos hanging, photos hanging | `Pink roses with photo string` |
| heart | heart of photos, heart of our photos, heart of pictures, photo heart, heart collage, heart-shaped collage, heart shaped collage, heart of memories, heart of polaroids, heart made of photos, photos in a heart, heart-shaped photos, photos forming a heart, polaroid heart | `Pink roses with heart of photos` |
| tucked | photos tucked in, photos tucked into, tucked in the bouquet, tucked into the bouquet, tucked in the flowers, tucked into the flowers, photos in the bouquet, photos inside the bouquet, photos in the flowers, photos among the flowers, polaroids in the bouquet, pictures in the bouquet, photo picks, florist picks, card picks, photos on picks, polaroids on picks, photos on sticks | `Pink roses with photos tucked in` |
| halo | photo halo, halo of photos, halo of polaroids, halo of memories, photos around the flowers, photos around the bouquet, polaroids around the flowers, pictures around the flowers, floating photos, floating polaroids, photos floating, arch of photos, photo arch, photo carousel, memory carousel, carousel of photos, carousel of memories, polaroid carousel, carousel, spinning photos, photo wheel, circle of photos, ring of photos, photos in a circle, turning photos, rotating photos | `Pink roses with photo halo` |
| scrapbook | scrapbook, scrap book, scrapbooking, photo board, memory board, corkboard, cork board, polaroid board, mood board, photo wall, memory wall, pinboard, pin board, bulletin board | `Pink roses with scrapbook` |
| photos (any layout) | collage, photo collage, photos, pictures, our photos, our pictures, polaroids, polaroid photos, photo album, our memories, mga litrato, litrato, larawan, mga larawan | `Pink roses with collage` |

## Bursts (6 · 89 words)

Something bursting out as the gift appears: out of the box, or all around the flowers as they bloom. A burst word with nothing named bursts the flowers' petals; "an explosion of hearts", "a burst of confetti" say what. A color said with a burst colors the burst, not the flowers: "an explosion of pink flower", "gold confetti", "a pink explosion".

| Means | Words that mean it | Try |
|---|---|---|
| burst (what bursts is the next thing named) | explosion, explosions, explode, explodes, exploding, exploded, burst, bursts, bursting, burst out, bursts out, bursting out, burst open, blast, blasts, blasting, boom, kaboom, pop out, pops out, popping out, spill out, spills out, spilling out, overflowing, erupt, erupts, erupting, eruption, shower of, flurry of, whirlwind of, sumabog, pagsabog | `Pink roses with explosion` |
| petals | flower explosion, flower burst, explosion of flowers, explosions of flowers, explosion of flower, explosions of flower, burst of flowers, burst of flower, petal explosion, petal burst, explosion of petals, burst of petals, bloom burst, burst of blooms, explosion of blooms, shower of flowers, shower of petals | `Pink roses with flower explosion` |
| confetti | confetti, confetti burst, confetti cannon, confetti popper, party popper, party poppers, streamer, streamers, ticker tape, glitter bomb | `Pink roses with confetti` |
| hearts | heart explosion, heart burst, explosion of hearts, burst of hearts, shower of hearts, hearts bursting, hearts exploding | `Pink roses with heart explosion` |
| bubbles | bubble, bubbles, soap bubble, soap bubbles, bubble burst, floating bubbles, explosion of bubbles, burst of bubbles, bula | `Pink roses with bubble` |
| sparkles | sparkle burst, explosion of sparkles, burst of sparkles, glitter burst, explosion of glitter, burst of glitter, starburst, star burst, burst of stars, explosion of stars, burst of light, explosion of light | `Pink roses with sparkle burst` |
