// Riconoscimento della piattaforma (web, PWA installata, iPhone, app Android Capacitor).
export const isNative = () => !!window.Capacitor?.isNativePlatform?.();
export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function platform() {
  if (isNative()) return window.Capacitor.getPlatform() === 'ios' ? 'ios-app' : 'android';
  return isIos() ? 'ios-safari' : 'web';
}
