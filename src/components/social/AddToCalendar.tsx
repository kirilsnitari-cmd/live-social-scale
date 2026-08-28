/**
 * "Add to calendar" — one component for events and confirmed personal meetings.
 *
 * Two cheap paths, no OAuth: a Google Calendar template URL and a universal
 * `.ics` download that Apple Calendar and Outlook both import. Once the user
 * has exported an entry we stop presenting it as a pending step and show a
 * quiet "В календаре" state instead.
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
import { cn } from "@/lib/utils";

export function AddToCalendar({
  payload,
  uid,
  className,
  variant = "glass",
  size,
  label = "В календарь",
}: {
  payload: CalendarPayload;
  /** Stable id (event or meeting) — also the ICS UID and the "added" marker. */
  uid: string;
  className?: string;
  variant?: "glass" | "social" | "live" | "outline";
  size?: "sm" | "lg" | "icon";
  label?: string;
}) {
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
        <Button variant={variant} size={size} className={cn(className)}>
          {added ? (
            <>
              <Check className="size-4 text-social" aria-hidden /> В календаре
            </>
          ) : (
            <>
              <CalendarPlus className="size-4" aria-hidden /> {label}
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
          <CalendarDays className="size-4" aria-hidden /> Google Календарь
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            if (downloadIcs(payload, `${uid}@livesocial.app`)) {
              remember();
              toast.success("Файл календаря скачан");
            } else {
              toast.error("Не удалось создать файл календаря");
            }
          }}
        >
          <Download className="size-4" aria-hidden /> Apple / Outlook (.ics)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
