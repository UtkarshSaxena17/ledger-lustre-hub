import { useState, useEffect, useCallback } from 'react';
import {
  checkLocationPermission,
  requestLocationPermission,
  getCurrentPosition,
  LocationRecord,
} from '@/services/NativeLocationService';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** localStorage key used to persist location history across sessions. */
const STORAGE_KEY = 'location_history';

/** Maximum number of location records kept in state / localStorage. */
const MAX_LOCATIONS = 5;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * React hook that wraps the NativeLocationService to provide location
 * tracking with permission management and a persisted history.
 *
 * - Checks permission automatically on mount.
 * - Restores previously captured locations from localStorage.
 * - Exposes helpers to capture the current position and request permission.
 *
 * @returns An object containing location history, current location,
 *          permission / loading state, and action helpers.
 */
export function useLocationTracker() {
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [currentLocation, setCurrentLocation] = useState<LocationRecord | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------

  /** Persist location history to localStorage (fire‑and‑forget). */
  const persistLocations = useCallback((locs: LocationRecord[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(locs));
    } catch {
      // Storage quota exceeded or unavailable — silently ignore.
    }
  }, []);

  /** Load location history from localStorage. */
  const loadLocations = useCallback((): LocationRecord[] => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: LocationRecord[] = JSON.parse(raw);
        return parsed.slice(0, MAX_LOCATIONS);
      }
    } catch {
      // Corrupted data — start fresh.
    }
    return [];
  }, []);

  // -----------------------------------------------------------------------
  // Actions
  // -----------------------------------------------------------------------

  /**
   * Capture the device's current position, prepend it to the history
   * (capped at 5 entries), and persist to localStorage.
   */
  const captureLocation = useCallback(async () => {
    setIsLoading(true);

    try {
      const position = await getCurrentPosition();

      if (position) {
        setCurrentLocation(position);

        setLocations((prev) => {
          const updated = [position, ...prev].slice(0, MAX_LOCATIONS);
          // Persist in the next microtask to avoid blocking the render.
          Promise.resolve().then(() => persistLocations(updated));
          return updated;
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [persistLocations]);

  /**
   * Request location permission from the user.  If granted, an initial
   * position capture is performed automatically.
   */
  const requestPermission = useCallback(async () => {
    const granted = await requestLocationPermission();
    setPermissionGranted(granted);

    if (granted) {
      await captureLocation();
    }
  }, [captureLocation]);

  // -----------------------------------------------------------------------
  // Mount: check permission & restore state
  // -----------------------------------------------------------------------

  useEffect(() => {
    (async () => {
      // Restore previously captured locations.
      const stored = loadLocations();
      if (stored.length > 0) {
        setLocations(stored);
        setCurrentLocation(stored[0]);
      }

      // Check existing permission.
      const granted = await checkLocationPermission();
      setPermissionGranted(granted);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  return {
    /** History of captured locations (max 5, newest first). */
    locations,
    /** The most recently captured location, or `null`. */
    currentLocation,
    /** Whether location permission has been granted. */
    permissionGranted,
    /** Whether a location capture is currently in progress. */
    isLoading,
    /** Capture the current device position and add it to history. */
    captureLocation,
    /** Request location permission (auto‑captures if granted). */
    requestPermission,
  } as const;
}
