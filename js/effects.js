/* ============================================================
   CUNETA · effects.js
   Atmósfera: lluvia (segmentos de línea alrededor de la cámara),
   niebla baja a ras de páramo (sprites que derivan) y el ciclo
   de intensidad de la tormenta. El grano de película y la viñeta
   son CSS (ui.js); la niebla general es FogExp2 (main.js).
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.Effects = class {

  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.rainI = 0.5;          // intensidad de lluvia 0..1 (cicla sola)

    this._buildRain();
    this._buildGroundFog();
    this.ambientSound = null;  // se crea al arrancar el audio
  }

  /* ---------- lluvia: 900 gotas como segmentos verticales ---------- */
  _buildRain() {
    this.DROPS = 900;
    this.rainBox = { x: 44, y: 26, z: 44 };
    this.drops = [];
    const pos = new Float32Array(this.DROPS * 6);
    for (let i = 0; i < this.DROPS; i++) {
      this.drops.push({
        x: (Math.random() - 0.5) * this.rainBox.x,
        y: Math.random() * this.rainBox.y,
        z: (Math.random() - 0.5) * this.rainBox.z,
      });
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainAttr = new THREE.BufferAttribute(pos, 3);
    this.rainAttr.setUsage(THREE.DynamicDrawUsage);
    this.rainGeo.setAttribute('position', this.rainAttr);

    this.rain = new THREE.LineSegments(this.rainGeo,
      new THREE.LineBasicMaterial({
        color: 0x76879c, transparent: true, opacity: 0.32, depthWrite: false,
      }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }

  /* ---------- niebla baja: sprites enormes y tenues ---------- */
  _buildGroundFog() {
    const tex = CUNETA.utils.glowTexture(256,
      'rgba(150,165,175,0.16)', 'rgba(150,165,175,0)');
    this.fogSprites = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.SpriteMaterial({
        map: tex, transparent: true, opacity: 0.5,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(m);
      sp.scale.set(30 + Math.random() * 40, 7 + Math.random() * 6, 1);
      this.scene.add(sp);
      this.fogSprites.push({ sp, off: Math.random() * 500, drift: Math.random() * 0.4 + 0.1 });
    }
  }

  initAudio(core) {
    this.ambientSound = new CUNETA.AmbientSound(core);
  }

  update(dt, camera, vehicle) {
    this.time += dt;

    /* la tormenta respira: entre llovizna y aguacero */
    this.rainI = CUNETA.utils.clamp(
      0.55 + 0.35 * Math.sin(this.time * 0.013) + 0.25 * Math.sin(this.time * 0.031 + 2), 0.1, 1);

    /* ---- gotas: caen en el espacio local alrededor de la cámara ---- */
    const arr = this.rainAttr.array;
    const B = this.rainBox;
    const fall = 19 * dt;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    /* el viento de la marcha inclina la lluvia */
    const wx = Math.sin(vehicle.yaw) * vehicle.speed * 0.035;
    const wz = Math.cos(vehicle.yaw) * vehicle.speed * 0.035;

    const active = Math.floor(this.DROPS * this.rainI);
    for (let i = 0; i < this.DROPS; i++) {
      const d = this.drops[i];
      d.y -= fall;
      if (d.y < -2) {
        d.y += B.y;
        d.x = (Math.random() - 0.5) * B.x;
        d.z = (Math.random() - 0.5) * B.z;
      }
      const j = i * 6;
      const gx = cx + d.x, gy = cy + d.y - 4, gz = cz + d.z;
      arr[j]     = gx;       arr[j + 1] = gy;        arr[j + 2] = gz;
      arr[j + 3] = gx + wx;  arr[j + 4] = gy - 0.55; arr[j + 5] = gz + wz;
    }
    this.rainAttr.needsUpdate = true;
    this.rainGeo.setDrawRange(0, active * 2);
    this.rain.material.opacity = 0.14 + this.rainI * 0.24;

    /* ---- niebla baja: deriva y se recicla por delante del coche ---- */
    const carZ = vehicle.group.position.z;
    this.fogSprites.forEach((f, i) => {
      const zBase = carZ - ((this.time * f.drift * 3 + f.off + i * 43) % 460) + 60;
      f.sp.position.set(
        vehicle.group.position.x + Math.sin(i * 3.7 + this.time * 0.05) * 42,
        2 + Math.sin(i * 1.3) * 1.2,
        zBase);
      f.sp.material.opacity = 0.25 + 0.3 * this.rainI * (0.5 + 0.5 * Math.sin(this.time * 0.2 + i));
    });

    /* ---- sonido ambiente ---- */
    if (this.ambientSound) {
      this.ambientSound.update(
        this.rainI, vehicle.kmh, CUNETA.state.interiorCam, vehicle.offroad);
    }
  }
};
