# Cuestionario: ciudad nueva

Ya no es una lista aparte. Las preguntas viven en una tabla por pilar y `/rbr` las hace por ti, en el orden correcto y solo las que faltan. Esta página solo dice dónde están.

| Pilar        | Preguntas                                                                              |
| ------------ | -------------------------------------------------------------------------------------- |
| Núcleo       | [nucleo/preguntas.md](../_playbook/pilares/nucleo/preguntas.md): ciudad, fecha, país, modelo, metas, staff |
| Finanzas     | [finanzas/preguntas.md](../_playbook/pilares/finanzas/preguntas.md): boleto, cortesías, venue, viáticos      |
| Adquisición  | [adquisicion/preguntas.md](../_playbook/pilares/adquisicion/preguntas.md): giro, horario, link, venue, perks  |

Lo que no sepas, déjalo `por confirmar`: el sistema lo vuelve a preguntar cuando haga falta. Cómo se leen las tablas: [banco de preguntas](../_playbook/shared/banco-de-preguntas.md).

## Sin Claude

Contesta las preguntas `stamp` de núcleo y corre:

```bash
npm run stamp -- --ciudad "Tu Ciudad" --codigo ABC --fecha AAAA-MM-DD --pais mx --ciudad-nueva --modelo community-led
```

`--pais` es un archivo de `_playbook/regiones/` y de él salen la moneda y el idioma. Para saber qué falta: `npm run siguiente -- --evento AAAA-MM-DD-ABC`.
