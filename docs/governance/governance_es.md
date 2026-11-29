## Gobierno del proyecto

[English](../../governance.md) | **Español**

RestLab es un fork de Bruno que dirige quien lo mantiene. Este documento explica cómo se toman las decisiones y qué no cambia.

### Lo que no cambia

Estas reglas van antes que cualquier función, y no se acepta un cambio que rompa una de ellas:

1. **Local primero.** Sin cuenta, sin telemetría y sin conexiones que el usuario no haya iniciado. Una conexión de salida nueva la inicia el usuario o queda tras una preferencia apagada por defecto, y figura en [`docs/privacy/network-inventory.md`](../privacy/network-inventory.md).
2. **La IA es opcional.** Apagada por defecto, invisible mientras está apagada, con la clave del usuario o un modelo local, los secretos redactados con vista previa y nunca en segundo plano.
3. **Útil sin IA.** Nada que insista, interrumpa o anuncie versiones de pago.
4. **Las colecciones siguen abriéndose.** Los archivos escritos por Bruno o por un RestLab anterior se abren y se guardan sin perder datos.

### Cómo se decide

- **El plan** está en [`docs/ROADMAP.md`](../ROADMAP.md): cada meta dice por qué existe, cómo se hace y cuándo cuenta como hecha. Las decisiones abiertas están ahí con una recomendación, y cada una se anota cuando se toma.
- **Las ideas nuevas** van a [`docs/superpowers/ideas/`](../superpowers/ideas/) y solo entran en el plan si refuerzan la promesa o hacen útil la app sin IA, reutilizan algo que ya existe y tienen un «listo cuando» comprobable.
- **Lo hecho cada día**, cómo se comprobó y lo pendiente está en [`docs/sessions/`](../sessions/README.md).
- **Los cambios de Bruno** se traen uno por uno tras revisarlos, nunca con una fusión entera ([`docs/upstream-sync.md`](../upstream-sync.md)).

### Contribuciones

Los reportes de fallos y las ideas serán bienvenidos cuando el repositorio sea público. Los pull requests siguen [contributing_es.md](../contributing/contributing_es.md). Quien mantiene el proyecto decide qué entra en el producto, comparándolo con las reglas de arriba; una contribución puede ser buena y aun así no encajar.

### Versiones comerciales

No hay ninguna. Si alguna vez se plantea, lo que será siempre gratis se escribirá y se publicará **antes** de escribir código de pago (roadmap §11.5).
