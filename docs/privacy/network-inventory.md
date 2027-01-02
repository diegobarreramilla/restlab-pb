# Inventario de llamadas de red de Routejay

Fecha: 2026-11-07 · Parte del hito M1 (local-first) del plan de la v1.

**Regla:** Routejay no envía nada por la red que el usuario no haya iniciado o activado, con una excepción decidida por el dueño el 2026-12-22: la búsqueda diaria de actualizaciones (categoría 2). Toda llamada nueva debe caer en una de las categorías 1 a 3 de abajo.

Método: se buscó en `routejay-electron/src` y `routejay-app/src` (sin pruebas) todo uso de `fetch`, `axios`, `node-fetch`, `http(s).request`, `WebSocket`, `XMLHttpRequest` y `sendBeacon`, y se revisó el origen de cada hallazgo. No se probó la app en ejecución con la red bloqueada (pendiente).

## 1. Iniciadas por el usuario

| Qué | Dónde | Destino |
|---|---|---|
| Enviar peticiones HTTP, GraphQL, gRPC y WebSocket | `routejay-electron/src/ipc/network/` | El servidor que el usuario escribe |
| Pedir tokens OAuth2 | `routejay-electron/src/utils/oauth2.js` | Los endpoints que el usuario configura |
| Operaciones git (clone, fetch, push) | `routejay-electron/src/utils/git.js` | Los remotos del propio repositorio |
| Buscar las rutas de un servidor: fila «Look for routes on …» en la barra de URL (2026-11-14), o «Read description» en el proyecto enlazado de una colección (2026-12-27). Solo al elegirlo; hasta 12 GET a direcciones conocidas de OpenAPI, parando en la primera válida; con modo estricto solo servidores de esta máquina | `routejay-electron/src/ipc/openapi-discovery.js`, `services/openapi-discovery/` | El servidor escrito en la URL de la petición, o el que se confirma en el proyecto enlazado |
| Vista previa de una especificación en Swagger | `routejay-app/src/components/ApiSpecPanel/Renderers/Swagger/` | La especificación que el usuario abre |
| Catálogo de temas (2026-12-13): botón «Open the theme catalog» en Preferencias › Temas. Solo al pulsarlo descarga `index.json`, y al pulsar «Install» el archivo de ese tema; tiempo límite de 15 s, 1 MB por archivo. No envía nada más que la petición. Con el modo estricto no hace ninguna petición y lo dice | `routejay-electron/src/ipc/themes.js` | `raw.githubusercontent.com/diegobarreramilla/routejay-pb/main/themes-catalog/` |
| Buscar actualizaciones (2026-12-22): botón «Check for Updates» en Preferencias › Actualizaciones, al que lleva también Ayuda › Buscar actualizaciones…. Solo al pulsarlo hace un GET de la lista pública de versiones del repositorio, sin datos del usuario; 15 s de límite, 2 MB. No descarga ni instala nada: «Download» abre la página de la versión en el navegador. Con el modo estricto no hace ninguna petición y lo dice | `routejay-electron/src/ipc/updates.js` | `api.github.com/repos/diegobarreramilla/routejay-pb/releases` |
| Logs del servidor (2026-12-17, roadmap 16.3): solo si la colección tiene una fuente elegida por el usuario. Con un contenedor, tras cada respuesta se ejecuta `docker logs` (o `docker ps` al elegirlo) con el comando `docker` del usuario; con un archivo (elegido en el diálogo del proceso principal), solo se lee el disco. Nada se vigila entre envíos. Si el usuario lo activa, la petición enviada lleva además `X-Request-Id` (no se guarda en la colección) | `routejay-electron/src/ipc/server-logs.js`, `services/server-logs/` | El demonio de Docker que tenga configurado el usuario: normalmente local; si `DOCKER_HOST` apunta a otro equipo, ese equipo |
| Diagnóstico de una respuesta (2026-12-31): solo si el usuario enlazó la carpeta de su servidor y pulsó «Connect», y solo hasta cerrar la app. En cada envío se conecta al puerto de `--inspect` que indicó para saber qué funciones respondieron | `routejay-electron/src/services/code-trace/`, `routejay-electron/src/ipc/code-trace.js` | Siempre `127.0.0.1`: no sale nada del equipo |
| Pruebas de autorización (2026-12-17, roadmap 16.2): «Test authorization…» en el menú de la respuesta. Solo al pulsar «Send» en el diálogo, una petición por prueba, como mucho una por segundo, con 30 s de límite. Sin credenciales o con las de otro entorno; nunca lee ni escribe el jar de cookies ni pide tokens. Solo a hosts de esta máquina, o a los que el usuario declara suyos para esa colección | `routejay-electron/src/ipc/security-probes.js`, `services/security-probes/` | El servidor de la petición, si es local o declarado |

## 2. Configuradas por el usuario y repetidas en segundo plano

| Qué | Dónde | Comportamiento |
|---|---|---|
| Actualizaciones automáticas (2026-12-23) | `routejay-electron/src/app/auto-update.js` (usa `checkForUpdates` de `ipc/updates.js`) | Solo en la app instalada. A los 30 s del arranque y cada hora comprueba si pasó un día desde la última búsqueda; si pasó, el mismo GET de la lista de versiones (`api.github.com/repos/diegobarreramilla/routejay-pb/releases`), sin datos del usuario. Las **obligatorias** (marca `routejay:security` o versión mínima mayor que la instalada) se buscan siempre y se repite la búsqueda en cada arranque hasta instalarlas; las **opcionales**, solo con `updates.automatic` (preguntado en la bienvenida, activado por defecto). Si la app puede reemplazarse (instalador de Windows, AppImage), descarga con `electron-updater` los archivos de esa versión desde `github.com/diegobarreramilla/routejay-pb/releases/download/v<versión>/` (`latest.yml` o `latest-linux.yml`, comprobando su SHA-512) y la instala al cerrar. En macOS, `.deb` y copias portátiles solo avisa. Sin conexión no dice nada y lo reintenta a la hora. **El modo estricto la detiene por completo** |
| Sincronización con OpenAPI | `routejay-app/src/providers/App/useOpenAPISyncPolling.js`, `routejay-electron/src/ipc/openapi-sync.js` (`checkOpenApiUpdates`) | Si una colección tiene `sourceUrl` y `autoCheck` no es `false`, consulta esa URL a los 10 s del arranque y cada 5 min, y reintenta una vez al volver la conexión. **Desde el 2026-12-12 (S2)** solo consulta sola una URL que esta máquina ya usó: conectada o sincronizada aquí (entrada en `userData/specs/metadata.json`) o comparada a mano en la pestaña OpenAPI Sync (`userData/specs/auto-check.json`). La URL que trae una colección clonada o descomprimida no se consulta hasta que el usuario la use. Un archivo local no usa la red y no se limita |

**Decisión sobre `autoCheck` (2026-11-08), corregida el 2026-12-12:** la premisa de que la URL siempre la pegó el usuario no se cumplía con colecciones compartidas (S2). Desde esa fecha el sondeo exige que esta máquina haya usado la URL antes, como dice la fila de arriba, y la premisa vuelve a ser cierta. Texto original: se deja como está. El sondeo no existe sin una `sourceUrl` que el usuario haya pegado y guardado en la configuración de la colección, y el destino es exactamente esa URL; es la función que el usuario pidió al configurar la sincronización, no una conexión de la app consigo misma. El interruptor `autoCheck` permite apagarlo por colección. Convertirlo en opt-in (apagado hasta que el usuario active un interruptor aparte) sería un cambio de producto separado, no un requisito de privacidad: no hay destino oculto ni dato que el usuario no haya aportado. Si en el futuro se añade una fuente por defecto o un servidor del proyecto, esta decisión deja de aplicar y el sondeo tendría que pasar a la categoría 3.

## 3. Opcionales, apagadas por defecto

| Qué | Dónde | Cómo se activa |
|---|---|---|
| Proveedores de IA (OpenAI, Anthropic, endpoints compatibles) | `routejay-electron/src/ipc/ai/providers.js` | Requiere `ai.enabled` y una clave propia. Las pruebas de claves y los chats ocurren solo por acción del usuario. El autocompletado de scripts, que envía el código mientras se escribe, es una activación aparte (`ai.autocomplete.enabled`) y también está apagado por defecto |
| Servidor MCP local para el agente del usuario (2026-12-18, roadmap 10.0). **Escucha** en `127.0.0.1` (puerto 47811 por defecto, elegible) para que Claude Code, Codex u otro agente del usuario lo llame. Cada llamada lleva un token que el usuario copia en la configuración del agente; se rechaza cualquier llamada con cabecera `Origin` o con un `Host` que no sea esta máquina, para que una página web no pueda usarlo. Ofrece `get_last_failure`, el mismo paquete redactado de «Copiar para el agente», y `get_drift`, las diferencias entre las peticiones guardadas y las rutas del proyecto enlazado (solo método y ruta, sin host ni query, y el último commit del archivo de cada ruta, leído con `git` local en el repositorio del proyecto, sin red), que no salen a la red, y `rerun_request`, que **sí causa una petición de salida**: vuelve a enviar una petición abierta, con los secretos de la app, tal como el usuario la envió la última vez (se niega si la petición, sus carpetas, la colección, `bruno.json`, el entorno activo con los que hereda, las variables globales o los `.env` cambiaron desde ese envío, para que un agente que edita esos archivos no pueda desviarla ni añadirle un secreto; **no cubre** el código que los scripts cargan de otros archivos con `require`, ni un archivo que cambie justo entre la comprobación y el envío). Una a la vez. Y `propose_request_change`, que no sale a la red: deja el cambio del agente en los cambios sin guardar de una petición para que el usuario lo revise. Tampoco salen a la red `check_collections` (problemas de las colecciones abiertas), `get_request_journey` (de dónde toma sus valores una petición), `propose_response_test` (un test hecho con la última respuesta, sin guardar) ni `propose_missing_requests` (lleva al usuario al resumen de la colección, donde elige qué peticiones crear); al agente le dan nombres, métodos y rutas, nunca el valor de una variable ni de un campo. Routejay marca `rerun_request` como herramienta que cambia cosas; que el usuario la apruebe depende de los permisos que tenga su agente | `routejay-electron/src/ipc/agent-server.js`, `services/agent-server/` | Interruptor en Preferencias › Agente (Agent en inglés) o en el panel de «MCP» de la barra de título; apagado por defecto. El token se guarda cifrado como las claves de IA. La barra muestra el nombre que el agente da al abrir sesión mientras llama; no se guarda |

## 4. Eliminadas

| Qué | Commit |
|---|---|
| Contador anónimo de visitas con PostHog (`useTelemetry`) y permiso `*.posthog.com` en la CSP | `feat(privacy): remove PostHog telemetry...` |
| Componente `GoldenEdition` (anuncio de pago que enviaba eventos a PostHog) | mismo commit |
| Visor de la documentación generada cargado desde `cdn.usebruno.com`: ahora es una página propia dentro del archivo | `Embed the API docs viewer...` |
| Retorno OAuth2 por la página de Bruno (`https://oauth.usebruno.com/callback`) | `feat(oauth2): use a local callback server...` |
| Anuncios de Bruno (`appinfo.usebruno.com`): la campana de la barra inferior, su opción en Privacy y la descarga en el proceso principal. Estaban apagados por defecto desde el 2026-11-07; se quitaron el 2026-12-01 | `feat(privacy): remove Bruno's announcements feed` |
| Descarga del diccionario del corrector ortográfico de Chromium desde Google (`redirector.gvt1.com/edgedl/chrome/dict/…`) al abrir la ventana, en Linux y Windows. Electron trae el corrector encendido; ahora se apaga y se vacía su lista de idiomas en cada sesión (`utils/spellcheck.js`). Encontrada el 2026-12-22 en el recorrido con la red bloqueada | `fix(electron): no spellchecker dictionary download...` |

## 5. Comportamiento actual de OAuth2

La dirección de retorno por defecto es `http://127.0.0.1:47831/oauth2/callback` (`DEFAULT_OAUTH2_CALLBACK_URL` en `routejay-electron/src/utils/oauth2-loopback-server.js`). El usuario la registra una vez en su proveedor.

- **Ventana integrada:** la app intercepta la redirección. Si la interceptación fallara, la petición iría a esa dirección local, no a un servidor externo.
- **Navegador del sistema:** la app abre un servidor temporal que escucha solo en `127.0.0.1`, recibe la respuesta, valida el `state` y se cierra al terminar, al cancelar o a los 5 minutos. Si el puerto está ocupado, el error indica cómo usar otra dirección.
- **Dirección personalizada que no es local:** se comporta como antes (la página del usuario redirige a `routejay://app/oauth2/callback`).
- **Límite conocido:** el servidor temporal solo atiende direcciones `http://127.0.0.1:<puerto>`; `localhost` no se trata como local.

## 6. Modo estricto de red (2026-11-13)

Interruptor en Preferencias > General > Privacy (`general.strictNetwork`, apagado por defecto). Con él activo:

- **Las ventanas de la app no pueden cargar nada de otra máquina.** Un filtro en el proceso principal (`routejay-electron/src/app/strict-network.js`, `webRequest.onBeforeRequest`) cancela toda petición `http`, `https`, `ws`, `wss` o `ftp` de la sesión principal y de la sesión de las apps incrustadas cuyo destino no sea esta máquina (`localhost`, `*.localhost`, `127.x.x.x`, `::1`). Cubre, por ejemplo, una imagen remota en la documentación, los recursos de una respuesta HTML vista como página o una llamada desde una app incrustada.
- **Se pausan las comprobaciones en segundo plano:** el sondeo de OpenAPI sync y la búsqueda de actualizaciones (categoría 2), aunque sus interruptores estén activos; también las actualizaciones de seguridad. «Check now» sigue funcionando porque lo pulsa el usuario.
- **Cada intento bloqueado se cuenta** y Privacy muestra cuántos y a qué direcciones desde que arrancó la app. Lo normal es cero.

**Lo que no bloquea, a propósito:** las peticiones que el usuario envía, las peticiones de token OAuth2 (la ventana integrada usa su propia sesión), git y los proveedores de IA si el usuario los activó. Todas salen del proceso principal por acción del usuario. Límite conocido: el modo no es un cortafuegos; no cubre lo que haga un script del usuario ni un proceso externo como `git`.

Pruebas: `strict-network.spec.js` (qué direcciones pasan y cuáles no, y el contador) y el e2e `tests/preferences/strict-network/`, que con el modo activo intenta cargar una imagen de `203.0.113.7` (rango reservado, nunca enrutado) y comprueba que se cancela y se cuenta.

## Comprobado y sin hallazgos

- `electron-updater` solo se usa desde `app/auto-update.js` (categoría 2), con `autoDownload` apagado y la dirección de la versión elegida; no busca por su cuenta.
- La interfaz no carga fuentes, scripts ni imágenes externas por sí sola. Las imágenes y vídeos de otros servidores que lleve la documentación de una colección se retienen (`app/remote-images.js`) hasta que el usuario pulsa «Cargar»; el permiso vale para esas direcciones y hasta cerrar la app. En las especificaciones OpenAPI se retienen sin botón. Los enlaces solo se abren al hacer clic.
- **Las páginas de «Generar documentación»** no piden nada al abrirse, salvo las imágenes con dirección web que ponga su autor. Llevan una política que lo impone; solo si el autor lo permite, el lector puede enviar peticiones con un botón.
- La pestaña de changelog (`useChangelogOnUpdate`) es local y no usa la red.

- `routejay-requests` (paquete compartido) solo contiene ayudantes de autenticación (digest, NTLM, EdgeGrid, OAuth2), el cliente HTTP y WebSocket, y el envío de peticiones desde scripts. Vault (`node-vault.ts`) y el archivo PAC de proxy (`pac-resolver.ts`) contactan solo la dirección que el usuario configura. Los hosts `*.routejay.com` que aparecen ahí son datos de prueba.
- El servidor simulado escucha solo en `127.0.0.1` y nunca llama a otro equipo (`routejay-io/src/mock-server/server.js`).
- El aviso "Offline mode" no hace ninguna petición. En Linux lee `/proc/net/route` y `/proc/net/ipv6_route` cada 3 segundos para saber si existe una ruta por defecto (`ipc/network-status.js`), porque `navigator.onLine` sigue en verdadero con interfaces de Docker activas.

- La vista previa de lo que se envía a la IA (`renderer:ai-chat-preview` y `renderer:ai-generate-preview`) solo arma texto en el proceso principal con el mismo código que el envío real. No contacta a ningún proveedor, y las pruebas lo verifican.
- Con la IA apagada, ningún manejador llega a un proveedor (`ipc/ai/ai-disabled.spec.js`). El autocompletado de scripts necesita además su propio interruptor.

## Qué se oculta antes de llegar a un proveedor

Todo lo que sale hacia un proveedor de IA pasa por `ipc/ai/context.js`, que oculta:

- Cabeceras y parámetros con nombre sensible, y los parámetros y la contraseña (`usuario:clave@`) de las URL.
- Valores con forma de credencial (JWT, claves `sk-`, Stripe, GitHub, AWS, Slack, Google, claves privadas, `Bearer`/`Basic`) en cualquier parte: cuerpos, scripts, tests, documentación y las URL de las demás peticiones de la colección.
- Literales entre comillas asignados a un nombre sensible en el código, y pares `clave=valor` y elementos XML sensibles en los cuerpos de texto.
- De las respuestas, solo la estructura: claves y tipos, sin valores.

En scripts, tests, documentación y apps la ocultación es **reversible**: cada valor oculto recibe un marcador numerado (`<redacted:1>`) y los valores reales se restauran en lo que el asistente escribe, para que "Aplicar" no pueda borrar un valor real.

Límite conocido: un secreto sin forma reconocible dentro de texto libre, o repetido bajo un nombre que no parece sensible, no se detecta. Para eso existe la vista previa.

## Pendiente de verificar

- ✅ (2026-12-22) **Recorrido con la red bloqueada.** La app empaquetada se abrió en un espacio de nombres de red con solo `lo` (`unshare -rnm`), con un registro de cada consulta DNS (el socket de `systemd-resolved` oculto, para que ninguna resolución se salte el registro) y el registro de red de Chromium (`--log-net-log`). Se abrieron 3 colecciones (`.bru` y `.yml`), se recorrieron sus peticiones, los ajustes de la colección, todos los módulos de la barra de título, «Ir a…», «Apariencia», el panel «MCP», las 16 pestañas de Preferencias, Cookies y Dev Tools, y se dejó 30 s en reposo. Resultado tras los arreglos: **0 consultas DNS, 0 conexiones salientes, 0 errores en la consola**, y ningún archivo de las colecciones cambió. Encontró la descarga del diccionario (sección 4) y una hoja de estilos que no cargaba en Linux.
- Falta lo que necesita un clic con intención de salir: enviar una petición, OAuth2, la IA y el catálogo de temas sin red, para ver que el error se explica bien (ya cubierto en parte por las e2e de «Offline mode»).
