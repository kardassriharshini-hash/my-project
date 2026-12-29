export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function showBrowserNotification(title: string, body: string, tag?: string, onClickUrl?: string) {
  if (!isBrowserNotificationSupported() || window.Notification.permission !== 'granted') return;
  try {
    const n = new window.Notification(title, {
      body,
      tag,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
    });
    n.onclick = () => {
      window.focus();
      if (onClickUrl) {
        window.location.href = onClickUrl;
      }
      n.close();
    };
  } catch {
    // ignore browser notification errors
  }
}
