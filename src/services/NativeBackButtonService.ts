import { App } from '@capacitor/app';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Configuration options for the back‑button handler. */
interface BackButtonHandlerOptions {
  /**
   * Called when the user presses the hardware back button and there is no
   * more browser history to navigate back to.  Typically used to show a
   * "confirm exit" dialog or to call `App.exitApp()`.
   */
  onExitRequest: () => void;
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

/**
 * Initialise the Android hardware back‑button handler.
 *
 * When pressed, the handler checks whether the web‑view history allows
 * going back.  If it does, `window.history.back()` is called.  Otherwise
 * the provided `onExitRequest` callback is invoked so the host application
 * can decide what to do (e.g. show a confirmation toast or exit).
 *
 * @param options - Handler configuration.
 * @returns A cleanup function that removes the listener.  Call this when the
 *          component unmounts or the handler is no longer needed.
 *
 * @example
 * ```ts
 * const cleanup = initBackButtonHandler({
 *   onExitRequest: () => App.exitApp(),
 * });
 *
 * // Later, when no longer needed:
 * cleanup();
 * ```
 */
export function initBackButtonHandler(
  options: BackButtonHandlerOptions,
): () => void {
  let listenerHandle: { remove: () => void } | null = null;

  // Register the listener asynchronously and store the handle for later
  // cleanup.
  const registration = App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      options.onExitRequest();
    }
  });

  // `addListener` returns a Promise<PluginListenerHandle> in Capacitor 5+.
  registration.then((handle) => {
    listenerHandle = handle;
  });

  // Return a synchronous cleanup function.
  return () => {
    if (listenerHandle) {
      listenerHandle.remove();
    } else {
      // If the listener hasn't resolved yet, wait for it and then remove.
      registration.then((handle) => handle.remove());
    }
  };
}
