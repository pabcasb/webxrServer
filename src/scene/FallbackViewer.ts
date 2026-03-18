/**
 * FallbackViewer
 * Modo no-XR: orbit controls, suelo virtual, placement por click/tap.
 * Se activa automáticamente en Modo C (móvil/tablet sin AR) y Modo D (desktop).
 */

import * as THREE from 'three';
import { createLogger } from '../utils/logger';
import type { SceneManager } from './SceneManager';
import type { PlacedObjectKind } from './ObjectFactory';
import { createObject } from './ObjectFactory';

const log = createLogger('FallbackViewer');

/** Raycaster para detectar intersección con el suelo virtual */
const _raycaster = new THREE.Raycaster();
const _mouse = new THREE.Vector2();

export class FallbackViewer {
  private _scene: SceneManager;
  private _selectedKind: PlacedObjectKind = 'cube';
  private _orbitTarget = new THREE.Vector3(0, 0, 0);

  // Estado orbit simple (sin librería externa)
  private _orbitActive = false;
  private _orbitLast = new THREE.Vector2();
  private _spherical = { theta: Math.PI / 4, phi: Math.PI / 4, radius: 4 };

  private _floor: THREE.Mesh | null = null;
  private _onClickBound: (e: MouseEvent) => void;
  private _onTouchEndBound: (e: TouchEvent) => void;
  private _onMouseDownBound: (e: MouseEvent) => void;
  private _onMouseMoveBound: (e: MouseEvent) => void;
  private _onMouseUpBound: (e: MouseEvent) => void;
  private _onWheelBound: (e: WheelEvent) => void;

  constructor(scene: SceneManager) {
    this._scene = scene;

    this._onClickBound = this._onDesktopClick.bind(this);
    this._onTouchEndBound = this._onTouchEnd.bind(this);
    this._onMouseDownBound = this._onMouseDown.bind(this);
    this._onMouseMoveBound = this._onMouseMove.bind(this);
    this._onMouseUpBound = this._onMouseUp.bind(this);
    this._onWheelBound = this._onWheel.bind(this);
  }

  /** Activa el viewer: fondo, suelo, event listeners */
  activate(): void {
    log.info('FallbackViewer activado');

    // Fondo de escena oscuro para modo no-AR
    this._scene.scene.background = new THREE.Color(0x0b0f14);

    // Suelo virtual
    this._scene.addFloor();

    // Posicionar cámara con orbit inicial
    this._updateCamera();
    this._scene.scene.fog = new THREE.Fog(0x0b0f14, 10, 40);

    // Eventos
    const canvas = this._scene.renderer.domElement;
    canvas.addEventListener('click', this._onClickBound);
    canvas.addEventListener('touchend', this._onTouchEndBound, { passive: true });
    canvas.addEventListener('mousedown', this._onMouseDownBound);
    window.addEventListener('mousemove', this._onMouseMoveBound);
    window.addEventListener('mouseup', this._onMouseUpBound);
    canvas.addEventListener('wheel', this._onWheelBound, { passive: true });

    // Frame callback de actualización
    this._scene.setFallbackCallback(() => {
      // Aquí se podrían hacer animaciones por frame si fuera necesario
    });

    this._scene.startFallbackLoop();
  }

  /** Desactiva el viewer y limpia event listeners */
  deactivate(): void {
    const canvas = this._scene.renderer.domElement;
    canvas.removeEventListener('click', this._onClickBound);
    canvas.removeEventListener('touchend', this._onTouchEndBound);
    canvas.removeEventListener('mousedown', this._onMouseDownBound);
    window.removeEventListener('mousemove', this._onMouseMoveBound);
    window.removeEventListener('mouseup', this._onMouseUpBound);
    canvas.removeEventListener('wheel', this._onWheelBound);
    this._scene.stopLoop();
    this._scene.scene.background = null;
    this._scene.removeFloor();
    log.info('FallbackViewer desactivado');
  }

  setSelectedKind(kind: PlacedObjectKind): void {
    this._selectedKind = kind;
  }

  // ---------------------------------------------------------------------------
  // Click / Touch → colocar objeto sobre plano virtual
  // ---------------------------------------------------------------------------
  private _placeAtScreenPos(normalizedX: number, normalizedY: number): void {
    _mouse.set(normalizedX, normalizedY);
    _raycaster.setFromCamera(_mouse, this._scene.camera);

    // Intersectar con el plano Y=0 virtual
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const didHit = _raycaster.ray.intersectPlane(plane, hit);

    if (didHit) {
      const obj = createObject(this._selectedKind, 0.15);
      obj.mesh.position.copy(hit).add(new THREE.Vector3(0, 0.075, 0));
      this._scene.addPlacedObject(obj);
      log.debug('Objeto colocado en:', hit);
    }
  }

  private _onDesktopClick(e: MouseEvent): void {
    // Ignorar clicks que son parte de un drag orbit
    if (this._orbitActive) return;

    const canvas = this._scene.renderer.domElement;
    const nx = (e.clientX / canvas.clientWidth) * 2 - 1;
    const ny = -(e.clientY / canvas.clientHeight) * 2 + 1;
    this._placeAtScreenPos(nx, ny);
  }

  private _onTouchEnd(e: TouchEvent): void {
    if (e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    const canvas = this._scene.renderer.domElement;
    const nx = (t.clientX / canvas.clientWidth) * 2 - 1;
    const ny = -(t.clientY / canvas.clientHeight) * 2 + 1;
    this._placeAtScreenPos(nx, ny);
  }

  // ---------------------------------------------------------------------------
  // Orbit (mouse drag): rotar cámara alrededor del target
  // ---------------------------------------------------------------------------
  private _onMouseDown(e: MouseEvent): void {
    if (e.button === 0 || e.button === 2) {
      this._orbitActive = true;
      this._orbitLast.set(e.clientX, e.clientY);
    }
  }

  private _onMouseMove(e: MouseEvent): void {
    if (!this._orbitActive) return;
    const dx = e.clientX - this._orbitLast.x;
    const dy = e.clientY - this._orbitLast.y;
    this._orbitLast.set(e.clientX, e.clientY);

    this._spherical.theta -= dx * 0.005;
    this._spherical.phi = Math.max(0.05, Math.min(Math.PI * 0.48, this._spherical.phi - dy * 0.005));
    this._updateCamera();
  }

  private _onMouseUp(): void {
    // Pequeño delay para distinguir click de drag
    setTimeout(() => { this._orbitActive = false; }, 50);
  }

  private _onWheel(e: WheelEvent): void {
    this._spherical.radius = Math.max(1, Math.min(20, this._spherical.radius + e.deltaY * 0.01));
    this._updateCamera();
  }

  private _updateCamera(): void {
    const { theta, phi, radius } = this._spherical;
    const cam = this._scene.camera;
    cam.position.set(
      this._orbitTarget.x + radius * Math.sin(phi) * Math.sin(theta),
      this._orbitTarget.y + radius * Math.cos(phi),
      this._orbitTarget.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    cam.lookAt(this._orbitTarget);
  }
}
