import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PWAEnvironmentState {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInAppBrowser: boolean;
  inAppName: string;
  install: () => Promise<boolean>;
}

function detectInAppBrowser(ua: string): { isInApp: boolean; appName: string } {
  if (/whatsapp/i.test(ua)) return { isInApp: true, appName: 'WhatsApp' };
  if (/fbav|fban|fb_iab/i.test(ua)) return { isInApp: true, appName: 'Facebook' };
  if (/messenger/i.test(ua)) return { isInApp: true, appName: 'Messenger' };
  if (/instagram/i.test(ua)) return { isInApp: true, appName: 'Instagram' };
  if (/snapchat/i.test(ua)) return { isInApp: true, appName: 'Snapchat' };
  if (/tiktok|bytedance/i.test(ua)) return { isInApp: true, appName: 'TikTok' };
  if (/line\//i.test(ua)) return { isInApp: true, appName: 'Line' };
  if (/; wv\)/i.test(ua)) return { isInApp: true, appName: 'In-App Browser' };
  return { isInApp: false, appName: '' };
}

export function usePWAInstall(): PWAEnvironmentState {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [inAppName, setInAppName] = useState('');

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent || '';
    const lowerUa = ua.toLowerCase();
    const ios =
      /iphone|ipad|ipod/.test(lowerUa) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /android/.test(lowerUa);
    setIsIOS(ios);
    setIsAndroid(android);

    const inApp = detectInAppBrowser(ua);
    setIsInAppBrowser(inApp.isInApp);
    setInAppName(inApp.appName);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    inAppName,
    install,
  };
}
