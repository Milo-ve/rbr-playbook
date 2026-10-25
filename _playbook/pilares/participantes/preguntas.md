---
type: preguntas
pilar: participantes
fuente: _playbook/pilares/participantes/playbook.md y _templates/evento/06_cierre/CONTEXT.md (2026-10-25)
---

# Preguntas de participantes y cierre

Lo que hace falta para cerrar el evento con números reales. En un evento corresponde a `06_cierre`. Nunca se contestan datos de personas: solo conteos. Cómo se leen estas tablas: [instrucciones del banco de preguntas](../../shared/banco-de-preguntas.md).

| ID  | Pregunta                                                          | Para qué                                                | Obligatoria | Destino                                       | Desde |
| --- | ----------------------------------------------------------------- | ------------------------------------------------------- | ----------- | --------------------------------------------- | ----- |
| P01 | ¿Dónde está el formulario de NPS y quién lo manda?                | El NPS va primero porque pierde respuestas rápido       | no          | `respuesta`                                   | 0     |
| P02 | ¿Cuántas personas hicieron check-in? Solo el número               | Base de asistencia, retención y costo por asistente     | sí          | `salida:06_cierre/output/participantes.md`    | 1     |
| P03 | ¿Cuáles fueron los gastos reales del evento?                      | Sin ellos el evento no se cierra (T089)                 | sí          | `privado`                                     | 7     |
| P04 | ¿Qué aprendiste que debería cambiar el método?                    | Cada ciudad mejora el playbook                          | sí          | `salida:06_cierre/output/aprendizajes.md`     | 7     |
