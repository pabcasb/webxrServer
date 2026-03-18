/**
 * InputManager
 * Gestiona el input en sesión XR immersive-ar:
 *   - Controladores XR: selectstart, selectend, select
 *   - Gaze fallback si no hay controladores
 *
 * Emite callbacks limpios para que App.ts decida qué hacer.
 */

import { createLogger } from '../utils/logger';

const log = createLogger('InputManager');

export interface InputEvents {
  onSelect?: (inputSource: XRInputSource) => void;
  onSelectStart?: (inputSource: XRInputSource) => void;
  onSelectEnd?: (inputSource: XRInputSource) => void;
}

export class InputManager {
  private _session: XRSession | null = null;
  private _events: InputEvents = {};

  private _boundSelectStart: (e: XRInputSourceEvent) => void;
  private _boundSelect: (e: XRInputSourceEvent) => void;
  private _boundSelectEnd: (e: XRInputSourceEvent) => void;

  constructor() {
    this._boundSelectStart = (e: XRInputSourceEvent) => {
      log.debug('selectstart', e.inputSource.targetRayMode);
      this._events.onSelectStart?.(e.inputSource);
    };
    this._boundSelect = (e: XRInputSourceEvent) => {
      log.debug('select', e.inputSource.targetRayMode);
      this._events.onSelect?.(e.inputSource);
    };
    this._boundSelectEnd = (e: XRInputSourceEvent) => {
      log.debug('selectend', e.inputSource.targetRayMode);
      this._events.onSelectEnd?.(e.inputSource);
    };
  }

  setEvents(events: InputEvents): void {
    this._events = events;
  }

  /** Asocia el InputManager a una sesión activa */
  attach(session: XRSession): void {
    this._session = session;
    session.addEventListener('selectstart', this._boundSelectStart as EventListener);
    session.addEventListener('select', this._boundSelect as EventListener);
    session.addEventListener('selectend', this._boundSelectEnd as EventListener);
    log.info('InputManager adjunto a sesión XR');
  }

  /** Desasocia listeners al terminar la sesión */
  detach(): void {
    if (this._session) {
      this._session.removeEventListener('selectstart', this._boundSelectStart as EventListener);
      this._session.removeEventListener('select', this._boundSelect as EventListener);
      this._session.removeEventListener('selectend', this._boundSelectEnd as EventListener);
      this._session = null;
    }
    log.info('InputManager desasociado');
  }
}
