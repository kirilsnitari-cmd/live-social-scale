import type { ExternalEvent } from "@/lib/external-events";
import type { ImportedEventDraft } from "@/lib/event-import";

/** A company has its own meeting point/time; never inherit an approximate pin. */
export function companyDraft(
  event: Pick<ExternalEvent, "title">,
  prefix: string,
): ImportedEventDraft {
  return {
    name: `${prefix}: ${event.title}`.slice(0, 80),
    description: "",
    place: "",
    startsAt: "",
    endsAt: "",
  };
}

export function externalEventEnd(event: Pick<ExternalEvent, "starts_at" | "ends_at">): number {
  return event.ends_at
    ? new Date(event.ends_at).getTime()
    : new Date(event.starts_at).getTime() + 2 * 60 * 60 * 1000;
}

export function validCompanyStart(
  event: Pick<ExternalEvent, "starts_at" | "ends_at">,
  meetingStart: Date,
  now = Date.now(),
): boolean {
  const end = externalEventEnd(event);
  return (
    Number.isFinite(end) &&
    end > now &&
    meetingStart.getTime() > now &&
    meetingStart.getTime() < end
  );
}

export function companyAuthRedirect(externalId: string): string {
  return `/x/${externalId}?company=create`;
}
