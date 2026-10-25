---
type: evento
id: "{{id}}"
ciudad: "{{ciudad}}"
codigo: "{{codigo}}"
fecha: "{{fecha}}"
estado: tentative
ciudad_nueva: "{{ciudad_nueva}}"
modelo: "{{modelo}}"
moneda_local: "{{moneda_local}}"
pais: "{{pais}}"
idioma: "{{idioma}}"
meta_asistentes:
meta_sponsors_usd:
---

# {{ciudad}} · {{fecha}}

Ficha del evento. Es la única verdad de fecha, estado y metas; ningún otro archivo las repite.

| Campo              | Valor                                                  |
| ------------------ | ------------------------------------------------------ |
| Estado             | `tentative` · `confirmed` · `done` · `cancelled`       |
| Meta de asistentes | (vacío = por definir)                                  |
| Cortesías          | por confirmar                                          |
| Precio del boleto  | por confirmar                                          |
| Meta de sponsors   | (vacío = sin meta, típico en community-led)            |
| Venue              | por confirmar                                          |
| Horario            | por confirmar                                          |
| Registro           | por confirmar                                          |
| Giro de la edición | por confirmar                                          |

## Notas

Cada nota con fecha y quién decidió. Se agregan, no se sobrescriben.
