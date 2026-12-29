### Publicar Routejay

[English](../../publishing.md) | **Español**

Routejay no tiene todavía una versión publicada ni está en ningún gestor de paquetes. Los primeros instaladores (Linux primero) están previstos en el roadmap §8.2, con sumas de comprobación y un SBOM para cada descarga.

Hasta entonces, no publiques compilaciones de Routejay en gestores de paquetes ni tiendas de aplicaciones. Cuando haya versiones, este archivo indicará los canales oficiales.

#### Notas de versión que lee Routejay

Una vez al día, Routejay instalado lee la lista de versiones (`src/app/auto-update.js`); Preferencias › Actualizaciones (y Ayuda › Buscar actualizaciones…) también la muestra cuando el usuario lo pide. Dos comentarios HTML en las notas de una versión, que GitHub no muestra, la hacen **obligatoria**:

- `<!-- routejay:security -->` marca la versión como corrección de seguridad.
- `<!-- routejay:minimum-version 1.0.3 -->` avisa a quien tenga una versión anterior a la 1.0.3 de que debe actualizar. Úsalo para una corrección demasiado importante como para saltársela.

Una versión obligatoria se busca aunque el usuario haya desactivado las actualizaciones automáticas, y no se puede posponer ni saltar: el instalador de Windows y el AppImage la descargan y la instalan al cerrar la app; macOS (sin firma), `.deb` y las copias portátiles muestran un aviso con la descarga. Cualquier otra versión es opcional: se instala igual solo mientras *Instalar actualizaciones automáticamente* está activado, y el usuario puede posponerla una semana o saltarla. El modo estricto de red detiene toda búsqueda.

Los borradores nunca se muestran, y las prerreleases solo a quien ya tiene una. Una versión debe llevar los `latest.yml` y `latest-linux.yml` que sube el workflow: el actualizador descarga los archivos de esa versión exacta y comprueba su SHA-512.

#### La CLI en npm

La CLI (`routejay`, con `bru` como alias) está lista para publicarse pero no se ha publicado: falta elegir su nombre en npm. Usa las versiones de Routejay de los paquetes del monorepo, que se llaman igual que los de Bruno en npm, así que no se publica directamente desde `packages/routejay-cli`. En su lugar:

1. Construye los paquetes compartidos (`npm run setup`).
2. `npm run pack:cli -- --name <nombre-npm>` escribe `packages/routejay-cli/out-npm/<nombre-npm>-<versión>.tgz`, con los paquetes internos dentro y sus dependencias añadidas a las de la CLI.
3. Pruébalo en una carpeta limpia: `npm install <archivo>.tgz`, después `npx routejay --version` y `npx routejay run` sobre una colección.
4. `npm publish <archivo>.tgz` desde la cuenta dueña del nombre.

#### Ensayar una actualización antes de publicarla

`ROUTEJAY_UPDATE_SERVER` hace que Routejay instalado use un servidor de prueba en lugar de GitHub: lee `<servidor>/releases` (el mismo JSON que la API de versiones de GitHub) y descarga de `<servidor>/download/v<versión>/`. Construye la siguiente versión con `-c.extraMetadata.version=<versión>`, sirve ahí su `latest-linux.yml` y su AppImage, arranca el AppImage actual con la variable y comprueba que la versión nueva se instala al cerrar la app.

Nunca publiques Routejay, ni una compilación suya, con el nombre o el logo de **Bruno**: son marcas de sus dueños. La política de distribución de Bruno está en su repositorio.
