// Runs inside the app window while the trailer is recorded: a visible mouse
// pointer that moves to buttons and clicks them. Loaded once, before the scenes.
(() => {
  if (window.__t) return;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const cur = document.createElement('div');
  cur.innerHTML = `<svg width="30" height="38" viewBox="0 0 15 19" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">
    <path d="M1 1v15l4-3.6 2.6 5.6 2.4-1.1-2.6-5.5H13z" fill="#fff" stroke="#1B2836" stroke-width="1.2" stroke-linejoin="round"/></svg>
    <span class="ring"></span>`;
  Object.assign(cur.style, {
    position: 'fixed', left: '960px', top: '700px', zIndex: 99999, pointerEvents: 'none',
    transition: 'left .7s cubic-bezier(.45,0,.2,1), top .7s cubic-bezier(.45,0,.2,1), opacity .3s', opacity: 0,
  });
  const style = document.createElement('style');
  style.textContent = `.ring{position:absolute;left:-17px;top:-17px;width:36px;height:36px;border-radius:50%;
    border:3px solid #E9E624;opacity:0;transform:scale(.4)}
    .ring.go{animation:ring .45s ease-out}
    @keyframes ring{0%{opacity:1;transform:scale(.4)}100%{opacity:0;transform:scale(1.4)}}`;
  document.head.append(style);
  document.body.append(cur);
  // A modal dialog sits in the top layer: the pointer has to live inside it to show.
  const layer = () => {
    const host = document.querySelector('dialog[open]') || document.body;
    if (cur.parentNode !== host) host.append(cur);
  };
  const find = (sel, text) => {
    const all = [...document.querySelectorAll(sel)];
    const el = text ? all.find((e) => e.textContent.trim() === text || e.getAttribute('aria-label') === text) : all[0];
    if (!el) throw new Error(`fant ikke ${sel} ${text || ''}`);
    return el;
  };
  const to = async (el) => {
    layer();
    const r = el.getBoundingClientRect();
    cur.style.opacity = 1;
    cur.style.left = `${r.left + r.width / 2}px`;
    cur.style.top = `${r.top + r.height / 2}px`;
    await wait(800);
  };
  const click = async (sel, text) => {
    const el = find(sel, text);
    await to(el);
    const ring = cur.querySelector('.ring');
    ring.classList.remove('go');
    void ring.offsetWidth;
    ring.classList.add('go');
    await wait(140);
    el.click();
    await wait(60);
    layer();
  };
  const hide = () => { cur.style.opacity = 0; };
  window.__t = { wait, click, to, find, hide, layer };
})();
