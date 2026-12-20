/**
 * Country name → ISO 3166-1 alpha-2 code, for flags on the dais portal.
 * Covers the 193 UN members, the observer states, and the names MUN
 * portfolios commonly use. Anything not listed (a person, an organisation,
 * a fictional state) has no code, and the UI shows its initials instead.
 */
const CODES: Record<string, string> = {
  afghanistan: "af", albania: "al", algeria: "dz", andorra: "ad", angola: "ao",
  "antigua and barbuda": "ag", argentina: "ar", armenia: "am", australia: "au",
  austria: "at", azerbaijan: "az", bahamas: "bs", bahrain: "bh", bangladesh: "bd",
  barbados: "bb", belarus: "by", belgium: "be", belize: "bz", benin: "bj",
  bhutan: "bt", bolivia: "bo", "bosnia and herzegovina": "ba", botswana: "bw",
  brazil: "br", "brunei darussalam": "bn", brunei: "bn", bulgaria: "bg",
  "burkina faso": "bf", burundi: "bi", "cabo verde": "cv", "cape verde": "cv",
  cambodia: "kh", cameroon: "cm", canada: "ca", "central african republic": "cf",
  chad: "td", chile: "cl", china: "cn", "peoples republic of china": "cn",
  colombia: "co", comoros: "km", congo: "cg", "republic of the congo": "cg",
  "democratic republic of the congo": "cd", drc: "cd", "costa rica": "cr",
  "cote divoire": "ci", "ivory coast": "ci", croatia: "hr", cuba: "cu", cyprus: "cy",
  czechia: "cz", "czech republic": "cz", denmark: "dk", djibouti: "dj",
  dominica: "dm", "dominican republic": "do", ecuador: "ec", egypt: "eg",
  "el salvador": "sv", "equatorial guinea": "gq", eritrea: "er", estonia: "ee",
  eswatini: "sz", swaziland: "sz", ethiopia: "et", fiji: "fj", finland: "fi",
  france: "fr", gabon: "ga", gambia: "gm", georgia: "ge", germany: "de",
  ghana: "gh", greece: "gr", grenada: "gd", guatemala: "gt", guinea: "gn",
  "guinea bissau": "gw", guyana: "gy", haiti: "ht", honduras: "hn", hungary: "hu",
  iceland: "is", india: "in", indonesia: "id", iran: "ir",
  "islamic republic of iran": "ir", iraq: "iq", ireland: "ie", israel: "il",
  italy: "it", jamaica: "jm", japan: "jp", jordan: "jo", kazakhstan: "kz",
  kenya: "ke", kiribati: "ki", kuwait: "kw", kyrgyzstan: "kg",
  "lao peoples democratic republic": "la", laos: "la", latvia: "lv", lebanon: "lb",
  lesotho: "ls", liberia: "lr", libya: "ly", liechtenstein: "li", lithuania: "lt",
  luxembourg: "lu", madagascar: "mg", malawi: "mw", malaysia: "my", maldives: "mv",
  mali: "ml", malta: "mt", "marshall islands": "mh", mauritania: "mr",
  mauritius: "mu", mexico: "mx", micronesia: "fm",
  "federated states of micronesia": "fm", moldova: "md", "republic of moldova": "md",
  monaco: "mc", mongolia: "mn", montenegro: "me", morocco: "ma", mozambique: "mz",
  myanmar: "mm", burma: "mm", namibia: "na", nauru: "nr", nepal: "np",
  netherlands: "nl", "kingdom of the netherlands": "nl", "new zealand": "nz",
  nicaragua: "ni", niger: "ne", nigeria: "ng", "north korea": "kp",
  "democratic peoples republic of korea": "kp", dprk: "kp", "north macedonia": "mk",
  norway: "no", oman: "om", pakistan: "pk", palau: "pw", panama: "pa",
  "papua new guinea": "pg", paraguay: "py", peru: "pe", philippines: "ph",
  poland: "pl", portugal: "pt", qatar: "qa", "republic of korea": "kr",
  "south korea": "kr", korea: "kr", romania: "ro", "russian federation": "ru",
  russia: "ru", rwanda: "rw", "saint kitts and nevis": "kn", "saint lucia": "lc",
  "saint vincent and the grenadines": "vc", samoa: "ws", "san marino": "sm",
  "sao tome and principe": "st", "saudi arabia": "sa", senegal: "sn", serbia: "rs",
  seychelles: "sc", "sierra leone": "sl", singapore: "sg", slovakia: "sk",
  slovenia: "si", "solomon islands": "sb", somalia: "so", "south africa": "za",
  "south sudan": "ss", spain: "es", "sri lanka": "lk", sudan: "sd", suriname: "sr",
  sweden: "se", switzerland: "ch", syria: "sy", "syrian arab republic": "sy",
  tajikistan: "tj", tanzania: "tz", "united republic of tanzania": "tz",
  thailand: "th", "timor leste": "tl", "east timor": "tl", togo: "tg", tonga: "to",
  "trinidad and tobago": "tt", tunisia: "tn", turkey: "tr", turkiye: "tr",
  turkmenistan: "tm", tuvalu: "tv", uganda: "ug", ukraine: "ua",
  "united arab emirates": "ae", uae: "ae", "united kingdom": "gb", uk: "gb",
  "united kingdom of great britain and northern ireland": "gb", britain: "gb",
  "great britain": "gb", "united states": "us", "united states of america": "us",
  usa: "us", us: "us", uruguay: "uy", uzbekistan: "uz", vanuatu: "vu",
  venezuela: "ve", "viet nam": "vn", vietnam: "vn", yemen: "ye", zambia: "zm",
  zimbabwe: "zw",
  // Observers and other portfolios MUNs seat.
  "holy see": "va", "vatican city": "va", vatican: "va", palestine: "ps",
  "state of palestine": "ps", taiwan: "tw", kosovo: "xk", "hong kong": "hk",
  "european union": "eu", "western sahara": "eh", "puerto rico": "pr",
  greenland: "gl",
};

function normalise(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // accents: Côte → Cote
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’'.]/g, "")
    .replace(/[^a-z]+/g, " ")
    .replace(/^the /, "")
    .trim();
}

/** The ISO alpha-2 code for a country or portfolio name, if it has a flag. */
export function countryCode(name: string): string | null {
  const key = normalise(name);
  if (CODES[key]) return CODES[key];
  // "Delegate of France", "France (Observer)", "Republic of Iraq"…
  const bare = key
    .replace(/\b(delegate|delegation|of|observer|state|republic)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return CODES[bare] ?? null;
}

/** A free flag image (flagcdn.com, no key needed). */
export function flagUrl(code: string): string {
  return `https://flagcdn.com/${code}.svg`;
}

/** Up to two initials, for portfolios with no flag. */
export function portfolioInitials(name: string): string {
  const words = normalise(name)
    .split(" ")
    .filter((w) => w && !["of", "and", "the", "for"].includes(w));
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}
