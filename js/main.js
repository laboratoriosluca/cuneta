/* ============================================================
   CUNETA · main.js
   Arranque y bucle principal. Une los módulos:
   renderer → mundo → coche → cámaras → efectos → radio → UI.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

/* estado compartido ligero entre módulos */
CUNETA.state = { interiorCam: true, started: false };

(function () {

  let renderer, scene, vehicle, world, cameras, effects, radio;
  let clock;
  let frame = 0;
  let lastW = 0, lastH = 0;

  function init() {
    const C = CUNETA.config;

    /* ---- renderer ---- */
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    document.body.appendChild(renderer.domElement);

    /* ---- escena y niebla (el alma del asunto) ---- */
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(C.colors.fog, C.world.fogDensity);
    renderer.setClearColor(C.colors.fog);

    /* luz de hora azul: hemisferio frío + luna lejana */
    scene.add(new THREE.HemisphereLight(0x30435e, 0x1a1710, 0.34));
    const moon = new THREE.DirectionalLight(C.colors.moon, 0.16);
    moon.position.set(-40, 60, 30);
    scene.add(moon);

    /* ---- módulos ---- */
    world = new CUNETA.World(scene);
    vehicle = new CUNETA.Vehicle(scene);
    cameras = new CUNETA.Cameras(vehicle);
    effects = new CUNETA.Effects(scene);

    /* el coche nace sobre la carretera, mirando hacia -z */
    vehicle.group.position.set(world.roadX(0), 0, 0);

    /* ---- controles ---- */
    const ctl = CUNETA.controls;
    ctl.init();

    ctl.on('lights', () => {
      const on = vehicle.toggleLights();
      CUNETA.UI.hint(on ? 'FAROS ENCENDIDOS' : 'FAROS APAGADOS', 1600);
    });
    ctl.on('wipers', () => {
      vehicle.toggleWipers();
    });
    ctl.on('camera', () => {
      CUNETA.UI.camera(cameras.cycle());
    });
    ctl.on('radioNext', () => { if (radio) radio.next(); });
    ctl.on('radioPower', () => {
      if (!radio) return;
      radio.power(!radio.isOn);
      if (!radio.isOn) CUNETA.UI.radio('RADIO · OFF');
    });
    ctl.on('help', () => CUNETA.UI.toggleHelp());

    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      cameras.resize();
    });

    /* ---- HUD ---- */
    CUNETA.UI.initGrain();

    /* ---- pantalla de arranque: el gesto que desbloquea el audio ---- */
    CUNETA.UI.onStart(() => {
      if (CUNETA.audioCore.init()) {
        vehicle.initAudio(CUNETA.audioCore);
        effects.initAudio(CUNETA.audioCore);
        radio = new CUNETA.Radio(CUNETA.audioCore);
        radio.onTune = (st) => {
          CUNETA.UI.radio(`${st.freq} · ${st.name}`);
          vehicle.setRadioFreq(st.freq);
        };
        /* la copla te recibe al girar la llave */
        setTimeout(() => radio.power(true), 1800);
      }
      CUNETA.state.started = true;
      CUNETA.UI.hint('F · FAROS — la noche se echa encima', 4500);
      setTimeout(() => {
        if (!vehicle.lightsOn) CUNETA.UI.hint('F — faros. En serio.', 3000);
      }, 14000);
    });

    clock = new THREE.Clock();

    /* gancho de depuración: permite forzar un frame (p. ej. con la
       pestaña en segundo plano, donde el navegador congela el RAF) */
    CUNETA.debug = {
      step: () => loop(),
      renderer, scene,
      get camera() { return cameras.camera; },
      vehicle, world,
    };

    loop();

    /* con la pestaña en segundo plano el navegador congela el RAF;
       este latido lento mantiene la escena viva mientras tanto */
    setInterval(() => { if (document.hidden) loop(); }, 500);
  }

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    frame++;

    /* la ventana puede nacer sin tamaño (pestaña en segundo plano) o
       cambiar sin disparar 'resize': se corrige aquí cada frame */
    if (window.innerWidth !== lastW || window.innerHeight !== lastH) {
      lastW = window.innerWidth; lastH = window.innerHeight;
      if (lastW > 0 && lastH > 0) {
        renderer.setSize(lastW, lastH);
        cameras.resize();
      }
    }

    const input = CUNETA.state.started ? CUNETA.controls.input()
                                       : { throttle: 0, brake: 0, steer: 0 };

    /* física y animación del coche */
    vehicle.update(dt, input, (z) => world.roadX(z));

    /* anomalías → radio nerviosa y faros dudosos */
    const prox = world.anomalyProx(vehicle.group.position);
    vehicle.setAnomaly(prox);

    world.update(dt, vehicle.group.position, cameras.camera);
    cameras.update(dt, CUNETA.controls.mouse);
    effects.update(dt, cameras.camera, vehicle);

    if (radio) {
      radio.update(dt, {
        anomaly: prox,
        kmh: vehicle.kmh,
        lights: vehicle.lightsOn,
      });
    }

    /* retrovisor: solo en cámara interior y en frames alternos */
    if (CUNETA.state.interiorCam && frame % 2 === 0) {
      vehicle.renderMirror(renderer, scene);
    }

    renderer.render(scene, cameras.camera);
  }

  window.addEventListener('load', init);
})();
