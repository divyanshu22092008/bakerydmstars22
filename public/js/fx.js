/* animated theme: cursor ke saath sprinkles + parallax floating sweets */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.getElementById('floaties');
  const items = ['🧁', '🍓', '🍰', '🍒', '🍫', '🎂', '🍩', '✨', '🫐', '🥭'].map((e, i) => {
    const s = document.createElement('span');
    s.textContent = e;
    s.style.left = `${(i * 37 + 4) % 95}%`;
    s.style.top = `${(i * 53 + 8) % 90}%`;
    s.style.animationDelay = `-${i}s`;
    box.appendChild(s);
    return s;
  });
  let last = 0;
  addEventListener('pointermove', (ev) => {
    const x = ev.clientX / innerWidth - 0.5, y = ev.clientY / innerHeight - 0.5;
    items.forEach((s, i) => { s.style.translate = `${x * (i % 4 + 1) * -18}px ${y * (i % 4 + 1) * -18}px`; });
    if (ev.timeStamp - last < 60 || ev.target.closest?.('.leaflet-container, input, textarea, select')) return;
    last = ev.timeStamp;
    const d = document.createElement('i');
    d.className = 'sprinkle';
    d.style.left = ev.clientX + 'px';
    d.style.top = ev.clientY + 'px';
    d.style.background = ['#ff5d8f', '#ffd23f', '#3ec6e0', '#9b5de5'][Math.floor(Math.random() * 4)];
    d.style.rotate = Math.random() * 180 + 'deg';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 800);
  });
})();
