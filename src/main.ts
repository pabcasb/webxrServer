/**
 * main.ts — Entry point de la aplicación WebXR MR MVP
 * Inicializa la App en el contenedor #app del DOM.
 */

import { App } from './core/App';

const container = document.getElementById('app');

if (!container) {
  throw new Error('No se encontró el elemento #app en el DOM');
}

const app = new App(container);

app.init().catch((err) => {
  console.error('[main] Error fatal al iniciar la app:', err);
  container.innerHTML = `
    <div style="
      color:#ff7b72;
      font-family:system-ui,sans-serif;
      padding:2rem;
      background:#0b0f14;
      min-height:100vh;
    ">
      <h2>Error al inicializar la aplicación</h2>
      <pre>${String(err)}</pre>
      <p>Revisa la consola para más detalles.</p>
    </div>
  `;
});
