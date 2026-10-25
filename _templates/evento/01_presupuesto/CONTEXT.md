# 01_presupuesto · presupuesto y break even

One job: calcular cuánto cuesta el evento y cuánto se necesita de sponsors para no perder.

## Inputs

- Working (este evento): ../EVENTO.md
- Working (este evento): ../00_alta/output/roles.md
- Working (este evento): ../03_sponsors/output/sponsors.md (solo para saber qué está confirmado)
- Working (este evento): ../respuestas.md
- Reference (siempre): ../../../_playbook/pilares/finanzas/playbook.md
- Reference (siempre): ../../../_playbook/pilares/finanzas/preguntas.md
- Reference (siempre): ../../../_playbook/variantes/community-led.md (si el modelo es community-led)

Do NOT load: `../03_sponsors/private/` (montos de sponsors) salvo que la persona los pida para comparar contra el break even.

## Process

1. Si no hay fecha, para: sin fecha no se presupuesta.
2. Lee `preguntas.md` y `respuestas.md` y pregunta en un solo mensaje solo lo que falte (quién viaja y cuántas noches, precio del boleto, costo del venue, cortesías). Las cifras de costo van a `private/`; en `respuestas.md` solo se anota `en private/`.
3. Calcula con las reglas del playbook; **muestra cada cuenta**. Ninguna cifra sale de cabeza.
4. Entrega costos por categoría en moneda local y USD, tickets netos, break even contra la meta y lo confirmado, y las alertas.
5. Valores que no estén en una fuente (comisión de Stripe, supuestos por ciudad) se marcan `por confirmar`.
6. **Las cifras no se versionan.** Guarda el presupuesto completo en `private/` y escribe en `output/estado.md` solo el estado: borrador o aprobado, fecha, quién aprobó y qué falta. Sin montos.

## Outputs

- presupuesto.md → private/ (cifras; no se versiona)
- estado.md → output/ (sin cifras)

## Human check

Revisa que cada línea tenga su cuenta y que el break even sea el número a conseguir. Solo con tu OK se marca T097.
