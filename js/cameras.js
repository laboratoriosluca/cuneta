/* ============================================================
   CUNETA · cameras.js
   Tres cámaras sobre un único PerspectiveCamera:

     0 INTERIOR  — ojos del conductor: vibración del motor,
                   parallax sutil con el ratón, hereda el
                   balanceo de la suspensión.
     1 EXTERIOR  — persecución suave por detrás.
     2 CINE      — plano trasero bajo, con retardo y bandas.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.Cameras = class {

  constructor(vehicle) {
    const C = CUNETA.config.cam;
    this.vehicle = vehicle;
    this.mode = 0;
    this.camera = new THREE.PerspectiveCamera(
      C.interiorFov, window.innerWidth / window.innerHeight, 0.05, 900);

    this.smoothPos = new THREE.Vector3();
    this.smoothLook = new THREE.Vector3();
    this.lookYaw = 0;    // parallax del ratón (suavizado)
    this.lookPitch = 0;
    this.time = 0;

    this._tmp = new THREE.Vector3();
    this._tmp2 = new THREE.Vector3();
  }

  cycle() {
    this.mode = (this.mode + 1) % 3;
    const C = CUNETA.config.cam;
    this.camera.fov = [C.interiorFov, C.chaseFov, C.cinemaFov][this.mode];
    this.camera.updateProjectionMatrix();
    document.body.classList.toggle('cinema', this.mode === 2);
    CUNETA.state.interiorCam = this.mode === 0;
    return CUNETA.config.cam.names[this.mode];
  }

  update(dt, mouse) {
    this.time += dt;
    const v = this.vehicle;
    const U = CUNETA.utils;

    if (this.mode === 0) {
      /* ---------- INTERIOR ---------- */
      /* posición: ancla en la cabeza del conductor (hereda suspensión) */
      v.camAnchor.getWorldPosition(this.camera.position);

      /* vibración del motor: dos senos rápidos, crecen con las vueltas */
      const amp = 0.0011 + (v.rpm / 5000) * 0.0028;
      this.camera.position.y += Math.sin(this.time * v.rpm * 0.11) * amp
                              + Math.sin(this.time * 47.0) * amp * 0.4;

      /* orientación: la del coche + mirada sutil con el ratón */
      this.lookYaw = U.damp(this.lookYaw, -mouse.x * 0.42, 6, dt);
      this.lookPitch = U.damp(this.lookPitch, -mouse.y * 0.18, 6, dt);

      const e = new THREE.Euler(0, 0, 0, 'YXZ');
      e.y = v.yaw + this.lookYaw;
      e.x = this.lookPitch + v.body.rotation.x * 0.6;
      e.z = v.body.rotation.z * 0.7;
      this.camera.quaternion.setFromEuler(e);

    } else if (this.mode === 1) {
      /* ---------- EXTERIOR (persecución) ---------- */
      const behind = this._tmp.set(
        Math.sin(v.yaw) * 6.4, 2.5, Math.cos(v.yaw) * 6.4)
        .add(v.group.position);
      this.smoothPos.lerp(behind, 1 - Math.exp(-4.5 * dt));
      this.camera.position.copy(this.smoothPos);

      const look = this._tmp2.set(
        v.group.position.x - Math.sin(v.yaw) * 3,
        v.group.position.y + 0.9,
        v.group.position.z - Math.cos(v.yaw) * 3);
      this.smoothLook.lerp(look, 1 - Math.exp(-6 * dt));
      this.camera.lookAt(this.smoothLook);

    } else {
      /* ---------- CINE (trasera baja, con pereza de steadicam) ---------- */
      const offset = this._tmp.set(
        Math.sin(v.yaw + 0.42) * 7.5, 0.85, Math.cos(v.yaw + 0.42) * 7.5)
        .add(v.group.position);
      this.smoothPos.lerp(offset, 1 - Math.exp(-1.8 * dt));
      this.camera.position.copy(this.smoothPos);

      const look = this._tmp2.copy(v.group.position);
      look.y += 0.75;
      this.smoothLook.lerp(look, 1 - Math.exp(-3 * dt));
      this.camera.lookAt(this.smoothLook);
      /* respiración de mano */
      this.camera.rotation.z += Math.sin(this.time * 0.5) * 0.006;
    }
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
};
