---
type: promedios
pilar: finanzas
fuente: PM docs 06-finanzas y 08-modelo-de-inversion (2026-10-24); inputs de Regina del 2026-10-16
estado: por-confirmar
---

# Promedios para el break even

Valores de referencia para estimar el break even de un evento cuando todavía no hay cotizaciones. **Son supuestos, no cotizaciones.** Cuando quien lidera da un valor real (precio del boleto, costo del venue), ese valor reemplaza al promedio. `npm run breakeven` los lee de esta tabla y muestra cada cuenta.

Las cifras están en USD y la calculadora las convierte con el tipo de cambio que se le da. Los promedios históricos por ciudad (13 eventos cerrados) viven en el control financiero original, fuera de este repo: se agregan aquí cuando alguien los pegue.

| Clave                | Valor | Unidad                              | Fuente                                                                                  | Estado                                     |
| -------------------- | ----: | ----------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| asistentes           |    60 | personas por edición                | Regina, 2026-10-16. En 2026 el real fue 71.8                                            | supuesto                                   |
| boleto_usd           |    30 | USD por boleto                      | Precio actual (modelo de inversión). Cada ciudad usa el suyo                            | supuesto                                   |
| pct_paga             |    81 | % de asistentes que paga            | Control financiero v3. El resto son cortesías (cerca de 19%)                            | supuesto                                   |
| stripe_pct           |   4.2 | % del cobro, con IVA sobre comisión | Control financiero v3; el % se verificó contra el export de CDMX 26/sep                 | los fijos por boleto de COP, CLP y ARS no  |
| comida_supplies_usd  |    30 | USD por persona                     | Regina, 2026-10-16 (comida y supplies juntos)                                           | supuesto                                   |
| swag_usd             |    35 | USD por persona                     | Skill de presupuesto original. El modelo de inversión usa 30                            | en conflicto: por confirmar                |
| venue_usd            |   400 | USD por edición                     | Regina, 2026-10-16. Es 0 si la sede es en especie                                       | supuesto                                   |
| colchon_pct          |    10 | % sobre la meta de asistentes       | Config `budget_buffer_pct`: catering, swag y supplies se calculan con meta + colchón    | método                                     |
| contingencia_pct     |     5 | % sobre los costos                  | Modelo de inversión. Solo se aplica si se pide                                          | opcional                                   |
| coordinadores_usd    |   150 | USD por coordinador y edición       | Regina: 2 pagados (OOS y MC). No aparece en los P&L de 2026; en community-led no aplica | por confirmar; no se incluye por defecto   |
| sponsors_edicion_usd |     — | USD por edición                     | Promedio de 13 eventos cerrados del control financiero                                  | falta el dato                              |
| viaje_hq_usd         |     — | USD por viaje de HQ                 | Depende de la ciudad (vuelo, hotel y comida). Se pregunta cada vez                      | falta el dato                              |

## Cómo se usa

```bash
npm run breakeven -- --asistentes 45 --precio 500 --moneda MXN --tc <unidades locales por 1 USD> --venue 0
```

- `--tc` es el tipo de cambio del día. Si el evento es futuro, es provisional. Fuente usada hasta ahora: `fawazahmed0/currency-api`.
- Con `--cortesias N` se fijan las cortesías; sin él se usa el % de la tabla.
- `--sin-swag`, `--venue X`, `--viaticos X` y `--contingencia` ajustan las líneas. Lo que no se pasa usa el promedio.
- El resultado se guarda en `01_presupuesto/private/presupuesto.md`. **Las cifras no se versionan.**

## Qué falta

- Los promedios por ciudad y por país (cortesías, supplies, sponsors por edición) salen del control financiero original. Hasta que se copien, esta tabla es el piso de referencia para LatAm.
- Los fijos por boleto de Stripe en COP, CLP y ARS siguen sin verificar.
- Decidir si swag vale 35 o 30 USD por persona.
