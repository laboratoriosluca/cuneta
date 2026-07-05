/* ============================================================
   CUNETA · ui.js
   HUD mínimo: chips que aparecen y se desvanecen (radio, cámara,
   avisos), panel de ayuda, pantalla de arranque y el grano de
   película animado. El velocímetro NO está aquí: es la esfera
   analógica del salpicadero, como debe ser.
   ============================================================ */
window.CUNETA = window.CUNETA || {};

CUNETA.UI = (function () {

  const el = (id) => document.getElementById(id);
  const timers = {};

  /* muestra un chip y lo desvanece pasados unos segundos */
  function flash(id, text, ms = 2800) {
    const chip = el(id);
    chip.textContent = text;
    chip.classList.add('show');
    clearTimeout(timers[id]);
    timers[id] = setTimeout(() => chip.classList.remove('show'), ms);
  }

  function radio(text)  { flash('chip-radio', '📻 ' + text); }
  function camera(text) { flash('chip-cam', 'CÁM · ' + text); }
  function hint(text, ms)   { flash('hint', text, ms || 3500); }

  function toggleHelp() {
    el('help').classList.toggle('hidden');
  }

  /* pantalla de arranque; resuelve cuando el jugador pulsa */
  function onStart(cb) {
    el('btn-start').addEventListener('click', () => {
      el('start').classList.add('off');
      cb();
    }, { once: true });
  }

  /* grano de película: ruido generado + reposicionado a saltos */
  function initGrain() {
    const g = el('grain');
    g.style.backgroundImage = `url(${CUNETA.utils.noiseDataURL(128)})`;
    setInterval(() => {
      g.style.backgroundPosition =
        `${Math.floor(Math.random() * 128)}px ${Math.floor(Math.random() * 128)}px`;
    }, 90);
  }

  return { flash, radio, camera, hint, toggleHelp, onStart, initGrain };
})();
