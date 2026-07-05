/* ============================================================
   CUNETA · utils.js
   Utilidades: texturas de lienzo (todo el arte es procedural,
   sin assets externos), azar con semilla, interpolaciones.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.utils = {

  clamp(v, a, b) { return Math.max(a, Math.min(b, v)); },
  lerp(a, b, t)  { return a + (b - a) * t; },

  /* Amortiguado exponencial independiente del framerate */
  damp(a, b, lambda, dt) {
    return CUNETA.utils.lerp(a, b, 1 - Math.exp(-lambda * dt));
  },

  /* Generador determinista (mulberry32) — cada tramo del mundo
     se genera siempre igual a partir de su índice */
  seededRand(seed) {
    let s = seed >>> 0;
    return function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  /* Crea una CanvasTexture pintada con la función draw(ctx, w, h) */
  canvasTexture(w, h, draw, opts = {}) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    if (opts.repeat) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    }
    tex.anisotropy = 4;
    tex.__canvas = cv;   // guardamos el lienzo por si hay que repintar
    tex.__ctx = ctx;
    return tex;
  },

  /* Sprite radial suave (para brillos de faros, niebla baja, anomalías) */
  glowTexture(size, inner, outer) {
    return CUNETA.utils.canvasTexture(size, size, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, inner);
      g.addColorStop(1, outer);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  },

  /* Ruido pintado — usado por el grano de película del HUD */
  noiseDataURL(size) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 90 + Math.random() * 120;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL();
  },
};
