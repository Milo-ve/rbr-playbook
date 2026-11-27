# Muro · continuación del trabajo de Claude

27 de noviembre de 2026. Revisión de Milo pendiente. Registro Relay: `muro-cupo-compresion`.

El [formulario](https://rbr-muro.vravura.workers.dev/), el [muro](https://rbr-muro.vravura.workers.dev/muro) y el [proyector](https://rbr-muro.vravura.workers.dev/muro?presentar) están desplegados. La [moderación](https://rbr-muro.vravura.workers.dev/admin) requiere contraseña. Se creó una clave aleatoria en un archivo local bajo `_private/muro/`, ignorado por Git; no se copia a esta entrega.

Se retomó el último pedido que quedó interrumpido en Claude: comprimir archivos antes de subirlos, avisar al alcanzar 2 GB y cerrar subidas de fotos y videos a los 5 GB. El contexto del muro y el mensaje pendiente siguen en [muro-comunidad.md](muro-comunidad.md).

- Las fotos se convierten en JPEG al 80 %, con hasta 1600 px en su lado mayor. El canvas no copia los metadatos de ubicación.
- La grabación usa aproximadamente 1,2 Mbit/s de video y 96 kbit/s de audio. Los videos de galería mayores de 12 MiB, o de más de un minuto al leer su duración, pasan por compresión local y se limitan al primer minuto. Una compresión que falla conserva el formulario y pide grabar de nuevo o elegir un archivo ligero; no sube silenciosamente el original grande ni elimina el audio.
- El servidor limita cada foto a 3 MiB y cada video a 25 MiB; comprueba los bytes recibidos contra el tamaño declarado.
- El aviso aparece en `/admin` desde 2 × 1024³ bytes, etiquetados como GB en la interfaz. El tope es 5 × 1024³ bytes. No es un correo, notificación push ni alerta en el chat.
- Cada archivo reserva espacio con una escritura condicional en R2 antes de guardarse, para impedir que varias subidas gasten el mismo espacio disponible. Se cuentan también archivos huérfanos, aportes y el registro de control. Una reserva interrumpida se conserva por seguridad y puede cerrar subidas antes de tiempo.
- Al alcanzar el tope, fotos y videos quedan cerrados; texto y links siguen entrando, tal como estaba planteado en el trabajo retomado. El tope no limita todo el almacenamiento futuro de texto ni modifica la facturación de Cloudflare. Las operaciones también tienen cuotas propias: no se puede prometer una factura total de cero solo con este control de archivos. Véanse los [precios oficiales de R2](https://developers.cloudflare.com/r2/pricing/).

La prueba en producción usó una imagen sintética de un píxel y un texto técnico temporal. Ambos se eliminaron al terminar. También se retomó la publicación solicitada de RBR Playbook y Fineas: se conservan sus textos finales y las fotos adjuntadas por el usuario. Los aportes de prueba locales se excluyen del traslado y los originales se conservan.

Pendientes humanos: probar cámara, audio, compresión y reproducción en el iPhone que se usará; revisar el mensaje de WhatsApp y su hora de corte. No se enviaron mensajes ni se marcaron tareas del evento como aceptadas o terminadas.

Si una subida se interrumpe y queda una reserva: revisar `control/cupo.json` en R2, cotejar que no haya peticiones activas y que los archivos correspondientes existan o hayan fallado; solo entonces retirar las reservas identificadas. No borrar el control mientras haya subidas activas. No hay caducidad automática que permita exceder el tope por una reserva liberada prematuramente.

Código: [control de cupo](../../../../muro/cupo.ts), [rutas](../../../../muro/index.ts), [formulario](../../../../muro/paginas.ts). Ver [comprobaciones y limitaciones](muro-continuacion-evidencia.md).
