# Guía de Routejay

[English](README.md) | **Español**

Routejay es un cliente de escritorio para explorar y probar APIs. Esta guía cuenta en qué se diferencia y lo poco que puede hacer falta configurar. *Help › Documentation*, en la app, abre esta página.

Algunos menús y opciones se citan todavía como aparecen con la app en inglés. Con la app en español salen traducidos: por ejemplo, *Privacy* es *Privacidad* y *Strict network mode* es *Modo estricto de red*.

- [Abrirlo por primera vez](#abrirlo-por-primera-vez)
- [La promesa local-first](#la-promesa-local-first)
- [Tu proyecto junto a tus peticiones](#tu-proyecto-junto-a-tus-peticiones)
- [Tu agente de código](#tu-agente-de-código)
- [Probar la autorización](#probar-la-autorización)
- [Importar lo que grabó el navegador](#importar-lo-que-grabó-el-navegador)
- [Ejecutar una colección con datos](#ejecutar-una-colección-con-datos)
- [Marcar un entorno como producción](#marcar-un-entorno-como-producción)
- [Git](#git)
- [Modo Vim](#modo-vim)
- [Respuestas grandes](#respuestas-grandes)
- [Activar la IA y ver lo que envía](#activar-la-ia-y-ver-lo-que-envía)
- [OAuth2: la dirección de retorno](#oauth2-la-dirección-de-retorno)
- [Dónde está cada cosa en el disco](#dónde-está-cada-cosa-en-el-disco)
- [Reportar un problema](#reportar-un-problema)

## Abrirlo por primera vez

Descarga Routejay solo de [sus versiones en GitHub](https://github.com/diegobarreramilla/routejay-pb/releases). Los instaladores no están firmados con un certificado de Apple ni de Microsoft, así que el sistema avisa la primera vez. Cada versión trae un archivo `SHA256SUMS`. Para comprobar que tu descarga es el archivo publicado, compara su línea con el resultado de:

- **Linux:** `sha256sum <archivo>`
- **macOS:** `shasum -a 256 <archivo>`
- **Windows (PowerShell):** `Get-FileHash <archivo>`

Después, si las sumas coinciden:

- **macOS (beta).** La versión de macOS pasa pruebas automáticas, pero falta probarla a fondo en Macs reales: si algo falla, [cuéntanoslo](https://github.com/diegobarreramilla/routejay-pb/issues). Abre el archivo y cierra el aviso de que Apple no ha podido comprobarlo. Ve a *Ajustes del Sistema › Privacidad y seguridad*, baja hasta el mensaje sobre Routejay y elige **Abrir igualmente**. El botón está ahí durante una hora, más o menos, después del intento. macOS puede pedirlo una vez para el instalador y otra para la app.
- **Windows.** Si aparece *Windows protegió su PC*, elige **Más información** y después **Ejecutar de todas formas**.
- **Linux.** Da permiso de ejecución al AppImage antes de abrirlo: `chmod +x routejay_*.AppImage`. Los paquetes `.deb` y `.rpm` se instalan con el gestor de paquetes del sistema.

No desactives Gatekeeper ni SmartScreen por Routejay: estos pasos permiten esta app y nada más.

## La promesa local-first

- **Sin cuenta y sin telemetría.** Routejay no mide nada de ti.
- **Ninguna llamada de red que no hayas iniciado, salvo la búsqueda de actualizaciones.** Las peticiones que envías van a los servidores que escribes. Una vez al día Routejay pide a GitHub la lista de sus versiones, sin enviar nada sobre ti: las correcciones de seguridad siempre se instalan al cerrar la app, y las demás versiones también salvo que desactives *Preferencias › Actualizaciones › Instalar actualizaciones automáticamente*. El modo estricto de red detiene la búsqueda. Aparte de eso, lo único que se repite en segundo plano es la sincronización OpenAPI de una colección, y solo si le diste una URL. La IA y la búsqueda de rutas en un servidor están apagadas hasta que las usas.
- **Tus colecciones son archivos normales** (`.bru` o `.yml`) en una carpeta que eliges tú, listos para Git. Las colecciones hechas con Bruno se abren y se guardan sin cambios.

Para comprobarlo, abre *Preferences › General › Privacy*:

- **Where your data lives** muestra la carpeta de datos de la app y la de cada colección abierta, con botones para copiar la ruta o abrirla.
- **What can connect** muestra todo lo que puede salir a la red o leer tus peticiones, y si la IA y el servidor local del agente están encendidos.
- **Strict network mode** impide que las ventanas de Routejay carguen nada de otra máquina (una imagen remota en la documentación, una página vista como HTML) y pausa la sincronización OpenAPI. Las peticiones que envías, las de tokens y Git siguen funcionando. Privacy cuenta lo bloqueado desde que arrancó la app; lo normal es cero.

Todas las conexiones salientes, con el código del que salen, están en [`docs/privacy/network-inventory.md`](../privacy/network-inventory.md).

## Tu proyecto junto a tus peticiones

El *Resumen* de una colección empieza por **Tu proyecto**. Cada fila es opcional, y no se lee nada hasta que lo eliges.

- **El código.** Elige la carpeta de tu API. Routejay lee sus rutas (Express, NestJS, Next.js, FastAPI, Flask, Django, Spring Boot, ASP.NET Core, Go, Laravel, Ruby on Rails o un archivo OpenAPI) para sugerirlas mientras escribes una dirección, y enumera las peticiones guardadas que ya no encajan. Con una descripción OpenAPI compara también parámetros de consulta, cabeceras y campos del cuerpo: lo que falta, lo que no está descrito y lo que va con otro tipo. Nunca muestra los valores que envías. Si todas las peticiones añaden el mismo comienzo (`/api`) a las rutas del código, Routejay lo toma como puesto fuera de él, por ejemplo por un proxy; `routejay check --drift` lo dice. Mientras haya diferencias, la barra lateral dice cuántas junto a *Peticiones*. Pulsa el número para verlas.
  - **Crea las peticiones que faltan.** De las rutas que ninguna petición llama, Routejay crea las que elijas, en carpetas y con el servidor que indiques. No envía ninguna.
  - **Añade lo que le falta a una petición.** Con una descripción OpenAPI, *Proponer arreglo* añade los parámetros, las cabeceras y los campos del cuerpo obligatorios que una petición no envía, con los valores de ejemplo de la descripción. Ves el cambio antes, y queda sin guardar hasta que guardes la petición.
  - **Lee qué recibe cada ruta.** El código da métodos y rutas. Si tu API publica una descripción OpenAPI mientras está en marcha, abre la fila del proyecto y elige *Leer del servidor en marcha qué recibe cada ruta…*: los cuerpos, los parámetros y la autenticación salen de ahí, una vez, cuando lo pides. El código sigue diciendo qué rutas hay.
  - **Preparar el entorno.** Si tus peticiones usan `{{baseUrl}}` u otra variable que nada define, elige *Preparar entorno…*. Routejay propone uno con la dirección en la que escucha tu proyecto, sacada de `launchSettings.json`, `application.yml`, `package.json`, tu código, `docker-compose.yml` o `.env.example`, y te enseña las variables que quedan por rellenar. Nunca abre tu `.env` real, y no crea nada hasta que lo confirmas.
  - **Varios backends, o Docker.** Si la carpeta tiene más de un backend, Routejay pregunta a cuál llama esta colección. Y si un contenedor en marcha contesta en una dirección del proyecto, ofrece ver también sus logs, en el mismo paso. De tus contenedores solo se leen nombres y puertos, al elegir la carpeta.
- **Los logs del servidor.** Elige un contenedor Docker o un archivo de log. Tras cada respuesta, la pestaña *Servidor* muestra solo lo que se escribió mientras respondía.
- **Diagnóstico: la línea de código que respondió.** Con la carpeta de tu servidor enlazada, la respuesta tiene una pestaña *Diagnóstico*. Arriba está lo primero que hay que mirar: la línea de tu servidor que falló, rechazó la petición o la respondió. Para verla, inicia tu servidor con `node --inspect` y pulsa *Conectar*. Cada envío mostrará las funciones por las que pasó; abre una para ver su código, con lo que no se ejecutó atenuado. Funciona con Node.js 20 o posterior, en JavaScript y TypeScript, y solo con funciones de la carpeta enlazada. Las peticiones que se responden a la vez no se mezclan. Routejay se conecta solo durante cada envío, solo a este equipo (`127.0.0.1`), y queda apagado al cerrar la app. Mientras está encendido, cada envío tarda un poco más en empezar. El puerto de `--inspect` permite a cualquier programa de tu equipo controlar ese servidor: úsalo solo mientras desarrollas.
- **Tu agente.** Enciende el servidor MCP local para que tu propio agente de programación lea el último fallo y las diferencias con el código.

Cuando una respuesta es un **500**, Routejay ofrece conectar los logs ahí mismo. Con ellos conectados, envía otra vez: muestra la causa probable y abre la línea de código.

La misma comparación funciona en una terminal o en CI, y sale con el código 14 cuando hay algo que revisar:

```bash
routejay check --drift ../mi-api
```

`routejay routes ../mi-api` lista las peticiones que faltan. Añade `--create` para crearlas, o `--complete` con el archivo de una petición para añadirle lo que exige su ruta.

## Seguir un valor de una petición a la siguiente

Una petición suele necesitar algo que respondió otra: el token del inicio de sesión, el id del pedido recién creado. Routejay lo lee en la propia colección, sin dibujar ni configurar nada: una petición **da** las variables que guarda tras su respuesta (en sus variables, o con `bru.setVar` y `bru.setEnvVar` en un script) y **usa** las que están escritas como `{{nombre}}`.

- Sobre cada petición, un hilo muestra el entorno del que parte, las peticiones que le dan valores y quién usa su respuesta. Una línea continua significa que el valor ya está; una discontinua, que todavía no.
- **Enviar los pasos que necesita** envía, en orden, solo aquellos cuyo valor falta. Cuando no falta ninguno, los repite todos. Se detiene en el primero que falla y dice cuál es.
- El número de valores abre una tabla con cada uno, cuánto vale ahora y de dónde viene. Los secretos siguen ocultos.
- El módulo **Recorrido** (Alt+8) muestra así toda la colección. Elige una petición para ver qué recibe y qué entrega, y para enviar todo hasta ella.
- Para repetir un camino como prueba, elige ahí su última petición. **Abrir en Ejecuciones** prepara una ejecución solo con esos pasos, en orden. **Copiar comando** da lo mismo para la terminal o CI, con el entorno que tengas elegido. Añade pruebas o aserciones a los pasos: sin ellas, un paso se da por bueno siempre que el servidor responda, aunque sea con un código de error. El comando lee los archivos guardados, y los valores secretos no están en ellos: pásalos con `--env-var nombre=valor`.
- En Ejecuciones, Routejay avisa cuando una petición va antes que la que le da un valor, y **Ordenar** las pone en orden. Las peticiones que eliges y su orden se quedan en tu equipo para la próxima vez que abras la app; **Restablecer**, encima de la lista, vuelve a todas. No se escriben en los archivos, así que ejecutar toda la colección en la terminal sigue el orden de la colección. Añade `--sort-by-values` a `routejay run` para ordenarlas también ahí.
- Si el servidor responde 401 y las credenciales las da otra petición, la respuesta ofrece **Enviar “Log in” y repetir**: envía esa petición y después la tuya con el token nuevo. Dice qué va a enviar, y no envía nada hasta que lo pulsas.
- El módulo Recorrido también encuentra **conexiones posibles**: peticiones HTTP y GraphQL que envían un valor fijo que está en la respuesta de otra, recibida desde que abriste la app o guardada como ejemplo. Elige cuáles conectar y después guarda las peticiones. Las marcadas como dudosas coinciden solo por el nombre o por un valor muy común, así que empiezan sin elegir. No se miran los valores puestos en la colección o en una carpeta, ni los cuerpos XML o de texto.

Enviar los pasos los envía de verdad: si uno crea un pedido, crea otro cada vez. No se pueden seguir los valores que un script guarda con un nombre que no está escrito, como `bru.setVar(nombre, …)`.

## Convertir una respuesta buena en un test

Cuando una respuesta está bien, elige *Así está bien* en su menú, o *Convertir esta respuesta en un test* en la pestaña Tests. Routejay escribe un test que falla cuando el estado, un campo o un valor deja de ser el mismo.

- **Lo que siempre cambia queda fuera.** Un `GET` se envía una vez más, y de lo que difiere entre las dos respuestas solo se comprueba el tipo. Los demás métodos no se envían otra vez: las fechas, los identificadores y los tokens se reconocen por su forma.
- **Ves todo lo que escribe.** Los valores aparecen en una lista antes de aceptar, y puedes quitar cualquiera, o todos. Lo que parece una credencial o está en una variable secreta no se escribe nunca; una dirección de correo, solo si la marcas.
- **Las listas** se comprueban por los campos de sus elementos, no por sus valores.

Es código normal en los *Tests* de la petición: puedes editarlo, y `routejay run` también lo ejecuta. Si lo haces otra vez, reemplaza al anterior.

## Documentar tu API

1. Abre el menú de la colección, o el de una carpeta, y elige **Generar documentación**.
2. Marca los entornos que quieras incluir y pulsa **Generar**. Obtienes un solo archivo HTML.
3. Ábrelo, mándalo o súbelo a cualquier servidor de archivos.

La página tiene buscador, código en cuatro lenguajes y tus ejemplos guardados. Un token o una contraseña escritos a mano pasan a ser variables, pero revisa la página antes de publicarla: un secreto en un campo de nombre corriente puede pasar inadvertido. Para dejar algo fuera, ponle la etiqueta `no-docs`.

Quien la lea puede pulsar **Descargar** para llevársela entera en PDF, en Markdown o como colección para abrir en Routejay.

En la terminal: `routejay docs generate`, o `routejay docs generate --format markdown`.

## Servidores simulados

Un servidor simulado responde en tu equipo en lugar del real, para que puedas construir una interfaz o probar un error antes de que exista el backend. Solo escucha en este equipo y nunca llama a otro.

Créalo desde la sección **Servidores simulados** de la barra lateral, el menú de una colección o el menú de una especificación de API:

- **Desde una colección.** Cada ejemplo guardado se convierte en una respuesta. Una petición sin ejemplos responde 200 con un JSON vacío hasta que la cambies, y Routejay dice cuántas hay.
- **Desde una especificación de API.** Cada código de estado que describe el archivo OpenAPI se convierte en una respuesta, con su ejemplo o con datos creados a partir de su esquema. Las rutas cuelgan de la dirección de `servers`: con `https://api.test/v1`, `/pets` responde en `/v1/pets`.
- **Independiente.** Escribes tú las respuestas.

Cuando una ruta tiene varias respuestas, las **reglas** eligen una por un parámetro de la consulta, una cabecera o un campo del cuerpo. Una respuesta sin reglas atiende lo que las demás no. Los ejemplos de una misma ruta con distintos parámetros de consulta reciben sus reglas solos.

El **Registro de peticiones** muestra cada llamada, la respuesta elegida y por qué. Los servidores simulados se guardan en la carpeta `mocks/` del espacio de trabajo: siguen ahí cuando vuelves a abrir la app y puedes tenerlos en git.

## Tu agente de código

*Preferencias › Agente* enciende un servidor MCP local que puede usar Claude Code, Codex, Cursor u otro agente que ya tengas. Está apagado por defecto, solo escucha en `127.0.0.1` y pide un token; la misma pantalla da la orden o la configuración para copiar.

El agente puede leer la última petición que falló (con las líneas de log del servidor y la ruta en tu código) y las diferencias entre tus peticiones y el proyecto, con los valores secretos ocultos. También puede buscar problemas en las colecciones abiertas y ver de dónde toma sus valores una petición: recibe nombres, nunca los valores de las variables. Puede volver a enviar una petición tal como la enviaste, y proponer un cambio en ella o un test hecho con su última respuesta. Un POST, PUT o DELETE reenviado vuelve a cambiar datos en tu servidor. Lo que propone queda sin guardar hasta que lo revisas. Si hay rutas de tu proyecto sin petición, puede llevarte al resumen de la colección, donde eliges cuáles crear.

## Probar la autorización

**Probar la autorización…**, en el menú de una petición, la envía otra vez sin credenciales, o con las de otro entorno (otro usuario). Solo muestra el estado y el tamaño de cada respuesta, no ejecuta scripts y no toca tus cookies. Funciona contra tu equipo; para cualquier otro servidor, Routejay te pide que confirmes que es tuyo. Puedes guardar la prueba en la colección, en la carpeta de seguridad.

## Importar lo que grabó el navegador

Graba una web en las herramientas de desarrollo del navegador (*Red*), guarda la grabación como archivo HAR e impórtala como cualquier otra colección, o con `routejay import har --source grabacion.har --output .`

- **Solo llegan las llamadas a la API**, una vez cada una. Las imágenes, los estilos, los scripts y las páginas se quedan fuera. Si hay varios servidores, cada uno tiene su carpeta.
- **No se importa ninguna cookie, token ni contraseña.** Una grabación lleva dentro tu sesión, así que Routejay pone en su lugar una variable secreta, vacía, y te dice cuáles rellenar. Las reconoce por su nombre y por su forma: revisa las peticiones antes de compartir la colección.
- **Los archivos que subiste** no están en la grabación. Elígelos otra vez.

### Pegar una petición

Pega cualquiera de estos textos en la barra de la URL, o en *Nueva petición › De un texto copiado*, y Routejay rellena la petición: un comando cURL, una llamada `fetch` (del navegador o de tu código), una petición HTTP en crudo, una entrada de un HAR o una línea del log de un servidor. Un log solo trae la ruta, así que la petición conserva el servidor que tenía. El código se lee, nunca se ejecuta: un valor que no se conoce pasa a ser una variable, como `{{userId}}`. Cualquier otro texto se pega tal cual.

## Ejecutar una colección con datos

En el ejecutor, *Datos › Elegir un archivo CSV o JSON* repite la ejecución una vez por fila. Cada columna es una variable: con una columna `user`, escribe `{{user}}` en la petición o `bru.getVar("user")` en un script. Desde la terminal:

```bash
routejay run --csv-file-path usuarios.csv
routejay run carpeta --json-file-path usuarios.json --iteration-count 5
```

- **El archivo.** Un CSV lleva los nombres de las columnas en la primera línea, separados por comas, puntos y comas o tabuladores. Un JSON es una lista de objetos. La app y la terminal lo leen igual.
- **Cada fila empieza de cero.** Lo que un script guarda con `bru.setVar` desaparece en la fila siguiente. Lo que guarda en un entorno se queda, como en cualquier ejecución, y las cookies también.
- **Menos filas, o sin archivo.** Con un archivo, el número de iteraciones dice cuántas de las primeras filas se ejecutan. Sin archivo, repite la ejecución ese número de veces.
- **Informes.** Los informes JSON, JUnit y HTML dicen a qué iteración pertenece cada resultado. No copian las filas, pero sí las peticiones enviadas con sus valores.

## Marcar un entorno como producción

En el editor de entornos, el escudo junto al nombre de un entorno lo marca como producción. Desde entonces se ve en rojo allí donde se elige, y Routejay pregunta antes de enviar con él algo que pueda cambiar datos:

- POST, PUT, PATCH, DELETE y las mutaciones de GraphQL, también cuando las envía un script con `bru.sendRequest`. Las lecturas salen sin preguntar.
- Las llamadas gRPC y los WebSocket, siempre: nada en ellos dice si escriben.
- Al ejecutar una carpeta o colección pregunta una vez, y la respuesta vale para toda la ejecución.
- Tu agente de código solo puede leer en producción.

Un entorno que hereda de otro marcado también cuenta. La marca es tuya: se guarda en la carpeta de datos de la app, así que tu equipo no la ve y el comando `routejay` no pregunta. No cubre un script en modo desarrollador que use su propia librería HTTP.

## Git

El módulo **Git** muestra los cambios, el historial y las ramas de la colección que tienes delante, y hace commit, fetch, pull y push con el `git` instalado en tu equipo. Los cambios se ven como peticiones; también puedes ver el archivo como texto. En un conflicto, elige un lado o mezcla los dos parte por parte.

Si la configuración del propio repositorio, o la de un submódulo, ejecuta órdenes (filtros, hooks, ayudantes), Routejay las enumera y no usa git ahí hasta que confías en el repositorio. Hazlo solo si sabes de dónde viene la carpeta.

## Modo Vim

*Preferencias › Atajos de teclado › Modo Vim en los editores de código*. Cuerpos, scripts, pruebas, documentación y archivos se abren en el modo normal de Vim; los campos de texto no cambian.

## Respuestas grandes

Desde 10 MB, Routejay muestra al momento el principio de la respuesta. *Mostrar todo* carga el resto, hasta 50 MB, y *Guardar en un archivo* sirve para cualquier tamaño. El filtro busca en la respuesta entera.

## Activar la IA y ver lo que envía

La IA está apagada por defecto y no se ve nada de ella hasta que la enciendes. Routejay no tiene un servicio de IA propio: pones la clave de un proveedor o un modelo que corre en tu máquina.

1. Abre *Preferences › AI* y enciende **AI Features**.
2. Elige de dónde salen las respuestas:
   - **OpenAI o Anthropic:** pega tu clave en la tarjeta del proveedor. *Test connection* la comprueba. Las claves se cifran con el llavero del sistema antes de guardarse.
   - **Un modelo en tu máquina:** en *OpenAI-Compatible Endpoints*, añade el preajuste **Ollama (local)** (`http://localhost:11434/v1`). No necesita clave y nada sale de tu máquina.
   - **Cualquier otro servicio compatible con OpenAI:** añade un endpoint con su dirección y, si la pide, una clave.
3. Úsala donde la necesites: el panel *AI Assistant* para preguntar sobre una petición, o los botones *Generate* de los editores de scripts y tests.

El **autocompletado en línea** de los editores de scripts envía tu código mientras escribes, así que tiene su propio interruptor en *Preferences › AI*, también apagado por defecto.

### Qué se envía

Antes de que nada llegue a un proveedor, Routejay oculta lo que parece secreto: cabeceras y parámetros sensibles, contraseñas en URLs, valores con forma de credencial (tokens, claves de API, claves privadas) y los valores de las variables secretas. De una respuesta solo se envía su estructura (claves y tipos), no sus valores. En *Preferences › AI* puedes añadir nombres propios de cabeceras y variables que ocultar.

Para verlo tú mismo:

- **See exactly what will be sent**, en el AI Assistant, abre el texto que saldría, con cada valor oculto marcado y contado.
- **Review before sending** (*Preferences › AI*) muestra esa misma vista previa cada vez y espera a que pulses *Send*.

Los valores ocultos se sustituyen por marcadores como `<redacted:1>`, y Routejay vuelve a poner los valores reales en lo que escribe el asistente, así que aplicar una sugerencia nunca borra un valor real. Un secreto sin forma reconocible dentro de texto libre puede no detectarse; para eso está la vista previa.

## OAuth2: la dirección de retorno

Con los tipos *Authorization Code* e *Implicit*, Routejay recibe la respuesta del proveedor en tu propia máquina. La dirección de retorno por defecto es:

```
http://127.0.0.1:47831/oauth2/callback
```

1. En la configuración de tu proveedor (la aplicación OAuth que creaste en GitHub, Google, Auth0…), añade esa dirección a las URLs de retorno o redirección permitidas.
2. En la pestaña *Auth* de la petición, elige OAuth 2.0 y deja *Callback URL* con su valor por defecto.
3. Pulsa **Get Access Token** e inicia sesión.

Por defecto el inicio de sesión ocurre en una ventana de Routejay. Para usar tu navegador habitual (útil si ya tienes la sesión abierta ahí, o para passkeys), activa *Use System Browser for OAuth2 Authorization* en *Preferences › General*. Routejay escucha entonces solo en `127.0.0.1`, hasta que llega la respuesta, cancelas o pasan cinco minutos.

- **El puerto 47831 ya está en uso:** cambia el puerto en *Callback URL* y registra la nueva dirección en tu proveedor.
- **Escribe `127.0.0.1`, no `localhost`:** solo la dirección numérica se trata como local.
- Los tokens se guardan cifrados y se reutilizan tras reiniciar, así que no tienes que iniciar sesión cada vez.

## Dónde está cada cosa en el disco

| Qué | Dónde |
|---|---|
| Colecciones, peticiones, ajustes de colección y carpeta, entornos | La carpeta de la colección, que eliges tú. Archivos `.bru` o `.yml` normales |
| Valores de entorno marcados como secretos | Fuera de la colección: cifrados en la carpeta de datos de la app, para que no acaben en Git |
| Preferencias, entornos globales, tokens OAuth2 guardados y claves de IA (los dos cifrados) | La carpeta de datos de la app |
| Cambios sin guardar, que se conservan para recuperarlos tras un cierre inesperado | La carpeta de datos de la app |
| La copia de los archivos `.bru` que se hace al migrar una colección a YAML | La carpeta de datos de la app, durante los días fijados en *Preferences › General* (30 por defecto) |

La carpeta de datos de la app depende del sistema. *Preferences › General › Privacy › Where your data lives* muestra la ruta exacta. Con Routejay instalado suele ser:

- Linux: `~/.config/Routejay`
- macOS: `~/Library/Application Support/Routejay`
- Windows: `%APPDATA%\Routejay`

Desinstalar Routejay no borra esta carpeta ni tus colecciones: si lo vuelves a instalar, tus datos siguen ahí. Para quitarlo todo, borra la carpeta a mano.

### Modo portátil

Para llevar Routejay en una memoria USB, o usarlo en un equipo sin dejar rastro, crea una carpeta llamada **`routejay-data`** junto a la app: junto al `.exe` en Windows (la descarga `…_win_portable.exe` funciona sin instalar), junto al archivo `.AppImage` en Linux o junto a `Routejay.app` en macOS. Si Routejay encuentra esa carpeta al arrancar, guarda todo ahí en lugar de en las carpetas de arriba: preferencias, entornos, secretos, historial y cachés, y las colecciones nuevas van a `routejay-data/collections`. Los secretos siguen cifrados con el llavero del sistema, así que solo se abren en el equipo que los guardó. Una copia portátil no se actualiza sola; avisa cuando hay una versión nueva.

## Reportar un problema

Abre un issue en **[github.com/diegobarreramilla/routejay-pb/issues](https://github.com/diegobarreramilla/routejay-pb/issues)**. *Preferences › Support › Report Issues* lleva al mismo sitio, y algunas pantallas lo abren con los datos ya puestos:

- **La consola de desarrollo** (el botón *Dev Tools* de la barra inferior): el detalle de un error tiene un botón *Report Issue* que rellena el mensaje y la traza.
- **El informe de importación** de Postman e Insomnia: *Report on GitHub* lista lo que no se pudo importar. Si marcas *Include failed request data*, añade también esas peticiones.

Antes de enviarlo, lee lo que se rellenó y quita lo privado: un mensaje de error o una petición pueden llevar una URL, una cabecera o un token. Añade la información de diagnóstico: *Ayuda › Copiar información de diagnóstico…* (o *Preferencias › Ayuda*) muestra tus versiones de Routejay, Electron y del sistema y algunos ajustes, nunca direcciones, rutas, nombres ni claves, y copia ese texto después de que lo leas.

Para reportar una vulnerabilidad de seguridad no abras un issue público: sigue [security.md](../security/security_es.md).
