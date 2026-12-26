import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLenis } from '../lib/motion';
import { useLang } from '../lib/i18n';
import { COMPANY as C } from '../lib/company';
import { INSTAGRAM } from './Header';

/** 이노션식 푸터: 한 줄 — 로고·카피라이트 / 링크 / 연락처. + 우하단 맨 위로 버튼 */
export default function Footer() {
  const { t } = useLang();
  const biz = [
    [t('상호', 'Company'), C.name], [t('대표', 'CEO'), t(C.ceo, C.ceoEn)], [t('사업자등록번호', 'Business No.'), C.bizNo],
    [t('주소', 'Address'), C.address],
  ].filter(([, v]) => v);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 600);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const top = () => {
    const l = getLenis();
    if (l) l.scrollTo(0, { duration: 1.2 });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <footer className="ft wrap">
        <div className="ft__brand">
          <Link to="/" aria-label="IMBY Home"><img src="/brand/imby-logo-white.png" alt="IMBY" width="616" height="238" /></Link>
          <p className="g2">ⓒ IMBY (IN MY BACKYARD). ALL RIGHTS RESERVED.</p>
        </div>
        <nav className="ft__links" aria-label="Footer menu">
          <Link to="/work">Work</Link>
          <Link to="/about">About</Link>
          <Link to="/press">Press</Link>
          <Link to="/contact">Contact</Link>
        </nav>
        <div className="ft__contact">
          <a href="mailto:support@inmybackyard.kr">support@inmybackyard.kr</a>
          <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer">Instagram @imbykorea</a>
        </div>
        <div className="ft__biz">
          <dl>{biz.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <Link to="/privacy">{t('개인정보 처리방침', 'Privacy Policy')}</Link>
        </div>
      </footer>
      <button className={`totop ${show ? 'is-on' : ''}`} onClick={top} aria-label="Back to top">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M12 20V4.5M5.5 10.5 12 4l6.5 6.5" /></svg>
      </button>
    </>
  );
}
