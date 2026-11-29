## Contribuir a RestLab

[English](../../contributing.md) | **Español**

Gracias por querer mejorar RestLab. Antes de cambiar un comportamiento, lee las reglas del proyecto en [`.claude/CLAUDE.md`](../../.claude/CLAUDE.md) y el plan en [`docs/ROADMAP.md`](../ROADMAP.md). RestLab es local primero, la IA sigue siendo opcional y viene apagada, y las colecciones en disco deben seguir abriéndose.

### Tecnologías

RestLab está hecho con React y Electron, sobre el código de Bruno.

Bibliotecas que usa:

- CSS: Tailwind
- Editores de código: CodeMirror
- Estado: Redux
- Iconos: Tabler Icons
- Formularios: formik
- Validación: Yup
- Cliente de peticiones: axios
- Vigilancia de archivos: chokidar
- Idiomas: i18next

> [!IMPORTANT]
> Hace falta la versión de Node fijada en `.nvmrc` (v24). El proyecto usa espacios de trabajo de npm.

### Estructura

Todos los paquetes están en `packages/`. Conservan los nombres de Bruno (`bruno-*`, `@usebruno/*`) para que las colecciones y la CLI sigan siendo compatibles:

| Paquete | Qué contiene |
| --- | --- |
| `bruno-app` | La interfaz en React (proceso de renderizado) |
| `bruno-electron` | La app de escritorio en Electron (proceso principal) |
| `bruno-cli` | La línea de comandos para ejecutar colecciones |
| `bruno-common` | Utilidades compartidas |
| `bruno-requests` | Envío de peticiones (autenticación, red, etc.) |
| `bruno-converters` | Importar y exportar (Postman, Insomnia, OpenAPI, etc.) |
| `bruno-filestore` | Lectura y escritura de los archivos de colección |
| `bruno-io` | Escribe en disco una colección convertida |
| `bruno-sqlite` | Almacenamiento en SQLite |
| `bruno-lang` | Intérprete del lenguaje `.bru` |
| `bruno-toml` | Intérprete de TOML |
| `bruno-schema` / `bruno-schema-types` | Validación del esquema y tipos compartidos |
| `bruno-js` | Entornos de ejecución de scripts, pruebas, variables y aserciones |
| `bruno-query` | Consultas con navegación profunda, filtros y mapeo |
| `bruno-graphql-docs` | Explorador de documentación de GraphQL |
| `bruno-tests` | Colección y servidor de prueba que usan las pruebas de la CLI |

Las pruebas de extremo a extremo (Playwright) están en la carpeta `tests/` de la raíz.

## Desarrollo

### 1. Preparar

```bash
# usa la versión de Node de .nvmrc
nvm use

# instala dependencias y compila todos los paquetes
npm run setup
```

`npm run setup` hace lo siguiente:

- borra las carpetas `node_modules` existentes;
- instala las dependencias (`npm i --legacy-peer-deps`) y los módulos nativos de la plataforma;
- compila los paquetes compartidos: `graphql-docs`, `bruno-query`, `bruno-common`, `bruno-converters`, `bruno-requests`, `schema-types`, `bruno-filestore`, `bruno-io` y `bruno-sqlite`;
- empaqueta las bibliotecas del sandbox de JavaScript de `bruno-js`.

### 2. Arrancar la app

```bash
# Electron y la app de React a la vez
npm run dev

# o con recarga en caliente del proceso principal
npm run dev:watch
```

También se pueden arrancar por separado:

```bash
# la app de React (terminal 1)
npm run dev:web

# Electron (terminal 2)
npm run dev:electron
```

### Recompilar los paquetes compartidos

`npm run dev` **no** recompila los paquetes compartidos. Si cambias uno (por ejemplo `bruno-common`, `bruno-requests`, `bruno-filestore` o `bruno-sqlite`), recompílalo para que la app vea el cambio:

```bash
npm run build:bruno-common
npm run build:bruno-requests
npm run build:bruno-filestore
npm run build:bruno-io
npm run build:bruno-sqlite

# o deja un vigilante mientras trabajas
npm run watch:common
npm run watch:requests
npm run watch:converters
```

### Cambiar la carpeta `userData` de Electron

En modo de desarrollo, si existe la variable `ELECTRON_USER_DATA_PATH`, se usa como carpeta `userData`:

```sh
ELECTRON_USER_DATA_PATH=$(realpath ~/Desktop/restlab-test) npm run dev:electron
```

Así se crea una carpeta `restlab-test` en el escritorio y la app la usa en lugar de tu perfil.

### Problemas comunes

Si `npm install` da un error `Unsupported platform`, borra `node_modules` y `package-lock.json` y vuelve a ejecutar `npm install`:

```shell
# borra node_modules de las subcarpetas
find ./ -type d -name "node_modules" -print0 | while read -d $'\0' dir; do
  rm -rf "$dir"
done

# borra los package-lock de las subcarpetas
find . -type f -name "package-lock.json" -delete
```

## Pruebas

Añade pruebas junto a tus cambios:

- **Unitarias** (Jest) para cambios de lógica, en el paquete que cambias.
- **De extremo a extremo** (Playwright) para cambios que ve el usuario. Consulta la [guía de pruebas con Playwright](../playwright-testing-guide.md).

### Unitarias

```bash
# las de un paquete
npm run test --workspace=packages/bruno-app
npm run test --workspace=packages/bruno-electron
npm run test --workspace=packages/bruno-cli
npm run test --workspace=packages/bruno-converters

# un solo archivo
npm run test --workspace=packages/bruno-app -- path/to/file.spec.js

# todas
npm test --workspaces --if-present
```

### De extremo a extremo

```bash
# toda la batería
npm run test:e2e

# un solo archivo (el proyecto es obligatorio)
npx playwright test tests/collection/create/create-collection.spec.ts --project=default
```

En un escritorio con Wayland añade `PLAYWRIGHT_ELECTRON_ARGS="--ozone-platform=x11"`. Sin eso, la ventana de Electron puede quedar oculta y cada clic agota el tiempo de espera.

## Lint

```bash
npm run lint:fix
```

Sigue también las [normas de código](../../CODING_STANDARDS.md).

## Traer arreglos de Bruno

Los arreglos de Bruno se traen uno por uno, nunca con una fusión entera. El procedimiento y el registro de lo traído están en [`docs/upstream-sync.md`](../upstream-sync.md).

## Pull requests

- Mantén cada pull request pequeño y centrado en una sola cosa.
- Añade pruebas unitarias o de extremo a extremo que cubran el cambio cuando proceda.
- Usa estos nombres de rama:
  - `feature/<nombre>`: cambios de una función concreta, por ejemplo `feature/dark-mode`.
  - `bugfix/<nombre>`: solo el arreglo de un fallo concreto, por ejemplo `bugfix/bug-1`.
