import { useSyncExternalStore } from "react";

const subscribe = (onChange) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};
export const isOffline = () => navigator.onLine === false;

// Whether the device has no connection at all, kept current.
export const useOffline = () => useSyncExternalStore(subscribe, isOffline, () => false);
