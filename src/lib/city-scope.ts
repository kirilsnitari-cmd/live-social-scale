/**
 * City vs neighborhood — one place that answers "which discovery city is this?".
 *
 * Reverse geocoding happily returns a suburb (`Agios Tychonas`) while the real
 * discovery city is `Limassol`. Without normalization every suburb becomes its
 * own empty discovery world. So a stored/resolved locality is mapped onto a
 * canonical city plus an optional neighborhood label, and city-scoped queries
 * match every alias of that city instead of relying on string equality.
 *
 * This is deliberately a small, data-safe lookup: no schema change, no
 * migration of existing `city` text values. Unknown localities simply stay
 * themselves (canonical === the locality, no neighborhood).
 */

type CityGroup = {
  canonical: string;
  /** Other names for the city itself (translit/locale variants) — never a neighborhood. */
  synonyms: string[];
  /** Localities inside the city that deserve a secondary label. */
  neighborhoods: string[];
};

/**
 * Alias groups. `synonyms` are other names for the city itself, `neighborhoods`
 * are localities inside it; both are matched by city-scoped discovery queries.
 * Comparison is accent-insensitive, case-insensitive and comma-free.
 */
const groups: CityGroup[] = [
  {
    canonical: "Moscow",
    synonyms: ["moscow", "москва", "moskva", "мск"],
    neighborhoods: [],
  },
  {
    canonical: "Limassol",
    synonyms: [
      "limassol",
      "lemesos",
      "λεμεσός",
      "λεμεσος",
      "лимассол",
      "лимасол",
      "limassol district",
    ],
    neighborhoods: [
      "agios tychonas",
      "agios tychon",
      "άγιος τύχωνας",
      "αγιος τυχωνας",
      "агиос тихонас",
      "агиос тихон",
      "agios stylianos",
      "άγιος στυλιανός",
      "αγιος στυλιανος",
      "агиос стилианос",
      "germasogeia",
      "yermasoyia",
      "гермасойя",
      "гермасогия",
      "mouttagiaka",
      "муттаяка",
      "potamos germasogeias",
      "mesa geitonia",
      "меса гитония",
      "kato polemidia",
      "като полемидия",
      "agios athanasios",
      "агиос афанасиос",
      "ypsonas",
      "ипсонас",
      "zakaki",
      "закаки",
      "erimi",
      "parekklisia",
      "pyrgos",
      "pissouri",
    ],
  },
  {
    canonical: "Nicosia",
    synonyms: ["nicosia", "lefkosia", "λευκωσία", "λευκωσια", "никосия", "лефкосия"],
    neighborhoods: [
      "strovolos",
      "строволос",
      "lakatamia",
      "aglantzia",
      "engomi",
      "энгоми",
      "latsia",
      "dali",
      "geri",
    ],
  },
  {
    canonical: "Larnaca",
    synonyms: ["larnaca", "larnaka", "λάρνακα", "λαρνακα", "ларнака"],
    neighborhoods: ["aradippou", "oroklini", "livadia", "pyla", "kiti"],
  },
  {
    canonical: "Paphos",
    synonyms: ["paphos", "pafos", "πάφος", "παφος", "пафос"],
    neighborhoods: [
      "geroskipou",
      "yeroskipou",
      "chloraka",
      "kissonerga",
      "peyia",
      "pegeia",
      "polis chrysochous",
    ],
  },
  {
    canonical: "Ayia Napa",
    synonyms: ["ayia napa", "agia napa", "айя-напа", "айя напа"],
    neighborhoods: ["protaras", "протарас", "paralimni", "pernera", "kapparis"],
  },
];

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type CityScope = {
  /** Canonical discovery city — what the UI calls "the city". */
  canonical: string;
  /** Locality inside the city, only set when it differs from the canonical name. */
  neighborhood: string | null;
  /** Every name a row's `city` column may legitimately hold for this city. */
  aliases: string[];
};

/** Resolve any locality string (stored city, geocoded name) to a city scope. */
export function cityScope(raw: string | null | undefined): CityScope | null {
  const value = (raw ?? "").trim();
  if (!value) return null;

  // Geocoders often answer "Agios Tychonas, Limassol, Cyprus" — try every part.
  const parts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  for (const part of parts) {
    const needle = normalize(part);
    const group = groups.find(
      (g) => g.synonyms.includes(needle) || g.neighborhoods.includes(needle),
    );
    if (!group) continue;
    // Another spelling of the same city ("Lemesos", "Лимассол") is not a
    // neighborhood — showing "Limassol · Lemesos" would name one place twice.
    const isCityName = group.synonyms.includes(needle);
    return {
      canonical: group.canonical,
      neighborhood: isCityName ? null : part,
      aliases: [...group.synonyms, ...group.neighborhoods],
    };
  }

  const head = parts[0] ?? value;
  return { canonical: head, neighborhood: null, aliases: [normalize(head)] };
}

/**
 * PostgREST `or` filter matching every alias of a city, e.g.
 * `city.ilike.limassol,city.ilike.agios tychonas`. Aliases never contain
 * commas or parentheses, so the filter string is always safe to build.
 */
export function cityOrFilter(scope: CityScope | null, column = "city"): string | null {
  if (!scope) return null;
  const names = [...new Set([normalize(scope.canonical), ...scope.aliases])];
  return names.map((name) => `${column}.ilike.${name}`).join(",");
}

/** "Limassol" or "Limassol · Agios Tychonas" for headers and subtitles. */
export function cityScopeLabel(scope: CityScope | null): string | null {
  if (!scope) return null;
  return scope.neighborhood ? `${scope.canonical} · ${scope.neighborhood}` : scope.canonical;
}
