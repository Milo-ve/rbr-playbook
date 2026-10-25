---
type: preguntas
pilar: finanzas
fuente: _playbook/pilares/finanzas/playbook.md y _templates/evento/01_presupuesto/CONTEXT.md (2026-10-24)
---

# Preguntas de finanzas

Lo que hace falta para armar el presupuesto. En un evento corresponde a `01_presupuesto`. Las cifras de costo se contestan una vez y se guardan en `private/`, nunca en archivos versionados. Cómo se leen estas tablas: [instrucciones del banco de preguntas](../../shared/banco-de-preguntas.md).

| ID  | Pregunta                                                          | Para qué                                          | Obligatoria | Destino                      |
| --- | ----------------------------------------------------------------- | ------------------------------------------------- | ----------- | ---------------------------- |
| F01 | ¿Precio del boleto?                                               | Ingreso por tickets. Es público                   | sí          | `tabla:Precio del boleto`    |
| F02 | ¿Cuántas cortesías se darán?                                      | Boletos pagados = meta − cortesías                | sí          | `tabla:Cortesías`            |
| F03 | ¿Costo del venue? (0 si es en especie o gratis)                   | Línea de venue del presupuesto                    | sí          | `privado`                    |
| F04 | ¿Quién del equipo central viaja y cuántas noches? (0 si nadie)    | Viáticos. Se pregunta cada vez                    | sí          | `privado`                    |
| F05 | ¿Hay presupuesto aparte o el evento adelanta gastos y los recupera con boletos? | Define si se calcula break even o contra presupuesto | no          | `respuesta`                  |
