export type DeviceKind = 'quest' | 'mobile' | 'tablet' | 'desktop';

export interface DeviceProfile {
  kind: DeviceKind;
  userAgent: string;
  isTouch: boolean;
}

export class DeviceProfileDetector {
  static detect(userAgent = navigator.userAgent): DeviceProfile {
    const ua = userAgent.toLowerCase();
    const isQuest = ua.includes('oculusbrowser') || ua.includes('quest');
    const isIPad = /ipad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroidTablet = /android/.test(ua) && !/mobile/.test(ua);
    const isTablet = isIPad || isAndroidTablet;
    const isMobile = /iphone|ipod|android.+mobile/.test(ua);
    const isTouch = navigator.maxTouchPoints > 0;

    let kind: DeviceKind = 'desktop';

    if (isQuest) {
      kind = 'quest';
    } else if (isTablet) {
      kind = 'tablet';
    } else if (isMobile) {
      kind = 'mobile';
    }

    return {
      kind,
      userAgent,
      isTouch
    };
  }
}
