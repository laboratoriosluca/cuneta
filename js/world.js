/* ============================================================
   CUNETA · world.js
   La España vaciada, generada por tramos deterministas.

   La carretera avanza hacia -z siguiendo roadX(z) (suma de senos
   suaves: siempre legible, nunca recta del todo). Alrededor:
   postes de luz con sus cables, señales oxidadas (algunas dicen
   cosas que ninguna señal debería decir), hitos kilométricos,
   una gasolinera de fluorescente enfermo cada pocos kilómetros,
   ruinas, cipreses... y las luces del páramo, que no son de
   otro coche.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.World = class {

  constructor(scene) {
    this.scene = scene;
    const W = CUNETA.config.world;
    this.chunkLen = W.chunkLen;
    this.chunks = new Map();          // índice → THREE.Group
    this.flickers = [];               // luces que parpadean {mat, light?, seed}
    this.anomalies = [];
    this.nextAnomalyZ = -700;
    this.time = 0;

    this._buildSky();
    this._buildGround();
    this._buildSharedAssets();

    this.root = new THREE.Group();
    scene.add(this.root);
  }

  /* Trazado: suma de senos → curvas de nacional de meseta */
  roadX(z) {
    return 20 * Math.sin(z * 0.0038)
         + 10 * Math.sin(z * 0.0011 + 2.0)
         +  5 * Math.sin(z * 0.0093 + 4.0);
  }
  roadXd(z) {  /* derivada: orientación de los objetos junto al arcén */
    return 20 * 0.0038 * Math.cos(z * 0.0038)
         + 10 * 0.0011 * Math.cos(z * 0.0011 + 2.0)
         +  5 * 0.0093 * Math.cos(z * 0.0093 + 4.0);
  }

  /* ================= CIELO ================= */
  /* Cúpula con la hora azul pintada a mano: degradado, estrellas,
     luna, resplandor de un pueblo lejano y dos líneas de sierra. */
  _buildSky() {
    const tex = CUNETA.utils.canvasTexture(1024, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.52);
      g.addColorStop(0.0, '#060a18');
      g.addColorStop(0.55, '#101c34');
      g.addColorStop(0.82, '#27334c');
      g.addColorStop(1.0, '#4a4736');       // resto ocre del atardecer
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h * 0.52);
      ctx.fillStyle = '#151b28';
      ctx.fillRect(0, h * 0.52, w, h);

      /* estrellas */
      for (let i = 0; i < 340; i++) {
        const y = Math.pow(Math.random(), 1.6) * h * 0.4;
        ctx.fillStyle = `rgba(210,225,255,${0.25 + Math.random() * 0.6})`;
        ctx.fillRect(Math.random() * w, y, 1.2, 1.2);
      }

      /* luna gastada con halo */
      const mx = w * 0.68, my = h * 0.18;
      const halo = ctx.createRadialGradient(mx, my, 2, mx, my, 60);
      halo.addColorStop(0, 'rgba(157,180,216,0.65)');
      halo.addColorStop(0.25, 'rgba(157,180,216,0.18)');
      halo.addColorStop(1, 'rgba(157,180,216,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(mx - 60, my - 60, 120, 120);
      ctx.fillStyle = '#c8d4e8';
      ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(120,140,170,0.5)';
      ctx.beginPath(); ctx.arc(mx - 3, my + 2, 2.4, 0, Math.PI * 2); ctx.fill();

      /* resplandor de sodio de un pueblo que no aparece en el mapa */
      const px = w * 0.22, py = h * 0.5;
      const pg = ctx.createRadialGradient(px, py, 0, px, py, 90);
      pg.addColorStop(0, 'rgba(200,140,60,0.22)');
      pg.addColorStop(1, 'rgba(200,140,60,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px - 90, py - 90, 180, 180);

      /* sierras: dos siluetas dentadas sobre el horizonte */
      const ridge = (base, amp, col, seed) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.52);
        for (let x = 0; x <= w; x += 8) {
          const y = base
            - Math.abs(Math.sin(x * 0.011 + seed) * amp)
            - Math.abs(Math.sin(x * 0.027 + seed * 2.7) * amp * 0.4);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h * 0.52); ctx.closePath(); ctx.fill();
      };
      ridge(h * 0.52, 26, '#131c29', 1.7);
      ridge(h * 0.522, 14, '#0c121c', 4.2);
    });
    tex.wrapS = THREE.RepeatWrapping;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(820, 32, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
    this.sky = dome;
    this.scene.add(dome);
  }

  /* ================= SUELO ================= */
  _buildGround() {
    /* textura de secarral con manchas para que el suelo no "nade" */
    const tex = CUNETA.utils.canvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#191c12';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(${20 + Math.random() * 30},${22 + Math.random() * 26},${12 + Math.random() * 16},0.5)`;
        const s = 1 + Math.random() * 4;
        ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
      }
    }, { repeat: true });
    tex.repeat.set(160, 160);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.scene.add(this.ground);
  }

  /* ================= MATERIALES Y GEOMETRÍAS COMPARTIDOS ================= */
  _buildSharedAssets() {
    const U = CUNETA.utils;

    /* --- asfalto mojado: textura pintada + clearcoat para el brillo --- */
    const roadTex = U.canvasTexture(256, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#202228'; ctx.fillRect(0, 0, w, h);
      /* grano del aglomerado */
      for (let i = 0; i < 2600; i++) {
        const v = 24 + Math.random() * 28;
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 7},0.6)`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
      }
      /* arcenes de gravilla */
      ctx.fillStyle = '#33302a';
      ctx.fillRect(0, 0, w * 0.075, h);
      ctx.fillRect(w * 0.925, 0, w * 0.075, h);
      /* rodadas más oscuras (agua acumulada) */
      ctx.fillStyle = 'rgba(10,12,16,0.35)';
      [0.28, 0.42, 0.58, 0.72].forEach(u => ctx.fillRect(w * u - 7, 0, 14, h));
      /* líneas laterales continuas, desgastadas a trozos */
      ctx.fillStyle = '#b8b2a0';
      [0.115, 0.885].forEach(u => {
        for (let y = 0; y < h; y += 14) {
          if (Math.random() > 0.14) ctx.fillRect(w * u - 2, y, 4, 12);
        }
      });
      /* discontinua central: la textura cubre 12 m → raya de 4 m */
      ctx.fillStyle = '#c8c2ae';
      ctx.fillRect(w / 2 - 3, 0, 6, h * 0.33);
      /* grietas */
      ctx.strokeStyle = 'rgba(8,9,12,0.5)'; ctx.lineWidth = 1.4;
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        let x = Math.random() * w, y = Math.random() * h;
        ctx.moveTo(x, y);
        for (let j = 0; j < 6; j++) {
          x += (Math.random() - 0.5) * 40; y += Math.random() * 36;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }, { repeat: true });
    this.roadMat = new THREE.MeshPhysicalMaterial({
      map: roadTex, roughness: 0.7, metalness: 0.0,
      clearcoat: 0.65, clearcoatRoughness: 0.28,   // lámina de agua
    });

    /* --- postes de madera + cables --- */
    this.poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 7.4, 7);
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x241d15, roughness: 0.95 });
    this.crossGeo = new THREE.BoxGeometry(1.5, 0.09, 0.09);
    this.wireMat = new THREE.LineBasicMaterial({ color: 0x0c0e12 });

    /* --- vegetación --- */
    this.bushGeo = new THREE.IcosahedronGeometry(0.55, 0);
    this.bushMat = new THREE.MeshStandardMaterial({ color: 0x1a2013, roughness: 1 });
    this.cypressGeo = new THREE.ConeGeometry(0.75, 4.6, 7);
    this.cypressMat = new THREE.MeshStandardMaterial({ color: 0x141c12, roughness: 1 });
    this.trunkGeo = new THREE.CylinderGeometry(0.1, 0.14, 1.1, 6);
    this.oliveGeo = new THREE.SphereGeometry(0.9, 8, 6);
    this.oliveMat = new THREE.MeshStandardMaterial({ color: 0x2a3020, roughness: 1 });

    /* --- señales --- */
    this.signPostGeo = new THREE.CylinderGeometry(0.045, 0.045, 2.4, 6);
    this.signPostMat = new THREE.MeshStandardMaterial({ color: 0x3d4147, roughness: 0.6, metalness: 0.5 });
    this.signMats = this._makeSignMaterials();
    this.signGeo = new THREE.PlaneGeometry(0.75, 0.75);
    this.bigSignGeo = new THREE.PlaneGeometry(1.7, 0.75);

    /* --- hito kilométrico (mojón blanco) --- */
    this.mojonGeo = new THREE.BoxGeometry(0.32, 0.55, 0.2);
    this.mojonMat = new THREE.MeshStandardMaterial({ color: 0xb8b4a6, roughness: 0.8 });

    /* --- ruinas --- */
    this.ruinMat = new THREE.MeshStandardMaterial({ color: 0x22201b, roughness: 1 });
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 1 });

    /* --- brillos (anomalías, ventanas, fluorescentes) --- */
    this.glowTexWarm = U.glowTexture(64, 'rgba(255,190,110,0.9)', 'rgba(255,190,110,0)');
    this.glowTexCold = U.glowTexture(64, 'rgba(170,220,200,0.9)', 'rgba(170,220,200,0)');
  }

  /* Chapa de cada tipo de señal, pintada a mano con su óxido */
  _makeSignMaterials() {
    const U = CUNETA.utils;
    const rusty = (draw) => U.canvasTexture(128, 128, (ctx, w, h) => {
      draw(ctx, w, h);
      /* óxido y mugre por encima */
      for (let i = 0; i < 46; i++) {
        ctx.fillStyle = `rgba(${90 + Math.random() * 50},${50 + Math.random() * 25},${25},${Math.random() * 0.33})`;
        const s = 2 + Math.random() * 9;
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, s, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const mat = (tex) => new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.5, metalness: 0.25, transparent: true,
    });

    const tri = (ctx, w, h, inner) => {   // triángulo de peligro
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#b8b2a4';
      ctx.beginPath();
      ctx.moveTo(w / 2, 6); ctx.lineTo(w - 6, h - 10); ctx.lineTo(6, h - 10);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a2f1e'; ctx.lineWidth = 11; ctx.stroke();
      inner(ctx, w, h);
    };

    const mats = {};

    mats.curveL = mat(rusty((ctx, w, h) => tri(ctx, w, h, () => {
      ctx.strokeStyle = '#222'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w * 0.58, h * 0.72);
      ctx.quadraticCurveTo(w * 0.58, h * 0.42, w * 0.36, h * 0.4);
      ctx.stroke();
    })));
    mats.curveR = mat(rusty((ctx, w, h) => tri(ctx, w, h, () => {
      ctx.strokeStyle = '#222'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.72);
      ctx.quadraticCurveTo(w * 0.42, h * 0.42, w * 0.64, h * 0.4);
      ctx.stroke();
    })));
    mats.speed = mat(rusty((ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#b8b2a4';
      ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a2f1e'; ctx.lineWidth = 12; ctx.stroke();
      ctx.fillStyle = '#222'; ctx.font = `bold ${w * 0.36}px Arial`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('60', w / 2, h / 2 + 2);
    }));
    mats.danger = mat(rusty((ctx, w, h) => tri(ctx, w, h, () => {
      ctx.fillStyle = '#222'; ctx.font = `bold ${w * 0.42}px Georgia`;
      ctx.textAlign = 'center';
      ctx.fillText('!', w / 2, h * 0.7);
    })));

    /* cartelones blancos con textos que no tranquilizan */
    const weirdTexts = [
      'ÚLTIMA GASOLINERA|ANTES DE LO DEMÁS',
      'NO MIRE|A LOS CIPRESES',
      'DESVÍO PROVISIONAL|(DESDE 1973)',
      'PRÓXIMA SALIDA:|NINGUNA',
      'VELOCIDAD CONTROLADA|POR NADIE',
    ];
    mats.weird = weirdTexts.map(txt => mat(rusty((ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#b0aa98';
      ctx.fillRect(4, h * 0.22, w - 8, h * 0.56);
      ctx.strokeStyle = '#57534a'; ctx.lineWidth = 3;
      ctx.strokeRect(4, h * 0.22, w - 8, h * 0.56);
      ctx.fillStyle = '#26241f';
      ctx.font = `bold ${w * 0.088}px Arial`;
      ctx.textAlign = 'center';
      txt.split('|').forEach((line, i) => {
        ctx.fillText(line, w / 2, h * 0.42 + i * h * 0.16);
      });
    })));

    /* cartel azul de carretera con el nombre de la vía */
    mats.route = mat(rusty((ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#1e3050';
      ctx.fillRect(4, h * 0.26, w - 8, h * 0.48);
      ctx.strokeStyle = '#b8b2a4'; ctx.lineWidth = 4;
      ctx.strokeRect(8, h * 0.3, w - 16, h * 0.4);
      ctx.fillStyle = '#d8d4c4';
      ctx.font = `bold ${w * 0.17}px Arial`;
      ctx.textAlign = 'center';
      ctx.fillText('N-666', w / 2, h * 0.56);
    }));

    return mats;
  }

  /* ================= GESTIÓN DE TRAMOS ================= */

  update(dt, carPos, camera) {
    this.time += dt;
    const W = CUNETA.config.world;
    const L = this.chunkLen;
    const idx = Math.floor(carPos.z / L);

    /* crea los tramos que faltan (delante = índices menores) */
    for (let di = -W.chunksAhead; di <= W.chunksBehind; di++) {
      const i = idx + di;
      if (!this.chunks.has(i)) this.chunks.set(i, this._buildChunk(i));
    }
    /* retira los que quedan lejos */
    for (const [i, g] of this.chunks) {
      if (i < idx - W.chunksAhead - 1 || i > idx + W.chunksBehind + 1) {
        this._disposeChunk(g);
        this.root.remove(g);
        this.chunks.delete(i);
      }
    }

    /* cielo pegado a la cámara, suelo pegado al coche (a saltos de 8 m
       para que la textura no nade) */
    this.sky.position.set(camera.position.x, 0, camera.position.z);
    this.ground.position.set(Math.round(carPos.x / 8) * 8, 0, Math.round(carPos.z / 8) * 8);

    /* parpadeo de fluorescentes y ventanas */
    for (const f of this.flickers) {
      const flick = Math.random() < 0.06 ? Math.random() * 0.4 :
                    0.75 + Math.sin(this.time * f.seed * 7) * 0.25;
      if (f.mat) f.mat.emissiveIntensity = f.base * flick;
      if (f.light) f.light.intensity = f.lightBase * flick;
    }

    this._updateAnomalies(dt, carPos);
  }

  _buildChunk(i) {
    const L = this.chunkLen;
    const z0 = i * L;
    const rand = CUNETA.utils.seededRand((i * 2654435761) ^ 0x9e3779b9);
    const g = new THREE.Group();

    this._addRoadStrip(g, z0);

    /* postes de luz cada 40 m (rejilla global) */
    for (let z = Math.ceil(z0 / 40) * 40; z < z0 + L; z += 40) {
      this._addPole(g, z);
    }
    /* hito kilométrico cada 500 m */
    for (let z = Math.ceil(z0 / 500) * 500; z < z0 + L; z += 500) {
      this._addMojon(g, z);
    }
    /* una señal por ranura de 300 m */
    for (let z = Math.ceil(z0 / 300) * 300; z < z0 + L; z += 300) {
      this._addSign(g, z, rand);
    }
    /* gasolinera: cada 3000 m (50 tramos) */
    if (((i % 50) + 50) % 50 === 0) this._addGasStation(g, z0 + 20);
    /* ruina cada 700 m, con suerte */
    for (let z = Math.ceil(z0 / 700) * 700; z < z0 + L; z += 700) {
      if (rand() < 0.6) this._addRuin(g, z, rand);
    }

    this._addVegetation(g, z0, rand);

    this.root.add(g);
    return g;
  }

  /* cinta de asfalto que sigue la curva del trazado */
  _addRoadStrip(g, z0) {
    const L = this.chunkLen, step = 3, W = CUNETA.config.world.roadWidth;
    const rows = L / step + 1;
    const pos = [], uv = [], idx = [];
    for (let r = 0; r < rows; r++) {
      const z = z0 + r * step;
      const cx = this.roadX(z);
      pos.push(cx - W / 2, 0.02, z,  cx + W / 2, 0.02, z);
      const v = z / 12;                    // la textura cubre 12 m
      uv.push(0, v, 1, v);
    }
    for (let r = 0; r < rows - 1; r++) {
      const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, this.roadMat));
  }

  /* poste de madera con cruceta y tres cables hasta el anterior */
  _addPole(g, z) {
    const x = this.roadX(z) + 8;
    const pole = new THREE.Mesh(this.poleGeo, this.poleMat);
    pole.position.set(x, 3.7, z);
    pole.rotation.z = (Math.sin(z * 12.9) * 0.03);   // ninguno está recto
    g.add(pole);
    const cross = new THREE.Mesh(this.crossGeo, this.poleMat);
    cross.position.set(x, 6.9, z);
    g.add(cross);

    /* cables con catenaria hacia el poste de z-40 */
    const x2 = this.roadX(z - 40) + 8;
    const pts = [];
    [[-0.6], [0], [0.6]].forEach(([off]) => {
      const a = new THREE.Vector3(x + off, 6.95, z);
      const b = new THREE.Vector3(x2 + off, 6.95, z - 40);
      const mid = a.clone().lerp(b, 0.5); mid.y -= 0.85;   // panza del cable
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const cp = curve.getPoints(10);
      for (let j = 0; j < cp.length - 1; j++) pts.push(cp[j], cp[j + 1]);
    });
    const wgeo = new THREE.BufferGeometry().setFromPoints(pts);
    g.add(new THREE.LineSegments(wgeo, this.wireMat));
  }

  _addMojon(g, z) {
    const x = this.roadX(z) + CUNETA.config.world.roadWidth / 2 + 1.1;
    const m = new THREE.Mesh(this.mojonGeo, this.mojonMat);
    m.position.set(x, 0.28, z);
    m.rotation.y = this.roadXd(z);
    g.add(m);
    /* cabeza roja del hito */
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x7a2418, roughness: 0.8 }));
    top.position.set(x, 0.62, z);
    top.rotation.y = m.rotation.y;
    g.add(top);
  }

  _addSign(g, z, rand) {
    const x = this.roadX(z) + CUNETA.config.world.roadWidth / 2 + 1.6;
    const r = rand();
    let mat, geo = this.signGeo, y = 1.9;
    if (r < 0.2)       mat = this.signMats.curveL;
    else if (r < 0.4)  mat = this.signMats.curveR;
    else if (r < 0.58) mat = this.signMats.speed;
    else if (r < 0.68) mat = this.signMats.danger;
    else if (r < 0.85) { mat = this.signMats.route; geo = this.bigSignGeo; y = 2.1; }
    else {
      mat = this.signMats.weird[Math.floor(rand() * this.signMats.weird.length)];
      geo = this.bigSignGeo; y = 1.8;
    }
    const post = new THREE.Mesh(this.signPostGeo, this.signPostMat);
    post.position.set(x, 1.2, z);
    g.add(post);
    const sign = new THREE.Mesh(geo, mat);
    sign.position.set(x, y, z + 0.03);
    sign.rotation.y = this.roadXd(z);         // mira al tráfico que viene
    g.add(sign);
  }

  /* gasolinera AZOR: marquesina, fluorescente enfermo, tótem */
  _addGasStation(g, z) {
    const x = this.roadX(z) + 13;
    const conc = new THREE.MeshStandardMaterial({ color: 0x3a3a36, roughness: 0.9 });

    const slab = new THREE.Mesh(new THREE.BoxGeometry(14, 0.25, 10), conc);
    slab.position.set(x, 0.12, z);
    g.add(slab);

    [[-4, -3], [4, -3], [-4, 3], [4, 3]].forEach(([dx, dz]) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.2, 8), conc);
      pillar.position.set(x + dx, 2.2, z + dz);
      g.add(pillar);
    });

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.7 }));
    canopy.position.set(x, 4.5, z);
    g.add(canopy);

    /* tubo fluorescente bajo la marquesina */
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xcfe8d8, emissiveIntensity: 1.2,
    });
    const tube = new THREE.Mesh(new THREE.BoxGeometry(6, 0.08, 0.12), tubeMat);
    tube.position.set(x, 4.2, z);
    g.add(tube);
    const light = new THREE.PointLight(0xcfe8d8, 0.9, 30, 1.6);
    light.position.set(x, 3.6, z);
    g.add(light);
    this.flickers.push({ mat: tubeMat, base: 1.2, light, lightBase: 0.9, seed: 0.9 + Math.random(), group: g });

    /* surtidores viejos */
    [[-1.6], [1.6]].forEach(([dx]) => {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.5, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x6e2418, roughness: 0.6 }));
      pump.position.set(x + dx, 0.95, z);
      g.add(pump);
    });

    /* caseta con ventana iluminada (¿hay alguien?) */
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, 2.4), conc);
    kiosk.position.set(x + 4.5, 1.4, z - 2.6);
    g.add(kiosk);
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x111111, emissive: 0xffb35c, emissiveIntensity: 0.8,
    });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), winMat);
    win.position.set(x + 4.5, 1.5, z - 1.38);
    g.add(win);
    this.flickers.push({ mat: winMat, base: 0.8, seed: 0.4, group: g });

    /* tótem AZOR junto a la carretera */
    const totemTex = CUNETA.utils.canvasTexture(128, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d8d2c0'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#8a2f1e';
      ctx.font = `bold ${w * 0.36}px Georgia`;
      ctx.textAlign = 'center';
      ctx.fillText('AZOR', w / 2, h * 0.3);
      ctx.fillStyle = '#26241f';
      ctx.font = `${w * 0.14}px Arial`;
      ctx.fillText('GASOLINA', w / 2, h * 0.5);
      ctx.fillText('SÚPER · MEZCLA', w / 2, h * 0.62);
      ctx.font = `${w * 0.11}px Arial`;
      ctx.fillText('CAFÉ  ·  24 H*', w / 2, h * 0.8);
      /* mugre */
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = `rgba(90,60,30,${Math.random() * 0.3})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3 + Math.random() * 8);
      }
    });
    const totemMat = new THREE.MeshStandardMaterial({
      map: totemTex, emissive: 0xffffff, emissiveMap: totemTex, emissiveIntensity: 0.5,
      roughness: 0.6,
    });
    const totem = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3, 0.3), totemMat);
    totem.userData.disposeMat = true;      // material único por gasolinera
    const tx = this.roadX(z + 12) + 7.5;
    totem.position.set(tx, 3.4, z + 12);
    g.add(totem);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8), conc);
    mast.position.set(tx, 1.1, z + 12);
    g.add(mast);
    this.flickers.push({ mat: totemMat, base: 0.5, seed: 1.7, group: g });
  }

  /* casa de labor hundida, a veces con una ventana azul de televisor */
  _addRuin(g, z, rand) {
    const side = rand() < 0.5 ? -1 : 1;
    const x = this.roadX(z) + side * (35 + rand() * 50);
    const wDim = 5 + rand() * 3, h = 2.4 + rand() * 1.2, d = 4 + rand() * 2;
    const ruin = new THREE.Mesh(new THREE.BoxGeometry(wDim, h, d), this.ruinMat);
    ruin.position.set(x, h / 2 - 0.4 * rand(), z);      // medio hundida
    ruin.rotation.y = rand() * Math.PI;
    ruin.rotation.z = (rand() - 0.5) * 0.06;
    g.add(ruin);

    if (rand() < 0.55) {   // tejado a un agua, vencido
      const roof = new THREE.Mesh(new THREE.BoxGeometry(wDim + 0.5, 0.14, d * 0.7), this.roofMat);
      roof.position.set(x, h - 0.2, z + d * 0.12);
      roof.rotation.set(0.42, ruin.rotation.y, 0);
      g.add(roof);
    }
    if (rand() < 0.16) {   // alguien ve la tele donde no vive nadie
      const tvMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a0a, emissive: 0x7ab8d8, emissiveIntensity: 0.7,
      });
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.55), tvMat);
      win.position.set(x, h * 0.45, z + d / 2 + 0.02);
      win.rotation.y = ruin.rotation.y * 0.2;
      g.add(win);
      this.flickers.push({ mat: tvMat, base: 0.7, seed: 2.6, group: g });
    }
    if (rand() < 0.4) {    // los cipreses de los que hablan las señales
      const n = 1 + Math.floor(rand() * 3);
      for (let c = 0; c < n; c++) {
        const cy = new THREE.Mesh(this.cypressGeo, this.cypressMat);
        cy.position.set(x + (rand() - 0.5) * 10, 2.3, z + (rand() - 0.5) * 10);
        cy.scale.setScalar(0.7 + rand() * 0.7);
        g.add(cy);
      }
    }
  }

  /* matorral bajo instanciado + algún olivo suelto */
  _addVegetation(g, z0, rand) {
    const L = this.chunkLen;
    const n = 34;
    const mesh = new THREE.InstancedMesh(this.bushGeo, this.bushMat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    const e = new THREE.Euler();
    for (let k = 0; k < n; k++) {
      const z = z0 + rand() * L;
      const side = rand() < 0.5 ? -1 : 1;
      const x = this.roadX(z) + side * (6.5 + rand() * 60);
      e.set(0, rand() * Math.PI, 0);
      q.setFromEuler(e);
      const sc = 0.5 + rand() * 1.3;
      s.set(sc, sc * (0.6 + rand() * 0.5), sc);
      m.compose(new THREE.Vector3(x, 0.18 * sc, z), q, s);
      mesh.setMatrixAt(k, m);
    }
    g.add(mesh);

    const olives = Math.floor(rand() * 3);
    for (let k = 0; k < olives; k++) {
      const z = z0 + rand() * L;
      const side = rand() < 0.5 ? -1 : 1;
      const x = this.roadX(z) + side * (14 + rand() * 45);
      const trunk = new THREE.Mesh(this.trunkGeo, this.poleMat);
      trunk.position.set(x, 0.55, z);
      trunk.rotation.z = (rand() - 0.5) * 0.3;
      g.add(trunk);
      const crown = new THREE.Mesh(this.oliveGeo, this.oliveMat);
      crown.position.set(x + trunk.rotation.z, 1.5, z);
      crown.scale.set(1, 0.75, 1);
      g.add(crown);
    }
  }

  /* Libera lo creado por tramo. Las geometrías/materiales compartidos
     (postes, señales, matorral...) se reutilizan y no se tocan. */
  _disposeChunk(g) {
    g.children.forEach((o) => {
      if (o.type === 'LineSegments') o.geometry.dispose();          // cables
      else if (o.isInstancedMesh) o.dispose();                       // matorral
      else if (o.isMesh && o.material === this.roadMat) o.geometry.dispose(); // asfalto
      if (o.userData.disposeMat) {                                   // tótem AZOR
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
    /* retira sus luces parpadeantes del registro */
    this.flickers = this.flickers.filter(f => f.group !== g);
  }

  /* ================= ANOMALÍAS ================= */
  /* Racimos de luces frías que flotan sobre el páramo. No hacen
     nada. Probablemente. La radio no opina lo mismo. */

  _updateAnomalies(dt, carPos) {
    /* generar la siguiente cuando el coche se acerca */
    if (carPos.z < this.nextAnomalyZ + 400) {
      this._spawnAnomaly(this.nextAnomalyZ);
      this.nextAnomalyZ -= 1400 + Math.random() * 1800;
    }
    /* animar y retirar las pasadas */
    for (let i = this.anomalies.length - 1; i >= 0; i--) {
      const a = this.anomalies[i];
      a.t += dt;
      a.sprites.forEach((sp, k) => {
        sp.position.y = a.baseY[k] + Math.sin(a.t * 0.5 + k * 1.7) * 1.6;
        sp.material.opacity = 0.35 + Math.sin(a.t * 0.8 + k * 2.3) * 0.3;
      });
      if (carPos.z < a.z - 300) {
        this.scene.remove(a.group);
        a.sprites.forEach(sp => sp.material.dispose());
        this.anomalies.splice(i, 1);
      }
    }
  }

  _spawnAnomaly(z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = this.roadX(z) + side * (30 + Math.random() * 70);
    const group = new THREE.Group();
    const sprites = [], baseY = [];
    const n = 5 + Math.floor(Math.random() * 5);
    for (let k = 0; k < n; k++) {
      const m = new THREE.SpriteMaterial({
        map: this.glowTexCold, color: 0xbfe8d8,
        transparent: true, opacity: 0.4,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const sp = new THREE.Sprite(m);
      const y = 1.5 + Math.random() * 7;
      sp.position.set(x + (Math.random() - 0.5) * 18, y, z + (Math.random() - 0.5) * 18);
      sp.scale.setScalar(1.5 + Math.random() * 3);
      group.add(sp);
      sprites.push(sp); baseY.push(y);
    }
    this.scene.add(group);
    this.anomalies.push({ group, sprites, baseY, x, z, t: Math.random() * 10 });
  }

  /* proximidad 0..1 a la anomalía más cercana (la usa la radio
     para llenar el dial de estática y los faros para dudar) */
  anomalyProx(pos) {
    let best = 0;
    for (const a of this.anomalies) {
      const d = Math.hypot(pos.x - a.x, pos.z - a.z);
      best = Math.max(best, 1 - d / 170);
    }
    return CUNETA.utils.clamp(best, 0, 1);
  }
};
