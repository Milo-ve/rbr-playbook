---
type: preguntas
pilar: operaciones
fuente: _playbook/pilares/operaciones/playbook.md y _templates/evento/04_operaciones y 05_dia-del-evento (2026-10-25)
---

# Preguntas de operaciones

Lo que hace falta para que el día salga. En un evento corresponde a `04_operaciones` y `05_dia-del-evento`. Cómo se leen estas tablas: [instrucciones del banco de preguntas](../../shared/banco-de-preguntas.md).

| ID  | Pregunta                                                                                 | Para qué                                                | Obligatoria | Destino                                   | Desde |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------- | ----------------------------------------- | ----- |
| O01 | ¿Quién es el contacto de la sede (nombre y cargo) y ya está reservada?                   | Sin venue no hay evento. Teléfonos y correos, por el canal del equipo | sí          | `salida:04_operaciones/output/proveedores.md` | -42   |
| O02 | ¿Quién da la comida y los snacks y qué día y hora entrega?                               | Se pide con 2 o 3 cotizaciones; la comida llega para la 1 pm | sí          | `salida:04_operaciones/output/compras.md` | -35   |
| O03 | ¿Habrá swag y quién lo paga?                                                             | Define cantidades (confirmados + 15%) y plazos de envío | no          | `respuesta`                               | -42   |
| O04 | ¿Qué equipo hay en la sede: proyector, micrófono, pantalla, internet, energía?           | El MC valida el equipo técnico                          | sí          | `respuesta`                               | -21   |
| O05 | ¿A qué hora abre y cierra el edificio y cómo entran los proveedores?                     | Se usa para ajustar el guion del día                    | sí          | `respuesta`                               | -21   |
