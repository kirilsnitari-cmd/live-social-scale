import { useEffect, useState } from "react";

/**
 * Tiny pub/sub so any screen (empty states, cards) can open the central "+"
 * sheet on a specific step without threading props through the whole shell.
 */
/** "business" is not offered in the central menu — it opens from Profile → venues. */
export type CreateMode = "menu" | "live" | "event" | "import-poster" | "community" | "business";

/** Optional context a flow opens with — e.g. creating an event inside a community. */
export type CreatePreset = { communityId?: string | null; communityName?: string | null };

const listeners = new Set<(mode: CreateMode) => void>();
let pendingPreset: CreatePreset | null = null;

/** Open the create sheet, optionally jumping straight into one flow. */
export function openCreate(mode: CreateMode = "menu", preset?: CreatePreset) {
  pendingPreset = preset ?? null;
  listeners.forEach((listener) => listener(mode));
}

/** Used once by the bottom navigation, which owns the sheet instance. */
export function useCreateLauncher() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<CreateMode>("menu");
  const [presetCommunityId, setPresetCommunityId] = useState<string | null>(null);
  const [presetCommunityName, setPresetCommunityName] = useState<string | null>(null);
  // A counter forces the sheet to re-seed its mode even if it is already open.
  const [requestId, setRequestId] = useState(0);

  useEffect(() => {
    const listener = (next: CreateMode) => {
      setMode(next);
      setPresetCommunityId(pendingPreset?.communityId ?? null);
      setPresetCommunityName(pendingPreset?.communityName ?? null);
      pendingPreset = null;
      setRequestId((id) => id + 1);
      setOpen(true);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  /**
   * Opening the "+" from a community surface must keep that community context
   * end to end, so the caller passes it in instead of it being cleared here.
   */
  const openMenu = (preset?: CreatePreset) => {
    setMode("menu");
    setPresetCommunityId(preset?.communityId ?? null);
    setPresetCommunityName(preset?.communityName ?? null);
    setRequestId((id) => id + 1);
    setOpen(true);
  };

  return { open, setOpen, mode, requestId, openMenu, presetCommunityId, presetCommunityName };
}
