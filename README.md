# WebXR MR MVP

Aplicación web de **Mixed Reality / AR** construida con **Three.js + WebXR**, diseñada para funcionar en Meta Quest 3 como dispositivo principal, con soporte progresivo para móviles Android, iPhone/iPad, tablets y escritorio.

---

## Tabla de contenidos

- [Tecnologías](#tecnologías)
- [Modos de ejecución](#modos-de-ejecución)
- [Instalación](#instalación)
- [Ejecución en desarrollo](#ejecución-en-desarrollo)
- [Servidor HTTPS y acceso LAN](#servidor-https-y-acceso-lan)
- [Cómo probar desde Meta Quest 3](#cómo-probar-desde-meta-quest-3)
- [Cómo probar desde móvil o tablet](#cómo-probar-desde-móvil-o-tablet)
- [Cómo probar desde desktop](#cómo-probar-desde-desktop)
- [Cómo obtener tu IP local](#cómo-obtener-tu-ip-local)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Decisiones técnicas](#decisiones-técnicas)
- [Estrategia de compatibilidad](#estrategia-de-compatibilidad)
- [Troubleshooting](#troubleshooting)
- [Limitaciones conocidas](#limitaciones-conocidas)

---

## Tecnologías

| Tecnología | Uso |
|---|---|
| [Three.js](https://threejs.org/) | Renderer 3D WebGL, escena, objetos, luces |
| [WebXR Device API](https://immersiveweb.dev/) | Sesiones AR, hit-test, planos, anchors |
| TypeScript | Tipado fuerte, mejor mantenibilidad |
| Vite | Bundler/devserver con HMR y HTTPS nativo |
| `@vitejs/plugin-basic-ssl` | Certificado self-signed para desarrollo local |

> **No se usa WebGPU**, solo WebGLRenderer para máxima compatibilidad.

---

## Modos de ejecución

La aplicación detecta automáticamente las capacidades del dispositivo y elige el mejor modo:

| Modo | Dispositivo | Descripción |
|---|---|---|
| **A** | Meta Quest 3 | AR completo: passthrough, hit-test, plane-detection, anchors |
| **B** | Android (Chrome) | AR básico: immersive-ar + hit-test. Fallback si faltan planes/anchors |
| **C** | Móvil/Tablet sin AR | Viewer 3D no inmersivo con interacción táctil |
| **D** | Desktop / Laptop | Viewer 3D con orbit controls y placement por click |

---

## Instalación

```bash
# Requisitos: Node.js >= 18
npm install
```

---

## Ejecución en desarrollo

```bash
npm run dev
```

Esto arranca Vite con:
- **HTTPS habilitado** (certificado self-signed automático)
- **host: true** (accesible desde cualquier dispositivo de la red local)
- **Puerto 5173**

La terminal mostrará algo como:

```
  VITE v6.x  ready in 300ms

  ➜  Local:   https://localhost:5173/
  ➜  Network: https://192.168.1.42:5173/
```

Usa la dirección **Network** para acceder desde otros dispositivos.

---

## Servidor HTTPS y acceso LAN

### ¿Por qué hace falta HTTPS?

WebXR requiere un **contexto seguro** (HTTPS o localhost). Sin HTTPS:
- `navigator.xr` no estará disponible
- La sesión `immersive-ar` fallará silenciosamente o no estará en la API

### Certificado self-signed

El plugin `@vitejs/plugin-basic-ssl` genera automáticamente un certificado autofirmado en desarrollo. **No hace falta configuración adicional**.

Al acceder desde un dispositivo externo, el navegador mostrará una advertencia de seguridad. Debes **aceptar y continuar** para acceder a la app.

En Chrome/Meta Browser: haz clic en "Avanzado" → "Continuar hacia [IP] (no seguro)".

### Alternativa: certificado con mkcert (opcional, más cómodo)

```bash
# Instalar mkcert
brew install mkcert     # macOS
# o: choco install mkcert  (Windows)
# o: apt install mkcert    (Linux)

# Crear CA local
mkcert -install

# Generar certificados para tu IP local
mkcert localhost 127.0.0.1 192.168.1.42

# Esto genera: localhost+2.pem y localhost+2-key.pem
```

Luego en `vite.config.ts` sustituye el plugin basic-ssl por:

```ts
import fs from 'fs';

server: {
  host: true,
  port: 5173,
  https: {
    cert: fs.readFileSync('./localhost+2.pem'),
    key: fs.readFileSync('./localhost+2-key.pem'),
  }
}
```

Con mkcert los dispositivos en tu red aceptarán el certificado sin advertencias (si instalas la CA en el dispositivo).

---

## Cómo probar desde Meta Quest 3

1. Conecta el Quest 3 a la **misma red WiFi** que tu PC/Mac de desarrollo
2. Abre el **Meta Browser** en el Quest
3. Navega a `https://192.168.1.X:5173` (usa tu IP local real)
4. Aparecerá la advertencia de certificado → haz clic en **"Avanzado" → "Continuar"**
5. La app detectará que estás en Quest y mostrará el botón **"🥽 Entrar en AR"**
6. Pulsa el botón para iniciar la sesión AR con passthrough
7. **Mueve el Quest lentamente** para que el sistema detecte superficies
8. Cuando aparezca el reticle blanco sobre una superficie, **haz clic con el controlador** para colocar un objeto
9. Los planos detectados aparecerán como wireframes de colores (verde = horizontal, amarillo = vertical)
10. Pulsa **"❌ Salir de AR"** para terminar la sesión

### Permisos necesarios en Quest

Para plane detection y anchors, asegúrate de que en los **Ajustes del Quest → Privacidad → Seguimiento físico del espacio** los permisos estén activados.

---

## Cómo probar desde móvil o tablet

### Android (Chrome >= 89)
1. Conecta a la misma WiFi
2. Abre Chrome y navega a `https://192.168.1.X:5173`
3. Acepta el certificado
4. Si Chrome soporta `immersive-ar`, verás **"🥽 Entrar en AR"**
5. Toca el botón y sigue las instrucciones de ARCore
6. Si AR no está soportado, verás el Viewer 3D con interacción táctil

> **Nota**: ARCore debe estar instalado y actualizado en el dispositivo Android.

### iPhone / iPad (Safari)
- Safari en iOS **no soporta WebXR immersive-ar** actualmente
- La app detectará esto y mostrará automáticamente el **Viewer 3D** con controles táctiles
- Puedes colocar objetos en el plano virtual con tap

### iPad con Chrome
- Similar a Android pero con soporte XR más limitado

---

## Cómo probar desde desktop

1. Abre `https://localhost:5173` en tu navegador
2. La app detectará que es desktop (sin soporte XR) y mostrará **"🖥️ Iniciar Viewer 3D"**
3. Pulsa el botón para activar el viewer
4. **Navegar**: click y drag para orbitar la cámara
5. **Scroll**: zoom in/out
6. **Click en el suelo**: colocar un objeto 3D
7. Usa **"🗑️ Limpiar objetos"** para eliminar todos los objetos
8. Usa **"🔄 Reset escena"** para volver al estado inicial

---

## Cómo obtener tu IP local

### macOS

```bash
ipconfig getifaddr en0
# o
ifconfig | grep "inet " | grep -v 127.0.0.1
```

### Windows

```cmd
ipconfig
# Busca "Dirección IPv4" en tu adaptador WiFi
```

### Linux

```bash
ip addr show
# o
hostname -I | awk '{print $1}'
```

---

## Estructura del proyecto

```
webxr/
├── index.html                    # Entry point HTML
├── styles.css                    # Estilos de UI
├── package.json                  # Dependencias
├── tsconfig.json                 # Configuración TypeScript
├── vite.config.ts                # Vite + HTTPS + host LAN
├── README.md                     # Este archivo
└── src/
    ├── main.ts                   # Bootstrap: instancia App y la inicializa
    ├── core/
    │   ├── App.ts                # Orquestador principal de todos los módulos
    │   ├── CapabilityDetector.ts # Detecta WebXR, immersive-ar, features
    │   └── DeviceProfile.ts      # Clasifica dispositivo: quest/mobile/tablet/desktop
    ├── xr/
    │   ├── XRManager.ts          # Ciclo de vida sesión immersive-ar
    │   ├── HitTestManager.ts     # Hit-test para placement + reticle
    │   ├── PlaneManager.ts       # Plane detection + visualización wireframe
    │   ├── AnchorManager.ts      # Anchors para estabilidad espacial
    │   └── InputManager.ts       # Input XR: select/selectstart/selectend
    ├── scene/
    │   ├── SceneManager.ts       # Renderer, escena, cámara, luces, loop
    │   ├── ObjectFactory.ts      # Factory: cubo, cilindro, esfera, reticle, suelo
    │   └── FallbackViewer.ts     # Orbit controls + placement por click/tap
    ├── ui/
    │   └── UIManager.ts          # Toda la UI HTML: botones, panels, contadores
    └── utils/
        └── logger.ts             # Logger modular por módulo con niveles
```

---

## Decisiones técnicas

### Three.js + WebGLRenderer (no WebGPU)
WebGL es compatible con todos los dispositivos objetivo. WebGPU tiene soporte muy limitado en navegadores móviles y Quest actualmente.

### Vite + TypeScript
Build rápido, HMR, tipado fuerte. Las APIs WebXR experimentales se tipan con interfaces locales para no depender de librerías de tipos incompletas.

### Plugin `@vitejs/plugin-basic-ssl`
Genera HTTPS en desarrollo sin configuración. Vite expone el servidor en la red local automáticamente con `host: true`.

### Modularidad: cada manager = responsabilidad única
- `XRManager`: ciclo de vida de la sesión
- `HitTestManager`: solo hit-test
- `PlaneManager`: solo planos
- `AnchorManager`: solo anchors
- `InputManager`: solo eventos de input

Cada manager se puede desactivar o sustituir sin afectar al resto.

### Degradación progresiva
Cada feature opcional (hit-test, plane-detection, anchors) se comprueba antes de usarse. Si no existe, el módulo se desactiva en silencio. El usuario ve un mensaje claro de qué está disponible.

### Detección heurística de features
La API WebXR no siempre expone si una feature concreta fue concedida. Usamos:
1. `session.enabledFeatures` (experimental, disponible en algunos navegadores)
2. User-Agent para detectar Quest y asumir soporte avanzado
3. Prueba en runtime (`typeof session.createAnchor === 'function'`)

---

## Estrategia de compatibilidad

| Dispositivo | Modo | immersive-ar | hit-test | plane-det. | anchors |
|---|---|---|---|---|---|
| Meta Quest 3 | A | ✅ | ✅ | ✅ | ✅ |
| Android Chrome + ARCore | B | ✅ | ✅ | ⚠️ parcial | ⚠️ parcial |
| Android sin ARCore | C | ❌ | ❌ | ❌ | ❌ |
| iPhone Safari | C | ❌ | ❌ | ❌ | ❌ |
| iPad Safari | C | ❌ | ❌ | ❌ | ❌ |
| Desktop Chrome/Firefox | D | ❌ | ❌ | ❌ | ❌ |

**Reglas de degradación:**
1. `immersive-ar` + `hit-test` disponibles → AR real con reticle y placement
2. `immersive-ar` sin hit-test → AR básica, objetos al frente de la cámara
3. Sin `immersive-ar` → Viewer 3D con suelo virtual
4. Sin WebXR ni WebGL → mensaje de error descriptivo

---

## Troubleshooting

### El navegador no soporta immersive-ar
- **Quest**: asegúrate de usar el Meta Browser (no otros navegadores instalados)
- **Android**: necesitas Chrome >= 89 + ARCore instalado y actualizado
- **iOS**: Safari no soporta immersive-ar; la app usará el Viewer 3D automáticamente
- **Desktop**: usa el Viewer 3D (diseñado para esto)

### Certificado HTTPS no confiable / advertencia de seguridad
- Haz clic en "Avanzado" → "Continuar hacia el sitio"
- O usa `mkcert` para un certificado local de confianza (ver sección de HTTPS)
- Esto es **normal en desarrollo** con certificados self-signed

### No aparecen planos detectados
- Mueve el visor lentamente sobre superficies reales durante varios segundos
- Asegúrate de tener buena iluminación
- Verifica los permisos de "Seguimiento físico" en ajustes del Quest
- La detección tarda unos segundos en inicializarse

### Anchors no soportados
- La app coloca objetos sin anchor automáticamente (sin estabilidad espacial)
- Los objetos pueden desplazarse levemente al mover el visor — esto es esperado
- En Quest 3, los anchors deberían estar disponibles si los permisos están activos

### Funciona en Quest pero no en móvil Android
- Verifica que ARCore está instalado: busca "Google Play Services para AR" en Play Store
- Asegúrate de que Chrome tiene permiso de cámara
- Algunos dispositivos Android no tienen soporte completo de ARCore

### Fallback a Viewer 3D en un dispositivo con AR
- Puede ocurrir si el navegador no es el correcto (ej: Firefox en Android)
- Usa **Chrome en Android** o **Meta Browser en Quest**
- Verifica en la consola del navegador qué feature falló

### La app muestra pantalla negra en AR
- Asegúrate de que el modo passthrough está habilitado en el Quest
- El fondo negro puede aparecer brevemente mientras el sistema inicializa el passthrough
- Si persiste, cierra la sesión y vuelve a intentarlo

---

## Limitaciones conocidas

1. **No se usa WebGPU**: se prioriza compatibilidad con WebGL para Quest, móviles y desktop.

2. **Passthrough ≠ acceso al feed crudo de cámara**: el passthrough de Quest lo gestiona el sistema operativo. La app no puede acceder a los píxeles del feed de cámara directamente por razones de privacidad.

3. **Plane detection y anchors son experimentales**: no están disponibles en todos los navegadores/dispositivos aunque el navegador soporte `immersive-ar`. Dependen de la implementación del fabricante.

4. **iOS/iPadOS**: Safari no soporta WebXR immersive-ar. La experiencia en Apple es solo el Viewer 3D.

5. **enabledFeatures no es estándar**: la propiedad `session.enabledFeatures` es experimental y no está disponible en todos los navegadores. La app usa heurísticas de UA como fallback.

6. **Experiencia web vs SDK nativo**: una app nativa de Quest (via Meta SDK o Unity) tiene más acceso a features de tracking, resolución, latencia y rendimiento. Esta app es intencionalmente un MVP web.

7. **Rendimiento en dispositivos de gama baja**: la app está optimizada para ser ligera, pero en dispositivos muy limitados la experiencia 3D puede no ser fluida.

8. **mkcert en red local**: si usas mkcert, los dispositivos externos en la red también deben instalar la CA de mkcert o seguirán viendo advertencias de certificado.
