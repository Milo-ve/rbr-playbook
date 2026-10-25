---
type: region-plantilla
---

# Plantilla de región

Copia este archivo a `_playbook/regiones/<país>.md` (código de 2 letras en minúsculas) y reemplaza el encabezado. Lo que no tenga fuente se deja `por confirmar`; no se inventan reglas fiscales ni legales.

Encabezado obligatorio:

```
---
type: region
pais: <código en minúsculas, igual que el nombre del archivo>
nombre: <nombre del país>
moneda: <USD, MXN, COP, CLP, ARS, PEN o BRL>
idioma: <es, en o pt>
estado: por-confirmar
fuente: <de dónde sale lo que escribes>
---
```

## Secciones

1. **Moneda y precios.** Moneda local, comisión de la pasarela de pago, impuestos sobre la comisión.
2. **Idioma y voz.** Idioma de las piezas y cualquier ajuste de tono.
3. **Facturación e impuestos.** Cómo se factura a sponsors y los gastos. Quién emite.
4. **Pagos.** Métodos de pago locales para el boleto.
5. **Fechas a evitar.** Feriados, puentes y fechas escolares.
6. **Venues y proveedores.** Particularidades del país.
7. **Códigos de ciudad registrados.**
