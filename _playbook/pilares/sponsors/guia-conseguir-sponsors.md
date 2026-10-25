---
type: guia
pilar: sponsors
fuente: _playbook/pilares/sponsors/playbook.md, tareas T016 a T028 y T083 a T099, voz.md; consejos generales de las fuentes al final (2026-10-25)
estado: por-confirmar
---

# Cómo conseguir sponsors

Guía corta para quien lidera una ciudad. Un sponsor no es una donación: es una empresa que quiere llegar a gente que construye. Tu trabajo es mostrarle cómo ese día le sirve a ella. Todo lo que escribas aquí es un borrador: una persona lo revisa y lo envía.

## Qué puede dar un sponsor

| Tipo         | Ejemplo                                                         | En el registro                                         |
| ------------ | --------------------------------------------------------------- | ------------------------------------------------------ |
| Dinero       | Aporte para cubrir el break even                                | Monto en `private/`; en `sponsors.md` solo el estado   |
| En especie   | Venue, café, comida, swag                                       | Deal con monto 0                                       |
| Perk         | Descuento o créditos para los participantes                     | Columna de perk; los materiales lo nombran             |

Un mismo sponsor puede dar los tres. Para ciudades community-led, empieza por especie y perk: bajan el costo sin esperar un cobro.

## Qué recibe un sponsor

Es lo que el sistema ya hace por cada sponsor confirmado, y lo que puedes prometer:

- Su logo en flyers y artes (T019) y su mención en los correos del evento (T021).
- Su contacto en el grupo de WhatsApp del evento (T022) y su perk compartido ahí (T026).
- Una cortesía para su gente en la lista de participantes (T023).
- Un media kit para sus redes (T025).
- Mención del MC durante el evento (T028), con su perk (T027).
- Después: fotos, métricas y menciones (T083), un post (T086), evidencias y media kit (T087) y un correo de resultados (T088).

No prometas lo que no está aquí. Si piden algo más, anótalo y consúltalo con Partnerships. El precio o paquete lo define Partnerships: no hay tarifario en este repositorio (`por confirmar`).

## Los cinco pasos

1. **Calcula cuánto necesitas.** Corre `npm run breakeven` ([promedios](../finanzas/promedios.md)). El número a conseguir es el break even de sponsors, no la meta de nadie. Hazlo a −49 días, cuando se arma el presupuesto (T097).
2. **Arma tu lista.** Parte de la [lista semilla](leads.md) y de la gente que ya conoces: empieza por tu red, no por desconocidos. Escribe la lista en `03_sponsors/output/leads.md` con estado `por validar`. Apunta 10 empresas para cerrar 2 o 3.
3. **Investiga antes de escribir.** Qué vende la empresa, a quién, si tiene programa para startups o comunidades y qué anunció hace poco. Una línea de esa investigación vale más que un logo en el flyer.
4. **Pide algo concreto.** Ofrece una asociación, no una cuota: un perk para los participantes, un reto de su producto, llegar a quienes construyen con sus herramientas. Dirígete a quien decide presupuesto o comunidad, no a un buzón general. Usa el borrador de abajo.
5. **Registra y da seguimiento.** Cada conversación va a `leads.md`; el deal cerrado a `sponsors.md` (T016) y el monto a `private/`. Si no contesta en una semana, un segundo mensaje corto; después de dos, se archiva.

## Borrador de mensaje

Cámbialo para cada empresa y menciona algo específico de ella. Sin montos y sin nombres de otros sponsors.

> Hola {nombre}, soy {tu nombre} y organizo Release Before Ready en {ciudad}: un día completo ({fecha}) donde {meta de asistentes} personas de la comunidad construyen sus proyectos con IA. Vi que {algo específico de la empresa} y creo que sus herramientas encajan con lo que construye nuestra gente. Nos gustaría que {empresa} fuera parte: puede ser con un perk para los participantes, apoyo en especie o un aporte para cubrir el evento. ¿Te puedo mandar una página con los detalles y hablamos 15 minutos esta semana?

Una página de detalles incluye: qué es RBR, quién viene, fecha y lugar, qué recibe el sponsor (lista de arriba) y la forma de apoyar. Los números de asistencia son agregados; nunca nombres.

## Si te dicen que no

| Te dicen…                         | Prueba…                                                                                  |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| "No tenemos presupuesto"          | Pide especie o un perk para los participantes. Cuesta menos y llega al mismo público     |
| "Es muy pronto / muy tarde"       | Pregunta por la siguiente edición y deja la puerta abierta                               |
| "Mándame información"             | Manda la página de detalles y propón una fecha para volver a hablar                      |
| "¿Cuánta gente va a ir?"          | Da la meta y el número de la última edición, solo agregados                              |
| "Ya patrocinamos otro evento"     | Pregunta qué buscaban lograr ahí y ofrece algo distinto, como un reto para builders      |

## Qué se registra y dónde

| Qué                                            | Dónde                              |
| ---------------------------------------------- | ---------------------------------- |
| Prospectos y conversaciones (sin contactos)    | `03_sponsors/output/leads.md`      |
| Sponsors, estado, perk, onboarding             | `03_sponsors/output/sponsors.md`   |
| Montos, facturas, datos de cobro               | `03_sponsors/private/`             |

Los correos y teléfonos de las personas de contacto no van al repositorio: compártelos por el canal del equipo.

## Para leer más

Consejos generales de patrocinio de eventos, de fuera de RBR. Adáptalos al formato de comunidad tech:

- [Cómo conseguir patrocinadores (Crehana)](https://www.crehana.com/blog/negocios/como-conseguir-patrocinadores/)
- [Cómo conseguir patrocinadores para un evento (Taggbox)](https://taggbox.com/es/blog/how-to-get-sponsors-for-an-event/)
- [Cómo conseguir patrocinadores (Visme)](https://visme.co/blog/es/como-conseguir-patrocinadores/)
