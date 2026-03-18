/**
 * AnchorManager
 * Gestiona la creación y seguimiento de anchors de WebXR.
 * Permite fijar objetos 3D al espacio físico con estabilidad espacial.
 *
 * Si anchors no está disponible, los objetos se colocan en poses temporales
 * sin estabilidad espacial, pero sin romper el flujo de la app.
 */

import * as THREE from 'three';
import { createLogger } from '../utils/logger';
import type { SceneManager } from '../scene/SceneManager';
import type { PlacedObject } from '../scene/ObjectFactory';

const log = createLogger('AnchorManager');

// Tipos experimentales de anchors (no están en el dom-lib estándar)
interface XRAnchor {
  anchorSpace: XRSpace;
  delete(): void;
}

interface XRFrameWithAnchors extends XRFrame {
  trackedAnchors?: Set<XRAnchor>;
}

interface XRSessionWithAnchors extends XRSession {
  createAnchor?(
    pose: XRRigidTransform,
    space: XRSpace
  ): Promise<XRAnchor>;
}

/** Par anchor ↔ objeto 3D */
interface AnchorBinding {
  anchor: XRAnchor;
  object: PlacedObject;
}

export class AnchorManager {
  private _scene: SceneManager;
  private _bindings: AnchorBinding[] = [];
  private _available = false;

  constructor(scene: SceneManager) {
    this._scene = scene;
  }

  get available(): boolean { return this._available; }
  get anchorCount(): number { return this._bindings.length; }

  setAvailable(available: boolean): void {
    this._available = available;
  }

  /**
   * Crea un anchor en la pose dada y lo asocia al objeto.
   * Si anchors no están disponibles, coloca el objeto sin anchor.
   */
  async createAnchorForObject(
    session: XRSession,
    referenceSpace: XRReferenceSpace,
    position: THREE.Vector3,
    quaternion: THREE.Quaternion,
    object: PlacedObject
  ): Promise<void> {
    // Aplicar posición y rotación al mesh independientemente de si hay anchor
    object.mesh.position.copy(position);
    object.mesh.quaternion.copy(quaternion);
    this._scene.addPlacedObject(object);

    if (!this._available) {
      log.info('Anchors no disponibles, objeto colocado sin anchor');
      return;
    }

    const sess = session as XRSessionWithAnchors;
    if (typeof sess.createAnchor !== 'function') {
      log.warn('session.createAnchor no existe');
      this._available = false;
      return;
    }

    try {
      const transform = new XRRigidTransform(
        { x: position.x, y: position.y, z: position.z, w: 1 },
        { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w }
      );
      const anchor = await sess.createAnchor!(transform, referenceSpace);
      object.anchorId = String(this._bindings.length);
      this._bindings.push({ anchor, object });
      log.info('Anchor creado. Total:', this._bindings.length);
    } catch (err) {
      log.warn('Error creando anchor:', err);
      // El objeto ya está en escena, solo pierde estabilidad espacial
    }
  }

  /**
   * Actualiza las poses de los objetos anclados en cada frame.
   * Esto es lo que da estabilidad espacial al contenido AR.
   */
  update(frame: XRFrame, referenceSpace: XRReferenceSpace): void {
    if (!this._available || this._bindings.length === 0) return;

    const f = frame as XRFrameWithAnchors;

    for (const binding of this._bindings) {
      // Verificar que el anchor sigue siendo rastreado
      if (f.trackedAnchors && !f.trackedAnchors.has(binding.anchor)) {
        log.debug('Anchor no rastreado en este frame');
        continue;
      }

      const pose = frame.getPose(binding.anchor.anchorSpace, referenceSpace);
      if (pose) {
        const m = pose.transform.matrix;
        // Extraer posición y rotación del transform matrix
        binding.object.mesh.position.set(m[12], m[13], m[14]);
        const mat3 = new THREE.Matrix4().fromArray(m);
        binding.object.mesh.quaternion.setFromRotationMatrix(mat3);
      }
    }
  }

  /** Elimina todos los anchors (llamar al terminar la sesión) */
  disposeAll(): void {
    for (const binding of this._bindings) {
      try {
        binding.anchor.delete();
      } catch { /* puede fallar si la sesión ya terminó */ }
    }
    this._bindings.length = 0;
    this._available = false;
    log.info('AnchorManager disposed');
  }
}
