/**
 * Supported Cyprus cities for imported public events.
 *
 * Two jobs:
 *  - the validation gate: a listing whose city we do not support is rejected
 *    with a reason instead of being stored invisible.
 *  - honest fallback coordinates: when a source gives no venue address and the
 *    geocoder cannot answer, the row is pinned at the city centre and marked
 *    `coord_precision = 'city'`, so the UI can say the position is approximate
 *    instead of the event disappearing from the Map altogether.
 *
 * Exact-position privacy of private user events is untouched by this module: it
 * only ever sees imported public listings.
 */
import { normalizeText } from "./normalize.server";

export type SupportedCity = {
  /** Canonical display name written onto the row. */
  name: string;
  lat: number;
  lng: number;
  aliases: string[];
  country?: string;
  bounds?: [number, number, number, number];
  radiusKm?: number;
};

export const SUPPORTED_CITIES: SupportedCity[] = [
  {
    name: "Limassol",
    lat: 34.7071,
    lng: 33.0226,
    aliases: [
      "limassol",
      "lemesos",
      "lemessos",
      "λεμεσος",
      "λεμεσό",
      "лимасол",
      "лимассол",
      "germasogeia",
      "yermasoyia",
      "mouttagiaka",
      "agios tychon",
      "ypsonas",
      "zakaki",
      "kato polemidia",
      "mesa geitonia",
      "agios athanasios",
      "parekklisia",
      "pissouri",
      "erimi",
      "kolossi",
      "episkopi",
      "omodos",
      "platres",
      "troodos",
    ],
  },
  {
    name: "Nicosia",
    lat: 35.1856,
    lng: 33.3823,
    aliases: [
      "nicosia",
      "lefkosia",
      "λευκωσια",
      "λευκωσία",
      "strovolos",
      "engomi",
      "egkomi",
      "aglandjia",
      "aglantzia",
      "lakatamia",
      "dali",
    ],
  },
  {
    name: "Larnaca",
    lat: 34.9182,
    lng: 33.6201,
    aliases: [
      "larnaca",
      "larnaka",
      "λαρνακα",
      "λάρνακα",
      "finikoudes",
      "mackenzie",
      "aradiippou",
      "aradippou",
      "livadia",
      "oroklini",
      "pyla",
      "kiti",
      "pervolia",
    ],
  },
  {
    name: "Paphos",
    lat: 34.7754,
    lng: 32.4245,
    aliases: ["paphos", "pafos", "παφος", "πάφος", "geroskipou", "peyia", "polis chrysochous"],
  },
  {
    name: "Ayia Napa",
    lat: 34.9888,
    lng: 34.0018,
    aliases: [
      "ayia napa",
      "agia napa",
      "αγια ναπα",
      "αγία νάπα",
    ],
  },
  {
    name: "Famagusta",
    lat: 35.0333,
    lng: 33.9833,
    aliases: [
      "famagusta",
      "ammochostos",
      "αμμοχωστος",
      "αμμόχωστος",
      "protaras",
      "paralimni",
      "deryneia",
      "sotira",
    ],
  },
];

/** Resolve free-form location text to a supported city, or null. */
export function resolveSupportedCity(...parts: (string | null | undefined)[]): SupportedCity | null {
  const text = normalizeText(parts.filter(Boolean).join(" "));
  if (!text) return null;
  for (const city of SUPPORTED_CITIES) {
    if (city.aliases.some((alias) => text.includes(normalizeText(alias)))) return city;
  }
  return null;
}

/** Cyprus bounding box — a coordinate outside it is never trusted. */
export function isValidCyprusCoordinate(lat: number | null, lng: number | null): boolean {
  if (lat == null || lng == null) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= 34.3 && lat <= 35.8 && lng >= 32.2 && lng <= 34.7;
}
