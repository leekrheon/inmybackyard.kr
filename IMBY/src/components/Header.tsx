import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { getLenis } from '../lib/motion';
import { EN_READY, useLang } from '../lib/i18n';

/** 메뉴. external 은 SPA 밖 정적 페이지(/lab). children 이 있으면 드롭다운. */
type SubItem = { label: string; desc: string; to: string };
export const MENU: { label: string; to: string; external?: boolean; children?: SubItem[] }[] = [
  { label: 'Work', to: '/work' },
  { label: 'About', to: '/about' },
  { label: 'Press', to: '/press' },
  {
    label: 'Lab', to: '/lab/', external: true,
    children: [
      { label: 'Eye-Tracking Lab', desc: '웹캠 시선 추적 연구', to: '/lab/' },
      { label: 'IMFY', desc: 'AI 공익·CSR 캠페인 아이디어', to: '/lab/imfy/' },
    ],
  },
  { label: 'Contact', to: '/contact' },
];

// 이전 컴포넌트 호환
export const NAV = MENU.map((m) => ({ to: m.to, label: m.label.toUpperCase() }));

export const INSTAGRAM = 'https://www.instagram.com/imbykorea/';

/** 언어 선택 — 한국어 / English. 영어는 lib/i18n 의 EN_READY 를 true 로 바꾸면 열린다. */
function LangMenu() {
  const [on, setOn] = useState(false);
  const { lang, setLang } = useLang();
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!on) return;
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOn(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOn(false); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [on]);
  return (
    <div className="hd__lang" ref={box}>
      <button className="hd__ico" onClick={() => setOn((v) => !v)} aria-expanded={on} aria-haspopup="menu" aria-label="Language / 언어">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" /></svg>
      </button>
      <ul className={`hd__langmenu ${on ? 'is-on' : ''}`} role="menu">
        {([['ko', '한국어'], ['en', 'English']] as const).map(([k, label]) => {
          const soon = k === 'en' && !EN_READY;
          return (
            <li key={k} role="none">
              <button role="menuitemradio" aria-checked={lang === k} aria-disabled={soon || undefined} disabled={soon}
                className={lang === k ? 'is-on' : ''} onClick={() => { setLang(k); setOn(false); }}>
                {label}{soon && <em>준비 중</em>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Lab 드롭다운 — 마우스를 올리거나 눌러서 연다. 하위 항목은 SPA 밖 정적 페이지. */
function LabMenu({ label, items }: { label: string; items: SubItem[] }) {
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!on) return;
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOn(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOn(false); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [on]);
  return (
    <div className="hd__col hd__dd" ref={box} onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)}>
      <button className="hd__top" onClick={() => setOn(true)} aria-expanded={on} aria-haspopup="menu">{label}</button>
      <ul className={`hd__ddmenu ${on ? 'is-on' : ''}`} role="menu">
        {items.map((c) => (
          <li key={c.to} role="none">
            <a role="menuitem" href={c.to}><b>{c.label}</b><span>{c.desc}</span></a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Header() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();

  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const l = getLenis();
    if (open) l?.stop(); else l?.start();
  }, [open]);

  const section = '/' + (loc.pathname.split('/')[1] ?? '');

  return (
    <>
      <header className="hd">
        <div className="hd__bar">
          <Link to="/" className="hd__logo" aria-label="IMBY Home">
            <img src="/brand/imby-logo-white.png" alt="IMBY" width="616" height="238" />
          </Link>
          <nav className="hd__nav" aria-label="Main menu">
            {MENU.map((m) => m.children ? (
              <LabMenu key={m.label} label={m.label} items={m.children} />
            ) : (
              <div key={m.label} className="hd__col">
                {m.external
                  ? <a href={m.to} className="hd__top">{m.label}</a>
                  : <NavLink to={m.to} className={`hd__top ${m.to === section ? 'is-on' : ''}`}>{m.label}</NavLink>}
              </div>
            ))}
          </nav>
          <div className="hd__right">
            <LangMenu />
            <a className="hd__ico" href={INSTAGRAM} target="_blank" rel="noopener noreferrer" aria-label="Instagram @imbykorea">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="0.6" className="dot" /></svg>
            </a>
            <button className="hd__burger" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Menu">
              <span /><span />
            </button>
          </div>
        </div>
      </header>

      <div className={`mnav ${open ? 'is-open' : ''}`} aria-hidden={!open}>
        <nav className="mnav__list">
          {MENU.map((m) => (
            <div key={m.label} className="mnav__group">
              {m.external
                ? <a href={m.to} className="mnav__top">{m.label}</a>
                : <Link to={m.to} className="mnav__top">{m.label}</Link>}
              {m.children && (
                <div className="mnav__subs">
                  {m.children.map((c) => <a key={c.to} href={c.to}>{c.label}</a>)}
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>
    </>
  );
}
