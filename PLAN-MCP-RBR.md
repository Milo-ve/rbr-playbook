# Plan: conector remoto de RBR para Claude y Codex

Propuesta de diseño. No hay servidor implementado ni desplegado todavía.

## Estado de implementación

| Fase                             | Estado                                                                                                                                                                                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Paquete de contenido          | Hecha: `npm run mcp:paquete` (lista blanca en `scripts/lib/mcp-package.ts`, manifiesto con hashes, validación de correos, teléfonos y montos, conserva el último paquete válido). Falta decidir la política de qué archivos de evento se distribuyen a cada rol. |
| 2. MCP de consulta               | Hecha: las seis funciones, solo lectura, con control de acceso por evento. Se prueba en local con `npm run mcp` (stdio).                                                                                                                                         |
| 3. Conexión y piloto             | Desplegado el acceso con GitHub. Autoservicio con GitHub o Google y código de invitación por evento: listo y probado en local, falta desplegarlo (ver «Despliegue»). |
| 4. Cambios compartidos           | Pendiente (después del piloto).                                                                                                                                                                                                                                  |
| 5. Actualización y mantenimiento | Pendiente: el paquete se genera desde una revisión de git; falta el flujo que lo publique al aprobar en GitHub.                                                                                                                                                  |

Probar en local: `npm run mcp:paquete` y luego `RBR_MCP_EVENTOS=2026-11-28-SLP npm run -s mcp` como servidor stdio. Sin `RBR_MCP_EVENTOS` solo se ve el método.

## Despliegue en Cloudflare (Worker `rbr-mcp`)

Arquitectura: un Worker (`worker/`, config `wrangler.mcp.jsonc`) con `@cloudflare/workers-oauth-provider`. La persona inicia sesión con GitHub o con Google solo para que sepamos quién es; no se guardan tokens de ninguno de los dos. El paquete de contenido va dentro del Worker: cada despliegue publica la versión del contenido de la revisión `HEAD`.

Flujo de inicio de sesión: consentimiento del cliente → pantalla «Continuar con GitHub / Continuar con Google» → proveedor (OAuth con PKCE; Google con OIDC y scopes `openid email profile`, correo tomado de userinfo y con `email_verified=true`) → si la cuenta no tiene alta, pantalla del código de invitación → token.

Identidad: `github:<login>` o `google:<correo en minúsculas>`. Un mismo nombre en dos proveedores son dos personas distintas.

Acceso: la unión de dos fuentes, consultadas en cada llamada.
- `RBR_ACCESS` (secreto, a mano): `{"usuarios": {"usuario": ["2026-11-28-SLP"], "github:otra": "*", "google:ana@ejemplo.com": ["2026-11-28-SLP"]}}`. Una clave sin prefijo es un usuario de GitHub, como antes.
- KV (`OAUTH_KV`, claves `rbr:alta:<identidad>`): altas por código de invitación o con `npm run mcp:acceso`.

Código de invitación: secreto `RBR_CODIGOS`, `{"2026-11-28-SLP": {"codigo": "sha256:<hex>", "emitido": "2026-10-26"}}`. Vale 60 días desde `emitido`; después hay que rotarlo. Se compara en tiempo constante, sin distinguir mayúsculas, espacios ni guiones. Un código mal, vencido o de otro evento da el mismo mensaje. Límite de 5 intentos fallidos por identidad y 15 por IP cada 30 minutos (contadores en KV; KV no es atómico, así que es un freno, no una cuenta exacta). El paso pendiente de la petición OAuth vive 10 minutos en KV, atado al navegador por cookie y de un solo uso.

Baja: `npm run mcp:acceso -- quitar <identidad>` borra el alta y deja una marca que impide volver a entrar con el código. Surte efecto en la siguiente llamada; KV puede tardar hasta un minuto en propagarse entre regiones. Quien esté en `RBR_ACCESS` se quita de ahí (instantáneo).

Despliegue:

1. `npx wrangler login`
2. `npx wrangler kv namespace create OAUTH_KV` y copia el `id` en `wrangler.mcp.jsonc`.
3. En `wrangler.mcp.jsonc`, pon `PUBLIC_URL` con `https://rbr-mcp.<tu-subdominio>.workers.dev` (el subdominio sale en el dashboard de Workers).
4. `npm run mcp:desplegar` (corre `check`, genera el paquete desde `HEAD` y despliega). Haz commit antes: el paquete sale de `HEAD`.
5. GitHub (Settings → Developer settings → OAuth Apps → New): Homepage = `PUBLIC_URL`, Callback = `PUBLIC_URL/callback`.
6. Google (Google Cloud Console → APIs y servicios → Credenciales → ID de cliente de OAuth, tipo «Aplicación web»): pantalla de consentimiento Externa, scopes básicos (`openid`, `email`, `profile`), URI de redirección autorizado = `PUBLIC_URL/callback`. Para publicarla en «In production» (en «Testing» solo entran usuarios de prueba y los permisos caducan a los 7 días) Google exige página principal y política de privacidad: son `PUBLIC_URL/` y `PUBLIC_URL/privacidad`, que sirve el propio Worker, y su dominio (`milo-22f.workers.dev`) va en «Dominios autorizados». Despliega antes de publicar para que esas páginas existan. Sin `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`, el botón de Google no aparece.
7. Secretos, uno por comando: `npx wrangler secret put GITHUB_CLIENT_ID --config wrangler.mcp.jsonc`, igual `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RBR_ACCESS` y `RBR_CODIGOS`. Para este último, `npm run mcp:acceso -- codigo 2026-11-28-SLP` genera el código y la entrada lista para pegar.
8. Conecta `PUBLIC_URL/mcp` como conector remoto (Claude: conectores personalizados; Codex: según la documentación enlazada abajo).

Probar en local: copia las variables a `.dev.vars` (PUBLIC_URL=http://localhost:8787, `GITHUB_MOCK_URL` y `GOOGLE_MOCK_URL` para proveedores simulados, más `RBR_ACCESS` y `RBR_CODIGOS`) y corre `npm run mcp:local`. Los `*_MOCK_URL` solo se respetan si `PUBLIC_URL` es localhost. `npm run mcp:e2e` levanta `wrangler dev` con proveedores simulados y recorre todo el flujo (registro, consentimiento, elección, callback, código, token, MCP, rechazos y baja); necesita `worker/paquete.generated.json` (`npm run mcp:worker`). `npm run mcp:acceso -- <comando> --local` opera sobre el KV local.

Límites conocidos: si alguien cambia de cuenta (otro correo, otro usuario de GitHub) hay que darla de alta de nuevo. El código de un evento da acceso a ese evento y a ningún otro; para sumar un evento a alguien que ya está dado de alta, usa `mcp:acceso agregar`. El contenido solo se actualiza al volver a desplegar.

## Resultado esperado

El equipo conecta RBR una vez a su asistente, inicia sesión y pregunta en lenguaje normal. No necesita clonar el repositorio, instalar Node ni sincronizar archivos. GitHub permanece como fuente central administrada por el equipo responsable.

Ejemplo: «Soy OOS de San Luis. ¿Qué debo resolver esta semana?». El asistente consulta el evento y devuelve prioridades, datos pendientes y referencias a sus fuentes.

## Decisiones propuestas

- MCP remoto por HTTPS con Streamable HTTP, compartido por Claude y Codex. Las instrucciones de conexión se preparan por aplicación.
- Implementación en TypeScript para reutilizar las funciones existentes, especialmente `buildSiguiente`, los lectores de tareas y los contratos de etapa.
- El modelo del usuario redacta las respuestas. El MCP sirve datos, reglas y funciones; la primera versión no requiere un segundo modelo ni claves de API de modelos en nuestro servidor.
- Acceso autenticado con OAuth compatible con ambos clientes; permisos de evento y acciones comprobados en el servidor. Decir «soy OOS» sirve como contexto, no concede permisos.
- Un paquete de contenido aprobado, generado desde una revisión de GitHub, alimenta el servidor. No se distribuye una copia completa del repositorio a cada usuario.
- Primera entrega de lectura y orientación. Segunda entrega con propuestas de cambios persistentes y revisión.

## Fase 1: preparar el conocimiento

1. Clasificar método general, reglas, roles, contratos, preguntas y datos de eventos.
2. Definir explícitamente qué archivos se pueden distribuir y a qué usuarios. No basta con excluir `private/`: no todo archivo versionado es necesariamente publicable.
3. Producir un índice con identificador de documento, evento, pilar, fuente y revisión de GitHub. Mantener rutas internas como identificadores y devolver enlaces solo cuando sean accesibles para el usuario.
4. Validar contenido y privacidad antes de publicar el paquete; excluir `private/`, `_private/`, credenciales y datos personales de participantes. No registrar consultas completas por defecto.
5. Mantener fecha de actualización y versión del paquete. Al fallar una actualización, conservar la última versión válida e informar su antigüedad.

Para el volumen actual, empezar con búsqueda de texto y filtros por evento/pilar. Evaluar búsqueda semántica solo si las pruebas muestran que es necesaria.

## Fase 2: construir el MCP de consulta

Funciones iniciales propuestas:

| Función                | Resultado                                                               |
| ---------------------- | ----------------------------------------------------------------------- |
| `rbr_iniciar`          | Eventos permitidos, reglas esenciales y contexto inicial                |
| `rbr_buscar`           | Fragmentos relevantes con fuente y versión                              |
| `rbr_consultar_evento` | Ficha, equipo, confirmaciones y pendientes visibles                     |
| `rbr_mis_pendientes`   | Prioridades por rol usando la lógica existente y fecha local del evento |
| `rbr_guiar_proceso`    | Pasos del pilar, preguntas faltantes, entregable y revisión necesaria   |
| `rbr_materiales`       | Piezas existentes, estado de borrador y enlaces de Drive autorizados    |

Las herramientas usan identificadores y parámetros validados, sin acceso arbitrario a rutas, shell o URLs. Cada respuesta aporta contexto suficiente para distinguir método general y hechos del evento; los valores dudosos permanecen marcados.

Las instrucciones iniciales del servidor indican cuándo usar RBR, consultar fuentes antes de responder sobre el evento, no inventar confirmaciones y pedir los datos que faltan. No se presupone que los clientes carguen automáticamente CLAUDE.md, AGENTS.md o la skill del repositorio.

Los borradores pueden redactarse en la conversación durante esta fase. Guardarlos, compartirlos o actualizar el estado común pertenece a la fase siguiente.

## Fase 3: conexión y piloto

1. Alojar el servidor en infraestructura administrada, con HTTPS, autenticación y monitorización básica. No depender de la computadora de Milo.
2. Preparar instrucciones breves de conexión para Claude y para la superficie de Codex utilizada por el equipo.
3. Validar cuentas y controles de organización en ambos clientes; la experiencia exacta de instalación puede variar.
4. Pilotear con una persona de operaciones y otra de voluntariado en SLP.
5. Probar consultas de tareas, snacks, sponsors, contenido, datos ausentes y contradicciones. Revisar tanto la herramienta invocada como la respuesta final del asistente.

La experiencia objetivo es: «Conecta RBR, inicia sesión y escribe tu ciudad y qué necesitas».

## Fase 4: cambios compartidos

Agregar después del piloto:

- Proponer una actualización de tarea, una respuesta confirmada o un documento.
- Mostrar el cambio exacto antes de confirmarlo.
- Comprobar identidad, permisos, revisión base y conflictos en el servidor.
- Crear una propuesta mediante una integración de GitHub administrada por el servidor; el usuario no necesita una cuenta de GitHub para consultar o proponer por el MCP.
- Mantener revisión humana para incorporar la propuesta. Mostrar estado «propuesto» hasta que el cambio esté integrado y la nueva revisión esté disponible.
- Registrar quién confirmó el cambio, evitar duplicados al reintentar y conservar el historial.

No incluir funciones de publicar en redes, enviar mensajes, cobrar o pagar. Las reglas de RBR requieren intervención humana en esas acciones.

## Fase 5: actualización y mantenimiento

Una actualización aprobada en GitHub ejecuta las validaciones, construye el paquete autorizado y publica una nueva versión de contenido. El equipo consulta esa versión desde el MCP sin reinstalarlo.

La administración incluye altas y bajas de usuarios, permisos por ciudad, comprobación de salud, revisión de fallos y capacidad de volver a una versión anterior. Los materiales de Drive continúan como recursos enlazados; el estado del evento conserva una fuente central.

## Criterios de aceptación

- Una persona de SLP consulta su trabajo desde Claude y desde Codex sin descargar el proyecto ni instalar dependencias del servidor.
- Las respuestas usan fuentes del evento y del método, indican versión y conservan los estados «por confirmar».
- Una pregunta sin respuesta documentada no produce un dato inventado.
- El servidor impide acceso a archivos y eventos no autorizados, incluso ante peticiones manipuladas.
- Una actualización aprobada aparece sin reinstalar el conector.
- En la fase de escritura, un reintento no duplica propuestas y una edición concurrente no sobrescribe cambios silenciosamente.
- Ninguna herramienta publica, envía mensajes o ejecuta pagos.

## Dependencias y alcance

Para desplegar hacen falta alojamiento, una URL estable y autenticación. La selección y provisión se realizan al implementar. El uso del asistente queda sujeto a la cuenta de cada persona; operar el MCP requiere mantener su infraestructura. No se presupuestan servicios sin elegir proveedor y revisar sus condiciones.

El MCP facilita el acceso al conocimiento y los procesos; no garantiza por sí solo que cada respuesta del modelo siga todas las reglas. La implementación debe combinar instrucciones, contexto recuperado, pruebas y controles efectivos en el servidor.

## Documentación comprobada

- Codex: https://learn.chatgpt.com/docs/extend/mcp?surface=cli
- Claude Code: https://code.claude.com/docs/en/mcp
- Conectores remotos de Claude: https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
