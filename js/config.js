/* ============================================================
   CUNETA · config.js
   Constantes globales: paleta, física, mundo, cámaras.
   Todo el proyecto cuelga del espacio de nombres CUNETA.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.config = {

  /* ---- Paleta (ocres, verdes apagados, azul noche, óxido, amarillo faro) ---- */
  colors: {
    fog:        0x131c2b,   // azul noche con algo de verdín
    ground:     0x191c12,   // meseta seca de noche
    asphalt:    0x22242a,
    bodyPaint:  0xd6cbb0,   // hueso envejecido, típico de utilitario de los 60
    interior:   0x3a3128,
    vinyl:      0x5a2a22,   // rojo vinilo desgastado
    rust:       0x8a3b24,
    headlight:  0xffd98a,   // halógeno cálido
    dashGlow:   0xffb35c,
    moon:       0x9db4d8,
  },

  /* ---- Física del coche (utilitario pequeño y débil, unidades SI) ---- */
  car: {
    maxSpeed:      29,     // aspiracional: entre taper y drag se planta en ~85 km/h
    maxReverse:    -5.5,
    accel:         2.6,    // motor diminuto
    brake:         6.0,
    drag:          0.02,
    wheelBase:     1.8,
    maxSteer:      0.55,   // rad en parado; se reduce con velocidad
    steerSpeed:    4.2,    // lentitud de la dirección vieja
    wheelRadius:   0.26,
    offroadHalf:   4.6,    // a partir de aquí, cuneta
    offroadDrag:   0.9,
  },

  /* ---- Mundo ---- */
  world: {
    chunkLen:     60,      // longitud de cada tramo generado
    chunksAhead:  9,       // tramos por delante (se conduce hacia -z)
    chunksBehind: 3,
    roadWidth:    8.0,     // asfalto + arcenes
    fogDensity:   0.0026,
    kmStart:      43,      // el hito del que habla el boletín...
  },

  /* ---- Cámaras ---- */
  cam: {
    interiorFov: 68,
    chaseFov:    62,
    cinemaFov:   36,
    names: ['INTERIOR', 'EXTERIOR', 'CINE'],
  },
};
