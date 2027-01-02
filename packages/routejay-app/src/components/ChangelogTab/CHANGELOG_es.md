## Novedades de Routejay

Routejay es un cliente de API local-first. Tus colecciones son archivos normales en tu disco, y la app no pide ninguna cuenta.

### Nada sale de tu equipo si no lo inicias tú

* **Sin telemetría.** El código de analítica se quitó, no solo se apagó.
* **Sin anuncios.** Ya no está la campana de notificaciones, que solo mostraba avisos del servidor de otro proyecto.
* **Una excepción, una vez al día.** Routejay lee la lista de sus propias versiones para encontrar actualizaciones, y no envía nada sobre ti. El modo estricto de red la detiene.
* **Las imágenes de otros servidores te esperan.** La documentación de una colección solo las carga cuando pulsas Cargar.
* **OAuth2 funciona en tu equipo.** El inicio de sesión vuelve a una dirección local de corta duración, así que ninguna página web tiene que devolver el código a la app.

### Una petición que falla señala la causa

* **Un 500 ofrece una salida.** Conecta los logs de tu servidor desde la propia respuesta. Envía otra vez y Routejay muestra la causa probable y abre la línea de código.
* **Ve la línea que respondió.** Con tu servidor de Node.js conectado, la pestaña Diagnóstico de una respuesta muestra la línea que respondió, rechazó la petición o falló, y las funciones por las que pasó. Está apagado hasta que lo conectas, y solo se conecta a tu propio equipo.
* **Una sesión caducada se arregla con un clic.** Cuando el servidor rechaza el token y otra petición de la colección lo da, la respuesta ofrece enviar esa y repetir la tuya.
* **Tus peticiones se conectan solas.** El módulo Recorrido encuentra los valores fijos que tiene la respuesta de otra petición, como un token o un número de pedido, y cambia los que aceptes por variables, todos a la vez.
* **Un camino se convierte en prueba.** En el módulo Recorrido, lleva una petición y todos los pasos que necesita a Ejecuciones, en orden, o copia el comando que los ejecuta en la terminal o en CI.
* **Ejecuciones en el orden correcto.** Ejecuciones te dice cuándo una petición va antes que la que le da un valor, y las ordena por ti. Las peticiones que eliges y su orden siguen ahí cuando vuelves a abrir la app.
* **La comparación con el código conoce campos, tipos y cabeceras.** Con una descripción OpenAPI, el resumen de la colección enumera lo que a cada petición le falta, lo que envía sin estar descrito y lo que envía con otro tipo.
* **Y añade lo que falta.** Acepta el arreglo propuesto y la petición gana los parámetros, las cabeceras y los campos obligatorios que le faltan, con los valores de ejemplo de la descripción.
* **Lo ves sin buscarlo.** Junto a Peticiones, la barra lateral dice cuántas diferencias hay con tu proyecto. Púlsalas para ver la lista.
* **Más backends.** Routejay también lee las rutas de NestJS, Next.js, Django, Go (Gin, Echo, Fiber, Chi, Gorilla Mux y `net/http`), Laravel y Ruby on Rails.
* **Código y logs en un paso.** Elige la carpeta de tu proyecto y Routejay pregunta a qué backend llama la colección, si hay varios, y ofrece los logs del contenedor Docker que contesta por él.
* **Una colección a partir de tu código.** Elige la carpeta de tu proyecto y Routejay crea las peticiones que faltan, sin enviar ninguna. Si tu servidor publica una descripción OpenAPI, puede leer ahí qué recibe cada ruta.
* **El entorno, ya preparado.** Routejay encuentra el puerto en el que escucha tu proyecto y las variables que les faltan a tus peticiones, y crea el entorno cuando lo revisas. Nunca abre tu `.env` real.
* **`routejay check`** busca problemas en una colección desde la terminal, y `--drift` la compara con tu proyecto. Su código de salida hace fallar un trabajo de CI.

### Tu propio agente de código puede usar Routejay

* **Un servidor MCP local.** Enciéndelo en Preferencias › Agente y Claude Code, Codex, Cursor u otro agente podrá leer la última petición que falló, con las líneas de log del servidor y la ruta en tu código. Solo escucha en tu equipo y está apagado hasta que lo enciendes.
* **Propone, y tú decides.** El agente puede volver a enviar una petición para comprobar su arreglo, y deja sus cambios en tus peticiones sin guardar para que los revises. Los valores secretos no los ve.

### Servidores simulados

* **Una API que responde antes de existir.** Crea un servidor simulado desde los ejemplos de una colección o desde un archivo OpenAPI, y elige la respuesta con reglas. Solo escucha en tu equipo.

### Prueba quién puede leer qué

Probar la autorización, en el menú de una petición, la envía otra vez sin credenciales o como otro entorno, y muestra si el servidor la rechaza. Funciona contra tu equipo y los servidores que indiques que son tuyos.

### Así está bien

Convierte una respuesta buena en un test con un clic. Routejay envía otra vez un GET para dejar fuera lo que siempre cambia, y te enseña cada valor antes de escribirlo.

### Ejecuta con datos

* **Una vez por fila.** Elige un archivo CSV o JSON en el ejecutor y sus columnas pasan a ser variables. Cada fila tiene sus resultados, y empieza sin las variables de la anterior.
* **Igual en la terminal** con `--csv-file-path`, `--json-file-path` e `--iteration-count`.

### Producción pregunta antes de cambiar nada

* **Marca un entorno como producción** con el escudo del editor de entornos. Se ve en rojo, y Routejay pregunta antes de enviar con él un POST, PUT, PATCH, DELETE, una mutación de GraphQL, una llamada gRPC o un WebSocket, también desde un script.
* **Una ejecución pregunta una sola vez**, y tu agente de código solo puede leer ahí.

### Git sin salir de la app

* **Cambios, historial y ramas** de una colección, mostrados como peticiones y no como texto.
* **Conflictos parte por parte.** Quédate con tus cabeceras y su cuerpo, y mira quién cambió cada una.
* **Nada se ejecuta por sorpresa.** Un repositorio cuya configuración ejecuta órdenes no se toca hasta que confías en él.

### Ven de Postman sin perder trabajo

Se importan colecciones en los formatos v2.0, v2.1 y v3, con un informe de lo que no se pudo traer.

### Trae lo que grabó el navegador

* **Importa un archivo HAR** y recibe sus llamadas a la API como colección, una vez cada una y sin imágenes, estilos ni scripts.
* **Tu sesión se queda fuera.** Las cookies, los tokens y las contraseñas pasan a ser variables secretas vacías, y Routejay te dice cuáles rellenar.
* **Pega lo que tengas.** La barra de la URL y la ventana de petición nueva leen un comando cURL, una llamada `fetch`, una petición HTTP en crudo, una entrada de un HAR o una línea del log de tu servidor.

### Documentación lista para entregar

* **Un solo archivo ligero, sin conexión.** Generar documentación escribe una página con buscador, ejemplos de código, tus ejemplos guardados y un selector de entorno. También sirve para una sola carpeta, y se imprime en PDF.
* **Quien la recibe se la lleva como quiera.** El botón Descargar ofrece PDF, Markdown o la colección para abrirla en Routejay, y dice para qué sirve cada una. La página estrena aspecto, claro y oscuro.
* **Los secretos se quedan fuera.** Los tokens y contraseñas escritos a mano pasan a ser variables, y Routejay te dice cuántos.
* **Desde la terminal.** `routejay docs generate` escribe la misma página, o Markdown para un repositorio o un agente de IA.

### Las respuestas grandes se abren al momento

La primera parte de una respuesta de más de 10 MB aparece enseguida, con botones para mostrarla entera o guardarla en un archivo.

### Siempre sabes cuándo no tienes conexión

Una etiqueta corta en la parte de arriba de la ventana dice cuándo el equipo no tiene salida a la red, y un breve aviso aparece cuando vuelve. Lo que estaba esperando a la red sigue solo.

### La IA es opcional y no hace nada hasta que la pides

* **Apagada por defecto.** Apagada, no se ve ningún control de IA ni se envía nada.
* **Con tu propia clave, o en tu equipo.** OpenAI, Anthropic, cualquier servicio compatible con OpenAI, o un modelo local como Ollama, sin clave.
* **Mira lo que se enviaría.** La vista previa enseña el texto exacto, con los secretos ya ocultos, antes de enviarlo.
* **Revisa antes de enviar.** Enciende un paso de confirmación para aprobar cada petición a la IA.
* **Los secretos se ocultan, y vuelven a su sitio.** Los tokens, contraseñas y claves se sustituyen por marcadores numerados antes de enviar. Cuando el asistente reescribe un script, los valores reales vuelven al aplicar el cambio.
* **El autocompletado va aparte** y sigue apagado hasta que lo enciendes.

### La app se adapta a ti

* **Español e inglés**, temas que puedes importar y modo Vim en los editores de código (Preferencias › Atajos de teclado).
* **Modo portátil.** Crea una carpeta `routejay-data` junto a la app y todo se queda en ella, lista para una memoria USB.
* **Actualizaciones a tu ritmo.** Instala, pospón o salta una versión. Las correcciones de seguridad se instalan siempre, al cerrar la app.

### Lo demás

* Las licencias de todo lo que Routejay lleva dentro están en Preferencias › Ayuda.
* La app se llama ahora Routejay. Los archivos de las colecciones conservan sus formatos y se siguen abriendo en otras herramientas que los leen.
* Ayuda, Soporte y las pantallas de error llevan a la guía, los problemas y el código de Routejay, y a ningún otro proyecto.
* Routejay tiene su propio icono.
