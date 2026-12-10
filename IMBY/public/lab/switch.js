/* IMBY Lab product switcher: IMFY <-> Eye-Tracking (segmented pill in each app's top bar) */
(function () {
  const here = /\/lab\/imfy\/?/.test(location.pathname) ? 'imfy' : 'eye';
  const css = `
.lab-switch{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:999px;background:rgba(127,127,127,.12);border:1px solid rgba(127,127,127,.18);font:600 12.5px/1 system-ui,-apple-system,'Pretendard',sans-serif;letter-spacing:-.2px;flex:none}
.lab-switch a{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:999px;color:inherit;opacity:.6;text-decoration:none;transition:background .18s,opacity .18s,box-shadow .18s;white-space:nowrap}
.lab-switch a:hover{opacity:.9}
.lab-switch a[aria-current="page"]{opacity:1;background:#fff;color:#111;box-shadow:0 1px 3px rgba(0,0,0,.14)}
.lab-switch svg{width:14px;height:14px}
@media (max-width:560px){.lab-switch a{padding:7px 10px}.lab-switch .ls-t{display:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const ic = {
    imfy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'
  };
  const nav = document.createElement('nav');
  nav.className = 'lab-switch'; nav.setAttribute('aria-label', 'Lab 도구 전환');
  nav.innerHTML =
    `<a href="/lab/imfy/" ${here === 'imfy' ? 'aria-current="page"' : ''}>${ic.imfy}<span>IMFY</span></a>` +
    `<a href="/lab/" ${here === 'eye' ? 'aria-current="page"' : ''}>${ic.eye}<span>Eye<span class="ls-t">-Tracking</span></span></a>`;
  // keyboard: Ctrl/Cmd + . toggles between the two tools
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === '.') { e.preventDefault(); nav.querySelector('a:not([aria-current])').click(); }
  });
  const mount = () => {
    const bar = document.querySelector(here === 'imfy' ? '.topbar' : '.main > .top');
    // Eye-Tracking login screen: show the toggle at the top of the page too
    const auth = here === 'eye' && document.getElementById('auth');
    if (auth) {
      const n2 = nav.cloneNode(true);
      n2.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:50';
      auth.appendChild(n2);
    }
    if (!bar) return;
    const sp = bar.querySelector('.spacer');
    sp ? sp.after(nav) : bar.appendChild(nav);
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', mount) : mount();
  window.IMBY_LAB_SWITCH = nav;
})();
