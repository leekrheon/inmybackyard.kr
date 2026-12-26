import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import StickyNotes from './StickyNotes';
import { ScrollTrigger, scrollToTop, startSmoothScroll } from '../lib/motion';

// 메뉴에 있는 페이지만. 작업물 상세나 Contact 안의 탭 이동은 조용히 바뀐다
const isMenu = (path: string) => /^\/(work|about|press|contact)?\/?$/.test(path);
const sectionOf = (path: string) => `/${path.split('/')[1]}`;

export default function Layout() {
  const loc = useLocation();
  const first = useRef(true);
  const was = useRef(sectionOf(loc.pathname));
  const [cut, setCut] = useState(0); // 다섯 갈래 전환을 재생한 횟수

  useEffect(() => {
    startSmoothScroll();
  }, []);

  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scrollToTop(true);
    const now = sectionOf(loc.pathname);
    if (isMenu(loc.pathname) && now !== was.current) setCut((c) => c + 1);
    was.current = now;
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 400);
    return () => window.clearTimeout(t);
  }, [loc.pathname]);

  const admin = loc.pathname.startsWith('/admin');
  return (
    <>
      <Header />
      {!admin && cut > 0 && <div className="pt" key={`pt${cut}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>}
      <main id="main" key={loc.pathname} className="page">
        <Outlet />
      </main>
      {!admin && <Footer />}
      <StickyNotes />
    </>
  );
}
