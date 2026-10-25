---
type: preguntas
pilar: nucleo
fuente: setup/questionnaire.md y _templates/evento/00_alta/CONTEXT.md (2026-10-24)
---

# Preguntas de núcleo

Lo que hay que saber para dar de alta un evento. En un evento corresponde a `00_alta`. Cómo se leen estas tablas: [instrucciones del banco de preguntas](../../shared/banco-de-preguntas.md).

| ID  | Pregunta                                                               | Para qué                                           | Obligatoria | Destino                            |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------- | ----------- | ---------------------------------- |
| N01 | ¿En qué ciudad?                                                        | Nombre del evento y de la carpeta                  | sí          | `stamp`                            |
| N02 | ¿Código de ciudad de 2 a 4 letras? (SLP, QRO, BOG)                     | Identificador del evento                           | sí          | `stamp`                            |
| N03 | ¿En qué país? (código de `_playbook/regiones/`)                        | Moneda, idioma y notas locales                     | sí          | `stamp`                            |
| N04 | ¿Fecha del evento (AAAA-MM-DD)?                                        | Sin fecha no hay tareas ni presupuesto             | sí          | `stamp`                            |
| N05 | ¿Es la primera edición en la ciudad?                                   | Activa las tareas de ciudad nueva                  | sí          | `stamp`                            |
| N06 | ¿Modelo: `estandar` o `community-led`?                                 | Cambia tareas, presupuesto y semáforos             | sí          | `stamp`                            |
| N07 | ¿Estado: `tentative` o `confirmed`?                                    | Define si ya se puede anunciar                     | no          | `stamp`                            |
| N08 | ¿Meta de asistentes?                                                   | Base de tickets, catering y semáforo               | sí          | `ficha:meta_asistentes`            |
| N09 | ¿Meta de sponsors en USD? (vacío si no hay meta)                       | Se compara con el break even                       | no          | `ficha:meta_sponsors_usd`          |
| N10 | ¿Quién es el MC, quién el OOS y quiénes los voluntarios? Solo nombres. | Staff completo = MC y OOS; sin eso, 🔴 de staff    | sí          | `salida:00_alta/output/roles.md`   |
