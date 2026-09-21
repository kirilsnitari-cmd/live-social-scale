/**
 * Verified coordinates for recurring Limassol venues.
 *
 * Rule 8 of the ingestion contract: a Map marker is never a guess. These few
 * venues host most of the recurring local programme, their coordinates were
 * verified once against OpenStreetMap, and they are applied by exact
 * normalized-name match — so the geocoder is never called again for them.
 * Anything not listed here goes through the cached geocoder, and stays
 * coordinate-less when that cannot answer confidently.
 */
import { normalizeText } from "./normalize.server";

export type VerifiedVenue = {
  /** Canonical display name written onto the row. */
  name: string;
  address: string;
  lat: number;
  lng: number;
  /** Normalized aliases as they appear in source listings. */
  aliases: string[];
};

export const VERIFIED_VENUES: VerifiedVenue[] = [
  {
    name: "Limassol Marina",
    address: "Limassol Marina, Limassol 3601, Cyprus",
    lat: 34.6696,
    lng: 33.0402,
    aliases: ["limassol marina", "marina limassol", "limassol marina cyprus"],
  },
  {
    name: "Limassol Municipal Gardens",
    address: "Vyronos Avenue, Limassol 3105, Cyprus",
    lat: 34.68336,
    lng: 33.05476,
    aliases: [
      "limassol municipal gardens",
      "limassol municipal garden",
      "limassol public garden",
      "limassol public gardens",
      "municipal garden",
      "municipal gardens",
      "public garden",
      "public gardens",
      "δημοτικος κηπος λεμεσου",
    ],
  },
  {
    name: "Limassol AGORA",
    address: "Kanari 47-49, Lemesos 3041, Cyprus",
    lat: 34.67616,
    lng: 33.04312,
    aliases: [
      "limassol agora",
      "agora limassol",
      "lemesos limassol agora",
      "agora",
      "kesh lounge",
      "kesh lounge limassol agora",
    ],
  },
];

/** Exact (normalized) venue-name lookup — never fuzzy, never partial guessing. */
export function verifiedVenue(name: string | null | undefined): VerifiedVenue | null {
  const key = normalizeText(name);
  if (!key) return null;
  return (
    VERIFIED_VENUES.find(
      (venue) => venue.aliases.includes(key) || normalizeText(venue.name) === key,
    ) ?? null
  );
}
