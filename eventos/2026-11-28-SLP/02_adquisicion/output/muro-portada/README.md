# Portada del enlace · RBR Muro

27 de noviembre de 2026. Creada a petición de Milo para acompañar el enlace que compartirá por WhatsApp. Revisión humana del diseño pendiente; no se enviaron mensajes.

Texto principal: «¿Qué te dejó RBR?». Invitación: «Comparte tu experiencia». Apoyo: «Lo que construiste, aprendiste y compartiste». Se usaron el gris oscuro, el lima y el contraste tipográfico de la identidad que ya utiliza el [muro](../../../../../muro/paginas.ts). Sin fechas, fotos de participantes ni la palabra «comunidad».

Enlace público vigente: https://rbr-muro.vravura.workers.dev/. Para compartir una URL nueva después de haber pegado la anterior: https://rbr-muro.vravura.workers.dev/?v=experiencias. El parámetro abre el mismo formulario; no altera los aportes.

- [JPEG para compartir](public/assets/rbr-muro-experiencias-v1.jpg): 1200 × 630 píxeles, 76 028 bytes.
- [Original generado](fuente/portada-original.png): 1731 × 909 píxeles.
- [Prompt completo](fuente/prompt.txt): generación con la herramienta integrada imagegen; sin modo CLI ni API externo configurado.
- [Evidencia](evidencia.md): verificaciones ejecutadas y límites de lo comprobado.

El original se conserva. La conversión a JPEG ligero y el ajuste al tamaño final se hicieron con Sharp, sin cambiar el texto ni la composición. Para cambiar el diseño, editar el prompt y generar una variante conservando esta versión. Si cambia la imagen publicada, usar un nombre nuevo para el archivo.

La configuración [wrangler.muro.jsonc](../../../../../wrangler.muro.jsonc) publica solamente la carpeta `public/`, que contiene la portada. El prompt, el original y esta evidencia no se incluyen como archivos públicos del Worker. Se agregaron etiquetas Open Graph en el HTML inicial y una tarjeta de imagen grande. La portada es independiente de las fotos y videos de los aportes en R2.

La vista previa efectiva dentro del WhatsApp de Milo queda por comprobar: depende de que la aplicación vuelva a consultar el enlace. Una vista previa ya insertada en un mensaje anterior puede conservar la versión vieja. Se comprobó acceso HTTP con el identificador de WhatsApp, sin enviar ni publicar mensajes.
