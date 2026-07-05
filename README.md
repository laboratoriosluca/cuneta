# CUNETA — N-666 · La hora azul

Prototipo jugable (vertical slice) de un simulador de conducción atmosférico:
un viaje nocturno por una España alternativa, melancólica y peligrosa, visto
desde dentro de un microcoche de los años 60 que parece demasiado débil para
sobrevivir a lo que hay en la carretera.

Sin marcas, sin assets licenciados: **toda** la geometría, las texturas
(pintadas en canvas) y el sonido (sintetizado con WebAudio) son procedurales.

## Cómo ejecutarlo

**Doble clic en `index.html`.** Nada más. Funciona sin conexión (three.js va
incluido en `lib/`) y sin servidor, en cualquier navegador de escritorio
moderno (probado con Chrome/Edge).

Si prefieres servirlo por HTTP (opcional), cualquier servidor estático vale:
`tools/serve.ps1` levanta uno en PowerShell en `http://localhost:8461`.

## Controles

| Tecla | Acción |
|---|---|
| `W` `S` `A` `D` / flechas | acelerar · frenar/marcha atrás · dirección |
| `F` | faros |
| `X` | limpiaparabrisas |
| `R` | cambiar emisora |
| `M` | radio on/off |
| `C` | cámara: interior → exterior → cine |
| `H` | ayuda |
| ratón | mirada sutil dentro del coche |

## La radio (parte de la narrativa)

| Dial | Emisora | Qué suena |
|---|---|---|
| 89.3 | ONDA COPLA | copla fantasma en AM, vinilo, desvanecimientos |
| 93.7 | RADIO COMARCAL | tertulia de madrugada, ininteligible a propósito |
| 97.2 | FRECUENCIA PÁRAMO | synth español ochentero |
| 101.5 | BOLETÍN DE CARRETERAS | avisos de tráfico que saben demasiado (voz es-ES del navegador) |
| 104.9 | · · · | heterodinos, morse y números recitados |

Cerca de las **luces del páramo** (las verás flotando a los lados, no son de
otro coche) la estática sube sola y los faros dudan.

## Estructura del código

```
index.html          escena + HUD + carga de módulos
css/style.css       HUD, viñeta, grano, bandas de cine, pantalla de arranque
lib/three.min.js    three.js r128 (copia local, sin CDN)
js/
  config.js         paleta, física, constantes del mundo
  utils.js          texturas canvas, azar con semilla, interpolaciones
  controls.js       teclado + ratón, eventos discretos
  audio.js          núcleo WebAudio, motor sintetizado, lluvia/viento
  radio.js          las cinco emisoras procedurales
  vehicle.js        microcoche procedural + física + interior + retrovisor RTT
  world.js          carretera por tramos, señales, gasolinera, anomalías, cielo
  cameras.js        interior / persecución / cine
  effects.js        lluvia, niebla baja, ciclo de tormenta
  ui.js             chips del HUD, ayuda, arranque, grano
  main.js           bucle principal
```

## Preparado para crecer

Los puntos de ampliación previstos ya tienen costura:

- **Anomalías**: `world.anomalyProx()` ya alimenta radio y faros; añadir
  tipos nuevos = más `_spawnAnomaly`.
- **Daños/inventario**: la física vive en `Vehicle.update()`; los impactos
  pueden enganchar en los muelles de suspensión ya existentes.
- **Narrativa/misiones**: los boletines de radio (`radio.js → _boletin`)
  aceptan mensajes dinámicos con estado del coche; es el canal natural.
- **Mapa**: el trazado es `world.roadX(z)`, determinista: cualquier mapa
  puede dibujarse evaluándolo.

## Notas de tono

Nada de monstruos. El peligro es el clima, la soledad, los letreros que no
deberían decir lo que dicen y la sensación de que España se ha vuelto
ligeramente imposible. La carretera, eso sí, siempre es legible: la niebla
es atmósfera, no castigo.
