/**
 * SceneManager
 * Configura y gestiona la escena Three.js central:
 *   - WebGLRenderer (sin WebGPU)
 *   - Cámara perspectiva
 *   - Luces básicas
 *   - Loop de render
 *
 * Usado en todos los modos: AR, viewer móvil y desktop.
 */

import * as THREE from 'three';
import { createLogger } from '../utils/logger';
import type { PlacedObject } from './ObjectFactory';
import { createReticle, createFloor } from './ObjectFactory';

const log = createLogger('SceneManager');

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  /** Reticle (anillo de placement) visible en modo AR */
  readonly reticle: THREE.Mesh;

  /** Lista de objetos colocados por el usuario */
  readonly placedObjects: PlacedObject[] = [];

  private _floor: THREE.Mesh | null = null;
  private _animFrameId = 0;
  private _xrFrameCallback: ((time: number, frame: XRFrame) => void) | null = null;
  private _fallbackCallback: ((time: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    // --- Renderer ---
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true        // Fondo transparente para passthrough AR
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // XR lo gestiona el XRManager — no activar aquí para evitar conflictos.
    // this.renderer.xr.enabled se activa desde XRManager.

    // --- Escena ---
    this.scene = new THREE.Scene();
    this.scene.background = null; // Transparente en AR, lo cambia FallbackViewer en modo viewer

    // --- Cámara ---
    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.01,
      200
    );
    this.camera.position.set(0, 1.6, 3);

    // --- Luces ---
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(4, 8, 4);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(dirLight);

    // --- Reticle ---
    this.reticle = createReticle();
    this.scene.add(this.reticle);

    // --- Resize handler ---
    window.addEventListener('resize', this._onResize.bind(this));

    log.info('SceneManager listo');
  }

  /** Añade el suelo virtual (para modos sin AR) */
  addFloor(): void {
    if (!this._floor) {
      this._floor = createFloor();
      this.scene.add(this._floor);
    }
  }

  /** Elimina el suelo virtual */
  removeFloor(): void {
    if (this._floor) {
      this.scene.remove(this._floor);
      this._floor = null;
    }
  }

  /** Registra el callback que se invoca en cada frame XR */
  setXRFrameCallback(cb: (time: number, frame: XRFrame) => void): void {
    this._xrFrameCallback = cb;
  }

  /** Registra el callback para el loop de fallback (sin XR) */
  setFallbackCallback(cb: (time: number) => void): void {
    this._fallbackCallback = cb;
  }

  /** Inicia el render loop estándar (no-XR) */
  startFallbackLoop(): void {
    log.info('Iniciando fallback render loop');
    this.renderer.setAnimationLoop((time) => {
      this._fallbackCallback?.(time);
      this.renderer.render(this.scene, this.camera);
    });
  }

  /** Detiene el render loop */
  stopLoop(): void {
    this.renderer.setAnimationLoop(null);
    cancelAnimationFrame(this._animFrameId);
    log.info('Loop detenido');
  }

  /** Agrega un objeto colocado a la escena */
  addPlacedObject(obj: PlacedObject): void {
    this.scene.add(obj.mesh);
    this.placedObjects.push(obj);
    log.debug('Objeto añadido, total:', this.placedObjects.length);
  }

  /** Elimina todos los objetos colocados */
  clearPlacedObjects(): void {
    for (const obj of this.placedObjects) {
      this.scene.remove(obj.mesh);
      obj.mesh.geometry.dispose();
      if (Array.isArray(obj.mesh.material)) {
        obj.mesh.material.forEach(m => m.dispose());
      } else {
        (obj.mesh.material as THREE.Material).dispose();
      }
    }
    this.placedObjects.length = 0;
    log.info('Objetos limpiados');
  }

  /** Libera recursos */
  dispose(): void {
    this.stopLoop();
    window.removeEventListener('resize', this._onResize.bind(this));
    this.clearPlacedObjects();
    this.renderer.dispose();
    log.info('SceneManager disposed');
  }

  private _onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
