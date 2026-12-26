import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../lib/i18n';
import { Link } from 'react-router-dom';
import { gsap, ScrollTrigger, prefersReducedMotion } from '../lib/motion';
import { useHeroMedia, useProjects } from '../lib/data';
import { Statement } from '../components/Titles';
import ClientWall from '../components/ClientWall';
import InsightScroll from '../components/InsightScroll';
import { BrainField } from '../components/LazyGraphic';
import HeroReel from '../components/HeroReel';
import Typewriter from '../components/Typewriter';
import WorkMosaic from '../components/WorkMosaic';
import { useDocTitle } from '../lib/useDocTitle';


/* ------------------------------------------------------------------ */
/* 01. KV — 은색 픽셀 뇌 하나, 문장 하나. 나머지는 덜어낸다.              */
/* ------------------------------------------------------------------ */
function Kv() {
  const root = useRef<HTMLElement | null>(null);
  const [typed, setTyped] = useState(false);
  const [playing, setPlaying] = useState(false); // IMBY 가 쏟아지며 사라지는 순간 켜진다
  const [light, setLight] = useState(false); // 밝은 장면 위에서는 워드마크를 검게
  const [reduced] = useState(prefersReducedMotion);
  const { data: media } = useHeroMedia();
  // 움직임 줄이기를 켠 사람에게는 워프 없이 사진만 보여 준다
  const items = useMemo(() => (reduced ? media.filter((m) => m.kind === 'image') : media), [media, reduced]);
  const reel = items.length > 0;
  // 3D 그래픽이 뜨지 못한 기기에서도 영상은 나오게
  useEffect(() => {
    if (!typed || !reel || playing) return;
    if (reduced) { setPlaying(true); return; }
    const id = window.setTimeout(() => { if (!root.current?.querySelector('.kv__brain.is-ready')) setPlaying(true); }, 8000);
    return () => window.clearTimeout(id);
  }, [typed, reel, playing, reduced]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.to('.kv__sign', { yPercent: -40, opacity: 0, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top top', end: '70% top', scrub: true } });
      gsap.to('.kv__copy', { yPercent: -30, opacity: 0, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top top', end: '60% top', scrub: true } });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section className={`kv ${light ? 'is-light' : ''}`} ref={root}>
      {reel && typed && <HeroReel items={items} play={playing} onLight={setLight} />}
      {!(reduced && reel && playing) && <div className="kv__stage"><BrainField className="kv__brain" stars={7500} topSrc="/brand/insight-agency-imby.svg" topCrop={[1272, 0, 480, 192]} view={typed ? 1 : 0} warp onWarp={() => setPlaying(true)} starsAfter={!reel} /></div>}
      {/* 타이핑이 끝나면 문장이 사라지고, 아래쪽에 IMBY 워드마크가 가로로 가득 차게 나타난다 */}
      <div className={`kv__sign wrap ${typed ? 'is-on' : ''}`}>
        <img src="/brand/insight-agency-imby.svg" alt="Insight Agency, IMBY" />
      </div>
      <div className="kv__copy wrap">
        <Typewriter className={`kv__head ${typed ? 'is-gone' : ''}`} lines={['Machines make content.', 'We make insight.']} onDone={() => window.setTimeout(() => setTyped(true), 250)} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 01-2. Work — 제일기획 Work처럼 큰 이미지와 작은 캡션(제목 · 클라이언트)  */
/* ------------------------------------------------------------------ */
function WorkGrid() {
  const { data } = useProjects();
  const list = data.filter((p) => p.thumbnail_url || p.cover_url);
  return (
    <section className="hw wrap">
      <div className="hw__head">
        <h2 className="hw__title">Work</h2>
        <Link to="/work" className="pill">View all</Link>
      </div>
      <WorkMosaic items={list} />
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 02. Why IMBY                                                        */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* 05. Contact                                                          */
/* ------------------------------------------------------------------ */
/** 문장 아래에 세 갈래 길을 크게 놓는다. 올리면 흰 다섯 줄기가 위에서 떨어진다(About 의 사진 전환과 같은 몸짓) */
function ContactCta() {
  const { t } = useLang();
  const ways = [
    { to: '/contact', name: 'Client', d: t('프로젝트 문의', 'Project inquiry') },
    { to: '/contact/coffee-chat', name: 'Coffee Chat', d: t('30분 대화', '30-min chat') },
    { to: '/contact/join', name: 'Join', d: t('팀 합류', 'Join the team') },
  ];
  return (
    <section className="hc">
      <div className="wrap hc__top">
        <Statement lines={t(['문제를 같이 고민할', '뇌가 필요하다면.'], ['Need another brain', 'on the problem?'])} />
        <a className="hc__mail" href="mailto:support@inmybackyard.kr">support@inmybackyard.kr</a>
      </div>
      <ul className="hc__ways">
        {ways.map((w) => (
          <li key={w.to}>
            <Link to={w.to} className="hc__way">
              <span className="hc__fall" aria-hidden="true"><i /><i /><i /><i /><i /></span>
              <strong>{w.name}</strong><em>{w.d}</em>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Home() {
  const { t } = useLang();
  useDocTitle('IMBY 임비', t('Creative Insight Company. AI가 대체할 수 없는 창의적인 인사이트를 만듭니다.', 'Creative Insight Company. We create the creative insight AI cannot replace.'));
  useEffect(() => {
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 400);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <>
      <Kv />
      <WorkGrid />
      <InsightScroll />
      <ClientWall />
      <ContactCta />
    </>
  );
}
