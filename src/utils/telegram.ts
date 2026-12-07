import WebApp from '@twa-dev/sdk';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: typeof WebApp & {
        disableVerticalSwipes?: () => void;
      };
    };
  }
}

export type HapticImpactStyle = 'light' | 'medium' | 'heavy';
export type HapticNotificationType = 'error' | 'success' | 'warning';

function getSafeWebApp() {
  if (typeof window === 'undefined') return null;
  try {
    // Prefer @twa-dev/sdk if Telegram environment is present, or fallback to window.Telegram.WebApp
    if (window.Telegram?.WebApp) {
      return window.Telegram.WebApp;
    }
    return WebApp;
  } catch {
    return null;
  }
}

export function initTelegram(): void {
  const tg = getSafeWebApp();
  if (!tg) return;

  try {
    tg.ready();
    tg.expand();
  } catch {
    // Ignore outside Telegram
  }

  try {
    tg.setHeaderColor?.('#0F172A');
    tg.setBackgroundColor?.('#0F172A');
  } catch {
    // Older Telegram clients may not support color methods
  }

  try {
    // Prevent accidental swipe-to-close while playing on iOS Telegram WebApp
    window.Telegram?.WebApp?.disableVerticalSwipes?.();
    const anyTg = tg as unknown as { disableVerticalSwipes?: () => void };
    anyTg.disableVerticalSwipes?.();
  } catch {
    // Ignore if unsupported
  }
}

export function getUserFirstName(): string {
  const tg = getSafeWebApp();
  try {
    const firstName = tg?.initDataUnsafe?.user?.first_name;
    if (firstName && firstName.trim().length > 0) {
      return firstName.trim();
    }
  } catch {
    // Fallback
  }
  return 'Игрок';
}

export function hapticImpact(style: HapticImpactStyle = 'light'): void {
  const tg = getSafeWebApp();
  try {
    tg?.HapticFeedback?.impactOccurred?.(style);
  } catch {
    // Ignore in browser preview
  }
}

export function hapticNotification(type: HapticNotificationType = 'error'): void {
  const tg = getSafeWebApp();
  try {
    tg?.HapticFeedback?.notificationOccurred?.(type);
  } catch {
    // Ignore in browser preview
  }
}

export function bindBackButton(onBack: () => void): () => void {
  const tg = getSafeWebApp();
  if (!tg?.BackButton) return () => {};

  try {
    tg.BackButton.show();
    tg.BackButton.onClick(onBack);
  } catch {
    return () => {};
  }

  return () => {
    try {
      tg.BackButton.offClick(onBack);
      tg.BackButton.hide();
    } catch {
      // Ignore cleanup errors
    }
  };
}
