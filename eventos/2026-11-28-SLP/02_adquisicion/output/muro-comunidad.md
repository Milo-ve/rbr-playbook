# Muro de la comunidad RBR

Borrador · 27 de noviembre de 2026 · revisión de Milo pendiente.

Actualización técnica del 27 de noviembre: el muro quedó desplegado y se comprobó el ciclo de subida, moderación y borrado con una imagen sintética. Compresión y cupo: [continuación y pendientes](muro-continuacion.md), con [evidencia separada](muro-continuacion-evidencia.md). La prueba física en iPhone y la revisión del mensaje siguen pendientes.

Una página con link público y sin login. Ahí quienes ya fueron a un RBR comparten su idea, hasta 4 fotos, un video de hasta un minuto, el link de lo que construyeron o cómo les sirvió el espacio. Se presenta en la apertura de SLP el 28 de noviembre.

El código vive en `muro/` (Worker `rbr-muro`, config `wrangler.muro.jsonc`). Los aportes y videos se guardan en Cloudflare R2, no en este repositorio.

## Links

| Para qué                        | Link                                                            |
| ------------------------------- | --------------------------------------------------------------- |
| Formulario (el que va al grupo) | https://rbr-muro.vravura.workers.dev/ · desplegado y comprobado |
| Muro público                    | `…/muro`                                                        |
| Proyector (apertura)            | `…/muro?presentar`                                              |
| Moderar                         | `…/admin` (contraseña: secreto `MURO_ADMIN`)                    |

## Reglas

- Nada aparece en el muro sin aprobación en `/admin`. Cada aporte entra como «por revisar».
- No se pide teléfono ni correo. Nombre, ciudad, primer RBR y número de veces son opcionales.
- Enviar exige marcar una casilla de permiso para mostrar el aporte en el muro y en la apertura.
- No se guarda la IP. Los límites por conexión usan una huella cifrada que se borra sola en una hora.
- Para corregir ortografía, un nombre o una ciudad: `/admin` → «Editar». El aporte conserva su estado, su fecha, sus fotos y su video.
- Si alguien pide que se borre su aporte: `/admin` → «Borrar para siempre» (borra el aporte, su video y sus fotos).
- Las fotos se reducen a 1600 px en el teléfono antes de enviarse y pierden los datos de ubicación de la cámara.
- Si el aporte trae link, el muro arma una vista previa al recibirlo: título e imagen de la página (la de compartir, la tarjeta de GitHub si es un repo o, si no hay, una captura con Browser Rendering). La imagen se guarda en R2 junto al aporte y se ve en `/admin` antes de aprobar. Si no conviene proyectarla: «Quitar imagen del link». Si el sitio estaba caído: «Volver a generar vista previa». En el proyector, un aporte sin foto ni video usa esa imagen. Sitios que bloquean bots (LinkedIn, algunos con Cloudflare) pueden quedarse solo con la dirección.

## Mensaje para el grupo de WhatsApp de la comunidad

Sin enviar. Copiar solo el cuerpo.

> Hola, comunidad 👋
>
> Mañana, 28 de noviembre, es la primera Release Before Ready en San Luis Potosí, y muchas de las personas que van es su primera vez.
>
> Queremos enseñarles en la apertura lo que estos espacios han hecho por quienes ya fueron: lo que construyeron, a quién conocieron, quién les ayudó y a quién ayudaron.
>
> ¿Nos ayudas con 2 minutos? Aquí puedes dejar tu idea o proyecto, el link de lo que hiciste, fotos o un video de hasta un minuto grabado desde el celular:
> https://rbr-muro.vravura.workers.dev/
>
> Lo revisamos antes de mostrarlo. Lo que llegue antes de las 8:00 am entra en la presentación. ¡Gracias!

La hora de corte es una propuesta, por confirmar con el horario de la apertura.

## Mensaje personal (1 a 1)

Para quienes Milo conoce del grupo. El mensaje del grupo salió el 27 de noviembre a las 8:00 am y no llegó ningún aporte. Sin enviar. Cambiar lo que está entre [corchetes].

**Si sabes qué hizo la persona:**

> Hola [nombre], ¿cómo vas?
>
> Mañana es la primera RBR en San Luis Potosí, y en la apertura queremos enseñar lo que ha salido de estos espacios. Me acordé de ti por [tu proyecto / lo que armaste en el RBR de ___].
>
> ¿Me harías el paro de subirlo? Son 2 minutos desde el celular: la idea, el link y, si quieres, una foto o un video corto.
> https://rbr-muro.vravura.workers.dev/
>
> No tiene que estar terminado, de eso se trata RBR 😄 Lo reviso antes de mostrarlo, y si lo subes antes de mañana a las 8 am entra en la presentación.

**Si no sabes bien qué hizo:**

> Hola [nombre] 👋
>
> Mañana arranca la primera RBR en San Luis Potosí y en la apertura vamos a mostrar lo que la comunidad ha construido o lo que le ha dejado ir a un RBR.
>
> ¿Me ayudas con 2 minutos? Puede ser un proyecto, una idea, un link o solo contar cómo te sirvió:
> https://rbr-muro.vravura.workers.dev/
>
> Lo que subas antes de mañana a las 8 am entra en la presentación. ¡Gracias!

**Recordatorio (solo si contestó que sí y no ha subido nada):**

> ¡Gracias! Te dejo el link a la mano por si se te pasa: https://rbr-muro.vravura.workers.dev/ 🙌

## En la apertura

1. Abrir `…/muro?presentar` en la laptop del proyector, de preferencia en Chrome o Safari en Mac (los videos `.mov` del iPhone se reproducen ahí sin problema).
2. Pulsar «Pantalla completa» o la tecla F.
3. Avanzar con las flechas ← →. La barra espaciadora pausa. Las diapositivas de texto avanzan solas cada 14 segundos y las de video al terminar el video.
4. La portada muestra solo totales: aportes, ciudades, videos y la suma de las veces que la gente ha ido a RBR.
5. El proyector revisa cada minuto si hay aportes nuevos aprobados.

## Despliegue (una vez)

1. `npx wrangler login`
2. Activar R2 en el dashboard de Cloudflare, si no está activo.
3. `npx wrangler r2 bucket create rbr-muro`
4. `npx wrangler kv namespace create MURO_KV` y pegar el `id` en `wrangler.muro.jsonc`.
5. `npx wrangler secret put MURO_ADMIN --config wrangler.muro.jsonc` (la contraseña de moderación).
6. `npm run muro:desplegar` (corre typecheck y los tests del muro, luego despliega).
7. Enviar un aporte de prueba desde un iPhone, aprobarlo, verlo en el proyector y borrarlo.

Probar en local: `npx wrangler dev --config wrangler.muro.jsonc --var MURO_ADMIN:<contraseña-local>`.
