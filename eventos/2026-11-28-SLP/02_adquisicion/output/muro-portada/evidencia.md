# Evidencia · portada para compartir

27 de noviembre de 2026. Resultado: [portada y uso](README.md). Registro Relay: `muro-portada-whatsapp`. Revisión humana pendiente.

Objetivo: crear una imagen atractiva y legible para invitar a compartir experiencias en RBR y configurar el enlace público para anunciarla. Criterios: coherencia con la marca existente; JPEG público ligero de 1200 × 630 píxeles; URL absoluta, dimensiones y texto alternativo en Open Graph; conservar aportes y formulario; no enviar mensajes ni usar fotos o datos personales en la imagen.

Fuentes inspeccionadas: [contrato de adquisición](../../CONTEXT.md), [voz de RBR](../../../../../_playbook/shared/voz.md), [documento del muro](../muro-comunidad.md), [páginas](../../../../../muro/paginas.ts), [rutas](../../../../../muro/index.ts), [configuración de Cloudflare](../../../../../wrangler.muro.jsonc) y assets de marca disponibles. La identidad gris/lima, la referencia a Editorial New y Aktifo y el contenido de la invitación proceden del entorno local y de las instrucciones del usuario. El título y los caracteres de la imagen son generados; no se afirma que sean los archivos tipográficos oficiales.

Se consultaron el [protocolo Open Graph](https://ogp.me/) y los [requisitos de Meta para imágenes compartidas](https://developers.facebook.com/documentation/sharing/webmasters/images). Se usaron como base para URL, tipo, dimensiones y texto alternativo; no se presume que un resultado de Facebook demuestre el renderizado en WhatsApp.

Comprobaciones ejecutadas:

- Generación con imagegen integrado, seguida de inspección visual del original y del JPEG final: pregunta y CTA correctos, acentos legibles, contraste gris/lima y composición sin personas ni datos personales. El prompt y el original quedan separados de la imagen servida.
- JPEG final: 1200 × 630 píxeles y 76 028 bytes. La carpeta pública contiene solamente `assets/rbr-muro-experiencias-v1.jpg`.
- `npm run typecheck`: pasó para scripts, Worker MCP y muro.
- `npx vitest run muro`: 36 pruebas pasaron. La prueba nueva lee las etiquetas del HTML sin ejecutar JavaScript, resuelve la imagen real, verifica JPEG, dimensiones declaradas, tamaño y URL en el mismo origen público.
- `wrangler deploy --dry-run`: compiló y reconoció la configuración de assets. El despliegue subió exactamente un asset público y el Worker. Versión: `a96f6fdb-9327-45dc-883d-b90d1cc2e225`.
- `npm run check`: mantiene el error previo de enlace roto en la evidencia de contexto de Milo en `00_alta/output`, y el aviso previo de posible monto en sponsors. No se cambiaron esas fuentes.
- `npm test`: 254 pasaron, 5 fallaron y 7 se omitieron; 6 archivos de pruebas afectados. Los fallos generales provienen del enlace roto, el posible monto en sponsors y un detector de teléfono que coincide con una secuencia numérica dentro de una huella SHA-256 en la evidencia de la continuación anterior. Esa coincidencia se inspeccionó como huella, no como dato de contacto. Ninguna prueba del muro falló.
- `git diff --check`: pasó antes y después de añadir esta documentación. `node --import tsx scripts/check.ts` comprobó los enlaces nuevos sin errores adicionales; se mantiene el mismo enlace roto ajeno a esta entrega y el aviso de sponsors.

No se modificaron los aportes ni los permisos de moderación, y no se enviaron mensajes de WhatsApp. Se conservó el alojamiento existente en Cloudflare.

Verificación HTTP tras el despliegue: se solicitaron `/` y `/?v=experiencias`, y la imagen anunciada por cada página, con los identificadores `curl`, `WhatsApp` y `facebookexternalhit`. En todos los casos página e imagen devolvieron 200; el JPEG se recibió con `image/jpeg` y coincidió byte por byte con el archivo local. El HTML inicial anunció título, URL absoluta, dimensiones y texto alternativo correctos. No se afirma que una vista previa ya guardada en un WhatsApp haya sido actualizada: no se abrió ni envió ningún mensaje en esa aplicación.
