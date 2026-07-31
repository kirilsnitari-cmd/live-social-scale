import { useEffect, useState } from "react";

/**
 * Tiny pub/sub so any screen (empty states, cards) can open the central "+"
 * sheet on a specific step without threading props through the whole shell.
 */
export type CreateMode = "menu" | "live" | "meetup" | "event" | "community" | "business";

const listeners = new Set<(mode: CreateMode) => void>();

/** Open the create sheet, optionally jumping straight into one flow. */
export function openCreate(mode: CreateMode = "menu") {
  listeners.forEach((listener) => listener(mode));
}

/** Used once by the bottom navigation, which owns the sheet instance. */
export function useCreateLauncher() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<CreateMode>("menu");
  // A counter forces the sheet to re-seed its mode even if it is already open.
  const [requestId, setRequestId] = useState(0);

  useEffect(() => {
    const listener = (next: CreateMode) => {
      setMode(next);
      setRequestId((id) => id + 1);
      setOpen(true);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const openMenu = () => {
    setMode("menu");
    setRequestId((id) => id + 1);
    setOpen(true);
  };

  return { open, setOpen, mode, requestId, openMenu };
}
