import { useCallback, useState } from "react";
import { readPref, writePref } from "@/shared/lib/prefs";

export const usePref = (key: string, fallback: boolean) => {
  const [value, setValue] = useState(() => readPref(key, fallback));
  const update = useCallback(
    (next: boolean) => {
      writePref(key, next);
      setValue(next);
    },
    [key],
  );
  return [value, update] as const;
};
