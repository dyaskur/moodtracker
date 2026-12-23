import { fromKey } from './dates.ts';

/** Friendly on a good day and on a bad one: no orders, no luck with money, and nothing about getting well. */
export const FORTUNES = `Something small will make you smile today.
A slow morning still counts as a morning.
Someone is glad that you exist.
The kettle is on your side.
Today has room for one nice thing.
A song you forgot is about to find you.
You are allowed to do it badly first.
The next cup will be exactly the right temperature.
A window seat is waiting for you somewhere.
Good company can be a quiet one.
You have already made it through every hard day so far.
An old friend is thinking about you.
The sky will do something worth looking at.
Half done is further than not started.
Your future self says thank you for resting.
A kind word travels further than you think.
There is a short walk with your name on it.
Even the moon takes nights off.
The best part of today may be a snack.
You will find what you lost when you stop looking.
Small steps leave footprints too.
Someone will hold the door for you.
A good question is coming your way.
Nothing blooms all year, and that is fine.
You are better at this than you were last year.
The dog you pass today will like you.
A clean cup is a fresh start.
Tomorrow has not made up its mind yet.
You don't have to answer that message right now.
An ordinary day is a fine thing to have.
A chair in the sun is a good plan.
Your laugh is somebody's favourite sound.
The smallest task on the list is feeling lucky.
You may change your mind, even about this.
A book is waiting where you left it.
Rain makes the inside of a room better.
You will be understood without explaining much.
One deep breath is a whole project.
A plant near you is quietly rooting for you.
The long way home has the better view.
Today's mistake is next year's funny story.
You bring something that nobody else brings.
A little order goes a long way, and so does a little mess.
The right words will come a minute later. Use them anyway.
Warm socks are a kind of wisdom.
A pleasant surprise is taking its time.
You can start the day again at any hour.
Somebody will remember the nice thing you said.
The hill looks smaller from the side.
Your pace is a pace.
A good meal is closer than it seems.
You were missed.
Not everything needs an opinion today.
There is still some afternoon left.
A stranger's kindness is on its way.
Clouds pass, and they don't need your help.
The bean believes in you.
A little patience will be paid back.
You are allowed to enjoy it before it is finished.
Good news likes to arrive in plain envelopes.
Your bed will feel extra soft tonight.
Something you planted long ago is coming up.
The first step is the one that counts double.
A shared silence can say a lot.
You will notice something you always walked past.
It's fine to leave early.
A new favourite is hiding in the menu.
What you do quietly also counts.
Someone near you could use the same rest.
A list with one thing on it is a good list.
The tea will wait for you.
You make some rooms warmer by walking in.
An idea will visit you in the shower.
Today is a good day to be gentle with yourself.
The stars are out, even when you can't see them.
A small thank-you will come back bigger.
You have more time than it feels like.
The best seat is the one you are in.
A letter, a message or a wave is coming.
Being early to bed is also an adventure.
You can carry less than you did yesterday.
A familiar smell will take you somewhere good.
Your handwriting is part of your charm.
The weather has nothing against you.
Something will turn out easier than you feared.
You are somebody's good memory.
There's no prize for hurrying.
A bird will sing something just for you.
Your next yes will be a good one, and so will your next no.
An evening without plans is a plan.
Your favourite cup agrees with you.
Even slow water gets to the sea.
Something is ripening. Give it a day.
A nap is a perfectly good idea.
You will hear your name said kindly.
A tidy corner is enough.
The day will meet you where you are.
What is meant to stay has comfortable shoes.
You noticed. That already matters.
Tonight is a good night to look up.`.split('\n');

/** One line per day, the same all day, and every line once before the first comes back. */
export function fortuneOf(date: string) {
	const day = fromKey(date);
	return FORTUNES[Math.floor(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86_400_000) % FORTUNES.length];
}
