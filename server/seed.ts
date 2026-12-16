import { randomUUID } from 'node:crypto';
import { createUser, get, run } from './db.ts';
import type { Question } from '../shared/types.ts';

/** Starter quizzes, published by the official QuizVerse account. Format: question | right answer | three wrong answers. */
const QUIZZES: [string, string, string, string, string][] = [
  ['Number Ninja', 'Quick sums to warm up your brain.', 'Mathematics', 'easy', `
What is 7 × 8?|56|54|63|48
What is 15 + 28?|43|42|33|45
What is half of 90?|45|40|50|35
How many sides does a hexagon have?|6|5|7|8
What is 100 − 37?|63|67|73|57
What is 9 squared?|81|18|72|99
Which of these is a prime number?|13|15|21|9
What is 144 ÷ 12?|12|14|11|16
How many degrees are in a right angle?|90|45|180|60
What is 25% of 80?|20|25|40|16`],
  ['Maths Masters', 'Algebra, geometry and a few traps.', 'Mathematics', 'hard', `
If 3x + 5 = 20, what is x?|5|15|3|8
What is the square root of 196?|14|13|16|12
What do the angles in a triangle add up to?|180°|360°|90°|270°
What is 2 to the power of 8?|256|128|512|64
What is the next Fibonacci number after 5, 8, 13?|21|18|20|26
What is 3/4 written as a decimal?|0.75|0.34|0.7|1.33
What is the area of a triangle with base 10 and height 6?|30|60|16|36
Which number is both a square and a cube?|64|16|27|100
What is 15% of 200?|30|15|35|20
How many faces does a cube have?|6|8|12|4`],
  ['Science Lab', 'Atoms, bodies and a bit of outer space.', 'Science', 'easy', `
Which planet is known as the Red Planet?|Mars|Venus|Jupiter|Mercury
What gas do plants take in from the air to make food?|Carbon dioxide|Oxygen|Nitrogen|Helium
What is the chemical formula of water?|H₂O|CO₂|O₂|NaCl
Which organ pumps blood around the body?|Heart|Lungs|Liver|Kidney
What force pulls objects towards Earth?|Gravity|Magnetism|Friction|Tension
How many legs does an insect have?|6|8|4|10
What is the largest planet in the Solar System?|Jupiter|Saturn|Neptune|Earth
What is frozen water called?|Ice|Steam|Mist|Dew
Which star is closest to Earth?|The Sun|Sirius|Polaris|Alpha Centauri
Which part of a plant takes in water from soil?|Roots|Petals|Leaves|Seeds`],
  ['Science Genius', 'For players who read the whole textbook.', 'Science', 'hard', `
What is the chemical symbol for gold?|Au|Ag|Go|Gd
Which part of the cell makes most of its energy?|Mitochondria|Nucleus|Ribosome|Cell wall
What is the unit of electrical resistance?|Ohm|Volt|Ampere|Watt
How many bones does an adult human usually have?|206|186|226|256
Which element has atomic number 1?|Hydrogen|Helium|Oxygen|Carbon
Which blood cells fight infection?|White blood cells|Red blood cells|Platelets|Plasma
What type of rock forms from cooled magma?|Igneous|Sedimentary|Metamorphic|Limestone
What is the pH of pure water at 25 °C?|7|0|14|5
Which gas makes up most of Earth's atmosphere?|Nitrogen|Oxygen|Carbon dioxide|Argon
What particle has a negative charge?|Electron|Proton|Neutron|Photon`],
  ['Word Wizard', 'Spelling, grammar and great vocabulary.', 'English', 'medium', `
Which word is spelled correctly?|Necessary|Neccessary|Necesary|Neccesary
What is the plural of "mouse" (the animal)?|Mice|Mouses|Mouse|Meese
Which word is a verb?|Run|Happy|Table|Slowly
What is the opposite of "ancient"?|Modern|Old|Dusty|Tall
Which word means the same as "enormous"?|Huge|Tiny|Quiet|Brave
Who wrote "Romeo and Juliet"?|William Shakespeare|Charles Dickens|Jane Austen|Mark Twain
Which sentence is correct?|They're going home.|Their going home.|There going home.|Theyre going home.
What is the past tense of "bring"?|Brought|Brang|Bringed|Brung
Which word is an adverb?|Quickly|Quick|Quicker|Quickness
"As brave as a lion" is an example of a...|Simile|Metaphor|Rhyme|Pun`],
  ['World Explorer', 'Capitals, oceans and mountains.', 'Geography', 'medium', `
What is the capital of Japan?|Tokyo|Kyoto|Seoul|Beijing
Which is the largest ocean?|Pacific|Atlantic|Indian|Arctic
On which continent is Egypt?|Africa|Asia|Europe|South America
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
Which country has the city of Rio de Janeiro?|Brazil|Argentina|Portugal|Mexico
What is the tallest mountain above sea level?|Mount Everest|K2|Kilimanjaro|Mont Blanc
Which desert covers much of North Africa?|Sahara|Gobi|Kalahari|Atacama
What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
Which country is shaped like a boot?|Italy|Greece|Spain|Norway
How many continents are there in the seven-continent model?|7|5|6|8`],
  ['Time Traveller', 'From pyramids to the Moon landing.', 'History', 'medium', `
In which year did humans first land on the Moon?|1969|1959|1972|1981
Which ancient people built the pyramids at Giza?|Egyptians|Romans|Greeks|Vikings
In which year did World War II end?|1945|1939|1918|1950
Who was the first President of the United States?|George Washington|Abraham Lincoln|Thomas Jefferson|John Adams
Which empire did Julius Caesar help shape?|Roman|Ottoman|Mongol|Persian
Which wall fell in 1989?|The Berlin Wall|Hadrian's Wall|The Great Wall of China|The Wailing Wall
Who was the first person to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|John Glenn
Which ship sank on its first voyage in 1912?|Titanic|Lusitania|Mayflower|Victory
The Renaissance began in which country?|Italy|France|England|Germany
Which material was widely used for writing in ancient Egypt?|Papyrus|Plastic|Silk|Cardboard`],
  ['Know It All', 'A little bit of everything.', 'General knowledge', 'easy', `
How many days are in a leap year?|366|365|364|367
Which colour do you get by mixing blue and yellow paint?|Green|Purple|Orange|Brown
How many strings does a standard guitar have?|6|4|5|8
Which animal is the tallest in the world?|Giraffe|Elephant|Camel|Horse
What do bees make?|Honey|Milk|Silk|Wax paper
How many minutes are in two hours?|120|100|90|160
Which is the largest mammal?|Blue whale|Elephant|Hippo|Giraffe
Which fruit is dried to make raisins?|Grapes|Plums|Cherries|Figs
How many letters are in the English alphabet?|26|24|25|28
Which instrument has black and white keys?|Piano|Violin|Trumpet|Drum`],
  ['Game On', 'How well do you know video games?', 'Gaming', 'easy', `
Which game is famous for building with square blocks?|Minecraft|Tetris|Pong|FIFA
What colour is Pac-Man?|Yellow|Red|Blue|Green
Which company makes the Switch console?|Nintendo|Sony|Microsoft|Sega
In Tetris, what happens when you fill a row?|It clears|It explodes|It changes colour|Nothing
What kind of animal is Sonic?|Hedgehog|Fox|Rabbit|Cat
Which company makes the PlayStation?|Sony|Nintendo|Valve|Atari
What does "NPC" stand for?|Non-player character|New player code|Next play card|No pause control
Which plumber wears a red cap?|Mario|Luigi|Link|Kirby
What does "XP" usually stand for in games?|Experience points|Extra players|Exit point|Expert play
How many shapes of tetromino are in standard Tetris?|7|4|5|10`],
  ['Sports Arena', 'Rules, records and famous games.', 'Sports', 'easy', `
How many players from one football (soccer) team are on the pitch at the start?|11|9|10|12
In which sport do you score a slam dunk?|Basketball|Tennis|Golf|Cricket
How many rings are on the Olympic flag?|5|4|6|7
Which sport is played at Wimbledon?|Tennis|Badminton|Rugby|Polo
How often are the Summer Olympics normally held?|Every 4 years|Every 2 years|Every year|Every 5 years
In golf, what is one stroke under par called?|Birdie|Eagle|Bogey|Ace
How long is a marathon, to the nearest kilometre?|42 km|26 km|50 km|38 km
How many balls are in a standard cricket over?|6|5|8|10
What colour card sends a football player off?|Red|Yellow|Blue|Black
Which sport uses a puck?|Ice hockey|Lacrosse|Squash|Baseball`],
  ['Totally Random', 'Silly facts that are actually true.', 'Random fun', 'medium', `
How many hearts does an octopus have?|3|1|2|8
What is a group of flamingos called?|A flamboyance|A parade|A pinkness|A puddle
Which food can stay good for a very long time if sealed?|Honey|Bread|Yoghurt|Lettuce
What shape is wombat poo?|Cube|Ball|Star|Spiral
Which fruit floats because it is about a quarter air?|Apple|Grape|Mango|Cherry
Which animal sleeps standing up and can also lie down?|Horse|Snake|Koala|Bat
In which sea animal do the males carry the babies?|Seahorse|Dolphin|Octopus|Shark
What colour is a polar bear's skin?|Black|White|Pink|Blue
Botanically, a banana is a type of...|Berry|Nut|Vegetable|Seed
Which planet spins on its side?|Uranus|Mars|Venus|Saturn`],
];

export function seed() {
  if (get('SELECT 1 FROM users WHERE system = 1')) return;
  const owner = createUser('QuizVerse', null, { system: true });
  QUIZZES.forEach(([title, desc, cat, diff, body], n) => {
    const questions: Question[] = body.trim().split('\n').map((l, i) => {
      const [text, right, ...wrong] = l.split('|'), at = (i * 7 + n) % 4, options = [...wrong]; options.splice(at, 0, right);
      return { id: randomUUID(), type: 'choice', text, options, correct: at, time: 20 };
    });
    run('INSERT INTO quizzes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', randomUUID(), owner, title, desc, cat, diff, 'public', 'published', JSON.stringify(questions), questions.length, 0, Date.now() - n * 1000, Date.now() - n * 1000);
  });
}
