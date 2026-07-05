/* ============================================================
   CUNETA · vehicle.js
   El coche protagonista: un microcoche español de los 60,
   redondeado, frágil y entrañable, construido pieza a pieza
   con geometría procedural (sin marcas, sin assets).

   Estructura de nodos:
     group (posición + rumbo en el mundo)
       └─ body (balanceo/cabeceo de la suspensión blanda)
            ├─ carrocería, ruedas, faros, cromados...
            ├─ interior (salpicadero, volante, asientos, radio)
            ├─ camAnchor   → ancla de la cámara interior
            └─ mirrorCam   → cámara del retrovisor (render a textura)

   Física: arcade con peso. Motor diminuto, dirección con holgura,
   suspensión de muelles blandos (tres osciladores amortiguados:
   cabeceo, balanceo y bote).
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.Vehicle = class {

  constructor(scene) {
    const C = CUNETA.config;
    this.cfg = C.car;

    /* ---- estado físico ---- */
    this.speed = 0;               // m/s con signo (+ adelante)
    this.yaw = 0;                 // rumbo; yaw=0 mira hacia -z
    this.steerActual = 0;         // ángulo real de las ruedas (con retardo)
    this.pitch = { x: 0, v: 0 };  // muelles de la carrocería
    this.roll  = { x: 0, v: 0 };
    this.heave = { x: 0, v: 0 };
    this.lightsOn = false;
    this.wipersOn = false;
    this.wiperPhase = 0;
    this.braking = false;
    this.offroad = false;
    this.odometerKm = 41213.7;    // este coche ha vivido
    this.displayKmh = 0;          // aguja con retardo
    this.rpm = 0;
    this.anomaly = 0;
    this.time = 0;

    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    scene.add(this.group);

    this._buildExterior();
    this._buildLights();
    this._buildInterior();
    this._buildMirror();

    this.engine = null;   // se crea al arrancar (necesita gesto de usuario)
  }

  /* ================= CARROCERÍA EXTERIOR ================= */

  _buildExterior() {
    const col = CUNETA.config.colors;

    const paint = new THREE.MeshStandardMaterial({
      color: col.bodyPaint, roughness: 0.55, metalness: 0.25,
    });
    const chrome = new THREE.MeshStandardMaterial({
      color: 0xcfd4d8, roughness: 0.25, metalness: 0.9,
    });
    const rubber = new THREE.MeshStandardMaterial({
      color: 0x15161a, roughness: 0.95,
    });
    this.mats = { paint, chrome, rubber };

    /* casco inferior: esfera escalada → burbuja de utilitario.
       La cintura (línea de ventanas) queda a ~0,86 m: por debajo,
       chapa; por encima, cristal. */
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), paint);
    hull.scale.set(0.72, 0.4, 1.5);
    hull.position.y = 0.46;
    this.body.add(hull);

    /* habitáculo acristalado */
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x2a3d44, roughness: 0.15, metalness: 0.3,
      transparent: true, opacity: 0.22, side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cabin = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glassMat);
    cabin.scale.set(0.59, 0.42, 0.95);    // queda oculto bajo el casquete del techo
    cabin.position.set(0, 0.88, 0.08);
    this.body.add(cabin);

    /* techo: solo el casquete superior de chapa; deja libre la
       banda de cristal entre cintura y techo */
    const roof = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.35), paint);
    roof.scale.set(0.6, 0.44, 0.98);
    roof.position.set(0, 0.88, 0.08);
    this.body.add(roof);

    /* aletas sobre las ruedas */
    const fenderGeo = new THREE.SphereGeometry(1, 12, 10);
    [[-0.62, -0.95], [0.62, -0.95], [-0.62, 0.95], [0.62, 0.95]].forEach(([x, z]) => {
      const f = new THREE.Mesh(fenderGeo, paint);
      f.scale.set(0.16, 0.2, 0.42);
      f.position.set(x, 0.36, z);
      this.body.add(f);
    });

    /* ruedas: pequeñas, como debe ser */
    const r = this.cfg.wheelRadius;
    const tireGeo = new THREE.CylinderGeometry(r, r, 0.14, 18);
    tireGeo.rotateZ(Math.PI / 2);
    const capGeo = new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.15, 14);
    capGeo.rotateZ(Math.PI / 2);
    this.wheels = [];
    this.frontPivots = [];
    [[-0.6, -0.9, true], [0.6, -0.9, true], [-0.6, 0.9, false], [0.6, 0.9, false]]
      .forEach(([x, z, front]) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, r, z);
        const tire = new THREE.Mesh(tireGeo, rubber);
        const cap = new THREE.Mesh(capGeo, this.mats.chrome);
        pivot.add(tire); pivot.add(cap);
        this.body.add(pivot);
        this.wheels.push(tire); this.wheels.push(cap);
        if (front) this.frontPivots.push(pivot);
      });

    /* parachoques cromados */
    const bumperGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.15, 10);
    bumperGeo.rotateZ(Math.PI / 2);
    const bF = new THREE.Mesh(bumperGeo, chrome); bF.position.set(0, 0.3, -1.46);
    const bR = new THREE.Mesh(bumperGeo, chrome); bR.position.set(0, 0.3, 1.46);
    this.body.add(bF); this.body.add(bR);

    /* rejillas de ventilación traseras (el motor va detrás) */
    const vent = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x1c1a16, roughness: 0.9 }));
    vent.position.set(0, 0.58, 1.41);
    vent.rotation.x = -0.5;
    this.body.add(vent);

    /* matrícula (provincia inventada, época correcta) */
    const plateTex = CUNETA.utils.canvasTexture(128, 32, (ctx, w, h) => {
      ctx.fillStyle = '#d8d4c8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1a1a1a';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('TE-1313-C', w / 2, h / 2 + 1);
    });
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.1),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.8 }));
    plate.position.set(0, 0.42, 1.52);
    plate.rotation.y = Math.PI;
    this.body.add(plate);

    /* pilotos traseros (se encienden al frenar / con los faros) */
    this.tailMat = new THREE.MeshStandardMaterial({
      color: 0x550f0a, emissive: 0xff2211, emissiveIntensity: 0,
      roughness: 0.4,
    });
    [[-0.27], [0.27]].forEach(([x]) => {
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), this.tailMat);
      t.position.set(x, 0.55, 1.4);
      this.body.add(t);
    });
  }

  /* ================= FAROS ================= */

  _buildLights() {
    const col = CUNETA.config.colors;

    /* óptica: aro cromado + lente que se ilumina */
    this.lampMat = new THREE.MeshStandardMaterial({
      color: 0x2b2e2e, emissive: col.headlight, emissiveIntensity: 0,
      roughness: 0.3,
    });
    const rimGeo = new THREE.TorusGeometry(0.11, 0.02, 8, 16);
    const lensGeo = new THREE.CircleGeometry(0.1, 16);

    this.spots = [];
    this.glows = [];
    this.cones = [];

    const glowTex = CUNETA.utils.glowTexture(128,
      'rgba(255,220,150,0.9)', 'rgba(255,220,150,0)');

    [[-0.42], [0.42]].forEach(([x]) => {
      const rim = new THREE.Mesh(rimGeo, this.mats.chrome);
      rim.position.set(x, 0.6, -1.36);
      this.body.add(rim);

      const lens = new THREE.Mesh(lensGeo, this.lampMat);
      lens.position.set(x, 0.6, -1.365);
      lens.rotation.y = Math.PI;
      this.body.add(lens);

      /* foco real */
      const spot = new THREE.SpotLight(col.headlight, 0, 90, 0.46, 0.55, 1.2);
      spot.position.set(x, 0.62, -1.3);
      const target = new THREE.Object3D();
      target.position.set(x * 0.6, 0, -28);
      this.body.add(target);
      spot.target = target;
      this.body.add(spot);
      this.spots.push(spot);

      /* halo del cristal */
      const sm = new THREE.SpriteMaterial({
        map: glowTex, color: 0xffe0a0, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const glow = new THREE.Sprite(sm);
      glow.scale.set(0.8, 0.8, 1);
      glow.position.set(x, 0.6, -1.42);
      this.body.add(glow);
      this.glows.push(sm);

      /* cono "volumétrico" barato en la niebla */
      const coneGeo = new THREE.ConeGeometry(2.4, 13, 16, 1, true);
      coneGeo.translate(0, -6.5, 0);
      coneGeo.rotateX(Math.PI / 2);
      const cm = new THREE.MeshBasicMaterial({
        color: 0xffdf9e, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(coneGeo, cm);
      cone.position.set(x, 0.62, -1.35);
      cone.rotation.x = 0.04;                 // apuntan un pelín al suelo
      this.body.add(cone);
      this.cones.push(cm);
    });

    /* luz del salpicadero (fósforo naranja) */
    this.dashLight = new THREE.PointLight(CUNETA.config.colors.dashGlow, 0.05, 1.6, 2);
    this.dashLight.position.set(0, 0.95, -0.5);
    this.body.add(this.dashLight);
  }

  /* ================= INTERIOR ================= */

  _buildInterior() {
    const col = CUNETA.config.colors;

    /* chapa interior: el color de la carrocería pero comido por los
       años y la penumbra (si no, deslumbra en la esfera nocturna) */
    const metalPaint = new THREE.MeshStandardMaterial({
      color: 0xa89c80, roughness: 0.55, metalness: 0.3,
    });
    const darkPad = new THREE.MeshStandardMaterial({
      color: 0x241f19, roughness: 0.9,
    });
    const vinyl = new THREE.MeshStandardMaterial({
      color: 0x4a241e, roughness: 0.8,    // vinilo granate, apagado por los años
    });

    /* guarnecido del techo: solo el casquete superior, que no tape
       la vista (era una esfera cerrada y encerraba a la cámara) */
    const headliner = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.26),
      new THREE.MeshStandardMaterial({ color: 0x5c564c, roughness: 1, side: THREE.BackSide }));
    headliner.scale.set(0.58, 0.36, 0.96);
    headliner.position.set(0, 0.98, 0.08);
    this.body.add(headliner);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x1c1913, roughness: 1 }));
    floor.position.set(0, 0.32, 0);
    this.body.add(floor);

    /* paneles de puerta (por debajo de la cintura: arriba va cristal) */
    [[-0.58], [0.58]].forEach(([x]) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 1.5), vinyl);
      door.position.set(x, 0.6, 0.1);
      this.body.add(door);
      const crank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), this.mats.chrome);
      crank.rotation.z = Math.PI / 2;
      crank.position.set(x * 0.92, 0.6, 0.3);
      this.body.add(crank);
    });

    /* salpicadero: chapa pintada del color de la carrocería, como entonces */
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 0.16), metalPaint);
    dash.position.set(0, 0.85, -0.62);
    dash.rotation.x = 0.22;
    this.body.add(dash);
    const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.24), darkPad);
    dashTop.position.set(0, 0.965, -0.6);
    this.body.add(dashTop);

    /* --- velocímetro analógico (esfera pintada + aguja 3D) --- */
    this._buildSpeedo();

    /* --- radio vieja encastrada --- */
    this._buildRadioFace();

    /* interruptores mecánicos y estrangulador */
    for (let i = 0; i < 3; i++) {
      const sw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6), this.mats.chrome);
      sw.rotation.x = Math.PI / 2 - 0.22;
      sw.position.set(0.06 + i * 0.07, 0.84, -0.56);
      this.body.add(sw);
    }

    /* volante: aro fino, tres radios, columna larga */
    this.wheelGroup = new THREE.Group();
    this.wheelGroup.position.set(-0.33, 0.8, -0.48);
    this.wheelGroup.rotation.x = -0.42;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.014, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: 0.6 }));
    this.wheelGroup.add(rim);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), this.mats.chrome);
      spoke.rotation.z = (i / 3) * Math.PI * 2 + Math.PI / 2;
      spoke.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.09,
                         Math.sin((i / 3) * Math.PI * 2) * 0.09, 0);
      spoke.rotation.set(0, 0, (i / 3) * Math.PI * 2 - Math.PI / 2);
      this.wheelGroup.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), this.mats.chrome);
    hub.rotation.x = Math.PI / 2;
    this.wheelGroup.add(hub);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), darkPad);
    column.rotation.x = Math.PI / 2 - 0.42;
    column.position.set(0, -0.05, 0.12);
    this.wheelGroup.add(column);
    this.body.add(this.wheelGroup);

    /* asientos de vinilo rojo, finos como sillas de bar */
    [[-0.33], [0.33]].forEach(([x]) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.45), vinyl);
      seat.position.set(x, 0.55, 0.18);
      this.body.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.08), vinyl);
      back.position.set(x, 0.82, 0.42);
      back.rotation.x = 0.15;
      this.body.add(back);
    });

    /* palanca de cambios larga y temblorosa */
    this.shifter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.018, 0.3, 6), darkPad);
    this.shifter.position.set(0, 0.5, -0.15);
    this.shifter.rotation.x = 0.3;
    this.body.add(this.shifter);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.4 }));
    knob.position.set(0, 0.65, -0.2);
    this.body.add(knob);

    /* parasoles, recogidos contra el techo */
    [[-0.3], [0.3]].forEach(([x]) => {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.01, 0.13), darkPad);
      visor.position.set(x, 1.22, -0.48);
      visor.rotation.x = 0.18;
      this.body.add(visor);
    });

    /* pilares A, finos como eran */
    [[-0.56], [0.56]].forEach(([x]) => {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.024, 0.52, 8), metalPaint);
      pillar.position.set(x, 0.98, -0.5);
      pillar.rotation.x = 0.5;
      this.body.add(pillar);
    });

    /* limpiaparabrisas: dos brazos pivotando en la base del cristal */
    this.wiperPivots = [];
    const wiperMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
    [[-0.3], [0.12]].forEach(([x]) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.78, -0.98);
      pivot.rotation.x = -0.9;              // tumbados sobre el cristal
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.34, 0.01), wiperMat);
      arm.position.y = 0.17;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.26, 0.008), wiperMat);
      blade.position.set(0.02, 0.3, 0);
      pivot.add(arm); pivot.add(blade);
      pivot.rotation.z = -0.25;             // posición de reposo
      this.body.add(pivot);
      this.wiperPivots.push(pivot);
    });

    /* ancla de la cámara interior: ojos del conductor */
    this.camAnchor = new THREE.Object3D();
    this.camAnchor.position.set(-0.33, 1.1, 0.06);
    this.body.add(this.camAnchor);
  }

  /* esfera del velocímetro pintada a mano + aguja + cuentakilómetros */
  _buildSpeedo() {
    this.speedoTex = CUNETA.utils.canvasTexture(256, 256, (ctx, w, h) => {
      this._paintSpeedo(ctx, w, h);
    });
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.085, 24),
      new THREE.MeshStandardMaterial({
        map: this.speedoTex,
        emissive: 0xffb35c, emissiveIntensity: 0.06, emissiveMap: this.speedoTex,
        roughness: 0.4,
      }));
    face.position.set(-0.33, 0.9, -0.526);
    face.rotation.x = 0.22;
    this.body.add(face);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 8, 24), this.mats.chrome);
    bezel.position.copy(face.position);
    bezel.rotation.x = 0.22;
    this.body.add(bezel);

    /* aguja: caja fina que pivota sobre el centro de la esfera */
    const needleGeo = new THREE.BoxGeometry(0.006, 0.065, 0.002);
    needleGeo.translate(0, 0.028, 0);
    this.needle = new THREE.Mesh(needleGeo,
      new THREE.MeshBasicMaterial({ color: 0xd8452a }));
    this.needle.position.set(-0.33, 0.902, -0.52);
    this.needle.rotation.x = 0.22;
    this.body.add(this.needle);
  }

  /* pinta la esfera (fondo, arcos, números y cuentakilómetros) */
  _paintSpeedo(ctx, w, h) {
    const cx = w / 2, cy = h / 2, R = w * 0.46;
    ctx.fillStyle = '#171310';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a4136'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, Math.PI * 2); ctx.stroke();

    /* marcas cada 10, números cada 20 · 0 km/h = 225°, 120 = -45° */
    for (let s = 0; s <= 120; s += 10) {
      const a = (225 - s * 2.25) * Math.PI / 180;
      const long = s % 20 === 0;
      const r1 = R * (long ? 0.78 : 0.84), r2 = R * 0.92;
      ctx.strokeStyle = '#cfc4a4'; ctx.lineWidth = long ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy - Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy - Math.sin(a) * r2);
      ctx.stroke();
      if (long) {
        ctx.fillStyle = '#cfc4a4';
        ctx.font = `${w * 0.085}px Georgia`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(s), cx + Math.cos(a) * R * 0.63, cy - Math.sin(a) * R * 0.63);
      }
    }
    ctx.fillStyle = '#8a7d63';
    ctx.font = `${w * 0.06}px Georgia`;
    ctx.textAlign = 'center';
    ctx.fillText('km/h', cx, cy + R * 0.34);

    /* ventanilla del cuentakilómetros */
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(cx - w * 0.16, cy + R * 0.46, w * 0.32, w * 0.09);
    ctx.fillStyle = '#b8ad8e';
    ctx.font = `${w * 0.065}px monospace`;
    ctx.fillText(this.odometerKm.toFixed(1).padStart(7, '0'),
                 cx, cy + R * 0.46 + w * 0.048);
  }

  /* carátula de la radio, con dial y aguja según emisora */
  _buildRadioFace() {
    this.radioFreq = null;   // se fija desde main cuando cambia la emisora
    this.radioTex = CUNETA.utils.canvasTexture(256, 128, (ctx, w, h) => {
      this._paintRadio(ctx, w, h);
    });
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.09),
      new THREE.MeshStandardMaterial({
        map: this.radioTex,
        emissive: 0xffcf7a, emissiveIntensity: 0.1, emissiveMap: this.radioTex,
        roughness: 0.5,
      }));
    face.position.set(0.12, 0.88, -0.528);
    face.rotation.x = 0.22;
    this.body.add(face);

    /* dos ruedecillas */
    [[0.04], [0.2]].forEach(([x]) => {
      const knob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), this.mats.chrome);
      knob.rotation.x = Math.PI / 2 - 0.22;
      knob.position.set(x, 0.833, -0.548);
      this.body.add(knob);
    });
  }

  _paintRadio(ctx, w, h) {
    ctx.fillStyle = '#1b150f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#5a4d38'; ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    /* escala 87–108 */
    ctx.fillStyle = '#e8d9a8';
    ctx.font = '16px monospace';
    ctx.textAlign = 'center';
    for (let f = 88; f <= 108; f += 4) {
      const x = ((f - 87) / 21) * (w - 40) + 20;
      ctx.fillText(String(f), x, 38);
      ctx.fillRect(x - 1, 46, 2, 10);
    }
    ctx.font = '11px monospace';
    ctx.fillStyle = '#8a7d63';
    ctx.fillText('IBERIA · FM', w / 2, h - 14);
    /* aguja de sintonía */
    if (this.radioFreq) {
      const x = ((parseFloat(this.radioFreq) - 87) / 21) * (w - 40) + 20;
      ctx.fillStyle = '#d8452a';
      ctx.fillRect(x - 1.5, 24, 3, 44);
    }
  }

  /* actualiza la carátula al cambiar de emisora */
  setRadioFreq(freq) {
    this.radioFreq = freq;
    const cv = this.radioTex.__canvas;
    this._paintRadio(this.radioTex.__ctx, cv.width, cv.height);
    this.radioTex.needsUpdate = true;
  }

  /* ================= RETROVISOR (render a textura) ================= */

  _buildMirror() {
    this.mirrorRT = new THREE.WebGLRenderTarget(384, 128);
    this.mirrorCam = new THREE.PerspectiveCamera(38, 3, 0.6, 400);
    /* la cámara cuelga del coche, mirando hacia atrás (+z) */
    this.mirrorCam.position.set(0, 1.05, 1.2);
    this.mirrorCam.rotation.y = Math.PI;
    this.body.add(this.mirrorCam);

    const tex = this.mirrorRT.texture;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;               // los espejos invierten izquierda/derecha

    /* el cristal va DELANTE del marco (hacia el conductor) */
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.08),
      new THREE.MeshBasicMaterial({ map: tex }));
    glass.position.set(-0.08, 1.21, -0.442);
    glass.rotation.x = -0.08;
    this.body.add(glass);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.1, 0.015),
      new THREE.MeshStandardMaterial({ color: 0x14120f, roughness: 0.7 }));
    frame.position.set(-0.08, 1.21, -0.452);
    frame.rotation.x = -0.08;
    this.body.add(frame);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), this.mats.chrome);
    stem.position.set(-0.08, 1.26, -0.46);
    this.body.add(stem);
  }

  /* Render del espejo — lo llama main.js solo en cámara interior */
  renderMirror(renderer, scene) {
    renderer.setRenderTarget(this.mirrorRT);
    renderer.render(scene, this.mirrorCam);
    renderer.setRenderTarget(null);
  }

  /* ================= SONIDO ================= */

  initAudio(core) {
    this.engine = new CUNETA.EngineSound(core);
    this.engine.crank();
  }

  /* ================= ACCIONES ================= */

  toggleLights() {
    this.lightsOn = !this.lightsOn;
    return this.lightsOn;
  }

  toggleWipers() {
    this.wipersOn = !this.wipersOn;
    return this.wipersOn;
  }

  setAnomaly(p) { this.anomaly = p; }

  get kmh() { return Math.abs(this.speed) * 3.6; }

  /* ================= FÍSICA + ANIMACIÓN ================= */

  update(dt, input, roadXfn) {
    const cfg = this.cfg, U = CUNETA.utils;
    this.time += dt;

    /* ---- tracción: motor pequeño que se queda sin fuelle ---- */
    let accel = 0;
    if (input.throttle > 0) {
      if (this.speed >= 0) {
        accel = cfg.accel * (1 - this.speed / cfg.maxSpeed) * input.throttle;
      } else {
        accel = cfg.brake;                          // frenar la marcha atrás
      }
    }
    this.braking = false;
    if (input.brake > 0) {
      if (this.speed > 0.15) {
        accel -= cfg.brake; this.braking = true;    // frenada
      } else {
        /* marcha atrás, corta y quejumbrosa */
        accel = -cfg.accel * 0.8 * (1 - this.speed / cfg.maxReverse);
      }
    }

    /* resistencias (más si pisamos la cuneta) */
    const dist = Math.abs(this.group.position.x - roadXfn(this.group.position.z));
    this.offroad = dist > cfg.offroadHalf;
    let drag = cfg.drag + (this.offroad ? cfg.offroadDrag : 0) * 0.04;
    accel -= this.speed * drag + Math.sign(this.speed) * 0.05;

    this.speed += accel * dt;
    this.speed = U.clamp(this.speed, cfg.maxReverse, cfg.maxSpeed);
    if (Math.abs(this.speed) < 0.03 && input.throttle === 0 && input.brake === 0) {
      this.speed = 0;
    }

    /* ---- dirección vieja: lenta, con holgura y algo de vagancia ----
       la holgura se suma al objetivo (no se acumula): deriva acotada
       que pide pequeñas correcciones, independiente del framerate */
    const steerMax = cfg.maxSteer / (1 + Math.abs(this.speed) * 0.075);
    const wander = Math.abs(this.speed) > 2
      ? Math.sin(this.time * 1.3) * 0.006 + Math.sin(this.time * 0.47) * 0.004
      : 0;
    const target = input.steer * steerMax + wander;
    this.steerActual = U.damp(this.steerActual, target, cfg.steerSpeed, dt);

    const yawRate = (this.speed / cfg.wheelBase) * Math.tan(this.steerActual);
    this.yaw += yawRate * dt;

    /* ---- posición: yaw=0 avanza hacia -z ---- */
    this.group.position.x += -Math.sin(this.yaw) * this.speed * dt;
    this.group.position.z += -Math.cos(this.yaw) * this.speed * dt;
    this.group.rotation.y = this.yaw;

    /* ---- suspensión blanda: tres muelles amortiguados ---- */
    const K = 34, D = 5.2;                        // blanda y con vaivén
    const latAcc = this.speed * yawRate;
    const spring = (s, drive) => {
      s.v += (-K * s.x - D * s.v + drive) * dt;
      s.x += s.v * dt;
    };
    /* ruido de firme: más al salir del asfalto */
    const roughness = (this.offroad ? 1.6 : 0.12) * Math.min(Math.abs(this.speed) / 8, 1);
    spring(this.pitch, -accel * 1.6 + (Math.random() - 0.5) * roughness * 3);
    spring(this.roll,   latAcc * 2.1 + (Math.random() - 0.5) * roughness * 4);
    spring(this.heave, (Math.random() - 0.5) * roughness * 14);

    this.body.rotation.x = U.clamp(this.pitch.x * 0.02, -0.06, 0.06);
    this.body.rotation.z = U.clamp(this.roll.x * 0.02, -0.08, 0.08);
    this.body.position.y = U.clamp(this.heave.x * 0.01, -0.04, 0.04);

    /* ---- animaciones ---- */
    const spin = (this.speed / cfg.wheelRadius) * dt;
    this.wheels.forEach(w => { w.rotation.x += spin; });
    this.frontPivots.forEach(p => { p.rotation.y = this.steerActual; });
    this.wheelGroup.rotation.z = this.steerActual * 5.2;   // el volante da vueltas de más
    this.shifter.rotation.z = Math.sin(this.time * 21) * 0.01 * Math.min(this.rpm / 3000, 1);

    /* limpiaparabrisas: barrido y vuelta al reposo */
    if (this.wipersOn || this.wiperPhase % 1 > 0.02) {
      this.wiperPhase += dt * 0.7;
      const a = (Math.sin(this.wiperPhase * Math.PI * 2 - Math.PI / 2) + 1) / 2;
      this.wiperPivots.forEach(p => { p.rotation.z = -0.25 - a * 1.15; });
    }

    /* faros: intensidad + parpadeo cerca de anomalías */
    let li = this.lightsOn ? 2.3 : 0;
    if (this.anomaly > 0 && this.lightsOn && Math.random() < this.anomaly * 0.12) {
      li *= 0.25;                                  // el páramo pide paso
    }
    this.spots.forEach(s => { s.intensity = li; });
    this.glows.forEach(g => { g.opacity = li > 0.5 ? 0.75 : 0; });
    this.cones.forEach(c => { c.opacity = li > 0.5 ? 0.045 : 0; });
    this.lampMat.emissiveIntensity = li > 0.5 ? 1.6 : 0;
    this.dashLight.intensity = this.lightsOn ? 0.3 : 0.03;
    this.tailMat.emissiveIntensity = this.braking ? 1.5 : (this.lightsOn ? 0.5 : 0);

    /* ---- aguja del velocímetro (con pereza y temblor) ---- */
    this.displayKmh = U.damp(this.displayKmh, this.kmh, 3.2, dt)
                    + (Math.random() - 0.5) * this.kmh * 0.004;
    const angle = 225 - U.clamp(this.displayKmh, 0, 120) * 2.25;
    this.needle.rotation.z = (angle - 90) * Math.PI / 180;

    /* cuentakilómetros (repintado poco frecuente) */
    this.odometerKm += Math.abs(this.speed) * dt / 1000;
    if (!this._odoT) this._odoT = 0;
    this._odoT += dt;
    if (this._odoT > 0.5) {
      this._odoT = 0;
      const cv = this.speedoTex.__canvas;
      this._paintSpeedo(this.speedoTex.__ctx, cv.width, cv.height);
      this.speedoTex.needsUpdate = true;
    }

    /* ---- motor ---- */
    this.rpm = 900 + (Math.abs(this.speed) / cfg.maxSpeed) * 4200
             + input.throttle * 450;
    if (this.engine) {
      this.engine.update(this.rpm, input.throttle, CUNETA.state.interiorCam);
    }
  }
};
