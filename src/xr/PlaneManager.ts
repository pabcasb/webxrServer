/**
 * PlaneManager
 * Detecta y visualiza los planos del entorno usando la API plane-detection de WebXR.
 * Si la API no está disponible, el módulo se desactiva sin errores.
 *
 * Visualización: wireframe de polígono + grilla opcional.
 */

import * as THREE from 'three';
import { createLogger } from '../utils/logger';
import type { SceneManager } from '../scene/SceneManager';

const log = createLogger('PlaneManager');

// Tipos experimentales de WebXR Planes (no estándar en todos los navegadores)
type XRPlaneSet = Set<XRPlane>;
type XRPlaneOrientation = 'horizontal' | 'vertical';

interface XRPlane {
  orientation: XRPlaneOrientation;
  polygon: DOMPointReadOnly[];
  planeSpace: XRSpace;
  lastChangedTime: number;
}

interface XRFrameWithPlanes extends XRFrame {
  detectedPlanes?: XRPlaneSet;
}

/** Datos internos de un plano trazado */
interface TrackedPlane {
  plane: XRPlane;
  mesh: THREE.LineLoop;
  lastChangedTime: number;
}

export class PlaneManager {
  private _scene: SceneManager;
  private _tracked = new Map<XRPlane, TrackedPlane>();
  private _available = false;

  constructor(scene: SceneManager) {
    this._scene = scene;
  }

  get available(): boolean { return this._available; }
  get planeCount(): number { return this._tracked.size; }

  /** Activa el módulo si detectamos soporte de plane-detection */
  setAvailable(available: boolean): void {
    this._available = available;
  }

  /**
   * Actualizar planos en cada frame XR.
   * Comparamos los planos activos con los cacheados y actualizamos o creamos meshes.
   */
  update(frame: XRFrame, referenceSpace: XRReferenceSpace): void {
    if (!this._available) return;

    const f = frame as XRFrameWithPlanes;
    if (!f.detectedPlanes) {
      this._available = false;
      return;
    }

    const activePlanes = f.detectedPlanes;

    // Eliminar planos que ya no están activos
    for (const [plane, tracked] of this._tracked) {
      if (!activePlanes.has(plane)) {
        this._scene.scene.remove(tracked.mesh);
        this._disposeMesh(tracked.mesh);
        this._tracked.delete(plane);
      }
    }

    // Añadir o actualizar planos activos
    for (const plane of activePlanes) {
      const pose = frame.getPose(plane.planeSpace, referenceSpace);
      if (!pose) continue;

      const existing = this._tracked.get(plane);

      if (!existing) {
        // Plano nuevo: crear mesh
        const mesh = this._buildPlaneMesh(plane);
        this._applyPose(mesh, pose);
        this._scene.scene.add(mesh);
        this._tracked.set(plane, {
          plane,
          mesh,
          lastChangedTime: plane.lastChangedTime
        });
        log.debug('Plano añadido. Orientación:', plane.orientation);
      } else {
        // Actualizar posición/rotación siempre; reconstruir polígono si cambió
        this._applyPose(existing.mesh, pose);

        if (existing.lastChangedTime !== plane.lastChangedTime) {
          this._rebuildPlaneMesh(existing.mesh, plane);
          existing.lastChangedTime = plane.lastChangedTime;
          log.debug('Plano actualizado');
        }
      }
    }
  }

  /** Elimina todos los planos de la escena (al finalizar la sesión) */
  disposeAll(): void {
    for (const tracked of this._tracked.values()) {
      this._scene.scene.remove(tracked.mesh);
      this._disposeMesh(tracked.mesh);
    }
    this._tracked.clear();
    this._available = false;
    log.info('PlaneManager disposed');
  }

  // ---------------------------------------------------------------------------
  // Helpers internos
  // ---------------------------------------------------------------------------

  private _buildPlaneMesh(plane: XRPlane): THREE.LineLoop {
    const points = plane.polygon.map(p => new THREE.Vector3(p.x, p.y, p.z));
    const geo = new THREE.BufferGeometry().setFromPoints(points);

    const color = plane.orientation === 'horizontal' ? 0x59d185 : 0xf6c453;
    const mat = new THREE.LineBasicMaterial({ color, linewidth: 2 });
    const mesh = new THREE.LineLoop(geo, mat);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  private _rebuildPlaneMesh(mesh: THREE.LineLoop, plane: XRPlane): void {
    const points = plane.polygon.map(p => new THREE.Vector3(p.x, p.y, p.z));
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    mesh.geometry.dispose();
    mesh.geometry = geo;
  }

  private _applyPose(mesh: THREE.Object3D, pose: XRPose): void {
    const m = pose.transform.matrix;
    mesh.matrix.set(
      m[0], m[4], m[8],  m[12],
      m[1], m[5], m[9],  m[13],
      m[2], m[6], m[10], m[14],
      m[3], m[7], m[11], m[15]
    );
  }

  private _disposeMesh(mesh: THREE.LineLoop): void {
    mesh.geometry.dispose();
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(m => m.dispose());
    } else {
      (mesh.material as THREE.Material).dispose();
    }
  }
}
