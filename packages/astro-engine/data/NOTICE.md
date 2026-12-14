# Datos astronómicos: origen y licencias

| Archivo | Origen | Licencia / condiciones |
|---|---|---|
| `stars.json` | Hipparcos Catalogue (ESA 1997, SP-1200), CDS I/239 `hip_main.dat`, filtrado a V ≤ 7.0 y propagado a J2000.0 | Datos ESA, **CC BY-NC 3.0 IGO** (no comercial). Crédito: "ESA, 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200". Este archivo vive solo en el repo privado: **la distribución pública no lo incluye**; las herramientas lo construyen en el primer uso desde la fuente oficial (`ensureStarCatalog`, con checksum fijo). Ver `docs/open-source/MASTER_PLAN.md` §4.2. |
| `constellations.json` | d3-celestial (`constellations.json`, `constellations.lines.json`) | BSD-3-Clause © 2015 Olaf Frohn. Nombres en español revisados a mano. |
| `star-names.json` | d3-celestial `starnames.json`; nombres propios IAU WGSN | BSD-3-Clause © 2015 Olaf Frohn. |
| `milky-way.json` | Muestreo propio de los contornos de d3-celestial `mw.json` | BSD-3-Clause © 2015 Olaf Frohn. d3-celestial atribuye los contornos al "Milky Way Outline Catalog" de J. R. Vieira; procedencia original no verificada. |

Regenerar: `npm run build:catalog -w @astraeon/astro-engine` y `npm run build:sky-data -w @astraeon/astro-engine`
(requieren los archivos fuente en `var/ref-data/` y `var/raw/d3-celestial/`, no versionados).

## Texto de la licencia BSD-3-Clause de d3-celestial

Copyright (c) 2015, Olaf Frohn. All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted
provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of
   conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of
   conditions and the following disclaimer in the documentation and/or other materials provided
   with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to
   endorse or promote products derived from this software without specific prior written
   permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR
IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT
OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
