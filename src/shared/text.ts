/**
 * How long a text counts, and the links, mentions and hashtags in it. For browsers and servers.
 *
 * The URL, mention, hashtag and cashtag grammar follows twitter-text 3.1.0
 * (https://github.com/twitter/twitter-text, Copyright 2018 Twitter, Inc., Apache-2.0, see
 * LICENSES/Apache-2.0.txt), rewritten for modern RegExp with a scanner for hosts that takes linear
 * time. Needs lookbehind and `u` property escapes (Chrome 64+, Firefox 78+, Safari 16.4+).
 *
 * Offsets are UTF-16 code units, so `text.slice(start, end) === entity.text`.
 */

export const MAX_WEIGHT = 280;
export const URL_WEIGHT = 23;
/** Reject before parsing. 280 of the longest emoji is about 2,100 units; the rest is room for long URLs. */
export const MAX_TEXT_UNITS = 10_000;

export type EntityType = "mention" | "hashtag" | "cashtag" | "url";

export interface Entity {
  type: EntityType;
  start: number;
  end: number;
  /** Exactly what the author typed, e.g. `@ada`, `#maths`, `example.com/a`. */
  text: string;
  /** Without the sigil; for URLs, an absolute href. Case is preserved: lower-case it for lookups. */
  value: string;
}

// Characters

const LATIN =
  "\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F\\u0253\\u0254\\u0256\\u0257\\u0259\\u025B\\u0263\\u0268\\u026F\\u0272\\u0289\\u028B\\u02BB\\u0300-\\u036F\\u1E00-\\u1EFF";
const SPACE =
  "\\u0009-\\u000D\\u0020\\u0085\\u00A0\\u1680\\u180E\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000";
const DIRECTIONAL = "\\u061C\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069";
const INVALID = "\\uFFFE\\uFEFF\\uFFFF";
const PUNCT = "!'#%&()*+,\\\\\\-./:;<=>?@\\[\\]\\^_{|}~$";
const PUNCT_EXCEPT_DASH_UNDERSCORE = "!'#%&()*+,\\\\./:;<=>?@\\[\\]\\^{|}~$";

// URLs

/** `https://` anywhere it may start, or the first character of a bare ASCII host. */
const URL_START = new RegExp(
  `(?<![A-Za-z0-9@＠$#＃${INVALID}])(?:(https?:\\/\\/)|(?<![-_./${LATIN}])[a-z0-9${LATIN}])`,
  "giu",
);
const ANY_LABEL = new RegExp(
  `[^${PUNCT_EXCEPT_DASH_UNDERSCORE}${SPACE}${INVALID}${DIRECTIONAL}]+`,
  "yu",
);
const ASCII_LABEL = new RegExp(`[-_a-z0-9${LATIN}]+`, "iyu");

const PATH = `a-z\\u0400-\\u04FF0-9!*';:=+,.$\\/%#\\[\\]\\-\\u2013_~@|&${LATIN}`;
const PATH_END = `a-z\\u0400-\\u04FF0-9=_#\\/+\\-${LATIN}`;
const PARENS = `\\((?:[${PATH}]+|[${PATH}]*\\([${PATH}]+\\)[${PATH}]*)\\)`;
const QUERY = "a-z0-9!?*'@();:&=+$\\/%#\\[\\]\\-_.,~|";
const QUERY_END = "a-z0-9\\-_&=#\\/";
/** Port, path, query. Trailing punctuation and an unbalanced `)` stay outside the match. */
const URL_TAIL = new RegExp(
  `(?::[0-9]+)?(\\/(?:(?:[${PATH}]|${PARENS})*(?:[${PATH_END}]|${PARENS}))?)?(?:\\?[${QUERY}]*[${QUERY_END}])?`,
  "iyu",
);
const TCO =
  /https?:\/\/t\.co\/([a-z0-9]+)(?:\?[a-z0-9!?*'@();:&=+$/%#[\]\-_.,~|]*[a-z0-9\-_&=#/])?/iy;
const EMAIL_AHEAD = /[\w.%+-]*@/y;

const matchAt = (re: RegExp, text: string, at: number): RegExpExecArray | null => {
  re.lastIndex = at;
  return re.exec(text);
};

/** Bootstring encoder (RFC 3492), used only to measure labels and to recognise `xn--` TLDs. */
function toAsciiLabel(label: string): string {
  const points = Array.from(label.toLowerCase(), (c) => c.codePointAt(0)!);
  const basic = points.filter((p) => p < 128);
  if (basic.length === points.length) return label.toLowerCase();
  let out = String.fromCharCode(...basic);
  if (basic.length > 0) out += "-";
  let n = 128;
  let delta = 0;
  let bias = 72;
  let handled = basic.length;
  while (handled < points.length) {
    const next = Math.min(...points.filter((p) => p >= n));
    delta += (next - n) * (handled + 1);
    n = next;
    for (const p of points) {
      if (p < n) delta++;
      if (p !== n) continue;
      let q = delta;
      for (let k = 36; ; k += 36) {
        const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
        if (q < t) {
          out += digit(q);
          break;
        }
        out += digit(t + ((q - t) % (36 - t)));
        q = Math.floor((q - t) / (36 - t));
      }
      delta = handled === basic.length ? Math.floor(delta / 700) : delta >> 1;
      delta += Math.floor(delta / (handled + 1));
      let k = 0;
      for (; delta > 455; k += 36) delta = Math.floor(delta / 35);
      bias = k + Math.floor((36 * delta) / (delta + 38));
      delta = 0;
      handled++;
    }
    delta++;
    n++;
  }
  return `xn--${out}`;
}
const digit = (d: number): string => String.fromCharCode(d < 26 ? d + 97 : d + 22);

/** End offset of a known TLD starting at `at`, or -1. */
function tldEnd(text: string, at: number): number {
  const ascii = matchAt(/xn--[-0-9a-z]+|[0-9a-z]+/iy, text, at)?.[0];
  if (ascii && ASCII_TLDS.has(ascii.toLowerCase())) {
    const end = at + ascii.length;
    return /[@+-]/.test(text.charAt(end)) ? -1 : end;
  }
  for (let length = Math.min(LONGEST_IDN_TLD, text.length - at); length > 0; length--) {
    const end = at + length;
    if (IDN_TLDS.has(text.slice(at, end).toLowerCase()) && !/[0-9a-z@+-]/i.test(text.charAt(end)))
      return end;
  }
  return -1;
}

/** End offset of the longest `label.label.tld` starting at `at`, or -1. DNS limits keep this linear. */
function hostEnd(text: string, at: number, label: RegExp): number {
  let end = -1;
  for (let count = 1; count < 127; count++) {
    const name = matchAt(label, text, at)?.[0];
    if (!name || name.length > 256 || /^[-_]|[-_]$/.test(name)) break;
    if (/^xn--/i.test(name) && /\P{ASCII}/u.test(name)) break;
    if (text[at + name.length] !== "." || toAsciiLabel(name).length > 63) break;
    at += name.length + 1;
    if (!name.includes("_")) end = Math.max(end, tldEnd(text, at));
  }
  return end;
}

function findUrls(text: string): Entity[] {
  const found: Entity[] = [];
  if (!text.includes(".")) return found;
  URL_START.lastIndex = 0;
  for (let start; (start = URL_START.exec(text));) {
    const at = start.index;
    const scheme = start[1] ?? "";
    let end = hostEnd(text, at + scheme.length, scheme ? ANY_LABEL : ASCII_LABEL);
    if (end < 0) continue;
    if (!scheme && matchAt(EMAIL_AHEAD, text, end)) continue;

    const tco = scheme && matchAt(TCO, text, at);
    if (tco) {
      if (tco[1]!.length > 40) continue;
      end = at + tco[0].length;
    } else {
      const tail = matchAt(URL_TAIL, text, end);
      // Without a scheme, a port or query only counts when there is a path as well.
      if (tail && (scheme || tail[1])) end += tail[0].length;
    }
    const raw = text.slice(at, end);
    found.push({ type: "url", start: at, end, text: raw, value: scheme ? raw : `https://${raw}` });
    URL_START.lastIndex = end;
  }
  return found;
}

// Mentions, hashtags, cashtags

const MENTION = new RegExp(
  "(?<=^|[^A-Za-z0-9_!#$%&*@＠]|(?:^|[^A-Za-z0-9_+~.@＠#$\\-])[Rr][Tt]:?)" +
    `[@＠]([A-Za-z0-9_]{1,15})(?![A-Za-z0-9_@＠${LATIN}]|:\\/\\/)`,
  "gu",
);
const TAG_CHAR =
  "\\p{L}\\p{M}\\p{Nd}_\\u200C\\u200D\\uA67E\\u05BE\\u05F3\\u05F4\\uFF5E\\u301C\\u309B\\u309C\\u30A0\\u30FB\\u3003\\u0F0B\\u0F0C\\u00B7";
const HASHTAG = new RegExp(
  `(?<=^|[\\uFE0E\\uFE0F]|[^&${TAG_CHAR}])[#＃](?![\\uFE0F\\u20E3])([${TAG_CHAR}]+)(?![#＃${TAG_CHAR}]|:\\/\\/)`,
  "gu",
);
const HAS_LETTER = /[\p{L}\p{M}]/u;
const CASHTAG = new RegExp(
  `(?<=^|[${SPACE}])\\$([a-z]{1,6}(?:[._][a-z]{1,2})?)(?=$|[${SPACE}${PUNCT}])`,
  "giu",
);

function findSigils(text: string, type: EntityType, re: RegExp): Entity[] {
  return Array.from(text.matchAll(re), (m) => ({
    type,
    start: m.index,
    end: m.index + m[0].length,
    text: m[0],
    value: m[1]!,
  }));
}

/** Entities in text order, never overlapping: the one that starts first wins. */
export function parseEntities(text: string): Entity[] {
  const all = [
    ...findUrls(text),
    ...findSigils(text, "mention", MENTION),
    ...findSigils(text, "hashtag", HASHTAG).filter((tag) => HAS_LETTER.test(tag.value)),
    ...findSigils(text, "cashtag", CASHTAG),
  ].toSorted((a, b) => a.start - b.start);
  let end = 0;
  return all.filter((entity) => {
    if (entity.start < end) return false;
    end = entity.end;
    return true;
  });
}

// Length

/**
 * One emoji as drawn, matched by structure rather than from a list, so a phone and the server agree even
 * when one of them has older Unicode tables. The caps (4 joined parts, 6 tag characters) cover every emoji
 * in Unicode 18 and stop an endless joined chain from counting as 2.
 */
const EMOJI_PART =
  "(?:[©®]\\uFE0F|(?![\\u0000-\\u10FF])[\\p{Emoji}\\p{Extended_Pictographic}]\\uFE0F?(?:\\p{Emoji_Modifier}\\uFE0F?)?)";
const EMOJI = new RegExp(
  "\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F?\\u20E3|\\u{1F3F4}[\\u{E0030}-\\u{E007A}]{2,6}\\u{E007F}" +
    `|${EMOJI_PART}(?:\\u200D${EMOJI_PART}){0,3}(?!\\uFE0E)`,
  "uy",
);

const isLight = (cp: number): boolean =>
  cp <= 0x10ff ||
  (cp >= 0x2000 && cp <= 0x200d) ||
  (cp >= 0x2010 && cp <= 0x201f) ||
  (cp >= 0x2032 && cp <= 0x2037);

/** What the 280 counter shows. Counts the NFC form, so store the NFC form too. */
export function weightedLength(text: string): number {
  text = text.normalize("NFC");
  const urls = findUrls(text);
  let weight = 0;
  let at = 0;
  let nextUrl = 0;
  while (at < text.length) {
    const url = urls[nextUrl];
    if (url?.start === at) {
      weight += URL_WEIGHT;
      at = url.end;
      nextUrl++;
      continue;
    }
    const emoji = matchAt(EMOJI, text, at);
    if (emoji) {
      weight += 2;
      at += emoji[0].length;
      continue;
    }
    const cp = text.codePointAt(at)!;
    weight += isLight(cp) ? 1 : 2;
    at += cp > 0xffff ? 2 : 1;
  }
  return weight;
}

/** Whether there is nothing to see in it: only spaces, joiners, fillers or the empty braille cell. */
export const isBlank = (text: string): boolean =>
  !/[^\s\p{Cc}\p{Default_Ignorable_Code_Point}\u2800]/u.test(text);

/** Server-side gate for a post's text. A post with media may be empty: check that separately. */
export function isValidText(text: string): boolean {
  if (text.length > MAX_TEXT_UNITS || /[\0\uFFFE\uFEFF\uFFFF]/.test(text) || !text.isWellFormed())
    return false;
  const weight = weightedLength(text);
  return weight > 0 && weight <= MAX_WEIGHT;
}

// Display

const DISPLAY_TAIL = 15;

/**
 * `https://www.example.com/a-very-long-title?page=2` becomes `example.com/a-very-long…`. The host is
 * never cut, and nothing ends in half a word. `after` is what follows it in the text: the dot at the
 * end of a sentence would make four of them.
 */
export function displayUrl(url: string, after = ""): string {
  const bare = url.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  const cut = bare.search(/[/?#]/);
  if (cut < 0) return bare;
  const host = bare.slice(0, cut);
  const tail = Array.from(bare.slice(cut));
  if (tail.length === 1 && tail[0] === "/") return host;
  if (tail.length <= DISPLAY_TAIL) return host + tail.join("");
  const path = tail.join("").replace(/(?<=.)[?#].*/, "");
  const start = Array.from(path).slice(0, DISPLAY_TAIL).join("");
  const isHalf = /^[\p{L}\p{N}]/u.test(path.slice(start.length));
  const words = (isHalf ? start.replace(/[\p{L}\p{N}]+$/u, "") : start).replace(
    /[^\p{L}\p{N}]+$/u,
    "",
  );
  return host + (words || start) + (after.startsWith(".") ? "" : "…");
}

/** A text with its links written like that, for where they can't be pressed. */
export function shortenLinks(text: string): string {
  return parseEntities(text).reduceRight(
    (whole, { type, start, end }) =>
      type === "url"
        ? whole.slice(0, start) +
          displayUrl(text.slice(start, end), text.slice(end)) +
          whole.slice(end)
        : whole,
    text,
  );
}

// Top-level domains: https://data.iana.org/TLD/tlds-alpha-by-domain.txt, version 2026122300.

const ASCII_TLDS = new Set(
  `aaa aarp abb abbott abbvie abc able abogado abudhabi ac academy accenture accountant accountants aco actor ad
ads adult ae aeg aero aetna af afl africa ag agakhan agency ai aig airbus airforce airtel akdn al alibaba
alipay allfinanz allstate ally alsace alstom am amazon americanexpress americanfamily amex amfam amica
amsterdam analytics android anquan anz ao aol apartments app apple aq aquarelle ar arab aramco archi army arpa
art arte as asda asia associates at athleta attorney au auction audi audible audio auspost author auto autos
aw aws ax axa az azure ba baby baidu banamex band bank bar barcelona barclaycard barclays barefoot bargains
baseball basketball bauhaus bayern bb bbc bbt bbva bcg bcn bd be beats beauty beer berlin best bestbuy bet bf
bg bh bharti bi bible bid bike bing bingo bio biz bj black blackfriday blockbuster blog bloomberg blue bm bms
bmw bn bnpparibas bo boats boehringer bofa bom bond boo book booking bosch bostik boston bot boutique box br
bradesco bridgestone broadway broker brother brussels bs bt build builders business buy buzz bv bw by bz bzh
ca cab cafe cal call calvinklein cam camera camp canon capetown capital capitalone car caravan cards care
career careers cars casa case cash casino cat catering catholic cba cbn cbre cc cd center ceo cern cf cfa cfd
cg ch chanel channel charity chase chat cheap chintai christmas chrome church ci cipriani circle cisco citadel
citi citic city ck cl claims cleaning click clinic clinique clothing cloud club clubmed cm cn co coach codes
coffee college cologne com commbank community company compare computer comsec condos construction consulting
contact contractors cooking cool coop corsica country coupon coupons courses cpa cr credit creditcard
creditunion cricket crown crs cruise cruises cu cuisinella cv cw cx cy cymru cyou cz dad dance data date
dating datsun day dclk dds de deal dealer deals degree delivery dell deloitte delta democrat dental dentist
desi design dev dhl diamonds diet digital direct directory discount discover dish diy dj dk dm dnp do docs
doctor dog domains dot download drive dtv dubai dupont durban dvag dvr dz earth eat ec eco edeka edu education
ee eg email emerck energy engineer engineering enterprises epson equipment er ericsson erni es esq estate et
eu eurovision eus events exchange expert exposed express extraspace fage fail fairwinds faith family fan fans
farm farmers fashion fast fedex feedback ferrari ferrero fi fidelity fido film final finance financial fire
firestone firmdale fish fishing fit fitness fj fk flickr flights flir florist flowers fly fm fo foo food
football ford forex forsale forum foundation fox fr free fresenius frl frogans frontier ftr fujitsu fun fund
furniture futbol fyi ga gal gallery gallo gallup game games gap garden gay gb gbiz gd gdn ge gea gent genting
george gf gg ggee gh gi gift gifts gives giving gl glass gle global globo gm gmail gmbh gmo gmx gn godaddy
gold goldpoint golf goodyear goog google gop got gov gp gq gr grainger graphics gratis green gripe grocery
group gs gt gu gucci guge guide guitars guru gw gy hair hamburg hangout haus hbo hdfc hdfcbank health
healthcare help here hermes hiphop hisamitsu hitachi hiv hk hkt hm hn hockey holdings holiday homedepot
homegoods homes homesense honda horse hospital host hosting hot hotels hotmail house how hr hsbc ht hu hughes
hyatt hyundai ibm icbc ice icu id ie ieee ifm ikano il im imamat imdb immo immobilien in inc industries
infiniti info ing ink institute insurance insure int international intuit investments io ipiranga iq ir irish
is ismaili ist istanbul it itau itv jaguar java jcb je jeep jetzt jewelry jio jll jm jmp jnj jo jobs joburg
jot joy jp jpmorgan jprs juegos kaufen kddi ke kerryhotels kerryproperties kfh kg kh ki kia kids kim kindle
kitchen kiwi km kn koeln komatsu kosher kp kpmg kpn kr krd kred kuokgroup kw ky kyoto kz la lacaixa
lamborghini lamer land landrover lanxess lasalle lat latino latrobe law lawyer lb lc lds lease leclerc lefrak
legal lego lexus lgbt li lidl life lifeinsurance lifestyle lighting like lilly limited limo lincoln link live
living lk llc llp loan loans locker locus lol london lotte lotto love lpl lplfinancial lr ls lt ltd ltda lu
lundbeck luxe luxury lv ly ma madrid maif maison makeup man management mango map market marketing markets
marriott marshalls mattel mba mc mckinsey md me med media meet melbourne meme memorial men menu merck merckmsd
mg mh miami microsoft mil mini mint mit mitsubishi mk ml mlb mls mm mma mn mo mobi mobile moda moe moi mom
monash money monster mormon mortgage moscow moto motorcycles mov movie mp mq mr ms msd mt mtn mtr mu museum
music mv mw mx my mz na nab nagoya name navy nba nc ne nec net netbank netflix network neustar new news next
nextdirect nexus nf nfl ng ngo nhk ni nico nike nikon ninja nissan nissay nl no nokia norton now nowruz nowtv
np nr nra nrw ntt nu nyc nz obi observer office okinawa olayan olayangroup ollo om omega one ong onl online
ooo open oracle orange org organic origins osaka otsuka ott ovh pa page panasonic paris pars partners parts
party pay pccw pe pet pf pfizer pg ph pharmacy phd philips phone photo photography photos physio pics pictet
pictures pid pin ping pink pioneer pizza pk pl place play playstation plumbing plus pm pn pnc pohl poker
politie porn post pr praxi press prime pro prod productions prof progressive promo properties property
protection pru prudential ps pt pub pw pwc py qa qpon quebec quest racing radio re read realestate realtor
realty recipes red redumbrella rehab reise reisen reit reliance ren rent rentals repair report republican rest
restaurant review reviews rexroth rich richardli ricoh ril rio rip ro rocks rodeo rogers room rs rsvp ru rugby
ruhr run rw rwe ryukyu sa saarland safe safety sakura sale salon samsclub samsung sandvik sandvikcoromant
sanofi sap sarl sas save saxo sb sbi sbs sc scb schaeffler schmidt scholarships school schule schwarz science
scot sd se search seat secure security seek select sener services seven sew sex sexy sfr sg sh shangrila sharp
shell shia shiksha shoes shop shopping shouji show si silk sina singles site sj sk ski skin sky skype sl sling
sm smart smile sn sncf so soccer social softbank software sohu solar solutions song sony soy spa space sport
spot sr srl ss st stada staples star statebank statefarm stc stcgroup stockholm storage store stream studio
study style su sucks supplies supply support surf surgery suzuki sv swatch swiss sx sy sydney systems sz tab
taipei talk taobao target tatamotors tatar tattoo tax taxi tc tci td tdk team tech technology tel temasek
tennis teva tf tg th thd theater theatre tiaa tickets tienda tips tires tirol tj tjmaxx tjx tk tkmaxx tl tm
tmall tn to today tokyo tools top toray toshiba total tours town toyota toys tr trade trading training travel
travelers travelersinsurance trust trv tt tube tui tunes tushu tv tvs tw tz ua ubank ubs ug uk unicom
university uno uol ups us uy uz va vacations vana vanguard vc ve vegas ventures verisign versicherung vet vg
vi viajes video vig viking villas vin vip virgin visa vision viva vivo vlaanderen vn vodka volvo vote voting
voto voyage vu wales walmart walter wang wanggou watch watches weather weatherchannel web webcam weber website
wed wedding weibo weir wf whoswho wien wiki williamhill win windows wine winners wme woodside work works world
wow ws wtc wtf xbox xerox xin xxx xyz yachts yahoo yamaxun yandex ye yodobashi yoga yokohama you youtube yt
yun za zappos zara zero zip zm zone zuerich zw`.split(/\s+/),
);
const IDN_TLD_LIST =
  `कॉम セール 佛山 ಭಾರತ 慈善 集团 在线 한국 ଭାରତ 点看 คอม ভাৰত ভারত 八卦 ישראל موقع বাংলা
公益 公司 香格里拉 网站 移动 我爱你 москва қаз католик онлайн сайт 联通 срб бг бел קום
时尚 微博 淡马锡 ファッション орг नेट ストア アマゾン 삼성 சிங்கப்பூர் 商标 商店 商城 дети мкд ею
ポイント 新闻 家電 كوم 中文网 中信 中国 中國 娱乐 谷歌 భారత్ ලංකා 電訊盈科 购物 クラウド ભારત 通販
भारतम् भारत भारोत 网店 संगठन 餐厅 网络 ком укр 香港 亚马逊 食品 飞利浦 台湾 台灣 手机 мон
الجزائر عمان ارامكو ایران العليان امارات بازار موريتانيا پاکستان
الاردن بارت بھارت المغرب ابوظبي البحرين السعودية ڀارت كاثوليك سودان
همراه عراق مليسيا 澳門 닷컴 政府 شبكة بيتك عرب გე 机构 组织机构 健康 ไทย سورية 招聘
рус рф تونس 大拿 ລາວ みんな グーグル ευ ελ 世界 書籍 ഭാരതം ਭਾਰਤ 网址 닷넷 コム 天主教 游戏
vermögensberater vermögensberatung 企业 信息 嘉里大酒店 嘉里 مصر قطر 广东 இலங்கை
இந்தியா հայ 新加坡 فلسطين 政务`.split(/\s+/);
const LONGEST_IDN_TLD = Math.max(...IDN_TLD_LIST.map((tld) => tld.length));
const IDN_TLDS = new Set(IDN_TLD_LIST);
for (const tld of IDN_TLD_LIST) ASCII_TLDS.add(toAsciiLabel(tld));
