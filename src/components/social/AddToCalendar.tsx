/**
 * "Add to calendar" — one component for events and confirmed personal meetings.
 *
 * Two cheap paths, no OAuth: a Google Calendar template URL and a universal
 * `.ics` download that Apple Calendar and Outlook both import. Once the user
 * has exported an entry we stop presenting it as a pending step and show a
 * quiet t("addToCalendar.k1") state instead.
 */
import { useState } from "react";
import { CalendarPlus, Check, CalendarDays, Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  downloadIcs,
  googleCalendarUrl,
  isInCalendar,
  markInCalendar,
  type CalendarPayload,
} from "@/lib/calendar";
import { useI18n } from "@/i18n";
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
  variant?: "glass" | "social" | "live" | "outline" | "ghost";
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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* One stable pill: the icon and the label always live inside the same
            button, before and after a successful export. */}
        <Button
          variant={variant}
          size={size === "icon" ? undefined : size}
          className={cn("min-w-0 max-w-full", className)}
        >
          {added ? (
            <>
              <Check className="text-social size-4 shrink-0" aria-hidden />
              <span className="truncate">{t("calendar.added")}</span>
            </>
          ) : (
            <>
              <CalendarPlus className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{label ?? t("calendar.add")}</span>
            </>
          )}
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
