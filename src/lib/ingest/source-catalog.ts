/**
 * Coverage catalogue for the imported-events programme.
 *
 * One row per intended source, with what the source needs before it can be
 * automated. The admin panel merges this with the last ingestion run so an
 * "incomplete" or "blocked" source is visible as such instead of looking like
 * "no events". Plain data — safe to import from client code, no credentials.
 */
import { SOURCE_LABEL, type ExternalSource } from "./types";

export type SourceCoverageStatus = "active" | "incomplete" | "blocked" | "missing_api_key";

type CoverageEntry = {
  source: ExternalSource;
  url: string;
  /** Declared capability of the integration, independent of a single run. */
  status: SourceCoverageStatus;
  /** What is still required, in the operator's words. */
  nextActionEn: string;
  nextActionRu: string;
  /** True when the pipeline actually calls this source. */
  automated: boolean;
};

const ENTRIES: CoverageEntry[] = [
  {
    source: "limassol_municipality",
    url: "https://www.limassol.org.cy/en/events-feed",
    status: "active",
    nextActionEn: "None. Feed has no venue address, so pins fall back to the city centre.",
    nextActionRu: "Ничего. В фиде нет адреса места, поэтому метка ставится в центр города.",
    automated: true,
  },
  {
    source: "ayia_napa_municipality",
    url: "https://www.agianapa.org.cy/en/information/events",
    status: "active",
    nextActionEn: "None. Official municipal event cards are imported every six hours.",
    nextActionRu: "Ничего. Официальные карточки муниципальных событий импортируются каждые шесть часов.",
    automated: true,
  },
  {
    source: "visit_cyprus",
    url: "https://www.visitcyprus.com/en/events",
    status: "active",
    nextActionEn: "None. Listings are classified into supported Cyprus cities; unsupported locations are rejected.",
    nextActionRu: "Ничего. События распределяются по поддерживаемым городам Кипра; остальные локации отклоняются.",
    automated: true,
  },
  {
    source: "limassol_marina",
    url: "https://www.limassolmarina.com/whats-on",
    status: "active",
    nextActionEn: "None.",
    nextActionRu: "Ничего.",
    automated: true,
  },
  {
    source: "limassol_agora",
    url: "https://www.limassolagora.com/event-list",
    status: "active",
    nextActionEn: "None. Currently nothing upcoming is published by the venue.",
    nextActionRu: "Ничего. Сейчас у площадки нет предстоящих событий.",
    automated: true,
  },
  {
    source: "kesh_limassol",
    url: "https://www.keshlimassol.com/events",
    status: "active",
    nextActionEn: "None. Currently nothing upcoming is published by the venue.",
    nextActionRu: "Ничего. Сейчас у площадки нет предстоящих событий.",
    automated: true,
  },
  {
    source: "ticketmaster",
    url: "https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/",
    status: "missing_api_key",
    nextActionEn: "Add the TICKETMASTER_API_KEY secret. No code change needed afterwards.",
    nextActionRu: "Добавить секрет TICKETMASTER_API_KEY. Изменения кода не требуются.",
    automated: true,
  },
  {
    source: "etko",
    url: "https://etkocyprus.com/events",
    status: "active",
    nextActionEn: "None. Event pages publish schema.org data; the listing page is followed.",
    nextActionRu: "Ничего. На страницах событий есть schema.org, список обходится автоматически.",
    automated: true,
  },
  {
    source: "city_of_dreams",
    url: "https://www.cityofdreamsmed.com.cy/en/whatson",
    status: "active",
    nextActionEn: "None. Public What's On cards are parsed (date and time labels).",
    nextActionRu: "Ничего. Разбираются публичные карточки What's On (дата и время).",
    automated: true,
  },
  {
    source: "rialto",
    url: "https://www.rialto.com.cy/?lang=EN",
    status: "incomplete",
    nextActionEn:
      "Ask Rialto for a calendar feed (iCal/RSS with dates). Their site publishes announcements only, with dates inside prose — not reliably machine-readable.",
    nextActionRu:
      "Запросить у Rialto календарный фид (iCal/RSS с датами). На сайте только анонсы, даты внутри текста — надёжно разобрать нельзя.",
    automated: true,
  },
  {
    source: "pattihio",
    url: "https://www.pattihio.com.cy/",
    status: "incomplete",
    nextActionEn:
      "Ask Pattihio for a calendar feed. Their calendar is rendered client-side with no public dates in the page or WordPress API.",
    nextActionRu:
      "Запросить у Pattihio календарный фид. Их календарь строится в браузере, публичных дат в странице и в WordPress API нет.",
    automated: true,
  },
  {
    source: "cyprus_sailing",
    url: "https://www.sailcyprus.org/",
    status: "incomplete",
    nextActionEn:
      "Ask the sailing club for a race calendar feed or a public page with dates. No reachable public listing with structured dates exists today.",
    nextActionRu:
      "Запросить у яхт-клуба календарь регат или публичную страницу с датами. Сейчас доступного списка со структурированными датами нет.",
    automated: false,
  },
  {
    source: "soldout_tickets",
    url: "https://www.soldoutticketbox.com/en/events",
    status: "blocked",
    nextActionEn:
      "Blocked by the site (HTTP 403). Not fetched. Needs an official API, partner feed or written permission — the block is never bypassed.",
    nextActionRu:
      "Заблокировано сайтом (HTTP 403). Не запрашивается. Нужен официальный API, партнёрский фид или письменное разрешение — блокировку не обходим.",
    automated: false,
  },
];

export type SourceCoverage = CoverageEntry & { label: string };

export const SOURCE_COVERAGE: SourceCoverage[] = ENTRIES.map((entry) => ({
  ...entry,
  label: SOURCE_LABEL[entry.source],
}));

export const SOURCE_COVERAGE_BY_ID: Record<string, SourceCoverage> = Object.fromEntries(
  SOURCE_COVERAGE.map((row) => [row.source, row]),
);

export function coverageLabel(source: string): string {
  return SOURCE_COVERAGE_BY_ID[source]?.label ?? SOURCE_LABEL[source as ExternalSource] ?? source;
}
