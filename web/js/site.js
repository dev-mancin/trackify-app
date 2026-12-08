
// Tema claro/oscuro (recuerda la elección)
const SUN = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/></svg>', MOON = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.500A8 8 0 019.500 4 8.500 8.500 0 1020 14.500z"/></svg>';
const root = document.documentElement, btn = document.getElementById('theme');
const saved = localStorage.getItem('trackify.web.theme');
root.dataset.theme = saved || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
const paint = () => {
  const d = root.dataset.theme === 'dark';
  btn.innerHTML = d ? SUN : MOON;
  root.style.setProperty('--accent', d ? '#cbd5e1' : '#334155');
  root.style.setProperty('--on-accent', d ? '#10141a' : '#ffffff');
};
paint();
btn.onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('trackify.web.theme', root.dataset.theme); paint(); };

// Enlaces de descarga: pon aquí las URLs cuando la app esté publicada.
const LINKS = { android: 'instalar-android.html', ios: 'instalar-iphone.html' };
document.querySelectorAll('.store[data-store]').forEach((a) => {
  const url = LINKS[a.dataset.store];
  if (url) { a.href = url; a.removeAttribute('aria-disabled'); }
  else a.addEventListener('click', (e) => e.preventDefault());
});
if (LINKS.android || LINKS.ios) document.querySelectorAll('.soon-msg').forEach((e) => (e.style.display = 'none'));

// Entrada con rebote al hacer scroll
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
document.querySelectorAll('.rv').forEach((el) => io.observe(el));

// Capturas: si existe img/<nombre>.jpg reemplaza el espacio vacío automáticamente.
document.querySelectorAll('.slot[data-img]').forEach((slot) => {
  const img = new Image();
  img.alt = slot.parentElement.querySelector('figcaption')?.textContent || 'Captura';
  img.onload = () => { slot.replaceChildren(img); slot.style.border = '1px solid var(--line)'; slot.style.boxShadow = 'var(--shadow)'; };
  img.src = slot.dataset.img;
});

// Menú desplegable para celulares (usa los mismos enlaces de la barra)
(() => {
  const nav = document.querySelector('nav');
  const links = [...document.querySelectorAll('.nav-r a.link')];
  if (!nav || !links.length) return;
  const panel = document.createElement('div');
  panel.className = 'menu-panel';
  panel.id = 'menu-panel';
  const chev = '<svg class="i" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  links.forEach((l) => {
    const a = document.createElement('a');
    a.href = l.getAttribute('href');
    a.innerHTML = l.textContent + chev;
    if (l.classList.contains('active') || l.href === location.href) a.classList.add('active');
    if (a.getAttribute('href') === 'app/') { a.classList.add('cta'); a.innerHTML = l.textContent; }
    panel.appendChild(a);
  });
  const burger = document.createElement('button');
  burger.className = 'icon-btn menu-btn';
  burger.setAttribute('aria-label', 'Abrir menú');
  burger.setAttribute('aria-controls', 'menu-panel');
  burger.setAttribute('aria-expanded', 'false');
  const BARS = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  const X = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  burger.innerHTML = BARS;
  const set = (open) => {
    nav.classList.toggle('open', open);
    burger.innerHTML = open ? X : BARS;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
  };
  burger.addEventListener('click', (e) => { e.stopPropagation(); set(!nav.classList.contains('open')); });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  panel.addEventListener('click', () => set(false));
  document.querySelector('.nav-r').appendChild(burger);
  nav.appendChild(panel);
})();
