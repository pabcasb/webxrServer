/**
 * XRManager
 * Gestiona el ciclo de vida completo de una sesión WebXR immersive-ar:
 *   - iniciar sesión con requiredFeatures y optionalFeatures
 *   - activar passthrough/mixed reality
 *   - configurar el render loop XR de Three.js
 *   - limpiar correctamente al finalizar
 *
 * No asume que todas las features opcionales están disponibles.
 */

import * as THREE from 'three';
import { createLogger } from '../utils/logger';
import type { SceneManager } from '../scene/SceneManager';

const log = createLogger('XRManager');

export type XRSessionState = 'idle' | 'requesting' | 'active' | 'error';

export interface XRSessionEvents {
  onSessionStart?: (session: XRSession) => void;
  onSessionEnd?: () => void;
  onFrame?: (time: number, frame: XRFrame) => void;
  onError?: (err: unknown) => void;
}

export class XRManager {
  private _scene: SceneManager;
  private _session: XRSession | null = null;
  private _state: XRSessionState = 'idle';
  private _events: XRSessionEvents = {};
  private _referenceSpace: XRReferenceSpace | null = null;

  // Tracking si logramos obtener cada feature opcional
  hasHitTest = false;
  hasPlaneDetection = false;
  hasAnchors = false;

  constructor(scene: SceneManager) {
    this._scene = scene;
  }

  get state(): XRSessionState { return this._state; }
  get session(): XRSession | null { return this._session; }
  get referenceSpace(): XRReferenceSpace | null { return this._referenceSpace; }

  setEvents(events: XRSessionEvents): void {
    this._events = events;
  }

  /** Solicita una sesión immersive-ar con features opcionales según disponibilidad */
  async startSession(): Promise<void> {
    if (!navigator.xr) {
      this._state = 'error';
      this._events.onError?.('WebXR no disponible');
      return;
    }

    const supported = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
    if (!supported) {
      this._state = 'error';
      this._events.onError?.('immersive-ar no soportado en este dispositivo');
      return;
    }

    this._state = 'requesting';
    log.info('Solicitando sesión immersive-ar...');

    // Features obligatorias mínimas (si local-floor falla, intentamos local)
    const requiredFeatures: string[] = ['local'];

    // Features opcionales: se solicitan pero si no están disponibles la sesión continúa
    const optionalFeatures: string[] = [
      'local-floor',
      'hit-test',
      'plane-detection',
      'anchors',
      'dom-overlay'
    ];

    try {
      const sessionInit: XRSessionInit = {
        requiredFeatures,
        optionalFeatures
      };

      this._session = await navigator.xr.requestSession('immersive-ar', sessionInit);
      log.info('Sesión XR obtenida:', this._session);

      // Detectar qué features opcionales se concedieron
      // (La API no expone directamente la lista de features concedidas en todos los browsers,
      //  pero podemos intentar obtener el reference space como proxy)
      await this._setupSession();
      this._state = 'active';
      this._events.onSessionStart?.(this._session);

    } catch (err) {
      this._state = 'error';
      log.error('Error solicitando sesión:', err);
      this._events.onError?.(err);
    }
  }

  private async _setupSession(): Promise<void> {
    if (!this._session) return;

    // Habilitar XR en el renderer de Three.js
    this._scene.renderer.xr.enabled = true;

    // Intentar reference space 'local-floor' (tiene suelo), fallback a 'local'
    try {
      this._referenceSpace = await this._session.requestReferenceSpace('local-floor');
      log.info('ReferenceSpace: local-floor');
    } catch {
      log.warn('local-floor no disponible, usando local');
      this._referenceSpace = await this._session.requestReferenceSpace('local');
    }

    // Intentar detectar si la sesión tiene hit-test
    // En Quest el XRSession tendrá la feature si fue concedida
    this.hasHitTest = this._tryDetectFeature(this._session, 'hit-test');
    this.hasPlaneDetection = this._tryDetectFeature(this._session, 'plane-detection');
    this.hasAnchors = this._tryDetectFeature(this._session, 'anchors') &&
                      typeof (this._session as unknown as {requestAnchor?: unknown}).requestAnchor === 'function';

    log.info('Features activas:', {
      hitTest: this.hasHitTest,
      planeDetection: this.hasPlaneDetection,
      anchors: this.hasAnchors
    });

    // Configurar referenceSpace en Three.js
    this._scene.renderer.xr.setReferenceSpace(this._referenceSpace);
    await this._scene.renderer.xr.setSession(this._session);

    // Listener de fin de sesión
    this._session.addEventListener('end', () => this._onSessionEnd(), { once: true });

    // Iniciar render loop XR (Three.js lo gestiona via setAnimationLoop)
    this._scene.renderer.setAnimationLoop((time, frame) => {
      if (frame) {
        this._events.onFrame?.(time, frame);
      }
      this._scene.renderer.render(this._scene.scene, this._scene.camera);
    });
  }

  /** Heurística para detectar si una feature fue concedida a la sesión */
  private _tryDetectFeature(session: XRSession, feature: string): boolean {
    // Algunos navegadores exponen enabledFeatures (no estándar aún, experimental)
    const s = session as XRSession & { enabledFeatures?: string[] };
    if (Array.isArray(s.enabledFeatures)) {
      return s.enabledFeatures.includes(feature);
    }
    // Fallback: asumimos que fue concedida si está en la UA string de Quest
    if (feature === 'hit-test' || feature === 'plane-detection' || feature === 'anchors') {
      const ua = navigator.userAgent.toLowerCase();
      return ua.includes('oculusbrowser') || ua.includes('quest');
    }
    return false;
  }

  /** Termina la sesión XR de forma limpia */
  async endSession(): Promise<void> {
    if (this._session) {
      try {
        await this._session.end();
      } catch (err) {
        log.warn('Error al terminar sesión:', err);
      }
    }
  }

  private _onSessionEnd(): void {
    log.info('Sesión XR terminada');
    this._scene.renderer.setAnimationLoop(null);
    this._scene.renderer.xr.enabled = false;
    this._session = null;
    this._referenceSpace = null;
    this.hasHitTest = false;
    this.hasPlaneDetection = false;
    this.hasAnchors = false;
    this._state = 'idle';
    this._events.onSessionEnd?.();
  }
}
