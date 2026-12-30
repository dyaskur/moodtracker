import { fromKey } from './dates.ts';
import { settings } from './settings.svelte.ts';
import type { Language } from './text.ts';

/** Friendly on a good day and on a bad one: no orders, no luck with money, and nothing about getting well. */
export const FORTUNES: Record<Language, string[]> = {
	en: `Something small will make you smile today.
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
Someone out there is glad you exist.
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
Tonight is a good night to look up.`.split('\n'),
	id: `Hal kecil akan membuatmu tersenyum hari ini.
Pagi yang lambat tetaplah pagi.
Ada yang senang kamu ada di dunia ini.
Air panas untuk tehmu ada di pihakmu.
Hari ini masih ada tempat untuk satu hal yang menyenangkan.
Lagu yang kamu lupakan sebentar lagi menemukanmu.
Percobaan pertama boleh jelek.
Minuman berikutnya akan pas hangatnya.
Ada kursi dekat jendela yang menunggumu di suatu tempat.
Teman yang baik boleh juga yang pendiam.
Semua hari berat sampai sekarang sudah kamu lewati.
Seorang teman lama sedang teringat padamu.
Langit akan memperlihatkan sesuatu yang layak dipandang.
Setengah jadi lebih jauh daripada belum mulai.
Kamu di masa depan berterima kasih karena kamu istirahat hari ini.
Kata yang baik sampai lebih jauh daripada yang kamu kira.
Ada jalan sore yang tertulis atas namamu.
Bulan pun ada liburnya.
Bagian terbaik hari ini mungkin camilannya.
Yang hilang akan ketemu saat kamu berhenti mencarinya.
Langkah kecil juga meninggalkan jejak.
Akan ada yang menahan pintu untukmu.
Pertanyaan yang bagus sedang menuju ke arahmu.
Tidak ada yang berbunga sepanjang tahun, dan itu wajar.
Kamu lebih mahir dalam hal ini daripada tahun lalu.
Kucing yang kamu temui hari ini akan menyukaimu.
Cangkir bersih adalah awal yang baru.
Besok belum memutuskan mau jadi seperti apa.
Pesan itu tidak harus dibalas sekarang.
Hari yang biasa saja juga patut disyukuri.
Duduk di bawah sinar matahari itu rencana yang bagus.
Tawamu adalah suara kesukaan seseorang.
Tugas terkecil di daftarmu sedang merasa beruntung.
Kamu boleh berubah pikiran, bahkan soal ini.
Ada buku yang menunggu di halaman terakhir yang kamu baca.
Hujan membuat di dalam rumah terasa lebih nyaman.
Kamu akan dimengerti tanpa banyak menjelaskan.
Satu tarikan napas panjang sudah termasuk pekerjaan.
Tanaman di dekatmu diam-diam mendukungmu.
Jalan pulang yang memutar pemandangannya lebih bagus.
Kesalahan hari ini jadi cerita lucu tahun depan.
Kamu membawa sesuatu yang tidak dibawa orang lain.
Sedikit rapi itu berguna, sedikit berantakan juga.
Kata yang tepat datang semenit terlambat. Pakai saja.
Kaus kaki hangat adalah bentuk kebijaksanaan.
Kejutan yang menyenangkan sedang dalam perjalanan.
Hari ini bisa dimulai lagi jam berapa saja.
Ada yang akan mengingat ucapan baikmu.
Bukitnya terlihat lebih kecil dari samping.
Langkahmu punya iramanya sendiri.
Makanan enak lebih dekat daripada kelihatannya.
Ada yang kangen kamu.
Tidak semua hal butuh pendapat hari ini.
Masih ada sisa sore untukmu.
Kebaikan dari orang asing sedang menuju kemari.
Awan akan lewat tanpa perlu kamu bantu.
Ada yang bersyukur kamu ada.
Sedikit kesabaran akan terbayar.
Kamu boleh menikmatinya sebelum selesai.
Kabar baik suka datang dalam amplop polos.
Kasurmu akan terasa lebih empuk malam ini.
Sesuatu yang kamu tanam dulu mulai tumbuh.
Langkah pertama dihitung dua kali.
Diam berdua pun bisa berarti banyak.
Kamu akan melihat sesuatu yang selama ini cuma kamu lewati.
Pulang lebih awal itu tidak apa-apa.
Menu favorit barumu bersembunyi di daftar menu.
Yang kamu kerjakan diam-diam juga berarti.
Orang di dekatmu mungkin butuh istirahat yang sama.
Daftar yang isinya satu hal adalah daftar yang bagus.
Tehnya mau menunggumu.
Ada ruangan yang jadi lebih hangat saat kamu masuk.
Sebuah ide akan mampir saat kamu mandi.
Hari ini cocok untuk bersikap lembut pada diri sendiri.
Bintang tetap ada, meski sedang tidak terlihat.
Terima kasih yang kecil akan kembali lebih besar.
Waktumu lebih banyak daripada rasanya.
Kursi terbaik adalah yang sedang kamu duduki.
Sebuah surat, pesan, atau lambaian tangan sedang menuju kemari.
Tidur lebih awal juga sebuah petualangan.
Bawaanmu boleh lebih ringan daripada kemarin.
Aroma yang kamu kenal akan membawamu ke tempat yang indah.
Tulisan tanganmu bagian dari pesonamu.
Cuaca tidak punya masalah denganmu.
Ada yang ternyata lebih mudah daripada yang kamu takutkan.
Kamu adalah kenangan indah seseorang.
Tidak ada hadiah untuk yang terburu-buru.
Seekor burung akan berkicau khusus untukmu.
"Ya" berikutnya akan tepat, "tidak" berikutnya juga.
Malam tanpa rencana juga sebuah rencana.
Cangkir favoritmu setuju denganmu.
Air yang pelan pun sampai ke laut.
Ada yang sedang matang. Beri waktu sehari.
Tidur siang adalah ide yang sangat bagus.
Namamu akan disebut dengan ramah.
Satu sudut yang rapi sudah cukup.
Hari ini akan menemuimu di tempatmu berada.
Yang ditakdirkan tinggal memakai sepatu yang nyaman.
Kamu menyadarinya. Itu saja sudah berarti.
Malam ini cocok untuk memandang langit.`.split('\n')
};

/** One line per day, the same all day, and every line once before the first comes back. */
export function fortuneOf(date: string) {
	const day = fromKey(date);
	const lines = FORTUNES[settings.language];
	return lines[Math.floor(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86_400_000) % lines.length];
}
