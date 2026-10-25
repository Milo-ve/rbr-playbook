---
type: preguntas
pilar: adquisicion
fuente: _playbook/pilares/adquisicion/playbook.md y _templates/evento/02_adquisicion/CONTEXT.md (2026-10-24)
---

# Preguntas de adquisición

Lo que hace falta para escribir los materiales. En un evento corresponde a `02_adquisicion`. Sin giro, horario, precio y link no se produce nada. Cómo se leen estas tablas: [instrucciones del banco de preguntas](../../shared/banco-de-preguntas.md).

| ID  | Pregunta                                                                  | Para qué                                              | Obligatoria | Destino                         |
| --- | ------------------------------------------------------------------------- | ----------------------------------------------------- | ----------- | ------------------------------- |
| A01 | ¿Cuál es el giro de la edición? (lo que la hace distinta)                 | Prueba del giro: cada pieza debe notarlo              | sí          | `tabla:Giro de la edición`      |
| A02 | ¿Horario?                                                                 | Va en todas las piezas                                | sí          | `tabla:Horario`                 |
| A03 | ¿Link de registro?                                                        | Llamado a la acción                                   | sí          | `tabla:Registro`                |
| A04 | ¿Venue y dirección?                                                       | Cada pieza lleva ciudad y venue                       | sí          | `tabla:Venue`                   |
| A05 | ¿Qué perk dio cada sponsor confirmado?                                    | Se nombra con su perk. Sin perk, solo en el agradecimiento | no          | `salida:03_sponsors/output/sponsors.md` |
| A06 | ¿Dónde se programan las redes y quién aprueba ahí? (en otras ediciones, Metricool: por confirmar) | Los borradores se aprueban donde se publican | no          | `respuesta`                     |
