/**
 * "Add to calendar" — one component for events and confirmed personal meetings.
 *
 * Two cheap paths, no OAuth: a Google Calendar template URL and a universal
 * `.ics` download that Apple Calendar and Outlook both import. Once the user
 * has exported an entry the very same pill switches to a quiet "added" state —
 * icon and label always stay inside the same button, so the row never grows
 * into its neighbours.
 */
import { useState } from "react";
import { CalendarPlus, CalendarCheck, CalendarDays, Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n";
import {
  downloadIcs,
  googleCalendarUrl,
  isInCalendar,
  markInCalendar,
  type CalendarPayload,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";

export function AddToCalendar({
  payload,
  uid,
  className,
  variant = "glass",
  size,
  label,
}: {
  payload: CalendarPayload;
  /** Stable id (event or meeting) — also the ICS UID and the "added" marker. */
  uid: string;
  className?: string;
  variant?: "glass" | "social" | "live" | "outline";
  size?: "sm" | "lg" | "icon";
  label?: string;
}) {
  const { t } = useI18n();
  const [added, setAdded] = useState(() => isInCalendar(uid));
  const google = googleCalendarUrl(payload);

  // Nothing to export without a valid start time — the caller shows no button.
  if (!google) return null;

  const remember = () => {
    markInCalendar(uid);
    setAdded(true);
  };

  const Icon = added ? CalendarCheck : CalendarPlus;
  const text = added ? t("calendar.added") : (label ?? t("calendar.add"));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size={size}
          aria-label={text}
          className={cn("min-w-0 justify-center", className)}
        >
          <Icon className={cn("size-4 shrink-0", added && "text-social")} aria-hidden />
          <span className="truncate">{text}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="glass">
        <DropdownMenuItem
          onSelect={() => {
            window.open(google, "_blank", "noopener,noreferrer");
            remember();
          }}
        >
          <CalendarDays className="size-4" aria-hidden /> {t("calendar.google")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            if (downloadIcs(payload, `${uid}@livesocial.app`)) {
              remember();
              toast.success(t("calendar.downloaded"));
            } else {
              toast.error(t("calendar.failed"));
            }
          }}
        >
          <Download className="size-4" aria-hidden /> {t("calendar.ics")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
