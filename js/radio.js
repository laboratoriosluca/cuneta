/* ============================================================
   CUNETA · radio.js
   La radio del coche. Cinco emisoras ficticias, 100% sintetizadas:

     89.3  ONDA COPLA          copla distorsionada, vinilo y AM
     93.7  RADIO COMARCAL      tertulia local ininteligible
     97.2  FRECUENCIA PÁRAMO   synth español ochentero
    101.5  BOLETÍN DE CARRETERAS  avisos de tráfico... extraños
    104.9  ———                 interferencias y números

   La radio forma parte de la narrativa: a veces informa, a veces
   confunde, a veces parece hablarle al conductor. Los boletines
   usan la síntesis de voz del navegador (voz es-ES si existe).
   Cerca de las anomalías del páramo la estática sube sola.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.Radio = class {

  constructor(core) {
    this.core = core;
    const ctx = core.ctx;

    /* Cadena de salida: emisora → "altavoz viejo" (paso banda +
       saturación) → volumen radio → master */
    this.stationBus = ctx.createGain();

    this.eqHp = ctx.createBiquadFilter();
    this.eqHp.type = 'highpass'; this.eqHp.frequency.value = 220;
    this.eqLp = ctx.createBiquadFilter();
    this.eqLp.type = 'lowpass'; this.eqLp.frequency.value = 4200;
    this.amp = ctx.createWaveShaper();
    this.amp.curve = core.softClipCurve(1.6);

    this.out = ctx.createGain();
    this.out.gain.value = 0;

    this.stationBus.connect(this.eqHp);
    this.eqHp.connect(this.eqLp);
    this.eqLp.connect(this.amp);
    this.amp.connect(this.out);
    this.out.connect(core.master);

    /* Estática permanente de fondo (sube al sintonizar o cerca
       de anomalías) */
    this.staticSrc = core.noiseSource();
    this.staticBp = ctx.createBiquadFilter();
    this.staticBp.type = 'bandpass';
    this.staticBp.frequency.value = 1700;
    this.staticBp.Q.value = 0.4;
    this.staticGain = ctx.createGain();
    this.staticGain.gain.value = 0;
    this.staticSrc.connect(this.staticBp);
    this.staticBp.connect(this.staticGain);
    this.staticGain.connect(this.out);
    this.staticSrc.start();

    this.stations = [
      { freq: '89.3',  name: 'ONDA COPLA',            make: (o) => this._copla(o) },
      { freq: '93.7',  name: 'RADIO COMARCAL',        make: (o) => this._tertulia(o) },
      { freq: '97.2',  name: 'FRECUENCIA PÁRAMO',     make: (o) => this._synth(o) },
      { freq: '101.5', name: 'BOLETÍN DE CARRETERAS', make: (o) => this._boletin(o) },
      { freq: '104.9', name: '· · ·',                 make: (o) => this._numeros(o) },
    ];

    this.current = -1;
    this.handle = null;       // { stop() } de la emisora activa
    this.isOn = false;
    this.anomaly = 0;         // proximidad de anomalía 0..1
    this.info = {};           // estado del coche para mensajes "personales"
    this._voice = undefined;  // voz es-ES (se resuelve perezosamente)
  }

  /* ---------------- control ---------------- */

  power(on) {
    const t = this.core.ctx.currentTime;
    this.isOn = on;
    if (on) {
      this._click();
      this.out.gain.setTargetAtTime(0.5, t, 0.08);
      if (this.current < 0) this.tune(0); else this.tune(this.current, true);
    } else {
      this._click();
      this.out.gain.setTargetAtTime(0, t, 0.04);
      this._stopStation();
      if (window.speechSynthesis) speechSynthesis.cancel();
    }
  }

  next() {
    if (!this.isOn) return;
    this.tune((this.current + 1) % this.stations.length);
  }

  tune(i, force) {
    if (i === this.current && !force) return;
    this._stopStation();
    this.current = i;

    /* ráfaga de estática de sintonía y arranque de la emisora */
    const t = this.core.ctx.currentTime;
    this.staticGain.gain.cancelScheduledValues(t);
    this.staticGain.gain.setValueAtTime(0.28, t);
    this.staticGain.gain.setTargetAtTime(0.02, t + 0.15, 0.2);

    const st = this.stations[i];
    this.handle = st.make(this.stationBus);
    if (this.onTune) this.onTune(st);       // avisa a UI y salpicadero
  }

  get label() {
    if (!this.isOn) return 'RADIO · OFF';
    const s = this.stations[this.current];
    return `${s.freq} · ${s.name}`;
  }

  update(dt, info) {
    this.info = info || this.info;
    this.anomaly = (info && info.anomaly) || 0;
    /* la estática respira, y se agita cerca de las anomalías */
    if (this.isOn) {
      const t = this.core.ctx.currentTime;
      const base = 0.015 + Math.random() * 0.006;
      this.staticGain.gain.setTargetAtTime(
        base + this.anomaly * (0.2 + Math.random() * 0.15), t, 0.12);
    }
  }

  /* ---------------- helpers internos ---------------- */

  _stopStation() {
    if (this.handle) { try { this.handle.stop(); } catch (e) {} this.handle = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  }

  /* clac mecánico del botón */
  _click() {
    const ctx = this.core.ctx, t = ctx.currentTime;
    const src = this.core.noiseSource();
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(g); g.connect(this.core.master);
    src.start(t); src.stop(t + 0.07);
  }

  /* nota corta tipo "cuerda pulsada / tecla de sinte" */
  _pluck(dest, freq, t, dur, type, vol, filterFreq) {
    const ctx = this.core.ctx;
    const osc = ctx.createOscillator();
    osc.type = type || 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq || 2200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(f); f.connect(g); g.connect(dest);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  _speak(text, rate, pitch, vol) {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    if (this._voice === undefined) {
      /* la lista de voces carga tarde: si aún está vacía, reintentar luego */
      const vs = speechSynthesis.getVoices();
      if (vs.length) this._voice = vs.find(v => /^es/i.test(v.lang)) || null;
    }
    if (this._voice) u.voice = this._voice;
    u.lang = 'es-ES';
    u.rate = rate; u.pitch = pitch; u.volume = vol;
    speechSynthesis.speak(u);
  }

  /* ============================================================
     89.3 ONDA COPLA — quejío fantasma en frecuencia modulada.
     Cadencia andaluza (Am G F E), melodía frigia con vibrato,
     crujido de vinilo y desvanecimientos de señal.
     ============================================================ */
  _copla(out) {
    const ctx = this.core.ctx;
    const timers = [];
    const bus = ctx.createGain(); bus.gain.value = 0.7; bus.connect(out);

    /* desvanecimiento lento de señal AM lejana */
    const fadeLfo = ctx.createOscillator(); fadeLfo.frequency.value = 0.11;
    const fadeAmt = ctx.createGain(); fadeAmt.gain.value = 0.24;
    fadeLfo.connect(fadeAmt); fadeAmt.connect(bus.gain); fadeLfo.start();

    /* crujido de vinilo: chasquidos aleatorios */
    const crackle = setInterval(() => {
      if (Math.random() < 0.65) {
        const t = ctx.currentTime + Math.random() * 0.2;
        const src = this.core.noiseSource();
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.05 * Math.random(), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
        src.connect(g); g.connect(bus);
        src.start(t); src.stop(t + 0.04);
      }
    }, 260);
    timers.push(crackle);

    /* armonía: cadencia andaluza, un acorde por compás a ~84 bpm */
    const chords = [
      [220.0, 261.6, 329.6],   // Am
      [196.0, 246.9, 293.7],   // G
      [174.6, 220.0, 261.6],   // F
      [164.8, 207.7, 246.9],   // E
    ];
    const barMs = (60 / 84) * 4 * 1000;
    let bar = 0;
    const strum = () => {
      const t0 = ctx.currentTime + 0.05;
      const ch = chords[bar % 4];
      /* rasgueo: notas del acorde ligeramente separadas, dos veces */
      for (let rep = 0; rep < 2; rep++) {
        const tr = t0 + rep * (barMs / 2000);
        ch.forEach((f, i) => this._pluck(bus, f, tr + i * 0.035, 1.1, 'sawtooth', 0.05, 1600));
        this._pluck(bus, ch[0] / 2, tr, 1.3, 'triangle', 0.07, 900);  // bajo
      }
      bar++;
    };
    strum();
    timers.push(setInterval(strum, barMs));

    /* voz: frase melódica frigia cada dos compases, con vibrato hondo */
    const scale = [329.6, 349.2, 392.0, 440.0, 493.9, 523.3, 587.3]; // E frigio
    const phrase = () => {
      let t = ctx.currentTime + 0.3;
      let idx = 3 + Math.floor(Math.random() * 3);
      const n = 5 + Math.floor(Math.random() * 5);
      const osc = ctx.createOscillator(); osc.type = 'triangle';
      const vib = ctx.createOscillator(); vib.frequency.value = 5.4;
      const vibG = ctx.createGain(); vibG.gain.value = 7;
      vib.connect(vibG); vibG.connect(osc.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass';
      f.frequency.value = 900; f.Q.value = 0.7;
      osc.connect(f); f.connect(g); g.connect(bus);
      osc.start(t);
      for (let i = 0; i < n; i++) {
        const dur = 0.25 + Math.random() * 0.5;
        osc.frequency.setTargetAtTime(scale[idx], t, 0.04);
        g.gain.setTargetAtTime(0.09, t + 0.02, 0.06);
        t += dur;
        /* melisma descendente hacia la tónica, como debe ser */
        idx = CUNETA.utils.clamp(idx + (Math.random() < 0.65 ? -1 : 1), 0, 6);
      }
      g.gain.setTargetAtTime(0.0001, t, 0.2);
      osc.stop(t + 1.2);
      vib.start(); vib.stop(t + 1.2);
    };
    timers.push(setInterval(phrase, barMs * 2));
    timers.push(setTimeout(phrase, 600));

    return {
      stop() {
        timers.forEach(id => { clearInterval(id); clearTimeout(id); });
        fadeLfo.stop();
        bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        setTimeout(() => bus.disconnect(), 300);
      }
    };
  }

  /* ============================================================
     93.7 RADIO COMARCAL — tertulia de madrugada. Voces graves
     ininteligibles que discuten de algo que nunca queda claro.
     Formantes sintéticos con envolventes de palabra.
     ============================================================ */
  _tertulia(out) {
    const ctx = this.core.ctx;
    const timers = [];
    const bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(out);

    /* murmullo del bar de fondo */
    const murmur = this.core.noiseSource();
    const mf = ctx.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 300;
    const mg = ctx.createGain(); mg.gain.value = 0.018;
    murmur.connect(mf); mf.connect(mg); mg.connect(bus); murmur.start();

    /* una "voz": sierra grave + formantes, ganancia troceada en palabras */
    const mkVoice = (baseF) => {
      const osc = ctx.createOscillator(); osc.type = 'sawtooth';
      osc.frequency.value = baseF;
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass';
      f1.frequency.value = 500; f1.Q.value = 2.5;
      const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass';
      f2.frequency.value = 1300;
      const g = ctx.createGain(); g.gain.value = 0;
      osc.connect(f1); f1.connect(f2); f2.connect(g); g.connect(bus);
      osc.start();
      return { osc, f1, g, baseF };
    };
    const voices = [mkVoice(112), mkVoice(148)];
    let speaker = 0;

    /* trocea el habla en palabras: subidas y bajadas de ganancia,
       con contorno de tono; de vez en cuando cambia el tertuliano
       (y a veces se pisan, claro, es una tertulia) */
    const talk = () => {
      const v = voices[speaker];
      let t = ctx.currentTime + 0.05;
      const words = 3 + Math.floor(Math.random() * 6);
      for (let i = 0; i < words; i++) {
        const dur = 0.1 + Math.random() * 0.28;
        v.g.gain.setTargetAtTime(0.12, t, 0.025);
        v.osc.frequency.setTargetAtTime(v.baseF * (0.9 + Math.random() * 0.35), t, 0.05);
        v.f1.frequency.setTargetAtTime(380 + Math.random() * 900, t, 0.04);
        t += dur;
        v.g.gain.setTargetAtTime(0.0001, t, 0.03);
        t += 0.05 + Math.random() * 0.15;
      }
      /* fin de la intervención: pausa y quizá réplica del otro */
      if (Math.random() < 0.6) speaker = 1 - speaker;
      if (Math.random() < 0.18) {           // se pisan
        const o = voices[1 - speaker];
        const t2 = ctx.currentTime + 0.3;
        o.g.gain.setTargetAtTime(0.1, t2, 0.03);
        o.g.gain.setTargetAtTime(0.0001, t2 + 0.5, 0.05);
      }
    };
    talk();
    timers.push(setInterval(talk, 2100));

    return {
      stop() {
        timers.forEach(clearInterval);
        voices.forEach(v => { v.g.gain.value = 0; v.osc.stop(ctx.currentTime + 0.1); });
        murmur.stop(ctx.currentTime + 0.1);
        setTimeout(() => bus.disconnect(), 300);
      }
    };
  }

  /* ============================================================
     97.2 FRECUENCIA PÁRAMO — synth español de los 80.
     Arpegio con eco, bajo en corcheas, caja de ritmos tímida.
     Am — G — F — E, porque la meseta también baila.
     ============================================================ */
  _synth(out) {
    const ctx = this.core.ctx;
    const timers = [];
    const bus = ctx.createGain(); bus.gain.value = 0.55; bus.connect(out);

    /* eco de tres corcheas */
    const delay = ctx.createDelay(1.0);
    const bpm = 112, beat = 60 / bpm;
    delay.delayTime.value = beat * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(bus);

    const chords = [
      [220.0, 261.6, 329.6, 440.0],  // Am
      [196.0, 246.9, 293.7, 392.0],  // G
      [174.6, 220.0, 261.6, 349.2],  // F
      [164.8, 207.7, 246.9, 329.6],  // E
    ];
    let bar = 0;

    const scheduleBar = () => {
      const t0 = ctx.currentTime + 0.06;
      const ch = chords[bar % 4];
      for (let i = 0; i < 8; i++) {          // 8 corcheas por compás
        const t = t0 + i * beat * 0.5;
        /* bajo */
        this._pluck(bus, ch[0] / 2, t, 0.22, 'square', 0.075, 700);
        /* arpegio (también al eco) */
        const note = ch[1 + ((i * 2) % 3)] * (i % 4 === 3 ? 2 : 1);
        this._pluck(bus, note, t, 0.16, 'square', 0.045, 2600);
        this._pluck(delay, note, t, 0.16, 'square', 0.03, 2600);
        /* charles de ruido en las corcheas, bombo sordo en 1 y 5 */
        const hat = this.core.noiseSource();
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(i % 2 === 0 ? 0.016 : 0.03, t);
        hg.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 6000;
        hat.connect(hf); hf.connect(hg); hg.connect(bus);
        hat.start(t); hat.stop(t + 0.05);
        if (i % 4 === 0) {
          const k = ctx.createOscillator(); k.type = 'sine';
          k.frequency.setValueAtTime(95, t);
          k.frequency.exponentialRampToValueAtTime(38, t + 0.1);
          const kg = ctx.createGain();
          kg.gain.setValueAtTime(0.14, t);
          kg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
          k.connect(kg); kg.connect(bus); k.start(t); k.stop(t + 0.2);
        }
      }
      bar++;
    };
    scheduleBar();
    timers.push(setInterval(scheduleBar, beat * 4 * 1000));

    return {
      stop() {
        timers.forEach(clearInterval);
        bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        setTimeout(() => { bus.disconnect(); delay.disconnect(); }, 400);
      }
    };
  }

  /* ============================================================
     101.5 BOLETÍN DE CARRETERAS — pitidos horarios y una voz
     plana que da avisos que no ayudan. A veces sabe demasiado
     sobre este coche en concreto.
     ============================================================ */
  _boletin(out) {
    const ctx = this.core.ctx;
    const timers = [];
    const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(out);

    /* lecho de estática de emisora oficial mal mantenida */
    const bed = this.core.noiseSource();
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass';
    bf.frequency.value = 1200; bf.Q.value = 0.5;
    const bg = ctx.createGain(); bg.gain.value = 0.012;
    bed.connect(bf); bf.connect(bg); bg.connect(bus); bed.start();

    const fixed = [
      'Atención. La nacional seiscientos sesenta y seis permanece abierta únicamente en dirección de ida.',
      'Se ruega a los conductores que no se detengan entre los kilómetros cuarenta y tres y cuarenta y siete. Repetimos. No se detengan.',
      'Si observa luces en la meseta, no son de otro coche.',
      'El desvío provisional instalado en mil novecientos setenta y tres sigue siendo provisional. Disculpen las molestias.',
      'La gasolinera Azor del kilómetro cincuenta y uno comunica que vuelve a haber café. No especifica desde cuándo.',
      'Estado general de la red comarcal: en general.',
      'Niebla en los tramos donde usted ya ha estado. Precaución en los demás.',
    ];

    const pipsAndSpeech = () => {
      const t0 = ctx.currentTime + 0.1;
      /* tres pitidos cortos y uno largo, como la señal horaria */
      for (let i = 0; i < 4; i++) {
        const osc = ctx.createOscillator();
        osc.frequency.value = i < 3 ? 880 : 1245;
        const g = ctx.createGain();
        const t = t0 + i * 0.55;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.01);
        g.gain.setTargetAtTime(0.0001, t + (i < 3 ? 0.1 : 0.45), 0.02);
        osc.connect(g); g.connect(bus);
        osc.start(t); osc.stop(t + 0.8);
      }
      /* después de los pitidos, el aviso (registrado: si se cambia de
         emisora antes de tiempo, la voz no debe hablar igualmente) */
      timers.push(setTimeout(() => {
        let msg;
        const roll = Math.random();
        const inf = this.info || {};
        if (roll < 0.18 && inf.kmh !== undefined) {
          /* ...a veces el boletín le habla a usted */
          msg = `Circula usted a ${Math.round(inf.kmh)} kilómetros por hora. Es un buen ritmo para no llegar.`;
        } else if (roll < 0.3 && inf.lights === false) {
          msg = 'Recuerde encender el alumbrado. Alguien tiene que poder verle.';
        } else {
          msg = fixed[Math.floor(Math.random() * fixed.length)];
        }
        this._speak(msg, 0.92, 0.75, 0.85);
      }, 2600));
    };
    timers.push(setTimeout(pipsAndSpeech, 1200));
    timers.push(setInterval(pipsAndSpeech, 24000 + Math.random() * 14000));

    return {
      stop() {
        timers.forEach(id => { clearInterval(id); clearTimeout(id); });
        bed.stop(ctx.currentTime + 0.1);
        if (window.speechSynthesis) speechSynthesis.cancel();
        setTimeout(() => bus.disconnect(), 300);
      }
    };
  }

  /* ============================================================
     104.9 · · · — heterodinos, morse perdido y, de madrugada,
     alguien que recita números. Nadie emite en esta frecuencia.
     ============================================================ */
  _numeros(out) {
    const ctx = this.core.ctx;
    const timers = [];
    const bus = ctx.createGain(); bus.gain.value = 0.8; bus.connect(out);

    /* dos senos casi iguales batiendo: silbido de onda corta */
    const a = ctx.createOscillator(); a.frequency.value = 421;
    const b = ctx.createOscillator(); b.frequency.value = 424.6;
    const het = ctx.createGain(); het.gain.value = 0.022;
    a.connect(het); b.connect(het); het.connect(bus);
    a.start(); b.start();

    /* deriva lenta del silbido */
    const drift = ctx.createOscillator(); drift.frequency.value = 0.05;
    const driftG = ctx.createGain(); driftG.gain.value = 90;
    drift.connect(driftG); driftG.connect(a.frequency); drift.start();

    /* morse a medias */
    const morse = () => {
      if (Math.random() < 0.5) return;
      let t = ctx.currentTime + 0.1;
      const symbols = 4 + Math.floor(Math.random() * 8);
      for (let i = 0; i < symbols; i++) {
        const dur = Math.random() < 0.6 ? 0.06 : 0.18;
        const osc = ctx.createOscillator(); osc.frequency.value = 760;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.035, t);
        g.gain.setValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(bus);
        osc.start(t); osc.stop(t + dur + 0.02);
        t += dur + 0.09;
      }
    };
    timers.push(setInterval(morse, 5200));

    /* los números. despacio. como si le costara recordarlos */
    const digits = ['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve'];
    const recite = () => {
      if (Math.random() < 0.35) return;
      const n = 4 + Math.floor(Math.random() * 3);
      const seq = [];
      for (let i = 0; i < n; i++) seq.push(digits[Math.floor(Math.random() * 10)]);
      this._speak(seq.join('. ') + '.', 0.68, 0.55, 0.5);
    };
    timers.push(setInterval(recite, 17000));
    timers.push(setTimeout(recite, 4500));

    return {
      stop() {
        timers.forEach(id => { clearInterval(id); clearTimeout(id); });
        [a, b, drift].forEach(o => o.stop(ctx.currentTime + 0.1));
        if (window.speechSynthesis) speechSynthesis.cancel();
        setTimeout(() => bus.disconnect(), 300);
      }
    };
  }
};
