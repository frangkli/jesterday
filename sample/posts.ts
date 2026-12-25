import type { ClipName, PhotoName } from "./photos.ts";

/** A number and `m`, `h` or `d`: minutes, hours or days. */
export type Span = `${number}${"m" | "h" | "d"}`;

export interface SamplePost {
  /** Several texts make a thread. */
  text: string | string[];
  /** So another post can quote or repeat it. */
  id?: string;
  /** How long ago it went out. */
  ago?: Span;
  /** Still waiting, and goes out this long from now. */
  in?: Span;
  /** How long it waited between writing and going out. Usually about a month. */
  waited?: Span;
  photos?: PhotoName[];
  /** A video or a GIF, which goes alone. */
  clip?: ClipName;
  poll?: { options: string[]; votes: number[]; open: Span; mine?: number };
  quote?: string;
  /**
   * Who answered, one per line, perhaps with how long ago. An indented line answers the one above it,
   * and `(deleted)` was taken back after others had answered it.
   */
  replies?: string;
  likes?: number;
  tagged?: string[];
  replyPolicy?: "following" | "mentioned";
  sensitive?: true;
  pinned?: true;
  /** What the first person did with it. */
  mine?: "liked" | "saved";
}

/** Leaves only a note in the feed. `waiting` was taken back in time, `live` had been seen. */
export interface SampleDeletion {
  deleted: "waiting" | "live";
  ago: Span;
}

/**
 * What each person wrote, oldest first. A plain text is a post without anything special. Posts
 * without a time are spread over the past two months in this order, and the last of them is still
 * waiting to go out.
 */
export const POSTS: Record<string, (string | SamplePost | SampleDeletion)[]> = {
  frangkli: [
    "the plant on the landing isn’t mine but i’ve watered it for two years, so it’s mine",
    {
      text: "learnt today that the light switch in the hall does do something. it’s the neighbour’s porch",
      replies: `
        danoye: how did you find out
          frangkli: she waved
        lenapark: nine years here and i have two of those. never found either`,
    },
    "called my dad to ask one question about the car. we’re on the second hour",
    {
      text: [
        "moved the sofa to the other wall. a short report",
        "it doesn’t fit on the other wall",
        "it also no longer fits on the first wall",
      ],
      replies: `
        joelpratt: it’s the skirting board. it’s always the skirting board
        inesfalk: where are you sitting now
          frangkli: the floor. it’s better, honestly
        kofimensah: I’ve seen people give up on a flat over less.`,
    },
    "i have a jar of screws that came from something",
    { text: "they never took these down. good", photos: ["stringLights"] },
    {
      text: "made the recipe without the one thing i didn’t have. it turns out that was the recipe",
      replies: `
        bealind: what was it
          frangkli: the beans
        bealind: of the bean soup`,
    },
    {
      id: "mine-shelf",
      text: "the shelf is up. it took the whole of saturday and it is not level",
      ago: "15d",
      likes: 76,
      replies: `
        priyavenn: a whole saturday sounds about right
        martaruiz: does it hold books though
          frangkli: the ones on the left
        joelpratt: put a book under the left side`,
    },
    "nobody warns you that a quiet fridge is a broken fridge",
    {
      id: "mine-canal",
      text: "walked the long way back",
      ago: "6d",
      waited: "100d",
      photos: ["canal"],
      likes: 48,
      replies: `
        tomhale: good light
        yukitan: i walk past that boat every day`,
    },
    { deleted: "waiting", ago: "4d" },
    {
      text: "he’s right, and we have three of these",
      quote: "door-book",
      ago: "3d",
      waited: "12d",
      likes: 22,
      replies: `
        kofimensah: Bring them back when the door is done.`,
    },
    {
      id: "mine-rush",
      text: "started writing ‘no rush’ in emails. nobody is rushing",
      ago: "2d",
      likes: 29,
      replies: `
        kofimensah: I put ‘end of week’ and nobody asks which week.
        danoye: still waiting for yours
        inesfalk 52m: i wrote ‘whenever’ in october and got an answer today`,
    },
    {
      text: "if this goes out while i’m in the queue at the bank i’m going to be very pleased with myself",
      in: "3m",
      waited: "31d",
    },
    { text: "new year, same phone with the cracked screen", in: "7d", waited: "19d" },
    { text: "dentist was today. ask me how it went", in: "22d" },
    {
      text: "went to a castle on a tuesday. nobody there",
      photos: ["castle"],
      in: "45d",
      waited: "91d",
    },
    {
      text: "the lease is up this month. if i renewed it again, someone say something",
      in: "181d",
      waited: "211d",
    },
  ],

  martaruiz: [
    "nobody has ever done their exercises. i can tell from the doorway",
    "patient asked if gardening counts. gardening counts",
    "i have a skeleton at work and people say good morning to it before they say it to me",
    {
      text: "told a man to rest his knee for two weeks. he came in today straight from a ski trip",
      replies: `
        danoye: how was the snow
          martaruiz: that’s what i asked. excellent, apparently
        ginnymarsh: at least mine wear a cone`,
    },
    {
      text: [
        "how to sit at a desk, from someone who is paid to say it",
        "feet on the floor",
        "screen at eye height",
        "get up. that’s the whole job, i’ve given it away for free",
      ],
      likes: 188,
      replies: `
        hughpem: I taught standing up for thirty-eight years and my knees would like a word.
          martaruiz: book them in
        frangkli: reading this lying down
        chiamakaobi: tailors sit like prawns. it’s tradition`,
    },
    "bought a lamp. drove it home with the seatbelt on",
    "carrying one heavy bag is worse than carrying two. nobody believes me about this either",
    "the lift at work has a new voice and she sounds disappointed",
    {
      text: "first batch came out fine. the second batch is in the bin",
      ago: "25h",
      waited: "26d",
      photos: ["cookies"],
      likes: 57,
      replies: `
        danoye: what happened to the second batch
          martaruiz: phone call
        bealind: send me the recipe for the first one`,
    },
    {
      text: "just found out thanksgiving is at my place this year. i own four forks",
      ago: "4m",
      likes: 88,
      replies: `
        benacht: what did you do in the end
        kofimensah: How many people came?
          martaruiz: eleven people. we ate in two rounds
        danoye: it was fine. two people ate with spoons
        yukitan: i have nine. i can bring them on the bus
        priyavenn: count the chairs too
        lenapark: the charity shop on the corner sells cutlery by weight
        joelpratt: did you fix the table leg first
        inesfalk: you still have my big pan by the way
        bealind: i would have brought soup
        samwhitlock: i saw the photos, it looked nice
        noorhaddad: next year is at mine then`,
    },
    "half of my job is asking which foot",
  ],

  danoye: [
    {
      text: "a man got on today and thanked me before sitting down, then again when he got off, then waved from the pavement. whatever he’s having, i want one",
      likes: 143,
    },
    "route 9 has a hole in the road that i now consider a colleague",
    {
      text: "somebody left a birthday cake on the back seat. nobody rang. we waited until four",
      likes: 231,
      replies: `
        martaruiz: what kind
          danoye: carrot. very good
        priyavenn: what did it say on it
          danoye: ‘well done susan’
        ruthabara: poor susan
        kofimensah: Well done, Susan.`,
    },
    {
      text: "lost property this month: eleven umbrellas, one crutch, a trumpet",
      replies: `
        aoifeb: how do you leave without the crutch
          danoye: better, i suppose
        kensato: 傘は世界共通ですね。`,
    },
    "you can run for the bus. i can see you running. i’m a person",
    {
      text: "the 6:10 is the quiet one. same nine people every day. nobody has ever said a word, and if one of them is missing we all look up",
      likes: 262,
      replies: `
        callumreid: i’m on that one. grey hat
          danoye: morning callum
        noorhaddad: this is my swimming pool exactly
        thutrang: tomorrow i will wave`,
    },
    "kid asked if i live on the bus. i said during the week",
    "diversion for three weeks because of the gas works. i’ve seen parts of this town i didn’t know we had",
    "my knees know when it’s going to rain and they’re right more often than the app",
    {
      text: "there’s a lady who gives me a boiled sweet every time she gets off. i have a jar now",
      likes: 176,
    },
    "if you ring the bell twice it does not stop twice",
    "new uniform. i look like i’m about to tell you the pool is closed",
    {
      text: "#lostglove black leather, left hand, route 9, upper deck. smells expensive",
      ago: "2d",
      waited: "30d",
      likes: 39,
      replies: `
        rosadelgado: Mine was brown. Good luck to it.
        devchatterjee: mine. genuinely mine. which depot
          danoye: ask for me`,
    },
    {
      id: "long-weekend",
      text: "long weekend. sore legs",
      ago: "14h",
      waited: "86d",
      photos: ["cow", "fjord", "tents"],
      tagged: ["frangkli", "elkevdb"],
      mine: "liked",
      likes: 301,
      replies: `
        samwhitlock: where is the cow
          danoye: on a beach. it was not my idea either
        tomhale: you got good weather
        priyavenn: did you carry the tent the whole way`,
    },
    {
      text: "there’s a word for the paths people make across the grass https://en.wikipedia.org/wiki/Desire_path",
      ago: "36h",
      waited: "33d",
      likes: 126,
      replies: `
        elkevdb: There’s one to my lock. I’ve started mowing it.`,
    },
    "learner driver in front of me for forty minutes today. we’re all somebody’s bus",
  ],

  tomhale: [
    {
      text: "it has rained for 41 days. on the 42nd it was sunny and people stood in the street not knowing what to do",
      likes: 121,
    },
    "neighbour has started saying ‘fresh’ instead of ‘cold’. we’re in for it",
    { text: "tuesday", photos: ["rain"], likes: 64 },
    "i own three jackets and they are all the wrong one",
    "saw a man take his umbrella out, look at the sky, and put it back. he knew",
    { deleted: "live", ago: "19d" },
    "the fish market was closed so i bought fish at the place next to the fish market",
    "moved here for one year in 2014",
    {
      text: "someone at work has brought in a thermometer so we can argue about it properly",
      replies: `
        hughpem: One is never enough. You want three, and then the argument is about the average.`,
    },
    {
      text: "#lostglove one red mitten, child size, on the post outside the ferry office. it’s been waving at me all week",
      ago: "3d",
      waited: "33d",
      likes: 71,
    },
    { text: "#birdcount one wet crow", ago: "20h", waited: "9d" },
    { deleted: "waiting", ago: "40m" },
    {
      text: "wednesday",
      ago: "17h",
      waited: "30d",
      clip: "rain",
      likes: 83,
      replies: `
        inesfalk: any change
          tomhale: it moves now`,
    },
    {
      text: "last train home had eleven people on it and one of them was singing",
      in: "1m",
      waited: "31d",
    },
    "nobody here says it’s raining. they say ‘well’ and look out",
  ],

  inesfalk: [
    "the cat has learnt the sound of the good tin. i now open it in the hall with the door shut",
    "bought a plant that needs ‘bright shade’. so does everyone",
    {
      text: "someone in the building is learning the recorder. we have held a meeting",
      likes: 97,
      replies: `
        ravisubra: What key?
          inesfalk: several
        lenapark: ours was drums. it does end`,
    },
    "landlord came to look at the dryer. he looked at it",
    "the cat sat on the letter from the bank so i’ll read it tomorrow",
    {
      text: "update on the recorder: she has got to the second page",
      likes: 84,
    },
    "the man downstairs whistles on the stairs and stops when he sees me. i’d like him to keep going but there’s no way to say so",
    {
      text: "cat has been to the vet. he is fine. i have a bite and a bill. thank you @ginnymarsh",
      replies: `
        ginnymarsh: he was a gentleman until the thermometer`,
    },
    "the dryer man came. he also looked at it",
    {
      text: "leaving the radio on for the cat when i go out",
      ago: "20h",
      waited: "12d",
      poll: { options: ["Normal", "Not normal"], votes: [246, 42], open: "18h", mine: 0 },
      likes: 119,
      replies: `
        kofimensah: Which station?
          inesfalk: the talking one
        yukitan: ours gets the tv`,
    },
    {
      text: "our street this week. landlord says the dryer gets fixed before christmas",
      ago: "1h",
      waited: "14d",
      photos: ["street"],
      likes: 41,
      replies: `
        tomhale: best street in the city though
        kofimensah: Is that the one behind the station?
          inesfalk: two over from that
        bealind: (deleted)
          tomhale: she’s right though
          inesfalk: i showed him this. he looked at it
        lenapark: ours has been broken since august. different landlord`,
    },
    "dryer works. don’t tell anyone, i don’t want to frighten it",
  ],

  kofimensah: [
    {
      id: "returned-1998",
      ago: "55d",
      pinned: true,
      text: "Someone returned a book today that was due in 1998. She had tears in her eyes. We don’t even do fines any more.",
      likes: 288,
      replies: `
        rosadelgado: What was the book?
          kofimensah: ‘How to Be More Organised’.
        frangkli: i have one from 2011. how sorry do i need to be
          kofimensah: Bring biscuits.`,
    },
    {
      id: "door-book",
      ago: "47d",
      text: "A boy asked me for the longest book we have. I asked what it was for. ‘A door,’ he said.",
      likes: 272,
      replies: `
        joelpratt: tell him 4 centimetres is plenty
        hughpem: A practical man. He’ll go far, or at least through.`,
    },
    "People whisper to me in the supermarket.",
    "Found in returned books this month: a train ticket to Kumasi, a pressed leaf, a shopping list that only says ‘lamp’.",
    "The heating in the reading room is broken. Attendance has not changed. These are serious people.",
    {
      text: [
        "Bookmarks I have found since January, in order of how much they worried me.",
        "A receipt. A bus ticket. Another, smaller book.",
        "A slice of cheese. Wrapped, to be fair to him.",
        "A letter that began ‘By the time you find this’. It was about where the spare key is.",
      ],
      likes: 254,
      replies: `
        devchatterjee: under the pot
          kofimensah: Under the pot.
        alexkw: we had a kipper in 1987. it’s in the catalogue`,
    },
    {
      text: "A woman asked for ‘the blue one’. I knew exactly which one she meant, and I have never been prouder.",
      likes: 198,
    },
    {
      text: "Page 340 has a coffee stain in the shape of Portugal. I’ve decided to leave it in.",
      photos: ["book"],
      replies: `
        mateusrocha: which way up is it
        nikosp: Ours had an island. Someone returned it with a second island.`,
    },
    "The quiet study room is fully booked by people who want to talk to each other quietly.",
    {
      text: "What should a library smell of?",
      ago: "9d",
      waited: "35d",
      poll: {
        options: ["Paper", "Floor polish", "Rain on coats", "Somebody’s soup"],
        votes: [118, 22, 71, 39],
        open: "3d",
        mine: 2,
      },
      likes: 92,
      replies: `
        bealind: i didn’t know this was an option
        lenapark: not somebody’s soup. i was there`,
    },
    "My reading group has fourteen members and, this month, two readers.",
    {
      text: "The longest word I shelved this week: Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz. It is about beef.",
      ago: "5d",
      waited: "28d",
      likes: 103,
    },
    {
      id: "middlemarch",
      text: "Starting Middlemarch today. If I haven’t finished it by the time this goes up, somebody take it off me.",
      ago: "3h",
      waited: "185d",
      likes: 130,
      replies: `
        martaruiz: i have it on the shelf. never opened
        priyavenn: is it sad
          kofimensah: Not yet.
        samwhitlock: started it in september and left it in a hotel
        joelpratt: is that the one with the doctor
          kofimensah: Yes. He is having a difficult time.
        lenapark: the audiobook is 35 hours, i checked
        danoye: i read it on the bus. took a year
        noorhaddad: we did it at school and i remember nothing
        yukitan: i can take it off you if you like
          kofimensah: There’s a list already.
        benacht: which edition, mine has tiny print
        tomhale: i have read the first chapter three times
        noorhaddad: how is it going
          kofimensah: Page 212. Nobody is taking it off me.
        bealind: my sister has read it twice
        danoye: it gets quicker after the wedding
          inesfalk: whose wedding
            danoye: can’t say
        joelpratt: six months is fair for a book that size
        yukitan: good luck with the middle
        martaruiz: you’ve convinced me, i’m starting it
          priyavenn: she has been convinced before`,
    },
    {
      text: "It is free, all of it, so there go our excuses. https://www.gutenberg.org/ebooks/145",
      ago: "15h",
      waited: "31d",
      likes: 58,
    },
    "If you’ve lost a grey scarf, it’s on the second radiator from the left, and it looks happier there.",
  ],

  priyavenn: [
    "slept in a car park next to a lake. the lake was the good part",
    "one dachshund is afraid of the other dachshund’s coat",
    {
      text: "van passed its inspection. the man said ‘just about’ and wrote it down",
      photos: ["van"],
      likes: 132,
      replies: `
        danoye: ‘just about’ is a pass. i’ve driven worse
        joelpratt: is that rust or shadow
          priyavenn: we don’t ask`,
    },
    {
      text: "drove four hours to see a waterfall. it was off",
      likes: 219,
      replies: `
        benacht: off?
          priyavenn: there’s a dam. there are hours
        elkevdb: Everything with water in it has hours.`,
    },
    "the dogs have a side of the bed each. i have the middle, in theory",
    { deleted: "waiting", ago: "26d" },
    { deleted: "waiting", ago: "26d" },
    "today’s campsite has a rule about singing. i didn’t ask",
    "the small one barked at a statue for ten minutes and the statue won",
    {
      text: "phone gave up so we’re doing it like this",
      photos: ["map"],
      replies: `
        danoye: left at the big tree
        hughpem: You’re holding the coast upside down.`,
    },
    "nine days without a mirror. i’ve become very reasonable",
    {
      text: "met another van with two dachshunds in it. we nodded",
      ago: "8d",
      likes: 167,
    },
    {
      text: "the whole trip, one photo a stop. eight stops. nobody asked",
      ago: "10h",
      waited: "46d",
      photos: [
        "castle",
        "fog",
        "horses",
        "lighthouse",
        "trams",
        "snowyTrees",
        "fireworks",
        "stars",
      ],
      likes: 174,
      replies: `
        danoye: which one is the car park
          priyavenn: all of them, if you turn round`,
    },
    { text: "the van has a teapot now", photos: ["tea"], in: "2m", waited: "14d" },
    {
      text: "#lostglove it was the small one. it lives under the van now and we don’t discuss it",
      ago: "31h",
      waited: "18d",
      likes: 119,
    },
    "#sundaysoup in a van is mostly holding the pan",
  ],

  lenapark: [
    {
      id: "neighbours",
      text: "the new neighbours came round with a cake to introduce themselves. i have lived here nine years and never once done that",
      ago: "44d",
      waited: "55d",
      likes: 164,
      replies: `
        priyavenn: what kind of cake
          lenapark: lemon
        joelpratt: you could still do it`,
    },
    {
      id: "refund",
      text: "anyone else still waiting on the refund from the october trains",
      ago: "31d",
      waited: "9d",
      likes: 47,
      replies: `
        tomhale: you have to ring them. the form does nothing
        bealind: got mine on tuesday after two emails
          lenapark: ringing now
        danoye: still waiting on august
        martaruiz: mine came as a voucher
          lenapark: how long is the voucher good for
            martaruiz: six months
        kofimensah: Still nothing here.
        samwhitlock: same, and they closed the case`,
    },
    "took back the cake tin. stayed two hours. there was more cake",
    "got a parcel for the neighbours again. i know more about them from their parcels than from them",
    "i’ve been using the wrong bin for nine years and nobody in this building said a word",
    "dentist asked if i floss and i looked at the ceiling, which has a poster of a dolphin",
    "there’s a new café where the old café was. same man, different hat",
    {
      text: "the refund came. it’s less than the phone call cost",
      ago: "7d",
      waited: "9d",
      likes: 88,
    },
    "my umbrella broke in front of a shop that sells umbrellas. that’s all it takes",
    "the upstairs kid has given up the drums. i hope it wasn’t something i said, loudly, through the ceiling",
  ],

  samwhitlock: [
    {
      text: "waited forty minutes for this. then the train came and i wasn’t on it",
      photos: ["platform"],
      likes: 156,
    },
    "a groom asked if i could take the rain out. i said i’d ask",
    {
      text: "asked if they wanted a copy. he said she’d only cry",
      photos: ["bench"],
      likes: 214,
      replies: `
        aoifeb: well now i am
        rosadelgado: Send it to them. People keep those.
          samwhitlock: sent`,
    },
    {
      text: "weddings this year: 14. speeches that mentioned golf: 9",
      replies: `
        chiamakaobi: suits i’ve let out before a speech: also 9`,
    },
    "people say ‘just be natural’ to each other, through their teeth, while i’m standing there",
    {
      text: "the whole roll, minus the ones of my bag",
      photos: ["pier", "jetty", "footprints", "lighthouse", "bikes", "riverNight"],
      likes: 187,
      replies: `
        nikosp: I know that lighthouse. He is well.
        yukitan: the footprints. where were they going
          samwhitlock: very much somewhere`,
    },
    "the best light today was on a bin",
    { text: "went for the swimmers. there were no swimmers", photos: ["seaPool"], likes: 109 },
    {
      text: "#birdcount ten, if you count the one who left",
      photos: ["birds"],
      ago: "28h",
      waited: "8d",
      likes: 96,
    },
    {
      text: "two cities in three days, i do not recommend it",
      ago: "6h",
      photos: ["city", "riverNight"],
      likes: 52,
      replies: `
        inesfalk: which two
          samwhitlock: chicago, then london
        danoye: that first photo though
        bealind: how was the flight
          samwhitlock: long
        priyavenn: you were away last month too
        noorhaddad: go to sleep`,
    },
    "somebody’s uncle has the same camera as me and would like to talk about it",
  ],

  noorhaddad: [
    "year 4 asked how old i am, guessed 100, and then said it kindly",
    { text: "confiscated a potato today. it had a name", likes: 243 },
    "a child told me i look like someone who has a nice bath at home. i do",
    {
      text: "parents’ evening. i’ve said ‘a pleasure to teach’ nineteen times and meant it eleven",
      likes: 175,
      replies: `
        hughpem: Eleven is a very good year.
        ruthabara: i know exactly which eleven`,
    },
    "they’ve learnt about volcanoes. now everything is a volcano, including lunch",
    "one of them asked what i do when they go home. i said i wait",
    "the class fish has outlived two headteachers",
    {
      text: "we wrote letters to ourselves to open in the summer. one just says ‘well??’",
      likes: 206,
      replies: `
        alexkw: please keep that one. i mean it. i’ll send you a box`,
    },
    {
      text: "school play cast list is up. we have four narrators, nine trees and a very upset wolf",
      ago: "6d",
      waited: "24d",
      likes: 138,
    },
    {
      text: "#lostglove sixteen of them in the cloakroom, no two related",
      ago: "26h",
      waited: "13d",
      likes: 82,
    },
    {
      text: [
        "one month of swimming before work. things i know now",
        "nobody talks in the changing room and it is the best part of my day",
        "bring two towels",
      ],
      ago: "11h",
      waited: "33d",
      likes: 212,
      replies: `
        danoye: which pool
          noorhaddad: mill road. it opens at six
        yukitan: is it cold
          noorhaddad: for about a minute
        joelpratt: three towels in january`,
    },
    {
      text: "if i have finished marking by the time you read this, i am asleep",
      in: "5m",
      waited: "31d",
    },
    "swimming update: somebody said good morning in the changing room. i’ve changed my hours",
  ],

  joelpratt: [
    "measured twice. still wrong. the wall is wrong",
    "there’s a pencil behind my ear, another in my hair and none in the van",
    {
      text: "my grandfather’s, minus the one my cousin borrowed in 1996",
      photos: ["tools"],
      likes: 148,
      replies: `
        mehmetyildirim: I see a good hammer.
          joelpratt: it’s had three handles
        benacht: what did he borrow
          joelpratt: we don’t say its name`,
    },
    "customer wants the old table to look new and the new chairs to look old. they’re meeting in the middle at about 1974",
    {
      text: "hung a door today that closes with one finger. nobody was home so i did it eleven times",
      likes: 193,
    },
    "every house has a drawer that doesn’t open. people show it to me like a relative who’s ill",
    { text: "not mine. i just stood there for a bit", photos: ["door"], likes: 77 },
    "a man asked how long oak lasts. i said longer than the kitchen you’re putting it in",
    {
      text: "settle this for us. when does the tree come down",
      ago: "7h",
      waited: "21d",
      poll: {
        options: ["The day after", "New Year’s Day", "January 6", "When someone else does it"],
        votes: [22, 71, 118, 49],
        open: "3d",
      },
      likes: 64,
      replies: `
        danoye: january 6, always
          benacht: who says
            danoye: my mother
              benacht: and who told her
                danoye: the tree
                  joelpratt: the tree has had enough of all of you
                    danoye: see
        bealind: new year’s day here
        yukitan: they collect them on the 8th so that decides it for us
        martaruiz: ours is plastic so in theory never`,
    },
    "sanding. if you need me i’m the beige one",
  ],

  bealind: [
    "#sundaysoup leek and potato. it’s not much to look at and neither is sunday",
    "borrowed a bigger pan. now i need a bigger spoon, and this is how it starts",
    { text: "podding for an hour and a half. this is forty minutes’ worth", photos: ["beans"] },
    {
      text: "my freezer is labelled like an archive. ‘soup?’ ‘soup 2’ ‘not soup’",
      likes: 134,
      replies: `
        alexkw: ours is worse. ‘misc’ goes back to 1920
        benacht: what’s in ‘not soup’
          bealind: it was soup`,
    },
    {
      text: "Bread:",
      poll: { options: ["In the soup", "Next to the soup"], votes: [133, 97], open: "2d" },
      ago: "24d",
      replies: `
        mateusrocha: under the soup
        hughpem: There ought to be a limit on how often one can vote. I’ve found one.`,
    },
    "#sundaysoup yellow pea. mustard at the end, not before. i’ve lost friends over this",
    {
      text: "the last ones. i ate them standing up so they wouldn’t count",
      photos: ["raspberries"],
      likes: 92,
    },
    "stock on all day. the windows have gone. i live in a cloud that smells of carrots",
    {
      text: "#sundaysoup whatever was in the bottom drawer. it was good. it can never be made again",
      ago: "4d",
      waited: "29d",
      likes: 74,
    },
    {
      text: "this is the soup i keep telling people about https://en.wikipedia.org/wiki/Ribollita",
      ago: "9h",
      mine: "saved",
      waited: "35d",
      likes: 73,
      replies: `
        kofimensah: Do you freeze it?
          bealind: yes, but without the bread
        noorhaddad: made this on sunday, very good
        lenapark: what beans do you use`,
    },
    "my sister says soup isn’t dinner. my sister has been uninvited from soup",
  ],

  yukitan: [
    {
      text: "#allotment 31 marrows. i don’t know 31 people",
      likes: 112,
      replies: `
        priyavenn: we can take four. we sleep next to them, it’s fine
        bealind: 27. bring them to mine`,
    },
    "the shed has a chair, a kettle and no signal. i’ve told my family it’s ‘mostly digging’",
    "dug up a spoon today. it’s a nicer spoon than any of mine",
    {
      text: "found these on the far fence. nobody planted them, everybody’s eating them",
      photos: ["grapes"],
      likes: 104,
    },
    "#allotment plot 15 has put up a scarecrow in my old coat. @winstonclarke we need to talk",
    "a robin follows me down the rows like i’m staff",
    {
      text: "the committee met about the hosepipe. four of us, two hours, one hosepipe",
      replies: `
        winstonclarke: I abstained
          yukitan: you were asleep`,
    },
    { text: "the path this morning. nobody had been through yet", photos: ["autumn"], likes: 98 },
    "#allotment frost got the last of the beans. i’d like to say i was gracious",
    "someone left a bag of onions on my gate with no note. i’ve suspected everyone for a week",
    {
      text: "went anyway. it’s closed",
      quote: "bakery",
      ago: "12h",
      waited: "8d",
      likes: 38,
      replies: `
        benacht: i did say
        bealind: the one by the bridge is open on thursdays`,
    },
    "#allotment garlic in. see you in july",
  ],

  benacht: [
    "the gym has put the heating on, so now it’s just a warm room i don’t go to",
    { text: "five a side tonight. we are six", replyPolicy: "following" },
    "found a tenner in my winter coat. thank you, me",
    {
      text: "mum’s learnt to send voice notes. they’re eleven minutes and there’s a kettle in all of them",
      likes: 201,
      replies: `
        oksanah: keep every one of them
        aoifeb: my mother holds the phone like a slice of toast`,
    },
    "man in front of me in the queue paid entirely in coins and was enjoying it",
    { deleted: "waiting", ago: "17d" },
    {
      id: "bakery",
      text: "the good bakery is closed until february, so plan around that",
      ago: "13d",
      waited: "12d",
      likes: 95,
      replies: `
        martaruiz: how did i not know this
        yukitan: until february or including february
          benacht: including`,
    },
    "i’ve been saying ‘not too bad’ since 2009 and it’s spread to my whole family",
    "you know it’s cold when the town hall pigeons look at you like you’ve got keys",
    "the good bakery has put a sign up saying ‘soon’. soon isn’t a date",
  ],

  aoifeb: [
    "#nightshift four in the morning is the only time the vending machine gives change",
    {
      text: "#nightshift a man asked if it was still tuesday. i said it’s always a little bit tuesday in here",
      likes: 227,
    },
    "slept until three in the afternoon. woke up to a text saying ‘morning’. i’ll take it",
    { text: "breakfast. dinner. i don’t know, it’s hot", photos: ["coffee"], likes: 91 },
    "my curtains cost more than my car and i’d do it again",
    {
      text: "mrs k in bed six has taught me a card game and i now owe her forty euro in biscuits",
      likes: 266,
      replies: `
        hughpem: What’s the game? I may know a way out.
          aoifeb: she says not to tell you
        danoye: never play cards with someone who has all day`,
    },
    "the birds start at 4:50 and they’re not even sorry",
    "walked home against everybody. they had coffees and wet hair. i had one lace undone and no interest in it",
    {
      text: "#nightshift someone brought in scones. i’d like it on record that this is why i stay",
      ago: "3d",
      likes: 118,
    },
    {
      text: "mrs k went home today. she’s left me the cards. there are only 51",
      ago: "18h",
      waited: "11d",
      likes: 279,
      replies: `
        ruthabara: i’m not crying, i’m on duty
        kofimensah: That explains the biscuits.
        frangkli: 51, unbelievable`,
    },
    "first night off in nine. i’m lying here wide awake like an owl with a mortgage",
  ],

  mehmetyildirim: [
    {
      text: "People bring me one shoe and ask how much. I say: and the other one? They say it’s fine. It is not fine.",
      likes: 184,
    },
    "You can tell which way a person leans in life.",
    "Bugün dükkân sakin. İki çay, bir radyo.",
    {
      text: "A wedding tomorrow and the heel came off tonight. We stayed open. She brought me cake on Monday, still in the shoes.",
      likes: 251,
      replies: `
        chiamakaobi: this is the job
        samwhitlock: i have the photo of that heel. it held`,
    },
    "Resoled the same boots for the fourth time. At this point the man is renting them from me.",
    "Don’t throw away the laces. Never the laces.",
    {
      text: "Shoes nobody has collected since 2019: forty-one pairs. I polish them on Fridays in case.",
      likes: 223,
      replies: `
        rosadelgado: They will come.
        callumreid: size 9 brogues? asking for my grandad
          mehmetyildirim: Two pairs. Tell him to hurry`,
    },
    "A boy wanted his football boots stretched ‘by Saturday, for speed’.",
    "My father’s hammer, my father’s bench, my own bad jokes.",
  ],

  laylamansour: [
    "three in the morning, four hundred flatbreads, one radio station that only plays 1974",
    "صباح الخير لكل من استيقظ قبل الشمس",
    "my oven has moods. today it was like an aunt",
    {
      text: "a customer asks every day if the bread is fresh. it’s in his hand. it’s burning him",
      likes: 208,
      replies: `
        mateusrocha: mine asks if the fish is from the sea
        callumreid: ours asks if we’re open. from inside`,
    },
    "الخبز اليوم أحسن من أمس. هكذا نعيش.",
    "my daughter drew our shop. in the drawing i’m taller than the door",
    "new flour. same supplier, new flour. i’m not ready to talk about it",
    "sesame is in everything i own, including the car and the parcel i sent @mehmetyildirim, sorry",
    { text: "في الشتاء الكل يحب الفرّان 🔥", ago: "2d", waited: "40d", likes: 87 },
    "a boy paid for his bread with a drawing of bread. fair",
  ],

  kensato: [
    {
      text: "最終電車、三人と犬一匹。犬がいちばん静かだった。",
      likes: 126,
    },
    "my daughter asked what i did today. i opened doors four thousand times. she said ‘nice’",
    "電車は遅れていません。あなたが早いだけです。",
    {
      text: "at work i point at every signal before we leave. i do it at home now. i point at the rice cooker, then i press it",
      likes: 195,
      replies: `
        elkevdb: I do this with the kettle and I have no excuse.
        thutrang: my instructor would like you`,
    },
    "傘の忘れ物、今日は二十八本。",
    { text: "on holiday. looked at other people’s trams", photos: ["trams"], likes: 113 },
    "ramen at the counter, nobody spoke, perfect evening",
    "someone bowed to the train today and the train was on time, so who knows",
    "帰り道の猫が、今日は挨拶してくれた。",
  ],

  oksanah: [
    "Сьогодні на репетицію прийшли всі. Навіть тенори.",
    {
      text: "the power went out in the middle of the second verse. nobody stopped",
      likes: 281,
      replies: `
        ravisubra: This is what it’s for.
        frangkli: read this one twice`,
    },
    "we have one microphone and nine opinions about where it goes",
    "сусідка знову принесла вареники. кажу «не треба», тримаю двері відчиненими",
    {
      text: "learning a song in welsh for the spring. @gwenllian please don’t listen until may",
      replies: `
        gwenllian: i’ll be at the back with the sheep`,
    },
    "the altos were right. write that down somewhere",
    "the conductor said ‘again, but as if you mean it’ and looked at the basses",
    "зима. чай. шкарпетки на шкарпетки.",
  ],

  nikosp: [
    {
      text: "People ask me what time is the seven o’clock ferry. I tell them. They thank me.",
      likes: 236,
    },
    "Βγήκε ήλιος και κανείς δεν δουλεύει.",
    {
      id: "goat",
      ago: "36d",
      text: "a goat got on the 14:30. it had no ticket but it did have a seat",
      likes: 190,
      replies: `
        gwenllian: whose
          nikosp: Nobody has asked.
        danoye: on route 9 she’d go free`,
    },
    { text: "low season. the sea is also resting", photos: ["jetty"], likes: 85 },
    "wind eight today. no boats. everyone on the island had the same lunch at the same time",
    "Ο καφές θέλει ώρα. Κι εγώ το ίδιο.",
    {
      text: "The timetable. It is also on the wall, next to me, the person you asked. https://example.com/ferry/winter",
      ago: "3d",
      waited: "45d",
      likes: 61,
    },
    { text: "a tourist asked if the island closes. a little bit, yes", photos: ["island"] },
  ],

  jiwoopark: [
    "man bought one tulip and stood outside for ten minutes deciding something. i sold him the second one at half price",
    {
      text: "the card said ‘sorry about the boat’. i don’t ask",
      likes: 247,
      replies: `
        nikosp: I might know this boat.
        aegirth: there’s only one kind of sorry about a boat`,
    },
    "오늘은 꽃보다 리본을 더 많이 팔았다",
    { text: "these arrived closed on monday. look at them now", photos: ["lilies"], likes: 101 },
    "cutting 200 stems at an angle. my thumb has an angle now too",
    "비 오는 날엔 다들 해바라기를 찾는다",
    {
      text: "‘thinking of you’ means roses. ‘from all of us’ means under thirty",
      likes: 122,
    },
    {
      text: "the ones that are nearly over go in a jar at the bus stop. nobody has ever said anything, but the jar comes back washed",
      ago: "5d",
      waited: "38d",
      likes: 284,
      replies: `
        danoye: so that’s you
        rosadelgado: I would have delivered those for free.`,
    },
    "a man asked for flowers that say ‘i was right but i’m sorry’. we settled on tulips",
  ],

  alexkw: [
    "filled in a form today that had room for nine letters",
    {
      text: "found a diary from 1911. the entire month of march says ‘as before’",
      likes: 216,
      replies: `
        hughpem: I had a year like that.
        noorhaddad: this is what mine write about their weekends`,
    },
    "a box from 1952 labelled ‘not important’. it was receipts. he was right",
    {
      text: "an envelope from 1960 says ‘do not open until 1990’. nobody ever did. tomorrow we’re having a small ceremony",
      likes: 158,
    },
    {
      text: "it was seeds",
      likes: 297,
      replies: `
        yukitan: PLANT THEM
        winstonclarke: What sort?
          alexkw: it says ‘beans?’ with the question mark
        kofimensah: Please tell us everything.`,
    },
    "my name badge at the conference was two name badges",
    {
      text: "donated today. the e is missing and so, it turns out, is the e in every letter written on it",
      photos: ["typewriter"],
      likes: 164,
    },
    "the archive is 16 degrees all year. i dress for november in july",
    {
      text: "two of the 1960 beans have come up. i’ve had to go and sit down",
      photos: ["terrarium"],
      ago: "30h",
      waited: "10d",
      likes: 303,
      replies: `
        yukitan: i’m on my way. don’t touch them
        aoifeb: SIXTY YEARS
        winstonclarke: Beans. Told you.
        hughpem: ‘Beans.’ No question mark. Well done, everybody.`,
    },
    {
      text: "our most overdue is from 1911. no tears so far",
      quote: "returned-1998",
      ago: "8d",
      waited: "30d",
      likes: 104,
    },
    "someone filed 1974 under ‘recent’. i’ve left it",
  ],

  mcarmenfv: [
    "Mis nietos dicen que aquí todo sale con retraso. Como ellos.",
    {
      text: "I learnt to do this on the telephone by myself. I posted a photograph of the table. I don’t know where it went.",
      likes: 183,
      replies: `
        rosadelgado: It will arrive, Carmen. A month or so.
        frangkli: looking forward to the table`,
    },
    "Hoy lentejas. Mañana, las mismas lentejas, pero mejores.",
    "The neighbour’s parrot says my name better than the neighbour.",
    "Siete vueltas a la plaza. Cuatro bancos. Dos cotilleos.",
    { text: "The table.", photos: ["balcony"], ago: "10d", waited: "61d", likes: 211 },
    "At my age the doctor and I just compare.",
    "If I’m not at the window at nine, I’m at the other window.",
  ],

  bo_: [
    { text: "ok", likes: 31 },
    "tuesday again",
    { text: "🦆", likes: 58 },
    "no",
    {
      id: "found-it",
      ago: "39d",
      text: "found it",
      likes: 74,
      replies: `
        lenapark: found what
          bo_: the thing`,
    },
    "it was the other key",
    "hm",
    { text: "🧦🧦🧦🧦🧦", likes: 43 },
    {
      text: "still hm",
      replies: `
        kofimensah: Take your time.`,
    },
    { text: "#birdcount 1", ago: "22h", waited: "7d", likes: 90 },
    { text: "👍🏽", ago: "5h", waited: "31d", likes: 27 },
    "bed",
  ],

  gwenllian: [
    {
      text: "moving day. the one at the front thinks she’s in charge and she’s right",
      photos: ["sheep"],
      likes: 139,
    },
    "Mae’n bwrw glaw eto. Wrth gwrs.",
    {
      text: "counted them twice. 212 and 214. i’m going with 213",
      likes: 245,
      replies: `
        hughpem: As a mathematician I can’t approve. As a man who has counted Year 9 onto a coach, I do.`,
    },
    "a ewe got her head stuck in the fence, got out, looked at the fence, and put it back in",
    {
      text: "the dog retired last week. he’s been herding the chairs",
      likes: 292,
      replies: `
        priyavenn: is he available
        ginnymarsh: normal. buy more chairs`,
    },
    "two inches of mud and a visitor in white trainers. i said nothing. i enjoyed it",
    { text: "the top road at seven. there’s a farm in there somewhere", photos: ["fog"] },
    {
      text: "#birdcount two buzzards, one heron, and something large that i’ve decided was also a heron",
      ago: "33h",
      waited: "9d",
      likes: 55,
    },
    {
      text: "not one of mine. i’ve been round and asked",
      quote: "goat",
      ago: "57h",
      waited: "25d",
      likes: 147,
    },
    "if you want to feel needed, carry a bucket across a field",
  ],

  thutrang: [
    "learning to drive at 41. my instructor breathes in at every junction",
    {
      text: "third lesson. i stalled outside my own house and my whole family came out to help",
      likes: 173,
    },
    "roundabouts are just trust",
    "hôm nay lùi xe được rồi. chỉ có một cái thùng rác bị thương.",
    {
      text: "failed. ‘but with a good attitude’, he said, which i’m told isn’t on the form",
      likes: 160,
      replies: `
        danoye: i failed twice. they gave me a bus
        martaruiz: attitude is everything. mirrors are also something`,
    },
    "booked the test again. the woman on the phone said ‘ah, trang’",
    "phở xong rồi, ai về trước thì ăn trước",
    {
      text: "PASSED. drove to my sister’s to tell her. she lives on the same street",
      ago: "4d",
      waited: "7d",
      likes: 312,
      replies: `
        danoye: welcome to the road trang
        kensato: おめでとうございます。指差し確認を忘れずに。
        ruthabara: stop when i put my arm out and we’ll get along fine
        frangkli: this made my week, and it’s from a week ago
        bo_: 🚗`,
    },
    { text: "now that i can drive, everybody needs a lift to the airport", photos: ["hills"] },
  ],

  aegirth: [
    { text: "went out to check the ropes. stayed a while", photos: ["aurora"], likes: 238 },
    "sea’s flat. nobody trusts it",
    "eleven hours out, four fish, one good conversation",
    {
      text: "they don’t belong to anyone as far as i know. they know",
      photos: ["horses"],
      likes: 151,
    },
    "Góðan daginn. Það er enn þá dimmt.",
    "my son wants to be a dentist. i’ve told him there’s no money in teeth. i don’t actually know",
    {
      text: "gutting day. marked as sensitive because of my sister",
      photos: ["harbour"],
      sensitive: true,
      ago: "13h",
      replies: `
        ginnymarsh: i was braced for this and it’s a crane`,
    },
    { text: "staff meeting", photos: ["gulls"], likes: 94 },
    { text: "#birdcount gulls: all of them", ago: "25h", waited: "8d", likes: 67 },
    "the radio says wind. the gull on the roof says wind. i’m staying in with the gull",
  ],

  chiamakaobi: [
    {
      text: "he said ‘just take it in a little’. sir, this is now a different shirt",
      likes: 187,
    },
    {
      text: "three weddings on one saturday. if you see me on sunday, no you didn’t",
      replyPolicy: "mentioned",
    },
    "the customer measured herself. for whom, i don’t know",
    {
      text: [
        "how to know your tailor is lying to you",
        "‘it’s almost ready’. it’s not cut",
        "‘i just need to do the buttons’. it’s cut",
        "‘come at five’. come at six. i love you all",
      ],
      likes: 294,
      replies: `
        joelpratt: carpenters: ‘the wood is coming’
        mateusrocha: kitchens: ‘two minutes’
        mehmetyildirim: I have never lied. I have said Thursday.`,
    },
    "my machine has been making a noise since tuesday. i’ve turned up the radio. we’ll both be fine",
    {
      text: "a bride changed her mind about the colour and then about the groom. i’ve kept the fabric",
      likes: 259,
    },
    "everybody’s ‘urgent’ lives at the bottom of the pile with the others",
    "pins in my sleeve, chalk on my face, and i greeted the pastor like that",
    { deleted: "waiting", ago: "9d" },
    "my apprentice cut it perfectly the first time and i had to go and stand outside",
  ],

  rosadelgado: [
    {
      text: "Thirty-four years delivering letters and the dog at number 40 still doesn’t know me.",
      likes: 202,
    },
    "Retired in May. My feet still wake up at five.",
    {
      text: "A letter takes four days, a post here takes a month. I feel at home.",
      likes: 276,
    },
    "The new postman is good. He rings twice. I only ever rang once and a half.",
    {
      text: "People used to wait at the gate for me. For the letters. But they did wait.",
      likes: 290,
      replies: `
        danoye: for you as well rosa
        ravisubra: I read this one to my wife.`,
    },
    "The woman at number 12 still writes to her brother across the street.",
    "Found my old bag. There was a button in it, and a biscuit from 2003.",
    {
      text: "#lostglove brown wool, right hand, corner of the square. I know whose it is. I’m on my way.",
      ago: "20h",
      waited: "14d",
      likes: 171,
      replies: `
        tomhale: of course you do
        mcarmenfv: Mine are blue, Rosa. But thank you.`,
    },
    {
      text: [
        "The dogs of my round, in the order I met them each morning.",
        "Number 4. He barked before I turned the corner. Punctual.",
        "Number 11. Slept on the letters. I had to post them around him.",
        "Number 19. Not a dog. We agreed never to mention it.",
        "Number 26. Carried one letter to the door and ate the second. I think he could read.",
        "Number 40. Still doesn’t know me.",
      ],
      ago: "15h",
      waited: "36d",
      likes: 241,
      replies: `
        gwenllian: what was number 19
          rosadelgado: We agreed.`,
    },
    "It rained, so I did my old round, just to see. Forty minutes faster without the letters.",
  ],

  hughpem: [
    "A former pupil recognised me in the queue and showed me his working. It was for the queue.",
    "I’ve been retired nine years and I still can’t write on a wall without checking behind me.",
    {
      text: "A boy once asked me what the biggest number was. I told him there isn’t one. He thought about it and said, ‘What about before lunch?’ I think of him often.",
      likes: 269,
    },
    "My wife says I’m not allowed to say ‘trivially’ about the dishwasher.",
    {
      text: "They used to ask when they’d ever need this. I’d say: you won’t, most of you, but one of you will, and I don’t know which one, so sit down. Last week one of them built the footbridge by the station. I went and stood on it. It’s level. I checked twice, then once more for luck.",
      likes: 298,
      replies: `
        noorhaddad: i’m putting this on the staff room wall
        benacht: is that the one with the good railings
          hughpem: It is. I told him about the railings.
        joelpratt: level is hard`,
    },
    "There are 365 days in a year and my neighbour mows on all of them.",
    "I measured the garden. It’s smaller than the deeds say, but so am I.",
    {
      text: "How many times do you check that the door is locked?",
      ago: "33h",
      waited: "28d",
      poll: {
        options: ["Once", "Twice", "Three times", "I’m outside it now"],
        votes: [54, 96, 41, 63],
        open: "3d",
      },
      likes: 83,
      replies: `
        devchatterjee: once. it’s a lock, not a rumour`,
    },
    {
      text: "#birdcount Fourteen sparrows. As I wrote it down, fifteen.",
      ago: "19h",
      waited: "8d",
      likes: 108,
    },
    { text: "Concise.", quote: "found-it", ago: "46h", waited: "31d", likes: 191 },
    "Half past four and already dark. I’ve looked into it, and nobody is responsible.",
  ],

  wanjirukamau: [
    "5 k before breakfast. breakfast was the better part",
    "an old man overtook me, said ‘pole pole’, and kept going",
    "the hill by the school is the same hill every week, and yet",
    "new shoes. i’ve told everyone. nobody can tell",
    "Kukimbia ni rahisi. Kuanza ndio shida.",
    {
      text: "the dog at the corner runs with me for exactly one street. he has boundaries",
      likes: 224,
    },
    "ran in the rain, felt like a film. then the puddle",
    {
      text: "race day: 412th out of 1,300. my mother has rounded it to first",
      ago: "8d",
      waited: "9d",
      likes: 270,
      replies: `
        rosadelgado: Your mother is correct.
        hughpem: To the nearest thousand, so is she.`,
    },
    {
      text: "#lostglove found both. this has never happened before",
      ago: "44h",
      waited: "12d",
      likes: 133,
    },
    "rest day. i hate it here",
  ],

  mateusrocha: [
    {
      text: "staff breakfast. nobody leaves this kitchen hungry except me",
      photos: ["pancakes"],
      likes: 117,
    },
    "table six sent back the salt. not the dish. the salt",
    "A sopa do dia é a mesma de ontem. Está melhor.",
    "eleven tickets, one pan, and somebody’s aunt wants to meet the chef",
    { text: "today:\n\nbread\nbroth\nthe fish, if he calls\nnot the fish", likes: 146 },
    "the new boy said ‘behind’ to the fridge. he’ll be fine",
    "nobody orders the rabbit until you take it off the menu",
    "after service we eat standing up around the bin and it’s the best meal of the day",
    "burnt my hand, saved the sauce. correct order",
  ],

  callumreid: [
    "up at 2:40. me and the fox on our street are on first name terms",
    "week one: i learnt to sweep. week two: apparently i’d learnt to sweep wrong",
    {
      text: "my gran came in and bought six rolls to support me. she doesn’t like rolls",
      likes: 285,
    },
    {
      text: "today i was allowed to do the plaits. they look like they’ve had bad news",
      replies: `
        laylamansour: everyone’s first ones look like that. mine still do on mondays`,
    },
    "flour in my ears. found out at the dentist",
    {
      text: "@laylamansour how do you get the big bubble",
      ago: "12d",
      waited: "20d",
      replies: `
        laylamansour: hot oven. no fear
          callumreid: i have one of those`,
    },
    "the smell isn’t even nice any more, it’s just mondays",
    {
      text: "boss tasted it, said nothing, had another bit. i’m telling everyone",
      ago: "6d",
      likes: 233,
    },
    "made a loaf by myself start to finish. it’s called ian",
  ],

  ravisubra: [
    {
      text: "Tuned a piano today that had a fork in it. A dinner fork. B flat.",
      likes: 239,
      replies: `
        martaruiz: that makes five
        lenapark: how did it sound before
          ravisubra: Hungry.`,
    },
    "People apologise to me for their pianos.",
    "There’s a cat at the Tuesday house who leaves for the high notes.",
    "An upright on the fifth floor, no lift. I asked how it got there. They said it’s always been there.",
    "Nobody ever plays me a song when I finish. They play one note, nod, and pay.",
    {
      text: "The school piano has survived forty years of ‘Chopsticks’. It deserves a pension.",
      likes: 127,
    },
    "I can hear your fridge. It’s fine. It’s just a bit sharp.",
    "Middle C was a pencil. Took me an hour.",
    {
      text: "Today someone played me a song when I’d finished. She’s eight. It was mostly right, and I’m still thinking about it.",
      ago: "2d",
      waited: "11d",
      likes: 307,
      replies: `
        oksanah: it’s for this, all of it
        noorhaddad: which school. i need to know if she’s mine`,
    },
    "If you have a piano and don’t play it, close the lid and put photos on it. It likes the company.",
  ],

  elkevdb: [
    "nine boats today. eight waved. boat nine, i know where you live, it’s written on the side",
    {
      text: "the lock takes twelve minutes. two people have proposed in it. one yes",
      likes: 263,
      replies: `
        chiamakaobi: and the other one
          elkevdb: it was a long twelve minutes`,
    },
    "water doesn’t care that you’re late",
    {
      text: "a swan has decided the gate is hers. we’ve opened a file",
      likes: 142,
    },
    "man asked if i get bored. i said of what",
    { text: "one left", photos: ["leaves"], likes: 72 },
    "a captain handed me a jar of pickles through the window without stopping. thursday",
    "ice this morning, thin as a plate",
    {
      text: "#birdcount one swan. the swan. still here",
      ago: "21h",
      waited: "8d",
      likes: 131,
    },
    {
      text: "people ask how it works. like this, but with a swan https://en.wikipedia.org/wiki/Lock_(water_navigation)",
      ago: "7d",
      waited: "40d",
      likes: 79,
    },
    {
      text: "between boat six and boat seven",
      ago: "8h",
      waited: "34d",
      clip: "canal",
      likes: 126,
      replies: `
        danoye: i’ve watched this four times
          elkevdb: Boat seven did not wave.`,
    },
    { text: "the swan has moved to lock 7. i didn’t think i’d mind", photos: ["mistyWater"] },
  ],

  tavitaleota: [
    { text: "under 11s lost 47 to 5. ask them about the 5", likes: 274 },
    "told them the most important thing is to pass. now nobody will keep the ball",
    "half time talk: drink water, tie your laces, those aren’t your laces",
    {
      text: "a boy cried because we won and the other team looked sad. made him captain",
      likes: 306,
    },
    "snacks were oranges. i remember oranges",
    "training cancelled, pitch is a lake. three of them came anyway, with a ball and a snorkel",
    "fa’afetai to the parents who wash the jerseys. we see you",
    "the smallest one asked if i was ever good. i said ask your uncle. he did. it was a long car ride",
  ],

  ginnymarsh: [
    {
      text: "he was very brave. he’d like you to know he wasn’t",
      photos: ["bulldog"],
      likes: 260,
    },
    "a hamster came in today with his own blanket. private patient",
    {
      text: "weighed a cat. the owner said ‘that can’t be right’ and the cat looked at me like we had an agreement",
      likes: 180,
    },
    "somebody’s dog ate a sock and, a week later, the other one. a completer",
    "tortoise in for a check-up. appointment was at ten. he’s fine, he’s just still arriving",
    {
      text: "the parrot in recovery has learnt the phone ringing. we’ve answered him six times",
      replies: `
        mcarmenfv: Is his name Paco?
          ginnymarsh: it is now`,
    },
    "fell asleep on the sofa with a stethoscope on. heard myself being tired",
    {
      text: "to the man who cried over the goldfish: come back any time",
      ago: "3d",
      waited: "32d",
      likes: 295,
    },
    {
      text: "the exact moment i say ‘just the scales’",
      ago: "12h",
      waited: "33d",
      clip: "bulldog",
      likes: 212,
      replies: `
        priyavenn: both of mine did this. in turns
        frangkli: he’s right to be suspicious`,
    },
    "no pets today. just a man who wanted to know if his plant was ill. it was",
  ],

  oskarnowak: [
    {
      text: "#nightshift petrol station. a man bought one egg",
      likes: 205,
      replies: `
        bealind: you sell single eggs?
          oskarnowak: we do now
        aoifeb: he came in to us after. for the egg`,
    },
    "flatmate labelled his milk. i’ve labelled the shelf",
    "#nightshift wrote half an essay on a receipt roll. it’s four metres long. conclusion soon",
    "laundry day. wearing the suit",
    { text: "#nightshift nobody came between two and four, so", photos: ["stars"], likes: 99 },
    "mam kanapkę, mam herbatę, jest dobrze",
    "exam was fine. i wrote things. some of them were about the question",
    {
      text: "#nightshift a hedgehog used the automatic door. four times. no purchase",
      ago: "29h",
      waited: "20d",
      likes: 257,
      replies: `
        ginnymarsh: was he limping
          oskarnowak: he was browsing`,
    },
    "essay’s back. the comment just says ‘long’",
  ],

  devchatterjee: [
    {
      text: "she was locked out, i opened it in nine seconds, she said ‘that’s worrying’. best review i’ve had",
      likes: 248,
    },
    "‘i’ve hidden the spare somewhere clever’. it’s under the pot. it’s always the pot",
    "locked myself out. no i don’t want to talk about it",
    {
      text: "the safe had been locked since 1988. inside: the instructions for the safe",
      likes: 299,
      replies: `
        alexkw: may we have them
        hughpem: That’s a proof by contradiction.`,
    },
    "every key on the hook by the door opens something in a house you don’t live in any more",
    "called out at 2 a.m. to a man locked in the bathroom by a toddler who was willing to negotiate",
    "while i was still working on the door, their cat opened the window and let us in. i charged half",
    "old lock, no key, no rush. best kind of tuesday",
    "a hinge is just a lock that learnt to relax",
  ],

  ruthabara: [
    "good morning to everybody except the silver car",
    {
      text: "there’s a boy who shows me his loose tooth every day. every day i’m amazed",
      likes: 178,
    },
    "my stop sign weighs two kilos and stops lorries. i recommend it",
    "one little girl says ‘you may go’ to the cars. she’s right, they may",
    "rain, sleet, sun, then rain, all before the bell",
    {
      text: "the tooth came out. he ran across to show me. on my signal, i’m proud to say",
      ago: "5d",
      waited: "31d",
      likes: 309,
      replies: `
        danoye: big day
        noorhaddad: he showed me too. and the dinner ladies. and a wall`,
    },
    {
      text: "#birdcount school gate: eleven pigeons, one magpie, one kite that turned out to be a kite",
      ago: "24h",
      waited: "7d",
      likes: 116,
    },
    "last day before the holidays. forty-one high fives. my hand is famous",
  ],

  winstonclarke: [
    "#allotment leeks like my forearms. good year",
    {
      text: "#allotment the scarecrow isn’t wearing your coat, @yukitan. it’s wearing my coat, which i bought from you",
      likes: 120,
      replies: `
        yukitan: for two pounds
          winstonclarke: You named the price`,
    },
    "my wife asks what i do there all day. i water, i sit, i have opinions",
    "#allotment swapped four cabbages for a wheelbarrow with one handle. i think i won",
    "rain on a shed roof is the only music i’ve ever understood",
    "don’t plant mint. i’m writing this from inside the mint",
    {
      text: "#birdcount plot 15: robin, robin, same robin, crow",
      ago: "27h",
      waited: "8d",
      likes: 88,
    },
    {
      text: "#allotment meeting, in short. rules: example.com/rules. who waters when: https://www.example.com/rota?plot=15&week=2#hoses. why we do any of this: https://en.wikipedia.org/wiki/Allotment_(gardening). questions to @yukitan, soup to @bealind. $LEEK is up. #hosepipe #طماطم #огород",
      ago: "4h",
      waited: "29d",
      likes: 61,
      replies: `
        yukitan: why am i questions`,
    },
    "#allotment put the wheelbarrow down for one minute and there’s a bird living in it",
  ],
};

interface SampleRepost {
  by: string;
  of: string;
  ago?: Span;
  in?: Span;
  waited: Span;
  deleted?: "waiting" | "live";
}

/** The ones that matter to the first person. More are drawn at random in scripts/seed.ts. */
export const REPOSTS: SampleRepost[] = [
  { by: "priyavenn", of: "refund", ago: "5h", waited: "25d" },
  { by: "frangkli", of: "neighbours", ago: "8d", waited: "31d" },
  { by: "danoye", of: "mine-shelf", ago: "26h", waited: "12d" },
  { by: "inesfalk", of: "returned-1998", ago: "2d", waited: "30d", deleted: "live" },
  { by: "frangkli", of: "middlemarch", in: "69d", waited: "69d" },
];

export const DRAFTS = [
  "things i’ve said to the printer this week:",
  "does anyone actually know what the third drawer is for",
];

interface SampleList {
  owner: string;
  name: string;
  description: string;
  private?: true;
  members: string;
  followers: string;
}

export const LISTS: SampleList[] = [
  {
    owner: "frangkli",
    name: "Allotment people",
    description: "Vegetables, mostly",
    members: "yukitan winstonclarke bealind gwenllian",
    followers: "yukitan mcarmenfv",
  },
  {
    owner: "frangkli",
    name: "Close by",
    description: "",
    private: true,
    members: "inesfalk lenapark danoye martaruiz",
    followers: "",
  },
  {
    owner: "kofimensah",
    name: "Reading group",
    description: "Fourteen members. Two readers.",
    members: "martaruiz danoye priyavenn hughpem alexkw noorhaddad joelpratt rosadelgado",
    followers: "frangkli lenapark hughpem mcarmenfv samwhitlock",
  },
  {
    owner: "aoifeb",
    name: "Also awake",
    description: "Whoever answers at 4 a.m.",
    members: "oskarnowak callumreid laylamansour kensato aegirth",
    followers: "oskarnowak laylamansour noorhaddad ruthabara",
  },
];

/** What the pages people link to say about themselves. Null for a page that says nothing. */
export const LINKS: Record<
  string,
  { site: string; title: string; description: string; photo?: PhotoName } | null
> = {
  "https://en.wikipedia.org/wiki/Ribollita": {
    site: "en.wikipedia.org",
    title: "Ribollita",
    description: "A Tuscan soup of bread, beans and vegetables, usually made from leftovers.",
    photo: "kitchen",
  },
  "https://en.wikipedia.org/wiki/Desire_path": {
    site: "en.wikipedia.org",
    title: "Desire path",
    description:
      "An unplanned trail made by people’s feet, usually the shortest way between two points.",
    photo: "sheep",
  },
  "https://en.wikipedia.org/wiki/Lock_(water_navigation)": {
    site: "en.wikipedia.org",
    title: "Lock (water navigation)",
    description:
      "A device for raising and lowering boats between stretches of water at different levels.",
    photo: "canal",
  },
  "https://en.wikipedia.org/wiki/Allotment_(gardening)": {
    site: "en.wikipedia.org",
    title: "Allotment (gardening)",
    description: "A plot of land made available for growing food at home, usually rented.",
  },
  "https://www.gutenberg.org/ebooks/145": {
    site: "gutenberg.org",
    title: "Middlemarch by George Eliot",
    description: "Free to read and download, in several formats.",
  },
  "https://example.com/ferry/winter": null,
};
