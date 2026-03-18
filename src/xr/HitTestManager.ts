/**
 * HitTestManager
 * Encapsula la API de hit-test de WebXR para posicionar el reticle
 * y obtener poses de placement sobre superficies del mundo real.
 *
 * Si hit-test no está disponible, el módulo se desactiva en silencio.
 */

import * as THREE from 'three';
import { createLogger } from '../utils/logger';
import type { SceneManager } from '../scene/SceneManager';

const log = createLogger('HitTestManager');

export class HitTestManager {
  private _scene: SceneManager;
  private _hitTestSource: XRHitTestSource | null = null;
  private _available = false;

  // Última pose de hit-test válida
  private _lastHitMatrix = new THREE.Matrix4();
  private _lastHitValid = false;

  constructor(scene: SceneManager) {
    this._scene = scene;
  }

  get available(): boolean { return this._available; }
  get lastHitValid(): boolean { return this._lastHitValid; }
  get lastHitMatrix(): THREE.Matrix4 { return this._lastHitMatrix; }

  /** Inicializa el hit-test source. Se debe llamar con la sesión activa. */
  async init(session: XRSession, referenceSpace: XRReferenceSpace): Promise<void> {
    if (typeof (session as unknown as { requestHitTestSource?: unknown }).requestHitTestSource !== 'function') {
      log.warn('requestHitTestSource no disponible');
      this._available = false;
      return;
    }

    try {
      // Usamos el viewer space (el visor/cámara) como origen del ray
      const viewerSpace = await session.requestReferenceSpace('viewer');
      this._hitTestSource = await (session as unknown as {
        requestHitTestSource: (opts: { space: XRSpace }) => Promise<XRHitTestSource>
      }).requestHitTestSource({ space: viewerSpace });
      this._available = true;
      log.info('HitTestSource creado');
    } catch (err) {
      log.warn('No se pudo crear HitTestSource:', err);
      this._available = false;
    }
  }

  /**
   * Actualiza el reticle en cada frame XR.
   * Debe llamarse desde el onFrame con el XRFrame actual.
   */
  update(frame: XRFrame, referenceSpace: XRReferenceSpace): void {
    if (!this._available || !this._hitTestSource) {
      this._scene.reticle.visible = false;
      this._lastHitValid = false;
      return;
    }

    const hitResults = frame.getHitTestResults(this._hitTestSource);

    if (hitResults.length > 0) {
      const hit = hitResults[0];
      const pose = hit.getPose(referenceSpace);

      if (pose) {
        this._scene.reticle.visible = true;
        this._lastHitMatrix.fromArray(pose.transform.matrix);
        this._scene.reticle.matrix.copy(this._lastHitMatrix);
        this._lastHitValid = true;
        return;
      }
    }

    this._scene.reticle.visible = false;
    this._lastHitValid = false;
  }

  /** Devuelve la posición 3D del último hit válido, o null si no hay */
  getHitPosition(): THREE.Vector3 | null {
    if (!this._lastHitValid) return null;
    const pos = new THREE.Vector3();
    pos.setFromMatrixPosition(this._lastHitMatrix);
    return pos;
  }

  /** Devuelve la rotación del último hit válido, o null si no hay */
  getHitQuaternion(): THREE.Quaternion | null {
    if (!this._lastHitValid) return null;
    const q = new THREE.Quaternion();
    q.setFromRotationMatrix(this._lastHitMatrix);
    return q;
  }

  /** Limpia el hit-test source (llamar al terminar la sesión) */
  dispose(): void {
    if (this._hitTestSource) {
      try {
        this._hitTestSource.cancel();
      } catch { /* ya cancelado */ }
      this._hitTestSource = null;
    }
    this._available = false;
    this._lastHitValid = false;
    log.info('HitTestManager disposed');
  }
}
