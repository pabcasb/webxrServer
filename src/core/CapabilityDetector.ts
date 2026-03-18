import type { DeviceProfile } from './DeviceProfile';
import { DeviceProfileDetector } from './DeviceProfile';
import { createLogger } from '../utils/logger';

const log = createLogger('CapabilityDetector');

export interface XRCapabilities {
  webXRAvailable: boolean;
  immersiveArSupported: boolean;
  hitTestSupported: boolean;
  planeDetectionSupported: boolean;
  anchorsSupported: boolean;
}

export type RunMode = 'MODE_A_QUEST_AR' | 'MODE_B_MOBILE_AR' | 'MODE_C_MOBILE_VIEWER' | 'MODE_D_DESKTOP_VIEWER';

export interface CapabilityReport {
  device: DeviceProfile;
  xr: XRCapabilities;
  recommendedMode: RunMode;
}

async function isSessionSupported(mode: XRSessionMode): Promise<boolean> {
  if (!('xr' in navigator) || !navigator.xr) return false;
  try {
    return await navigator.xr.isSessionSupported(mode);
  } catch {
    return false;
  }
}

export class CapabilityDetector {
  static async detect(): Promise<CapabilityReport> {
    const device = DeviceProfileDetector.detect();
    const webXRAvailable = 'xr' in navigator && !!navigator.xr;
    const immersiveArSupported = await isSessionSupported('immersive-ar');

    // En WebXR no siempre se puede saber de antemano cada feature con certeza.
    // Usamos heurística basada en soporte immersive-ar + tipo de dispositivo.
    const likelyAdvancedAR = immersiveArSupported && (device.kind === 'quest' || device.kind === 'mobile' || device.kind === 'tablet');

    const xr: XRCapabilities = {
      webXRAvailable,
      immersiveArSupported,
      hitTestSupported: likelyAdvancedAR,
      planeDetectionSupported: device.kind === 'quest' && likelyAdvancedAR,
      anchorsSupported: device.kind === 'quest' && likelyAdvancedAR
    };

    let recommendedMode: RunMode;
    if (device.kind === 'quest' && immersiveArSupported) {
      recommendedMode = 'MODE_A_QUEST_AR';
    } else if ((device.kind === 'mobile' || device.kind === 'tablet') && immersiveArSupported) {
      recommendedMode = 'MODE_B_MOBILE_AR';
    } else if (device.kind === 'mobile' || device.kind === 'tablet') {
      recommendedMode = 'MODE_C_MOBILE_VIEWER';
    } else {
      recommendedMode = 'MODE_D_DESKTOP_VIEWER';
    }

    const report: CapabilityReport = {
      device,
      xr,
      recommendedMode
    };

    log.info('Capability report', report);
    return report;
  }
}
