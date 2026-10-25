# 00_alta · completar la ficha y asignar roles

One job: dejar la ficha del evento completa y saber quién hace cada rol.

## Inputs

- Working (este evento): ../EVENTO.md
- Working (este evento): ../tareas-del-evento.md
- Working (este evento): ../respuestas.md
- Reference (siempre): ../../../_playbook/pilares/nucleo/playbook.md
- Reference (siempre): ../../../_playbook/pilares/nucleo/preguntas.md
- Reference (siempre): ../../../_playbook/shared/roles.md
- Reference (siempre): ../../../_playbook/variantes/community-led.md

Do NOT load: los playbooks de otros pilares; todavía no se necesitan.

## Process

1. Lee la ficha y detecta qué falta: meta de asistentes, meta de sponsors, si es ciudad nueva, MC, OOS.
2. Lee `preguntas.md` y `respuestas.md` y haz **todas** las que falten en un solo mensaje. Guarda cada respuesta en su destino.
3. Con las respuestas, completa `EVENTO.md` y escribe `roles.md` (rol → persona → confirmado sí/no). Solo nombre y rol, sin datos de contacto.
4. Si el modelo es `community-led`, revisa las tareas `condicional` de `tareas-del-evento.md` y anota la decisión de cada una.

## Outputs

- roles.md → output/

## Human check

Confirma que fecha, estado, metas, ciudad nueva y modelo son correctos, y decide cada tarea condicional. Edita `EVENTO.md` y `roles.md` en el lugar.
