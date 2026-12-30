import type { Block } from './db.ts';

// 'label:image' pairs. image is a file in static/icons.
const ICONS: [name: string, hidden: boolean, icons: string][] = [
	['Symptoms', false, 'racing thoughts:cyclone, little sleep:crescent-moon, very talkative:megaphone, big spending:money-with-wings, risky choices:game-die, high energy:high-voltage, big ideas:rocket, hallucinations:dizzy, paranoid:magnifying-glass-tilted-left, low energy:low-battery, no interest:wilted-flower, hopeless:cloud, guilt:balance-scale, crying:sweat-droplets, isolated:door, brain fog:brain, appetite change:fork-and-knife, overslept:alarm-clock, body aches:adhesive-bandage, flashback:film-frames, nightmare:spider-web, on edge:police-car-light, startled:collision, avoidance:stop-sign, numb:ice, spaced out:ringed-planet, panic attack:tornado, worrying:thought-balloon, racing heart:beating-heart, restless:footprints, tense:knot, short breath:lungs, upset stomach:toilet, headache:anger-symbol'],
	['Emotions', false, 'excited:party-popper, relaxed:couch-and-lamp, proud:trophy, hopeful:balloon, happy:sunflower, enthusiastic:fire, in love:two-hearts, refreshed:lemon, calm:lotus, grateful:folded-hands, depressed:cloud-with-rain, lonely:fallen-leaf, anxious:hourglass-not-done, sad:droplet, angry:volcano, pressured:rock, annoyed:cactus, tired:zzz, stressed:yarn, bored:mantelpiece-clock'],
	['Self-care', false, 'shower:shower, brush teeth:toothbrush, wash face:soap, drink water:glass-of-milk'],
	['Health', false, 'therapy:speech-balloon, doctor visit:stethoscope, sick:microbe, period:drop-of-blood'],
	['People', false, 'friends:handshake, family:house-with-garden, partner:red-heart, alone:chair'],
	['Hobbies', false, 'exercise:running-shoe, TV:television, movie:popcorn, gaming:video-game, reading:open-book, walk:hiking-boot, music:headphone, drawing:artist-palette'],
	['Weather', false, 'sunny:sun, cloudy:sun-behind-cloud, rainy:umbrella-with-rain-drops, snowy:cloud-with-snow, windy:leaf-fluttering-in-wind, stormy:cloud-with-lightning-and-rain, hot:thermometer, cold:snowflake'],
	['Other', true, 'coffee:hot-beverage, tea:teacup-without-handle, beverage:bubble-tea, snack:cookie, alcohol:beer-mug, smoking:cigarette'],
	['Meals', true, 'breakfast:cooking, lunch:bento-box, dinner:curry-rice, night snack:french-fries'],
	['Work', true, 'work:briefcase, end on time:six-oclock, overtime:night-with-stars, vacation:beach-with-umbrella'],
	['School', true, 'class:school, study:books, homework:memo, exam:hundred-points'],
	['Chores', true, 'cleaning:broom, cooking:shallow-pan-of-food, laundry:basket, dishes:sponge'],
	['Events', true, 'stay home:house, restaurant:fork-and-knife-with-plate, cafe:hot-beverage, shopping:shopping-bags, travel:luggage, party:confetti-ball, cinema:clapper-board'],
	['Relationship', true, 'date:rose, anniversary:ring, gift:wrapped-gift, conflict:broken-heart, sex:kiss-mark'],
	['Beauty', true, 'hair:scissors, nails:nail-polish, skincare:lotion-bottle, makeup:lipstick']
];

const slug = (s: string) => s.toLowerCase().replaceAll(' ', '-');
const special = (kind: Block['kind'], name: string) => ({ id: kind, name, kind, icons: [] });

const blocks: Omit<Block, 'order'>[] = [
	special('goals', 'Goals'),
	special('scales', 'Highs & lows'),
	special('sleep', 'Sleep'),
	special('exercise', 'Exercise'),
	special('steps', 'Steps'),
	special('meds', 'Medications'),
	special('dailyGoals', 'Daily Goals'),
	...ICONS.map(([name, hidden, icons]) => ({
		id: slug(name),
		name,
		kind: 'icons' as const,
		hidden,
		icons: icons.split(', ').map((pair) => {
			const [label, image] = pair.split(':');
			return { id: `${slug(name)}.${slug(label)}`, label, image };
		})
	})),
	special('note', "Today's note"),
	special('photos', "Today's photos")
];

export const seedBlocks: Block[] = blocks.map((block, order) => ({ ...block, order }));

/** Extra pictures offered by the icon picker, next to every image used above. */
export const EXTRA_IMAGES =
	'paw-prints bone feather spiral-shell potted-plant herb cactus deciduous-tree tulip cherry-blossom four-leaf-clover seedling mushroom red-apple banana grapes strawberry avocado carrot broccoli green-salad bread croissant cheese-wedge pizza hamburger spaghetti sushi steaming-bowl rice-ball ice-cream chocolate-bar birthday-cake candy honey-pot wine-glass cocktail-glass soccer-ball basketball tennis badminton bicycle goggles boxing-glove skateboard chess-pawn guitar musical-keyboard microphone saxophone violin camera laptop mobile-phone envelope books newspaper pencil paintbrush sewing-needle thread hammer wrench gear key toolbox bucket bathtub bed candle light-bulb pill syringe test-tube dna tooth ear eye flexed-biceps automobile bus train airplane sailboat motorcycle globe-showing-asia-australia mosque church hospital bank department-store camping mountain desert-island sunrise full-moon star rainbow water-wave snow-capped-mountain money-bag credit-card chart-increasing bullseye calendar pushpin check-mark-button red-exclamation-mark red-question-mark growing-heart sparkles crown gem-stone sparkler christmas-tree prayer-beads'.split(' ');

/** Pictures with a face or a person that came with earlier versions, and what stands for them now. Saved icons keep the old name until they are changed, and the store shows the new picture. */
export const FACELESS: Record<string, string> = {
	owl: 'crescent-moon', 'speaking-head': 'megaphone', eyes: 'dizzy', detective: 'magnifying-glass-tilted-left', 'pensive-face': 'balance-scale', 'loudly-crying-face': 'sweat-droplets',
	ghost: 'spider-web', 'nauseated-face': 'toilet', 'face-with-head-bandage': 'anger-symbol', mosquito: 'cactus', sloth: 'mantelpiece-clock', 'face-with-thermometer': 'microbe',
	'people-hugging': 'handshake', 'bust-in-silhouette': 'chair', snowman: 'cloud-with-snow', 'wind-face': 'leaf-fluttering-in-wind', 'person-swimming': 'goggles'
};
/** Animals could be picked by hand too, and those stay. Only the icons that came with one change. */
const ANIMALS: Record<string, string> = { owl: 'symptoms.little-sleep', mosquito: 'emotions.annoyed', sloth: 'emotions.bored' };
export const faceless = ({ id, image }: { id: string; image: string }) => (image in ANIMALS && ANIMALS[image] !== id ? image : (FACELESS[image] ?? image));

/** Every picture that can be picked. The files of animals that could be picked before stay in static/icons, for icons that have them. */
export const IMAGES = [...new Set([...seedBlocks.flatMap((block) => block.icons.map((icon) => icon.image)), ...EXTRA_IMAGES])];
