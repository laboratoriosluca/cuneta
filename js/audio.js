/* ============================================================
   CUNETA · audio.js
   Núcleo WebAudio compartido. Todo el sonido del prototipo es
   sintetizado en tiempo real: no hay ni un solo sample externo.
   Aquí viven:
     - el contexto y el volumen maestro
     - el motor del coche (dos cilindros de pena, mucha voluntad)
     - lluvia y viento
   La radio tiene su propio módulo (radio.js) sobre este núcleo.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.audioCore = (function () {

  let ctx = null;
  let master = null;
  let noiseBuf = null;

  /* Debe llamarse tras un gesto del usuario (clic en ARRANCAR) */
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);

    /* Búfer de ruido blanco reutilizable (2 s) */
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  /* Fuente de ruido en bucle ya conectable */
  function noiseSource() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    return src;
  }

  /* Curva de saturación suave para el ampli de la radio y el motor */
  function softClipCurve(amount) {
    const n = 256, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
  }

  return {
    init,
    noiseSource,
    softClipCurve,
    get ctx() { return ctx; },
    get master() { return master; },
    get ready() { return !!ctx; },
  };
})();


/* ============================================================
   Motor del coche · sintetizado
   Sierra grave a la frecuencia de encendido + subarmónico +
   traqueteo de chapa. El "put-put" a bajas vueltas viene de un
   LFO que modula la ganancia.
   ============================================================ */
CUNETA.EngineSound = class {

  constructor(core) {
    this.core = core;
    const ctx = core.ctx;

    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(core.master);

    /* Filtro "capó cerrado" — se abre al acelerar o al salir del coche */
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 700;
    this.lp.connect(this.out);

    /* Saturación ligera para que suene a mecánica y no a sintetizador */
    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = core.softClipCurve(2.2);
    this.shaper.connect(this.lp);

    /* Osciladores del motor */
    this.osc = ctx.createOscillator();          // frecuencia de encendido
    this.osc.type = 'sawtooth';
    this.oscGain = ctx.createGain();
    this.oscGain.gain.value = 0.5;
    this.osc.connect(this.oscGain); this.oscGain.connect(this.shaper);

    this.sub = ctx.createOscillator();          // subarmónico (bloque)
    this.sub.type = 'sine';
    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0.35;
    this.sub.connect(this.subGain); this.subGain.connect(this.shaper);

    /* Put-put: LFO sobre la ganancia, notable solo a pocas vueltas */
    this.lfo = ctx.createOscillator();
    this.lfo.type = 'sine';
    this.lfoGain = ctx.createGain();
    this.lfoGain.gain.value = 0;
    this.lfo.connect(this.lfoGain); this.lfoGain.connect(this.out.gain);

    /* Traqueteo: ruido por paso de banda */
    this.rattle = core.noiseSource();
    this.rattleBp = ctx.createBiquadFilter();
    this.rattleBp.type = 'bandpass';
    this.rattleBp.frequency.value = 1900;
    this.rattleBp.Q.value = 0.8;
    this.rattleGain = ctx.createGain();
    this.rattleGain.gain.value = 0;
    this.rattle.connect(this.rattleBp);
    this.rattleBp.connect(this.rattleGain);
    this.rattleGain.connect(this.out);

    this.osc.start(); this.sub.start(); this.lfo.start(); this.rattle.start();
    this.started = false;
  }

  /* Arranque en frío: rrr-rrr-rrr... y arranca (o eso parece) */
  crank() {
    const ctx = this.core.ctx, t = ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    /* tirones del motor de arranque */
    for (let i = 0; i < 5; i++) {
      g.linearRampToValueAtTime(0.16, t + i * 0.22 + 0.08);
      g.linearRampToValueAtTime(0.03, t + i * 0.22 + 0.2);
    }
    g.linearRampToValueAtTime(0.14, t + 1.35);   // ralentí
    /* hasta que no "prende", update() no toca la ganancia y la
       rampa del arranque se oye entera */
    setTimeout(() => { this.started = true; }, 1450);
  }

  /* rpm y acelerador → parámetros de los nodos */
  update(rpm, throttle, interior) {
    if (!this.started) return;
    const ctx = this.core.ctx, t = ctx.currentTime;
    const fire = (rpm / 60) * 2;                  // 2 encendidos por vuelta

    this.osc.frequency.setTargetAtTime(fire, t, 0.06);
    this.sub.frequency.setTargetAtTime(fire * 0.5, t, 0.06);

    /* put-put fuerte al ralentí, desaparece al subir de vueltas */
    const idleness = CUNETA.utils.clamp(1 - (rpm - 900) / 1800, 0, 1);
    this.lfo.frequency.setTargetAtTime(fire * 0.5, t, 0.1);
    this.lfoGain.gain.setTargetAtTime(0.05 * idleness, t, 0.2);

    const vol = 0.1 + throttle * 0.1 + (rpm / 5500) * 0.06;
    this.out.gain.setTargetAtTime(vol * (interior ? 0.8 : 1.15), t, 0.15);

    const muffle = interior ? 620 : 1500;
    this.lp.frequency.setTargetAtTime(muffle + throttle * 500, t, 0.2);

    this.rattleGain.gain.setTargetAtTime(0.006 + throttle * 0.014 * idleness, t, 0.2);
  }
};


/* ============================================================
   Ambiente: lluvia sobre la chapa + viento/rodadura
   ============================================================ */
CUNETA.AmbientSound = class {

  constructor(core) {
    this.core = core;
    const ctx = core.ctx;

    /* Lluvia: ruido pasado por paso bajo */
    this.rainSrc = core.noiseSource();
    this.rainLp = ctx.createBiquadFilter();
    this.rainLp.type = 'lowpass';
    this.rainLp.frequency.value = 900;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainSrc.connect(this.rainLp);
    this.rainLp.connect(this.rainGain);
    this.rainGain.connect(core.master);
    this.rainSrc.start();

    /* Viento y rodadura: otro ruido, más grave, crece con la velocidad */
    this.windSrc = core.noiseSource();
    this.windLp = ctx.createBiquadFilter();
    this.windLp.type = 'lowpass';
    this.windLp.frequency.value = 220;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSrc.connect(this.windLp);
    this.windLp.connect(this.windGain);
    this.windGain.connect(core.master);
    this.windSrc.start();
  }

  update(rainI, speedKmh, interior, offroad) {
    const t = this.core.ctx.currentTime;
    /* dentro del coche la lluvia suena a tambor sordo sobre el techo */
    this.rainLp.frequency.setTargetAtTime(interior ? 520 : 1600, t, 0.3);
    this.rainGain.gain.setTargetAtTime(rainI * (interior ? 0.075 : 0.12), t, 0.4);

    const v = CUNETA.utils.clamp(speedKmh / 95, 0, 1);
    this.windLp.frequency.setTargetAtTime(220 + v * 700 + (offroad ? 300 : 0), t, 0.3);
    this.windGain.gain.setTargetAtTime(v * 0.06 + (offroad ? v * 0.1 : 0), t, 0.25);
  }
};
