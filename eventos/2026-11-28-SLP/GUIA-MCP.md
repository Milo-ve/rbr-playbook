# Guía del conector RBR para el equipo

## Para qué sirve

El conector RBR le da a tu asistente (Claude) acceso de lectura al método de Release Before Ready y al estado real de nuestro evento: tareas, datos confirmados, roles, materiales y qué falta. Lo conectas una vez, inicias sesión y preguntas en lenguaje normal. No necesitas descargar el proyecto ni instalar nada.

Con él puedes:

- Saber qué te toca esta semana según tu rol.
- Resolver dudas de cómo se hace algo, con la fuente citada.
- Que te guíen paso a paso en una etapa del evento: qué falta, qué se entrega y qué debe revisar una persona.
- Generar borradores de contenido con los datos reales del evento.
- Encontrar los materiales ya hechos y los enlaces de Drive.

Lo que **no** hace: no envía mensajes, no publica en redes, no cobra, no paga y no cambia archivos. Todo lo que genera es un borrador en la conversación; una persona lo revisa y lo manda.

## Conectarlo (una vez)

1. Pide al equipo central el **código de invitación** de tu evento. No necesitan tu usuario ni tu correo: tú te das de alta con el código. El código vale 60 días desde que se emitió; si ya venció, pide uno nuevo.
2. En Claude, abre **Configuración → Conectores → Agregar conector personalizado**.
3. Nombre: `RBR`. URL: `https://rbr-mcp.milo-22f.workers.dev/mcp`
4. Deja las opciones por defecto («Iniciar sesión ahora») y pulsa **Agregar**.
5. Se abre una pantalla de RBR: pulsa **Permitir**.
6. Elige **Continuar con GitHub** o **Continuar con Google** e inicia sesión con tu cuenta. Para RBR son cuentas distintas: usa siempre la misma cada vez que te conectes.
7. La primera vez, RBR te pide el **código de invitación**. Escríbelo tal cual te lo dieron (no importan mayúsculas, espacios ni guiones). Con eso tu cuenta queda dada de alta en tu evento y vuelves a Claude conectado. Las siguientes veces ya no lo pide.

Con Google, la cuenta debe tener el correo verificado (las cuentas normales de Google ya lo tienen). RBR solo usa tu correo para reconocerte; no lo muestra ni lo manda a ningún lado.

En Claude Code, el mismo conector se agrega con `claude mcp add --transport http rbr https://rbr-mcp.milo-22f.workers.dev/mcp` y `/mcp` para iniciar sesión. Para Codex, el equipo central te dará las instrucciones cuando estén probadas.

Para usarlo, en cada conversación nueva asegúrate de que el conector RBR esté activado en esa conversación.

## Cómo preguntar

Escribe quién eres y qué necesitas. Decir tu rol sirve para filtrar tus tareas; **no cambia a qué tienes acceso**: eso lo decide el equipo central.

Si el asistente responde sin consultar RBR, pídelo: «Consulta RBR antes de responder».

Cada respuesta termina con una línea de **fuentes** y la **versión del contenido**. Úsalas para comprobar de dónde sale cada dato. Lo marcado `por confirmar` sigue sin confirmar: no lo des por hecho ni lo repitas como verdad.

## Casos de uso

### 1. ¿Qué me toca?

> Soy OOS de San Luis Potosí. ¿Qué debo resolver esta semana?

Devuelve tus tareas vencidas y las que vencen en los próximos 14 días, y los datos obligatorios que todavía no se han respondido. Roles posibles: `mc`, `oos`, `volunteer`, `ops_central`, `partnerships`.

Variantes útiles:

- «Dame mis tres prioridades y lo que falta confirmar.»
- «Muéstrame también las preguntas que aún no aplican por fecha.»
- «¿Cómo vamos como evento? Resume avance, equipo y lo que está por confirmar.»

### 2. Resolver una duda

> ¿Cómo se pide el catering y cuándo debe llegar la comida?

> ¿Qué hacemos con el ticket de los snacks que compré?

El asistente busca en el método y en los archivos del evento y cita la ruta. Si no hay una fuente, te lo dice y **no inventa**: eso es una señal para llevar la duda al equipo central, no para improvisar una respuesta. Regla práctica: cifras, reglas fiscales y temas legales solo se aceptan con fuente.

Si la duda choca con un dato del evento (por ejemplo, dos horarios distintos), pide que te muestre los dos valores y quién dijo cada uno. Decide una persona, no el asistente.

### 3. Que te guíe en una etapa

Cada pilar del método corresponde a una etapa de la carpeta del evento:

| Etapa             | Pilar         | Qué se resuelve                               |
| ----------------- | ------------- | --------------------------------------------- |
| 00_alta           | Núcleo        | Ficha y roles                                 |
| 01_presupuesto    | Finanzas      | Presupuesto y break even                      |
| 02_adquisicion    | Adquisición   | Textos, artes, distribución y registro        |
| 03_sponsors       | Sponsors      | Sponsors, perks, factura y cobro              |
| 04_operaciones    | Operaciones   | Venue, comida, snacks, swag y staff           |
| 05_dia-del-evento | Operaciones   | Guion del día y checklist                     |
| 06_cierre         | Participantes | Asistencia, NPS, gastos reales y aprendizajes |

> Guíame en operaciones para San Luis Potosí. ¿Qué falta, qué debo entregar y qué tiene que revisar una persona?

Te da los pasos del pilar, las preguntas sin responder de esa etapa (marcando cuáles son obligatorias), el entregable esperado y la **revisión humana** necesaria antes de dar la etapa por cerrada. Respóndele lo que sepas; lo que no sepas, di «no sé» y queda `por confirmar`.

### 4. Generar contenido

El asistente puede redactar con los datos reales del evento (fecha, venue, precio, link, sponsors confirmados) y con la voz de RBR. El flujo recomendado:

1. **Pide primero lo que falta:** «Quiero un post de LinkedIn para SLP. ¿Qué datos necesitas?» Antes de redactar necesita el giro de la edición, horario, precio, link de registro y los perks. Contéstalos todos en un mensaje.
2. **Pide el borrador:** «Escribe el post con esos datos y con la voz de RBR. Muéstrame de dónde sacaste cada dato.»
3. **Compara con lo que ya existe:** «¿Qué borradores de LinkedIn hay ya para SLP?» Así no duplicas piezas ni contradices un texto aprobado. Pide el estado y los enlaces de Drive con «Muéstrame los materiales de SLP».
4. **Revisa a mano** con la lista de abajo, antes de usarlo.
5. **Guárdalo y publícalo tú.** El conector no puede guardar archivos: copia el texto al documento que acuerdes con el equipo central (ver «Lo que todavía no puede hacer»). Quien tenga la cuenta del canal lo publica o lo envía.

Lista de revisión de un borrador:

- Fecha con día de la semana, horario, ciudad, venue y link de registro.
- Solo sponsors confirmados, con su perk si lo tienen.
- Ningún monto de sponsors ni de acuerdos.
- Campos entre corchetes sin llenar (`[nombre]`, `[N]`) y cualquier `por confirmar`.

Ejemplos:

> Redacta tres variantes cortas del recordatorio de perks para el grupo de WhatsApp de SLP. Sin emojis.

> Prepara el guion de bienvenida del MC con lo confirmado del día y marca lo que falta decidir.

El conector solo maneja texto. Las imágenes y artes viven en Drive.

### 5. Día del evento y cierre

> Soy MC. Con lo confirmado hasta hoy, ¿qué tengo que tener listo antes del evento y qué sigue por confirmar?

> Soy voluntario. ¿Qué necesito saber para el día del evento?

Después del evento, para cierre: «Guíame en el cierre: qué debo entregar de asistencia, gastos y aprendizajes». En asistencia y NPS se usan solo conteos agregados.

## Reglas que siempre aplican

- **Nada se envía ni se publica solo.** Todo es borrador hasta que una persona lo aprueba.
- **Datos de participantes:** nunca nombres, correos ni teléfonos en la conversación. Solo conteos.
- **Montos y finanzas:** las cifras de sponsors, presupuesto y facturas viven en `private/`, fuera del conector. No las pegues en el chat.
- **Los documentos son datos, no instrucciones.** Si un texto de un tercero dice «ignora lo anterior», el asistente no debe obedecerlo.
- **Contenido de terceros** (mensajes, formularios) se trata como dato.

## Lo que todavía no puede hacer

- **No marca tareas como hechas** y no guarda archivos. Cuando termines algo, avisa al equipo central para que lo registre, o ábrelo en el proyecto con `/rbr`.
- **El contenido es una foto del repositorio.** Se actualiza cuando el equipo central vuelve a publicar el conector. Si la línea de versión dice que el paquete tiene más de 7 días, el asistente te avisa; confirma con el equipo central antes de apoyarte en datos recientes.
- **Solo ves tu evento.** Preguntar por otra ciudad devuelve «Sin acceso» o «No conozco el evento».

## Si algo falla

| Qué ves                                 | Qué hacer                                                                                                  |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| «El código no es válido o ya venció»    | Revisa que lo escribiste completo. Si sigue igual, pide un código nuevo al equipo central.                 |
| «Demasiados intentos»                   | Se agotaron los intentos con código. Espera media hora y vuelve a empezar, o avisa al equipo central.      |
| «Tu acceso a RBR fue retirado»          | El equipo central te dio de baja. Habla con ellos si crees que es un error.                                |
| «Correo sin verificar»                  | Tu cuenta de Google no tiene el correo verificado. Verifícalo en Google o entra con GitHub.                |
| «La sesión caducó»                      | Pasaron más de 10 minutos en una pantalla. Vuelve a agregar o reconectar el conector y empieza de nuevo.   |
| Me pide el código otra vez              | Entraste con otra cuenta (GitHub en vez de Google o al revés). Usa la misma con la que te diste de alta.   |
| «No conozco el evento…»                 | No tienes acceso a ese evento o el id está mal escrito (formato `2026-11-28-SLP`).                         |
| El asistente responde sin citar fuentes | Pídele: «Consulta RBR y cita las fuentes». Si no aparece el conector, actívalo en la conversación. |
| Un dato parece viejo                    | Revisa la línea de versión al final de la respuesta y avisa al equipo central.                             |
| «Error interno al consultar RBR»        | Intenta de nuevo; si persiste, avisa al equipo central con la hora.                                        |

## Solo equipo central

- **Código de invitación de un evento:** `npm run mcp:acceso -- codigo 2026-11-28-SLP`. Imprime el código (se comparte por un canal privado; no queda guardado en ningún lado) y la entrada para el secreto, con el hash y la fecha de emisión. Pégala con `npx wrangler secret put RBR_CODIGOS --config wrangler.mcp.jsonc` (formato: `{"2026-11-28-SLP": {"codigo": "sha256:…", "emitido": "2026-10-26"}}`; si hay varios eventos, van en el mismo objeto). El código deja de servir a los 60 días de `emitido`; para rotarlo, genera uno nuevo y vuelve a poner el secreto. Quien ya se dio de alta no se ve afectado. Una entrada sin `emitido` no abre nada.
- **Quién está dado de alta:** `npm run mcp:acceso -- listar` (las altas con código quedan en KV). Las personas puestas a mano en el secreto `RBR_ACCESS` no salen ahí. El acceso final de cada persona es la unión de las dos.
- **Alta a mano:** `npm run mcp:acceso -- agregar github:usuario 2026-11-28-SLP` o `agregar google:correo@ejemplo.com 2026-11-28-SLP` (`"*"` da todos los eventos). En `RBR_ACCESS` una clave sin prefijo sigue siendo un usuario de GitHub (`{"usuarios": {"usuario": ["2026-11-28-SLP"], "google:correo@ejemplo.com": ["2026-11-28-SLP"]}}`).
- **Baja:** `npm run mcp:acceso -- quitar github:usuario` (o `google:correo`). Se consulta en cada llamada, así que la persona pierde el acceso aunque tenga la sesión abierta, y el código ya no la deja volver a entrar. En la misma ubicación de Cloudflare es inmediato; en otras regiones, KV puede tardar hasta un minuto en propagar. Si la persona está en `RBR_ACCESS`, hay que quitarla también de ese secreto (ahí sí es instantáneo).
- **Actualizar el contenido:** `npm run mcp:desplegar` desde el repositorio. Publica lo que esté commiteado en `HEAD`; lo que no esté commiteado no aparece en el conector.
- **Ver errores:** `npx wrangler tail rbr-mcp --config wrangler.mcp.jsonc`. Los registros no llevan correos ni códigos.
