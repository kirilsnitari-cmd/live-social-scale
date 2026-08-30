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

type CityGroup = { canonical: string; aliases: string[] };

/**
 * Alias groups. The first entry of `aliases` is the canonical query name; every
 * other entry is a locality that belongs to the same discovery city.
 * Comparison is accent-insensitive, case-insensitive and comma-free.
 */
const groups: CityGroup[] = [
  {
    canonical: "Limassol",
    aliases: [
      "limassol",
      "lemesos",
      "λεμεσός",
      "λεμεσος",
      "лимассол",
      "лимасол",
      "limassol district",
      "agios tychonas",
      "agios tychon",
      "άγιος τύχωνας",
      "αγιος τυχωνας",
      "агиос тихонас",
      "агиос тихон",
      "agios stylianos",
      "άγιος στυλιανός",
      "αγιος στυλιανος",
      "агиос стилianos",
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
      "パ",
      "pyrgos",
      "pissouri",
    ],
  },
  {
    canonical: "Nicosia",
    aliases: [
      "nicosia",
      "lefkosia",
      "λευκωσία",
      "λευκωσια",
      "никосия",
      "лефкосия",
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
    aliases: [
      "larnaca",
      "larnaka",
      "λάρνακα",
      "λαρνακα",
      "ларнака",
      "aradippou",
      "oroklini",
      "livadia",
      "pyla",
      "kiti",
    ],
  },
  {
    canonical: "Paphos",
    aliases: [
      "paphos",
      "pafos",
      "πάφος",
      "παφος",
      "пафос",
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
    aliases: [
      "ayia napa",
      "agia napa",
      "айя-напа",
      "айя напа",
      "protaras",
      "протарас",
      "paralimni",
      "pernera",
      "kapparis",
    ],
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
    const group = groups.find((g) => g.aliases.includes(needle));
    if (!group) continue;
    const isCanonical = normalize(group.canonical) === needle;
    return {
      canonical: group.canonical,
      neighborhood: isCanonical ? null : part,
      aliases: group.aliases,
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
