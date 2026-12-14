// Client-side inspection deterrence and DOM content protection.
// Carefully preserves normal form typing, input context actions, printing, and image pasting.

const SHIELD_INSTALLED_KEY = '__fleetOpsSecurityShieldInstalled__';
const SHIELD_EVENT_NAME = 'fleet-security-shield-blocked';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('[contenteditable="true"], .allow-select'))
  ) {
    return true;
  }
  return false;
}

function isProtectedAsset(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('img, svg, canvas, video, .no-drag'));
}

function notifyBlocked(reason: string): void {
  try {
    window.dispatchEvent(
      new CustomEvent(SHIELD_EVENT_NAME, { detail: { reason } })
    );
  } catch {
    // ignore dispatch failures
  }
}

export function onSecurityShieldBlocked(
  handler: (reason: string) => void
): () => void {
  const listener = (evt: Event) => {
    const detail = (evt as CustomEvent<{ reason?: string }>).detail;
    handler(detail?.reason || 'blocked');
  };
  window.addEventListener(SHIELD_EVENT_NAME, listener);
  return () => window.removeEventListener(SHIELD_EVENT_NAME, listener);
}

export function installSecurityShield(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const win = window as unknown as Record<string, unknown>;
  if (win[SHIELD_INSTALLED_KEY]) return;
  win[SHIELD_INSTALLED_KEY] = true;

  // 1. Block right-click context menu outside editable controls
  document.addEventListener(
    'contextmenu',
    (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      notifyBlocked('contextmenu');
    },
    true
  );

  // 2. Block DevTools, View-Source, and Save-Page keyboard shortcuts
  document.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const hasCtrlOrMeta = e.ctrlKey || e.metaKey;

      // F12
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        notifyBlocked('devtools-key');
        return;
      }

      // Ctrl+Shift+I / J / C / K / E (Windows/Linux DevTools)
      if (
        e.ctrlKey &&
        e.shiftKey &&
        (key === 'i' || key === 'j' || key === 'c' || key === 'k' || key === 'e')
      ) {
        e.preventDefault();
        e.stopPropagation();
        notifyBlocked('devtools-key');
        return;
      }

      // Cmd+Option+I / J / C / U (macOS DevTools & Source)
      if (
        e.metaKey &&
        e.altKey &&
        (key === 'i' || key === 'j' || key === 'c' || key === 'u')
      ) {
        e.preventDefault();
        e.stopPropagation();
        notifyBlocked('devtools-key');
        return;
      }

      // Cmd+Shift+C (macOS element inspector)
      if (e.metaKey && e.shiftKey && key === 'c') {
        e.preventDefault();
        e.stopPropagation();
        notifyBlocked('devtools-key');
        return;
      }

      // Ctrl+U / Cmd+U (View Source) & Ctrl+S / Cmd+S (Save HTML)
      if (hasCtrlOrMeta && !e.shiftKey && !e.altKey && (key === 'u' || key === 's')) {
        e.preventDefault();
        e.stopPropagation();
        notifyBlocked('source-key');
      }
    },
    true
  );

  // 3. Prevent dragging images/SVGs/canvas assets out of the page
  document.addEventListener(
    'dragstart',
    (e: DragEvent) => {
      if (isEditableElement(e.target)) return;
      if (isProtectedAsset(e.target)) {
        e.preventDefault();
      }
    },
    true
  );

  // 4. Silence noisy inspection consoles in production builds while keeping critical errors
  if (import.meta.env.PROD) {
    const noop = () => {};
    try {
      console.log = noop;
      console.info = noop;
      console.debug = noop;
      console.table = noop;
      console.dir = noop;
    } catch {
      // ignore read-only console implementations
    }

    // 5. Top-level standalone DevTools dimension & debugger check (never runs inside iframe preview)
    const isTopLevelWindow = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    if (isTopLevelWindow) {
      let devToolsWarned = false;
      const checkViewportHeuristic = () => {
        const widthGap = Math.abs(window.outerWidth - window.innerWidth);
        const heightGap = Math.abs(window.outerHeight - window.innerHeight);
        // Ignore browser zoom or small bars; threshold > 180px typically indicates docked DevTools
        if ((widthGap > 180 || heightGap > 220) && !devToolsWarned) {
          devToolsWarned = true;
          notifyBlocked('devtools-panel');
        } else if (widthGap <= 160 && heightGap <= 180) {
          devToolsWarned = false;
        }
      };
      window.addEventListener('resize', checkViewportHeuristic, { passive: true });
    }
  }
}
