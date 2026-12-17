# Astraeon

**El cielo es de todos.** Creá tu propio cielo, gratis y de código abierto.

Astraeon calcula el cielo tal como se vio desde cualquier lugar de la Tierra en cualquier momento y
lo convierte en un mapa estelar listo para imprimir: PDF vectorial, PNG de alta resolución o SVG.

<p align="center">
  <img src="../images/celestial-gold.webp" width="32%" alt="Mapa estelar: Buenos Aires, 18 de diciembre de 2022">
  <img src="../images/nebula.webp" width="32%" alt="Mapa estelar: Rosario, 14 de marzo de 2019">
  <img src="../images/cyanotype.webp" width="32%" alt="Mapa estelar: Buenos Aires, 6 de mayo de 1997">
</p>

> Versión preliminar, publicada en npm con la etiqueta `alpha`: las interfaces pueden cambiar. El
> [README en inglés](../../README.md) es la referencia; esta página resume lo esencial.

También hay un [sitio gratuito](https://www.astraeon.com.ar) hecho con este motor, para diseñar el mapa
mirándolo. El ingreso todavía está limitado mientras se termina de configurar.

El mapa se imprime en inglés por defecto; con `--lang es` sale en español (fecha, puntos
cardinales y nombres de planetas, fases de la Luna y constelaciones).

## Por qué existe

Astraeon empezó hace dos años como un proyecto personal. Ganar plata con esto no es el objetivo.

Hay toda una industria que vende esto: ponés una fecha y un lugar, y pagás por un póster del cielo
de ese momento. Pero ese cielo no es de nadie. Las estrellas estuvieron ahí para todos los que
miraron hacia arriba, los catálogos que las listan se midieron con plata pública, y la matemática
que vuelve a poner cada una en su lugar tiene siglos. Cobrar por eso es cobrar por algo que ya es de
todos.

Por eso acá está todo, abierto: la astronomía, los diseños, una línea de comandos y un servidor para
agentes de IA. Cualquiera puede hacer su propio mapa, en su computadora, gratis, e imprimirlo o
grabarlo donde quiera. Sin cuenta, sin marca de agua, sin carrito.

## Empezar

Hace falta Node.js 22.12 o más nuevo.

```bash
npm install -g @astraeon/cli@alpha
astraeon render \
  --date 1997-05-06 --time 22:00 --tz America/Argentina/Buenos_Aires \
  --lat -34.6037 --lon -58.3816 --place "Buenos Aires, Argentina" \
  --title "Nuestra noche" --lang es --out nuestra-noche.pdf
```

El primer mapa descarga el catálogo estelar una sola vez (53 MB) y lo verifica. Para probar sin
instalar nada, escribí `npx @astraeon/cli@alpha` en lugar de `astraeon`.

El formato sale del nombre del archivo: `.pdf` (vectorial, el que conviene imprimir), `.png` o
`.svg`. `astraeon help` muestra todas las opciones; `astraeon styles` y `astraeon sizes` listan los
diseños y los tamaños. Sin `--lang es` el mapa sale en inglés. Si no sabés la hora, no pongas `--time`: el mapa no la imprime.

## Grabado: archivos para máquinas láser

Astraeon no es solo para papel. El mismo cielo se puede grabar en una pieza chica de metal (un dije,
una chapa), y la herramienta escribe el archivo que necesita la grabadora láser: **DXF** (el que
importa el software de los láseres de fibra) o **SVG** (el que suelen tomar los de diodo y CO2), los
dos en milímetros y a tamaño real.

`astraeon engrave` compone el cielo para la pieza (redonda, de 20 a 30 mm, o corazón, de 20 o 25 mm);
`astraeon profiles` lista las piezas, y `--preview pieza.png` agrega una imagen simulada para mirarla
antes de fabricar nada. Las piezas son datos simples y cada paso está separado, así que sumar piezas
medidas, formas, materiales o formatos no obliga a tocar el resto: la [guía de grabado](../engraving.md)
(en inglés) dice por dónde.

- Los archivos describen **solo geometría**. La potencia, la velocidad y las pasadas dependen de tu
  máquina y de tu material, y no se incluyen a propósito.
- Las piezas incluidas son formas nominales, no piezas medidas: medí la tuya y probá antes en un
  descarte.
- La capa `REFERENCE` es para revisar: no se graba.

## Para agentes de IA

`packages/mcp` es un servidor MCP local (stdio) con cuatro herramientas. Escribe únicamente dentro
de la carpeta que le indiques con `--output-dir`, no pisa archivos, valida las entradas con esquemas
cerrados y no usa la red salvo para la descarga única del catálogo (`--offline` la desactiva). En
Claude Code se agrega con un comando:

```bash
claude mcp add astraeon -- npx -y @astraeon/mcp@alpha --output-dir /ruta/completa/a/mapas
```

Para otras aplicaciones, la configuración está en [esta guía](../agents.md) (en inglés).
`skills/astraeon-star-map` es una skill para agentes. Si el agente trabaja dentro del repositorio,
[`AGENTS.md`](../../AGENTS.md) le dice cómo preparar todo, hacer un mapa y revisar su trabajo.

## El catálogo estelar no viene incluido

Astraeon usa el Catálogo Hipparcos (ESA, 1997), que la ESA distribuye con licencia CC BY-NC 3.0 IGO
(no comercial). Por eso no forma parte de este repositorio: las herramientas lo descargan una vez de
su fuente oficial, verifican su SHA-256 y guardan una copia compacta en tu equipo. Si usás
comercialmente lo que generes, cumplir esa licencia es responsabilidad tuya. Crédito: ESA.

## Precisión

Las posiciones se validan contra Skyfield con las efemérides JPL DE421 en 48 lugares y momentos
entre 1905 y 2049. Las tolerancias están en `packages/astro-engine/test/tolerances.ts` y los tests
fallan si se superan.

## Licencia

Código: Apache-2.0. Los datos y las tipografías de terceros conservan sus licencias (ver `NOTICE`).
El nombre y el logo de Astraeon no están cubiertos por la licencia del código.
