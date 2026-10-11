import { useEffect, useState } from "react";

export interface UserLocation {
  lat: number;
  lng: number;
  /** Metres. Desktop browsers often fall back to Wi-Fi/IP positioning (kilometres off). */
  accuracy: number;
}

/** Above this the fix is IP/Wi-Fi level: show it as approximate and never route from it. */
export const PRECISE_ACCURACY_METERS = 1500;

export const isPreciseLocation = (loc: UserLocation | null): loc is UserLocation =>
  !!loc && loc.accuracy <= PRECISE_ACCURACY_METERS;

const isUsable = (lat: number, lng: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180 &&
  // Null Island (0,0) is a classic "no fix" artefact, never a real position here.
  !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001);

/**
 * Live user position with its accuracy. Readings that are missing, out of range or at
 * (0,0) are dropped, and a worse reading never replaces a clearly better recent one.
 */
export function useUserLocation(enabled = true): { location: UserLocation | null; error: string | null } {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (!isUsable(latitude, longitude)) return;
        const next: UserLocation = {
          lat: latitude,
          lng: longitude,
          accuracy: Number.isFinite(accuracy) ? accuracy : Number.POSITIVE_INFINITY,
        };
        setError(null);
        setLocation((current) => {
          if (!current) return next;
          // Keep a much more accurate previous fix over a sudden coarse one.
          if (next.accuracy > current.accuracy * 3 && current.accuracy <= PRECISE_ACCURACY_METERS) return current;
          return next;
        });
      },
      (err) => {
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Bạn chưa cho phép truy cập vị trí."
            : "Chưa xác định được vị trí hiện tại.",
        );
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 5_000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [enabled]);

  return { location, error };
}
