/**
 * App.ts — Orquestador principal
 *
 * Coordina todos los módulos:
 *   - Detección de capacidades
 *   - UI
 *   - Escena Three.js
 *   - Sesión XR y managers opcionales
 *   - FallbackViewer para modos no-XR
 *
 * Flujo:
 *   1. Detectar capacidades → elegir modo A/B/C/D
 *   2. Mostrar UI inicial con botón contextual
 *   3. Al pulsar botón → iniciar AR o Viewer
 *   4. Loop XR: actualizar hit-test, planos, anchors
 *   5. Input: colocar objetos al hacer select/tap
 */

import { CapabilityDetector } from './CapabilityDetector';
import type { CapabilityReport } from './CapabilityDetector';
import { SceneManager } from '../scene/SceneManager';
import { FallbackViewer } from '../scene/FallbackViewer';
import { UIManager } from '../ui/UIManager';
import { XRManager } from '../xr/XRManager';
import { HitTestManager } from '../xr/HitTestManager';
import { PlaneManager } from '../xr/PlaneManager';
import { AnchorManager } from '../xr/AnchorManager';
import { InputManager } from '../xr/InputManager';
import { createObject } from '../scene/ObjectFactory';
import type { PlacedObjectKind } from '../scene/ObjectFactory';
import { createLogger } from '../utils/logger';

const log = createLogger('App');

export class App {
  private _container: HTMLElement;

  private _ui!: UIManager;
  private _scene!: SceneManager;
  private _fallback!: FallbackViewer;
  private _xr!: XRManager;
  private _hitTest!: HitTestManager;
  private _planes!: PlaneManager;
  private _anchors!: AnchorManager;
  private _input!: InputManager;

  private _report!: CapabilityReport;
  private _selectedKind: PlacedObjectKind = 'cube';

  constructor(container: HTMLElement) {
    this._container = container;
  }

  async init(): Promise<void> {
    log.info('Iniciando App...');

    // 1. UI primero para que el canvas exista antes del renderer
    this._ui = new UIManager(this._container);

    // 2. Detectar capacidades
    this._report = await CapabilityDetector.detect();
    this._ui.showCapabilities(this._report);

    // 3. Crear escena con el canvas que generó UIManager
    const canvas = this._ui.getCanvas();
    this._scene = new SceneManager(canvas);

    // 4. Crear managers XR
    this._xr      = new XRManager(this._scene);
    this._hitTest = new HitTestManager(this._scene);
    this._planes  = new PlaneManager(this._scene);
    this._anchors = new AnchorManager(this._scene);
    this._input   = new InputManager();

    // 5. FallbackViewer para modos no-XR
    this._fallback = new FallbackViewer(this._scene);

    // 6. Configurar callbacks de UI
    this._ui.setCallbacks({
      onEnterAR:      () => this._enterAR(),
      onStartViewer:  () => this._startViewer(),
      onExitAR:       () => this._xr.endSession(),
      onClearObjects: () => this._clearObjects(),
      onResetScene:   () => this._resetScene()
    });

    // 7. Mostrar botón contextual según capacidades
    this._setupInitialButton();

    log.info('App lista. Modo recomendado:', this._report.recommendedMode);
  }

  // ---------------------------------------------------------------------------
  // Configurar botón inicial
  // ---------------------------------------------------------------------------

  private _setupInitialButton(): void {
    const mode = this._report.recommendedMode;

    if (mode === 'MODE_A_QUEST_AR' || mode === 'MODE_B_MOBILE_AR') {
      this._ui.setMainButtonMode('enter-ar');
      this._ui.setStatus('Dispositivo compatible con AR. Pulsa para iniciar.');
    } else if (mode === 'MODE_C_MOBILE_VIEWER' || mode === 'MODE_D_DESKTOP_VIEWER') {
      this._ui.setMainButtonMode('start-viewer');
      this._ui.setStatus('XR no disponible. Iniciando viewer 3D.');
    } else {
      this._ui.setMainButtonMode('xr-not-supported');
      this._ui.setStatus('Este dispositivo/navegador no soporta WebXR.');
    }
  }

  // ---------------------------------------------------------------------------
  // Entrada en AR
  // ---------------------------------------------------------------------------

  private async _enterAR(): Promise<void> {
    this._ui.setStatus('Solicitando sesión AR...');
    this._ui.setMainButtonMode('exit-ar');

    this._xr.setEvents({
      onSessionStart: async (session) => {
        log.info('Sesión AR iniciada');
        this._ui.setStatus('Sesión AR activa');
        this._ui.setStatsVisible(true);

        // Adjuntar input XR
        this._input.attach(session);
        this._input.setEvents({
          onSelect: () => this._placeObjectXR()
        });

        // Inicializar hit-test
        const refSpace = this._xr.referenceSpace!;
        await this._hitTest.init(session, refSpace);

        // Configurar plane detection y anchors según disponibilidad real
        this._planes.setAvailable(this._xr.hasPlaneDetection);
        this._anchors.setAvailable(this._xr.hasAnchors);

        if (this._xr.hasPlaneDetection) {
          log.info('Plane detection habilitado');
        }
        if (this._xr.hasAnchors) {
          log.info('Anchors habilitado');
        }
      },

      onFrame: (time, frame) => {
        this._onXRFrame(time, frame);
      },

      onSessionEnd: () => {
        log.info('Sesión XR finalizada');
        this._input.detach();
        this._hitTest.dispose();
        this._planes.disposeAll();
        this._anchors.disposeAll();
        this._scene.reticle.visible = false;
        this._ui.setStatsVisible(false);
        this._ui.setPlaneCount(0);
        this._ui.setAnchorCount(0);
        this._ui.setStatus('Sesión AR terminada.');
        this._setupInitialButton();
      },

      onError: (err) => {
        log.error('Error XR:', err);
        this._ui.setStatus(`Error AR: ${String(err)}`);
        this._setupInitialButton();
      }
    });

    await this._xr.startSession();
  }

  // ---------------------------------------------------------------------------
  // Activar Viewer 3D (fallback no-XR)
  // ---------------------------------------------------------------------------

  private _startViewer(): void {
    log.info('Iniciando FallbackViewer');
    this._ui.setStatus('Viewer 3D activo. Click/tap para colocar objetos.');
    this._ui.setMainButtonMode('start-viewer');
    this._fallback.activate();
  }

  // ---------------------------------------------------------------------------
  // Loop XR frame a frame
  // ---------------------------------------------------------------------------

  private _onXRFrame(_time: number, frame: XRFrame): void {
    const refSpace = this._xr.referenceSpace;
    if (!refSpace) return;

    // Hit-test: actualizar reticle de placement
    this._hitTest.update(frame, refSpace);

    // Plane detection: actualizar visualización de planos
    this._planes.update(frame, refSpace);
    this._ui.setPlaneCount(this._planes.planeCount);

    // Anchors: mantener estabilidad espacial de objetos colocados
    this._anchors.update(frame, refSpace);
    this._ui.setAnchorCount(this._anchors.anchorCount);
  }

  // ---------------------------------------------------------------------------
  // Colocar objeto en AR via hit-test
  // ---------------------------------------------------------------------------

  private async _placeObjectXR(): Promise<void> {
    const pos = this._hitTest.getHitPosition();
    const rot = this._hitTest.getHitQuaternion();

    if (!pos) {
      log.debug('Select sin hit-test válido, ignorando');
      return;
    }

    const obj = createObject(this._selectedKind, 0.1);

    const session = this._xr.session;
    const refSpace = this._xr.referenceSpace;

    if (session && refSpace) {
      await this._anchors.createAnchorForObject(
        session,
        refSpace,
        pos,
        rot ?? obj.mesh.quaternion.clone(),
        obj
      );
    } else {
      obj.mesh.position.copy(pos);
      if (rot) obj.mesh.quaternion.copy(rot);
      this._scene.addPlacedObject(obj);
    }

    this._ui.setAnchorCount(this._anchors.anchorCount);
    log.info('Objeto colocado en AR');
  }

  // ---------------------------------------------------------------------------
  // Limpiar / Reset
  // ---------------------------------------------------------------------------

  private _clearObjects(): void {
    this._scene.clearPlacedObjects();
    // Los anchors ya no son válidos tras limpiar; dejamos los bindings para
    // evitar errores, se limpiarán al terminar la sesión.
    this._ui.setAnchorCount(0);
    this._ui.setStatus('Objetos eliminados.');
    log.info('Objetos limpiados por el usuario');
  }

  private _resetScene(): void {
    this._clearObjects();
    this._scene.reticle.visible = false;
    this._ui.setStatus('Escena reseteada.');
    log.info('Escena reseteada por el usuario');
  }
}
