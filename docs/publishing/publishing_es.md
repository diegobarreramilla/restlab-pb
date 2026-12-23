### Publicar RestLab

[English](../../publishing.md) | **Español**

RestLab no tiene todavía una versión publicada ni está en ningún gestor de paquetes. Los primeros instaladores (Linux primero) están previstos en el roadmap §8.2, con sumas de comprobación y un SBOM para cada descarga.

Hasta entonces, no publiques compilaciones de RestLab en gestores de paquetes ni tiendas de aplicaciones. Cuando haya versiones, este archivo indicará los canales oficiales.

#### Notas de versión que lee RestLab

Preferencias › Actualizaciones (y Ayuda › Buscar actualizaciones…) muestra las versiones más nuevas que la instalada, con sus notas, cuando el usuario lo pide. Dos comentarios HTML en las notas de una versión, que GitHub no muestra, cambian lo que dice:

- `<!-- restlab:security -->` marca la versión como corrección de seguridad.
- `<!-- restlab:minimum-version 1.0.3 -->` avisa a quien tenga una versión anterior a la 1.0.3 de que debe actualizar. Úsalo para una corrección demasiado importante como para saltársela.

Los borradores nunca se muestran, y las prerreleases solo a quien ya tiene una.

Nunca publiques RestLab, ni una compilación suya, con el nombre o el logo de **Bruno**: son marcas de sus dueños. La política de distribución de Bruno está en su repositorio.
