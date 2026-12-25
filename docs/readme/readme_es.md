<br />
<img src="../../assets/brand/app-icon.svg" width="80" alt="RestLab"/>

### RestLab: un cliente de API local primero

[English](../../readme.md) | **Español**

Un cliente de API de escritorio que lee tu proyecto: cuando una petición falla, te enseña lo que registró tu servidor y la línea de código que lo causó.

**[Descargar para Windows, macOS y Linux](https://github.com/diegobarreramilla/restlab/releases)** · [Guía](../guide/README_es.md) · [Línea de comandos](#línea-de-comandos)

> Aún no ha salido la primera versión pública. Hasta entonces, RestLab se compila desde el código (ver [Desarrollo](#desarrollo)).

![Una respuesta 500 junto a lo que registró el servidor al responder, con un enlace a la línea de código](../../assets/images/restlab.es.webp)

RestLab es un cliente de escritorio de código abierto para explorar y probar APIs. Es un fork de [Bruno](https://github.com/usebruno/bruno) (MIT) construido alrededor de una promesa: **local primero**.

- **Sin cuenta y sin telemetría.** No se mide nada sobre ti.
- **Ninguna conexión que no hayas iniciado tú.** Las peticiones que envías van a los servidores que escribes. Todo lo demás que podría salir a la red (la IA, buscar la descripción OpenAPI de un servidor) está apagado hasta que lo enciendes. [`docs/privacy/network-inventory.md`](../privacy/network-inventory.md) enumera cada conexión de salida y de dónde viene.
- **Tus colecciones son archivos de texto** en una carpeta que eliges, listas para Git. Las colecciones hechas con Bruno se abren y se guardan sin cambios.
- **Útil sin IA.** La IA es opcional, viene apagada, usa tu propia clave o un modelo local y enseña exactamente lo que enviaría antes de enviarlo.

## Qué añade RestLab a Bruno

**Privacidad comprobable**
- *Privacy*, en Preferencias, muestra dónde vive cada dato en disco y qué puede conectarse, con un **modo estricto de red** que impide a las ventanas de la app cargar nada de otra máquina y cuenta lo que bloqueó.
- Los tokens de OAuth2 se reciben en una dirección local de tu máquina; sin conexión aparece un aviso y las peticiones se reintentan al volver.

**Ayuda cuando una petición falla, sin IA**
- Una explicación clara de los fallos comunes (certificados, DNS, conexiones rechazadas, proxies, tiempos de espera) con el ajuste que los arregla.
- **Comparar** dos respuestas de la misma petición una junto a otra.
- Una **revisión de la colección** que encuentra variables sin definir, variables que faltan en algunos entornos, peticiones sin URL y nombres repetidos, y una **revisión de secretos** que encuentra claves guardadas en texto plano.

**Tu proyecto junto a tus peticiones**
- **Logs del servidor** al lado de cada respuesta, leídos de un contenedor Docker o de un archivo. Un 500 dice la causa probable y abre la línea de código.
- **Deriva del código:** qué peticiones guardadas ya no encajan con las rutas de tu proyecto y, con una descripción OpenAPI, qué cabeceras, parámetros y campos del cuerpo les faltan o envían con otro tipo. `restlab check --drift` dice lo mismo en CI.
- Un **servidor MCP local**, apagado hasta que lo enciendes, da a tu propio agente de programación el último fallo y la deriva.

**Escribir menos**
- **Rutas sugeridas** al escribir una URL, sacadas de la descripción OpenAPI sincronizada con la colección, de las peticiones de la propia colección, del servidor (cuando lo pides) o del **código de tu proyecto backend** (Express, FastAPI, Flask, Spring Boot y ASP.NET Core).
- **Importación OpenAPI fiel**, con un informe de lo que no se pudo trasladar, como en las importaciones de Postman e Insomnia.

**Git sin terminal**
- Una pestaña *Git* por colección: cambios con diff visual, commit, ramas, grafo del historial, autoría por campo, stashes, remotos y conflictos resueltos petición por petición o parte por parte.

**Nada se pierde**
- Los cambios sin guardar vuelven tras un cierre inesperado, también los de peticiones que nunca se guardaron.
- Al migrar una colección a YAML se guarda una copia de los archivos `.bru` durante los días que elijas.

**Una interfaz más tranquila**
- Menos avisos: solo los errores y las acciones sin resultado visible muestran uno.
- La barra de pestañas se puede ocultar.

Cómo usarlo (IA, OAuth2, dónde están tus datos, reportar un problema): [la guía de RestLab](../guide/README_es.md).

El plan, lo hecho y lo siguiente están en [`docs/ROADMAP.md`](../ROADMAP.md).

## Desarrollo

RestLab es una app de Electron y React en un monorepo de espacios de trabajo de npm. Hace falta la versión de Node fijada en [`.nvmrc`](../../.nvmrc).

```bash
nvm use
npm i --legacy-peer-deps
npm run setup      # compila los paquetes compartidos
npm run dev        # arranca Electron y la app de React a la vez
```

La guía completa (estructura, pruebas, lint, pull requests) está en [contributing_es.md](../contributing/contributing_es.md).

### Línea de comandos

La CLI de `packages/bruno-cli` ejecuta colecciones desde una terminal o un CI con el mismo motor que la app. El comando es `restlab`; `bru` sigue funcionando como alias:

```bash
restlab run                      # todas las peticiones de la colección
restlab run request.bru          # una sola petición
restlab run folder --env Local   # una carpeta con un entorno
restlab check --drift ../api     # lo que ya no coincide con tu proyecto
restlab import openapi --source spec.yaml --output ./collection
```

Los nombres de los paquetes (`@usebruno/*`), las carpetas y los formatos `.bru` y `.yml` conservan los nombres de Bruno para que las colecciones sigan siendo compatibles.

## Relación con Bruno

RestLab conserva los formatos de archivo de Bruno y trae de él arreglos elegidos uno por uno; no fusiona Bruno entero. Cómo se hace y qué se ha traído queda registrado en [`docs/upstream-sync.md`](../upstream-sync.md).

`Bruno` y su logo son marcas de sus dueños y RestLab no los usa. El aviso de copyright MIT de Bruno se conserva en [license.md](../../license.md), y la ventana *About* dice que RestLab está basado en Bruno.

## Contribuir y seguridad

- Cómo trabajar en RestLab: [contributing_es.md](../contributing/contributing_es.md) · cómo se decide: [governance.md](../../governance.md)
- Reportar una vulnerabilidad: [security.md](../../security.md)

## Licencia

[MIT](../../license.md), como Bruno.
