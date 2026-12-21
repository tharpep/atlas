import { useEffect } from "react";

/** Runs `load` now, every `ms` while the page is visible, and whenever it becomes visible again. */
export function useVisiblePoll(load: () => void, ms: number) {
  useEffect(() => {
    load();
    const id = setInterval(() => !document.hidden && load(), ms);
    const onVisible = () => !document.hidden && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, ms]);
}
