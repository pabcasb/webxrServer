/**
 * UIManager
 * Gestiona toda la interfaz de usuario HTML superpuesta a la escena XR/3D:
 *   - Panel de capacidades detectadas
 *   - Botón de entrada AR / Viewer
 *   - Estado de la sesión
 *   - Contadores de planos y anchors
 *   - Botones de limpiar / reset
 */

import { createLogger } from '../utils/logger';
import type { CapabilityReport } from '../core/CapabilityDetector';

const log = createLogger('UIManager');

export type UIButtonMode = 'enter-ar' | 'start-viewer' | 'xr-not-supported' | 'exit-ar';

export interface UICallbacks {
  onEnterAR?: () => void;
  onStartViewer?: () => void;
  onExitAR?: () => void;
  onClearObjects?: () => void;
  onResetScene?: () => void;
}

export class UIManager {
  private _root: HTMLElement;
  private _callbacks: UICallbacks = {};

  // Referencias a elementos clave de la UI
  private _elStatus!: HTMLElement;
  private _elMainBtn!: HTMLButtonElement;
  private _elPlaneCount!: HTMLElement;
  private _elAnchorCount!: HTMLElement;
  private _elClearBtn!: HTMLButtonElement;
  private _elResetBtn!: HTMLButtonElement;

  constructor(container: HTMLElement) {
    this._root = container;
    this._build();
  }

  setCallbacks(callbacks: UICallbacks): void {
    this._callbacks = callbacks;
  }

  // ---------------------------------------------------------------------------
  // Actualizaciones de estado
  // ---------------------------------------------------------------------------

  setStatus(msg: string): void {
    this._elStatus.textContent = msg;
  }

  setMainButtonMode(mode: UIButtonMode): void {
    const btn = this._elMainBtn;
    btn.disabled = false;

    switch (mode) {
      case 'enter-ar':
        btn.textContent = '🥽 Entrar en AR';
        btn.style.background = '#2f80ed';
        break;
      case 'start-viewer':
        btn.textContent = '🖥️ Iniciar Viewer 3D';
        btn.style.background = '#4a90d9';
        break;
      case 'xr-not-supported':
        btn.textContent = '⚠️ XR no soportado';
        btn.style.background = '#4a5568';
        btn.disabled = true;
        break;
      case 'exit-ar':
        btn.textContent = '❌ Salir de AR';
        btn.style.background = '#e53e3e';
        break;
    }
  }

  setPlaneCount(n: number): void {
    this._elPlaneCount.textContent = String(n);
  }

  setAnchorCount(n: number): void {
    this._elAnchorCount.textContent = String(n);
  }

  /** Muestra el panel completo de capacidades detectadas */
  showCapabilities(report: CapabilityReport): void {
    const el = this._root.querySelector('#cap-panel') as HTMLElement;
    if (!el) return;

    const icon = (v: boolean) => v
      ? '<span class="ok">✓</span>'
      : '<span class="err">✗</span>';

    const modeLabels: Record<string, string> = {
      MODE_A_QUEST_AR:     '🥽 Quest / AR completo',
      MODE_B_MOBILE_AR:    '📱 Móvil / AR básico',
      MODE_C_MOBILE_VIEWER:'📱 Móvil / Viewer 3D',
      MODE_D_DESKTOP_VIEWER:'🖥️ Desktop / Viewer 3D'
    };

    el.innerHTML = `
      <h1>WebXR MR MVP</h1>
      <div class="features-grid">
        <span>${icon(report.xr.webXRAvailable)} WebXR API</span>
        <span>${icon(report.xr.immersiveArSupported)} immersive-ar</span>
        <span>${icon(report.xr.hitTestSupported)} hit-test</span>
        <span>${icon(report.xr.planeDetectionSupported)} plane-detection</span>
        <span>${icon(report.xr.anchorsSupported)} anchors</span>
        <span>📟 ${report.device.kind}</span>
      </div>
      <p class="status">Modo: <strong>${modeLabels[report.recommendedMode] ?? report.recommendedMode}</strong></p>
    `;
  }

  /** Muestra u oculta el panel de stats XR (planos, anchors) */
  setStatsVisible(visible: boolean): void {
    const el = this._root.querySelector('#stats-panel') as HTMLElement;
    if (el) el.style.display = visible ? 'block' : 'none';
  }

  /** Oculta toda la UI (para inmersión total en AR si se desea) */
  hide(): void {
    (this._root.querySelector('.xr-ui') as HTMLElement).style.display = 'none';
  }

  show(): void {
    (this._root.querySelector('.xr-ui') as HTMLElement).style.display = 'flex';
  }

  // ---------------------------------------------------------------------------
  // Construcción del DOM
  // ---------------------------------------------------------------------------

  private _build(): void {
    // Canvas para Three.js
    const canvas = document.createElement('canvas');
    canvas.className = 'xr-canvas';

    // Contenedor raíz
    const rootDiv = document.createElement('div');
    rootDiv.className = 'xr-root';
    rootDiv.appendChild(canvas);

    // UI superpuesta
    const ui = document.createElement('div');
    ui.className = 'xr-ui';

    // Panel de capacidades
    const capPanel = document.createElement('div');
    capPanel.id = 'cap-panel';
    capPanel.className = 'panel';
    capPanel.innerHTML = '<p>Detectando capacidades...</p>';

    // Panel de estado y botones
    const controlPanel = document.createElement('div');
    controlPanel.className = 'panel';

    const statusEl = document.createElement('p');
    statusEl.className = 'status';
    statusEl.textContent = 'Iniciando...';
    this._elStatus = statusEl;

    const mainBtn = document.createElement('button');
    mainBtn.textContent = 'Cargando...';
    mainBtn.disabled = true;
    mainBtn.addEventListener('click', () => this._onMainButtonClick());
    this._elMainBtn = mainBtn;

    const clearBtn = document.createElement('button');
    clearBtn.className = 'secondary';
    clearBtn.textContent = '🗑️ Limpiar objetos';
    clearBtn.addEventListener('click', () => this._callbacks.onClearObjects?.());
    this._elClearBtn = clearBtn;

    const resetBtn = document.createElement('button');
    resetBtn.className = 'secondary';
    resetBtn.textContent = '🔄 Reset escena';
    resetBtn.addEventListener('click', () => this._callbacks.onResetScene?.());
    this._elResetBtn = resetBtn;

    const btnRow = document.createElement('div');
    btnRow.className = 'row';
    btnRow.append(mainBtn, clearBtn, resetBtn);

    controlPanel.append(statusEl, btnRow);

    // Panel de estadísticas XR
    const statsPanel = document.createElement('div');
    statsPanel.id = 'stats-panel';
    statsPanel.className = 'panel';
    statsPanel.style.display = 'none';

    const planeLabel = document.createElement('span');
    planeLabel.innerHTML = '🟢 Planos: <strong id="plane-count">0</strong>';

    const anchorLabel = document.createElement('span');
    anchorLabel.innerHTML = '⚓ Anchors: <strong id="anchor-count">0</strong>';

    const statsRow = document.createElement('div');
    statsRow.className = 'row';
    statsRow.append(planeLabel, anchorLabel);
    statsPanel.appendChild(statsRow);

    ui.append(capPanel, controlPanel, statsPanel);
    rootDiv.appendChild(ui);
    this._root.appendChild(rootDiv);

    // Guardar referencias post-DOM
    this._elPlaneCount  = rootDiv.querySelector('#plane-count')!  as HTMLElement;
    this._elAnchorCount = rootDiv.querySelector('#anchor-count')! as HTMLElement;

    log.info('UI construida');
  }

  private _onMainButtonClick(): void {
    const text = this._elMainBtn.textContent ?? '';
    if (text.includes('Entrar en AR') || text.includes('AR')) {
      this._callbacks.onEnterAR?.();
    } else if (text.includes('Viewer') || text.includes('3D')) {
      this._callbacks.onStartViewer?.();
    } else if (text.includes('Salir')) {
      this._callbacks.onExitAR?.();
    }
  }

  /** Devuelve el canvas creado para Three.js */
  getCanvas(): HTMLCanvasElement {
    return this._root.querySelector('.xr-canvas') as HTMLCanvasElement;
  }
}
