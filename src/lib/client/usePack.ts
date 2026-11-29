// Loads a lecture's study pack for the games: the copy saved on this device first, so they work
// offline, else from the server (and then saved for next time).

import { useEffect, useState } from "react";
import type { StudyPack } from "@/shared/contract";
import { getStudyPack } from "./api";
import { cachePack, getCachedPack } from "./identity";

/** The pack: `undefined` while loading, `null` when it can't be found here or online. */
export function usePack(lectureId: string): StudyPack | null | undefined {
  const [pack, setPack] = useState<StudyPack | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    const saved = getCachedPack(lectureId);
    if (saved) {
      // localStorage is only readable after mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPack(saved);
      return;
    }
    getStudyPack(lectureId)
      .then((p) => {
        if (!active) return;
        if (p) cachePack(p);
        setPack(p);
      })
      .catch(() => active && setPack(null));
    return () => {
      active = false;
    };
  }, [lectureId]);
  return pack;
}
