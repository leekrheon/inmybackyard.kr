/* IMBY Lab product switcher: LOGICAL CREATIVE (IMFY) <-> EYE-TRACKING <-> OPINION
   - segmented pill with a sliding thumb (spring easing)
   - smooth page change: cross-document View Transitions where supported, otherwise a fade/blur hand-off
   - the thumb starts where it was on the previous page and glides into place on arrival */
(function () {
  const here = /\/lab\/imfy\/?/.test(location.pathname) ? 'imfy' : /\/lab\/opinion\/?/.test(location.pathname) ? 'opinion' : 'eye';
  const ITEMS = [
    { k: 'imfy', href: '/lab/imfy/', label: 'LOGICAL CREATIVE', short: 'CREATIVE' },
    { k: 'eye', href: '/lab/', label: 'EYE-TRACKING', short: 'EYE' },
    { k: 'opinion', href: '/lab/opinion/', label: 'OPINION', short: 'OPINION' }
  ];
  const EASE = 'cubic-bezier(.22,1,.36,1)';
  const KEY = 'imby-lab-switch-from';

  if (!document.querySelector('link[data-pretendard]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.pretendard = '';
    l.href = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css';
    document.head.appendChild(l);
  }
  const css = `
@view-transition{navigation:auto}
/* shared shell: the sidebar frame, logo and main panel stay put; only what is inside them changes */
.app>.side{view-transition-name:lab-side}
.app>.main{view-transition-name:lab-main}
.side .lab-brand,.side .brandlogo{view-transition-name:lab-logo}
::view-transition-group(*){animation-duration:.5s;animation-timing-function:${EASE}}
::view-transition-old(root),::view-transition-new(root){animation:none}
::view-transition-old(lab-logo),::view-transition-new(lab-logo){animation:none}
::view-transition-old(lab-side),::view-transition-old(lab-main){animation:labsw-out .26s ${EASE} both}
::view-transition-new(lab-side),::view-transition-new(lab-main){animation:labsw-in .5s ${EASE} .06s both}
::view-transition-old(lab-switch){animation:none;opacity:0}
::view-transition-new(lab-switch){animation:none}
@keyframes labsw-out{to{opacity:0;filter:blur(4px);transform:translateY(-6px)}}
@keyframes labsw-in{from{opacity:0;filter:blur(4px);transform:translateY(8px)}}
/* arriving with a researcher session: show the app shell at once instead of the login card */
html.labsw-pre #app.hide{display:flex!important}
html.labsw-pre #auth{display:none!important}
html.labsw-leave body{opacity:0;filter:blur(6px);transform:scale(.985);transition:opacity .3s ${EASE},filter .3s ${EASE},transform .3s ${EASE}}
html.labsw-enter body{animation:labsw-in .5s ${EASE} both}
.lab-switch{position:relative;display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;padding:3px;border-radius:999px;
  background:rgba(127,127,127,.13);border:1px solid rgba(127,127,127,.2);view-transition-name:lab-switch;flex:none;
  font-family:'Pretendard Variable',Pretendard,system-ui,sans-serif;font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;line-height:1;
  -webkit-user-select:none;user-select:none}
.lab-switch .ls-thumb{position:absolute;top:3px;bottom:3px;left:3px;border-radius:999px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.12),0 4px 14px rgba(0,0,0,.12);
  transition:transform .55s ${EASE},width .55s ${EASE};will-change:transform}
.lab-switch.no-anim .ls-thumb{transition:none}
.lab-switch a{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;padding:8px 16px;border-radius:999px;color:inherit;
  text-decoration:none;white-space:nowrap;opacity:.55;transition:opacity .35s ${EASE},color .35s ${EASE}}
.lab-switch a:hover{opacity:.85}
.lab-switch .ls-short{display:none}
.lab-switch a.on{opacity:1;color:#111}
.lab-switch a:focus-visible{outline:2px solid #2f7bff;outline-offset:2px}
@media (max-width:560px){.lab-switch{font-size:10px;letter-spacing:.03em;grid-auto-columns:auto;max-width:calc(100vw - 24px)}.lab-switch a{padding:8px 11px}.lab-switch .ls-full{display:none}.lab-switch .ls-short{display:inline}}
@media (prefers-reduced-motion:reduce){.lab-switch .ls-thumb,.lab-switch a{transition:none}html.labsw-leave body{transition:none}::view-transition-old(root),::view-transition-new(root){animation:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // arrival: fade in (fallback path; with View Transitions the browser already animates)
  let from = null; try { from = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch (e) {}
  const hasVT = 'onpagereveal' in window;
  // pre-shown app shell (see head script in /lab/index.html): hand control back once the real auth check decides
  if (document.documentElement.classList.contains('labsw-pre')) {
    const drop = () => document.documentElement.classList.remove('labsw-pre');
    const watch = () => {
      const els = ['auth', 'app'].map(id => document.getElementById(id)).filter(Boolean);
      const mo = new MutationObserver(() => { drop(); mo.disconnect(); });
      els.forEach(el => mo.observe(el, { attributes: true, attributeFilter: ['class'] }));
    };
    document.readyState === 'loading' ? addEventListener('DOMContentLoaded', watch) : watch();
    setTimeout(drop, 4000);
  }
  if (from && from !== here && !hasVT) {
    document.documentElement.classList.add('labsw-enter');
    setTimeout(() => document.documentElement.classList.remove('labsw-enter'), 600);
  }

  function build() {
    const nav = document.createElement('nav');
    nav.className = 'lab-switch'; nav.setAttribute('aria-label', 'Lab 도구 전환');
    nav.innerHTML = '<span class="ls-thumb" aria-hidden="true"></span>' + ITEMS.map(i =>
      `<a href="${i.href}" data-k="${i.k}" aria-label="${i.label}"${i.k === here ? ' aria-current="page"' : ''}><span class="ls-full">${i.label}</span><span class="ls-short" aria-hidden="true">${i.short}</span></a>`).join('');
    const thumb = nav.querySelector('.ls-thumb');
    const place = (k, anim) => {
      const a = nav.querySelector(`a[data-k="${k}"]`); if (!a || !a.offsetWidth) return;
      nav.classList.toggle('no-anim', !anim);
      thumb.style.width = a.offsetWidth + 'px';
      thumb.style.transform = `translateX(${a.offsetLeft - 3}px)`;
      nav.querySelectorAll('a').forEach(x => x.classList.toggle('on', x.dataset.k === k));
    };
    nav._place = place;
    nav.querySelectorAll('a').forEach(a => {
      a.addEventListener('pointerenter', () => { // warm the next page so the switch feels instant
        if (a.dataset.k === here || document.querySelector(`link[rel=prefetch][href="${a.href}"]`)) return;
        const p = document.createElement('link'); p.rel = 'prefetch'; p.href = a.href; document.head.appendChild(p);
      }, { once: true });
      a.addEventListener('click', e => {
        if (a.dataset.k === here || e.metaKey || e.ctrlKey || e.shiftKey || e.button) { if (a.dataset.k === here) e.preventDefault(); return; }
        e.preventDefault();
        try { sessionStorage.setItem(KEY, here); } catch (_) {}
        document.querySelectorAll('.lab-switch').forEach(n => n._place && n._place(a.dataset.k, true));
        // View Transitions: go now — the next page keeps gliding the thumb from here.
        // Otherwise let the thumb glide, fade out, then hand off.
        if (hasVT) location.href = a.href;
        else setTimeout(() => { document.documentElement.classList.add('labsw-leave'); setTimeout(() => { location.href = a.href; }, 280); }, 240);
      });
    });
    return nav;
  }

  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === '.') { e.preventDefault(); const n = document.querySelector('.lab-switch'); if (n) { const a = [...n.querySelectorAll('a')]; const i = a.findIndex(x => x.hasAttribute('aria-current')); a[(i + 1) % a.length].click(); } }
  });
  // back/forward cache restore: undo the leave fade
  addEventListener('pageshow', e => { if (e.persisted) { document.documentElement.classList.remove('labsw-leave'); document.querySelectorAll('.lab-switch').forEach(n => n._place(here, false)); } });

  const mounted = [];
  const mount = () => {
    const bar = document.querySelector(here === 'imfy' ? '.topbar' : here === 'opinion' ? '#opSwitchSlot' : '.main > .top');
    const auth = here === 'eye' && document.getElementById('auth');
    if (auth) {
      const n2 = build(); n2.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:50;view-transition-name:none';
      auth.appendChild(n2); mounted.push(n2);
    }
    if (bar) { const n = build(); const sp = bar.querySelector('.spacer'); sp ? sp.after(n) : bar.appendChild(n); mounted.push(n); }
    const start = () => mounted.forEach(n => {
      n._place(from && from !== here ? from : here, false);
      requestAnimationFrame(() => requestAnimationFrame(() => n._place(here, true)));
    });
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);
    // panels shown later (login -> app) need the thumb measured again
    // (only while the thumb was never measured, so it doesn't cut the arrival glide)
    if ('ResizeObserver' in window) mounted.forEach(n => new ResizeObserver(() => {
      const t = n.querySelector('.ls-thumb'); if (!t.style.width) n._place(here, false);
    }).observe(n));
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', mount) : mount();
})();
