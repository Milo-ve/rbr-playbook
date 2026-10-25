---
type: referencia
fuente: diseño del flujo /rbr (2026-10-24)
---

# Banco de preguntas

Cada pilar tiene un `preguntas.md` en `_playbook/pilares/<pilar>/`. Es la **única lista** de lo que el sistema le pregunta a quien lidera. `setup/questionnaire.md` solo apunta a estas tablas.

## Columnas

| Columna     | Qué es                                                                  |
| ----------- | ----------------------------------------------------------------------- |
| ID          | Letra del pilar y número (N núcleo, F finanzas, A adquisición, S sponsors, O operaciones, P participantes y cierre) |
| Pregunta    | El texto que se le hace a la persona                                    |
| Para qué    | Por qué se pregunta. Si la persona duda, se le dice esto                |
| Obligatoria | `sí` = sin esto no se produce la etapa. `no` = mejora el resultado      |
| Destino     | Dónde queda la respuesta. Un dato vive en un solo lugar                 |
| Desde       | Días respecto al evento desde los que aplica (`-35` = desde 35 días antes, `1` = un día después). Vacío = siempre. `npm run siguiente` solo pide lo que ya toca |

## Destinos

| Destino                  | Dónde queda                                                          | Está contestada cuando…                               |
| ------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------- |
| `stamp`                  | Opción de `npm run stamp` al crear el evento                         | El evento existe                                      |
| `ficha:<clave>`          | Clave del encabezado de `EVENTO.md`                                  | La clave tiene valor                                  |
| `tabla:<Campo>`          | Fila de la tabla de `EVENTO.md`                                      | La fila tiene valor distinto de `por confirmar`       |
| `respuesta`              | Fila de `respuestas.md` del evento                                   | La fila tiene texto distinto de `por confirmar`       |
| `privado`                | Archivo de `private/` (no se versiona). Aquí solo se anota que se contestó | La fila de `respuestas.md` dice `en private/`   |
| `salida:<ruta>`          | Archivo de la etapa, relativo a la carpeta del evento                | El archivo existe y no está vacío                     |

## Reglas

1. Se pregunta todo lo de un pilar **en un solo mensaje** y solo lo que falta. Lo ya contestado no se repite.
2. Lo que la persona no sabe se anota `por confirmar`. La pregunta sigue pendiente y `npm run siguiente` la vuelve a listar.
3. Las cifras de costo van al archivo de `private/`. En `respuestas.md` solo se escribe `en private/`.
4. Una pregunta nueva se agrega aquí, con su destino. Si ninguna etapa la usa, no se agrega.
5. Si alguien hace una duda que el playbook no responde, se anota en `dudas.md` del evento. Cuando se repite en otra ciudad, se vuelve pregunta o parte del playbook.
