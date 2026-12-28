/** Photos in sample/photos: file, width, height, average colour and what is in them. CREDITS.md says whose they are. */
type SamplePhoto = [file: string, width: number, height: number, color: string, alt: string];

export const PHOTOS = {
  aurora: ["aurora.webp", 540, 960, "#034e1b", "Green northern lights above a dark tree"],
  autumn: ["autumn.webp", 800, 360, "#99686b", "A path covered in red leaves"],
  balcony: ["balcony.webp", 600, 750, "#9ea495", "Branches in a glass vase on a balcony table"],
  beans: ["beans.webp", 800, 600, "#3c502a", "A pile of green beans on a wooden board"],
  bench: ["bench.webp", 900, 600, "#b8a077", "Two people on a yellow bench, seen from behind"],
  bikes: ["bikes.webp", 540, 720, "#796e68", "Bicycles parked along a cobbled street"],
  birds: ["birds.webp", 900, 600, "#53716b", "Ten birds flying across a green sky"],
  book: ["book.webp", 900, 600, "#a3927c", "An open book on a table"],
  bulldog: ["bulldog.webp", 560, 560, "#615e5a", "A bulldog looking down at the pavement"],
  canal: ["canal.jpg", 1440, 960, "#8e8b7c", "Yellow houses along a canal"],
  castle: ["castle.jpg", 1440, 960, "#72746c", "A long path leading to a castle"],
  city: ["city.jpg", 1440, 960, "#887c71", "A city skyline by the water at sunset"],
  coffee: ["coffee.webp", 700, 700, "#ad2d2b", "A white cup of coffee on a red table"],
  cookies: ["cookies.jpg", 1440, 960, "#464336", "Cookies in a bowl next to daffodils"],
  cow: ["cow.jpg", 1440, 960, "#c9b7a5", "A shaggy brown cow on a beach"],
  door: ["door.webp", 480, 720, "#7c6862", "A worn wooden door in an old stone house"],
  fireworks: ["fireworks.webp", 480, 640, "#292250", "One white firework above a dark horizon"],
  fjord: ["fjord.jpg", 1440, 960, "#5c8baf", "Looking down a fjord from a cliff"],
  fog: ["fog.webp", 450, 800, "#636f73", "Tall trees in thick fog"],
  footprints: ["footprints.webp", 720, 480, "#a8968c", "Bare footprints in wet sand"],
  grapes: ["grapes.webp", 510, 680, "#88866b", "Dark grapes hanging between leaves"],
  gulls: ["gulls.webp", 700, 700, "#97999c", "Gulls and swans crowding by the water"],
  harbour: ["harbour.webp", 900, 600, "#818496", "A yellow crane on a barge at dusk"],
  hills: ["hills.jpg", 1440, 960, "#71736e", "A road winding through green hills in the mist"],
  horses: ["horses.webp", 1000, 400, "#cacac8", "Horses standing apart on a wide moor"],
  island: ["island.webp", 900, 600, "#afbbc0", "White houses and windmills above the sea"],
  jetty: ["jetty.webp", 1000, 400, "#795c7e", "An old jetty under a pink sky"],
  kitchen: ["kitchen.jpg", 1440, 960, "#908b6b", "Onions and herbs on a chopping board"],
  leaves: ["leaves.webp", 600, 750, "#7e7a64", "The last yellow leaves on a branch"],
  lighthouse: ["lighthouse.webp", 480, 960, "#426b8b", "A lighthouse at dusk with its lamp on"],
  lilies: ["lilies.webp", 700, 700, "#d67663", "Orange lilies, wide open"],
  map: ["map.webp", 900, 600, "#988f85", "Two hands holding a folded map"],
  mistyWater: ["misty-water.jpg", 1440, 960, "#838c7f", "Mist on still water, from a boathouse"],
  pancakes: ["pancakes.webp", 700, 700, "#373a3c", "Pancakes with cream on a dark table"],
  pier: ["pier.webp", 900, 600, "#94908c", "An empty wooden pier leading to the sea"],
  platform: ["platform.webp", 900, 506, "#58564f", "Sun at the end of an empty station platform"],
  rain: ["rain.webp", 600, 800, "#63645d", "Rain on a window with red lights behind it"],
  raspberries: ["raspberries.webp", 700, 700, "#9f7373", "A white bowl full of raspberries"],
  riverNight: ["river-night.jpg", 1440, 960, "#142f2f", "A cathedral across a river at night"],
  seaPool: ["sea-pool.webp", 1000, 420, "#23282c", "A wave breaking over a sea pool at night"],
  sheep: ["sheep.webp", 780, 520, "#737240", "Someone standing in front of a line of sheep"],
  snowyTrees: ["snowy-trees.webp", 600, 800, "#afa8a2", "Fir trees bent under snow"],
  stars: ["stars.webp", 900, 600, "#1e2432", "Star trails above dark hills"],
  street: [
    "street.jpg",
    1440,
    960,
    "#867b7b",
    "Washing hung across a narrow street of red and yellow houses",
  ],
  stringLights: ["string-lights.webp", 540, 810, "#392a2e", "Strings of lights above an alley"],
  tea: ["tea.jpg", 1440, 960, "#877c6f", "A glass teapot on a dark table"],
  tents: ["tents.jpg", 1440, 960, "#8491ac", "Tents in the snow below a mountain"],
  terrarium: ["terrarium.webp", 600, 600, "#8c9d81", "Small green plants inside a glass bowl"],
  tools: ["tools.webp", 640, 640, "#453427", "Old hand tools laid out on a workbench"],
  trams: ["trams.webp", 680, 510, "#76664d", "Two yellow trams passing on a steep street"],
  typewriter: ["typewriter.webp", 900, 600, "#545e5f", "The keys of an old typewriter"],
  van: ["van.webp", 780, 520, "#273d47", "A turquoise camper van parked at night"],
} satisfies Record<string, SamplePhoto>;

export type PhotoName = keyof typeof PHOTOS;

/**
 * Videos and a GIF in sample/clips, made from the photos above: file, width, height, seconds, average
 * colour and what is in them. Each has a .jpg of its first moment next to it.
 */
type SampleClip = [
  file: string,
  width: number,
  height: number,
  seconds: number,
  color: string,
  alt: string,
];

export const CLIPS = {
  bulldog: ["bulldog.gif", 390, 260, 3, "#67615e", "A bulldog, and then only its eye"],
  canal: ["canal.mp4", 960, 640, 9, "#b8a88a", "Slowly along a canal, past two moored boats"],
  rain: ["rain.mp4", 600, 800, 6, "#69665e", "Rain on a window, with red lights behind it"],
} satisfies Record<string, SampleClip>;

export type ClipName = keyof typeof CLIPS;
