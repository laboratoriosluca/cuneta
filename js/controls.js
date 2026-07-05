/* ============================================================
   CUNETA · controls.js
   Entrada de teclado y ratón. Expone:
     - CUNETA.controls.input   → { throttle, brake, steer } continuo
     - CUNETA.controls.mouse   → { x, y } normalizado (-1..1)
     - CUNETA.controls.on(evento, fn) → acciones discretas:
         'lights' 'camera' 'radioNext' 'radioPower' 'wipers' 'help'
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.controls = (function () {

  const keys = {};
  const listeners = {};
  const mouse = { x: 0, y: 0 };

  /* Teclas de acción → nombre de evento */
  const actions = {
    KeyF: 'lights',
    KeyC: 'camera',
    KeyR: 'radioNext',
    KeyM: 'radioPower',
    KeyX: 'wipers',
    KeyH: 'help',
  };

  function init() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      keys[e.code] = true;
      const act = actions[e.code];
      if (act && listeners[act]) listeners[act].forEach((fn) => fn());
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

    window.addEventListener('mousemove', (e) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    });
  }

  function on(evt, fn) {
    (listeners[evt] = listeners[evt] || []).push(fn);
  }

  /* Estado continuo, leído cada frame por el vehículo */
  function input() {
    return {
      throttle: (keys.KeyW || keys.ArrowUp) ? 1 : 0,
      brake:    (keys.KeyS || keys.ArrowDown) ? 1 : 0,
      steer:    ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) -
                ((keys.KeyD || keys.ArrowRight) ? 1 : 0),
    };
  }

  return { init, on, input, mouse };
})();
