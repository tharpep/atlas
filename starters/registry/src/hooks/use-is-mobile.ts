import { useEffect, useState } from "react";

export const PHONE_QUERY =
  "(max-width: 639px), (max-height: 500px) and (pointer: coarse) and (orientation: landscape)";

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(PHONE_QUERY).matches
  );

  useEffect(() => {
    const mql = window.matchMedia(PHONE_QUERY);
    const onChange = () => setIsMobile(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}
