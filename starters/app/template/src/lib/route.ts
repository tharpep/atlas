import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function snapshot() {
  return window.location.hash.replace(/^#/, "") || "/";
}

export function useRoute(): string {
  return useSyncExternalStore(subscribe, snapshot);
}
