## Seguridad

[English](../../security.md) | **Español**

Routejay maneja claves de API, tokens y URLs privadas, así que los problemas de seguridad se tratan como el tipo de fallo más urgente.

## Reportar una vulnerabilidad

Usa el **reporte privado de vulnerabilidades** de GitHub en el repositorio: [Report a vulnerability](https://github.com/diegobarreramilla/routejay-pb/security/advisories/new) (*Security → Report a vulnerability*). Solo quien mantiene el proyecto ve el reporte.

**No reportes vulnerabilidades en issues ni discusiones públicas.**

Incluye todo lo que puedas:

- **Tipo de problema** (por ejemplo, un secreto enviado en claro, un archivo leído fuera de la colección, un paquete de npm malicioso).
- **Archivos afectados** y dónde está en el código (commit, rama o ruta).
- **Configuración especial** necesaria para reproducirlo.
- **Pasos para reproducirlo** y, si la tienes, una prueba de concepto.
- **Impacto:** qué podría hacer un atacante.

## Qué cubre

Todo este repositorio, y en especial los puntos donde la promesa de Routejay podría romperse:

- una conexión de red que el usuario no inició (ver [`docs/privacy/network-inventory.md`](../privacy/network-inventory.md));
- secretos que llegan a un proveedor de IA, a un registro o a una exportación sin la redacción y la vista previa;
- el receptor local de OAuth2, el esquema `routejay://` y los visores que abren archivos locales.

Las vulnerabilidades del propio Bruno se deben reportar también al proyecto Bruno, siguiendo su política de seguridad.
