import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { prefersReducedMotion, ScrollTrigger } from '../lib/motion';
import { useOpenings } from '../lib/data';
import { useDocTitle } from '../lib/useDocTitle';
import { Rv } from '../components/Reveal';
import { Statement } from '../components/Titles';
import { TeamMembers } from './Team';
import { BrainField } from '../components/LazyGraphic';
import { useLocation } from 'react-router-dom';

/**
 * About
 * 1) Relevance 입자
 * 2) What we believe — 고정된 화면에 사진이 다섯 줄기로 떨어지며 바뀌는 네 장면
 * 3) 팀 → 인사말 → 합류
 */

/* ---------------- 1. Hero — 굵은 국문 두 줄, 시계·행성 같은 남의 오브젝트는 쓰지 않는다 ---------------- */
function Hero() {
  return (
    <section className="ab wrap">
      <h1 className="sr-only">About IMBY</h1>
      <div className="ab__mark">
        <BrainField src="/brand/relevance.svg" mode="shape" grid={600} fit tilt={0.55} dissolve={false} className="ab__relevance" />
      </div>
    </section>
  );
}

/** d: 문단 › 줄. 넓은 화면에서는 이 줄대로 끊고, 좁은 화면에서는 이어서 흐른다 */
type Item = { t: string[]; d: string[][]; img: string };
/* ---------------- 2. What we believe ---------------- */
const PHILOSOPHY: Item[] = [
  {
    t: ['Every line', 'needs a reason.'],
    d: [
      ['잘 만든 제품에 이유 없는 선이 없듯,', '좋은 광고에도 설명할 수 없는 요소는 없습니다.'],
      ['왜 이 매체여야 하는지, 왜 이 자리에 이 문장이어야 하는지,', '왜 지금이어야 하는지. 우리는 그 질문에 답할 수 있을 때까지', '선을 긋지 않습니다. 감으로 시작해도, 이유로 끝냅니다.'],
    ],
    img: '/media/about/believe-3.webp',
  },
  {
    t: ['People don’t share ads,', 'they share stories.'],
    d: [
      ['사람들은 광고를 공유하지 않습니다.', '재밌는 장면을 공유합니다.'],
      ['그래서 우리는 얼마나 많이 보여줄지보다,', '왜 찍어서 올리고 싶어질지를 먼저 고민합니다.'],
      ['돈으로 산 도달은 집행이 끝나면 멈추지만,', '사람들이 스스로 옮긴 이야기는 계속 퍼집니다.'],
    ],
    img: '/media/about/believe-2.webp',
  },
  {
    t: ['Machines repeat.', 'Humans imagine.'],
    d: [
      ['자료를 찾고, 정리하고, 같은 포맷을 반복하는 일에', '사람의 시간을 쓰지 않습니다.'],
      ['쌓아 둔 생각과 경험은 팀 전체가 언제든 꺼내 쓸 수 있게 만들고,', '사람은 아직 아무도 하지 않은 생각에 집중합니다.', '다섯 명이 하나의 뇌처럼 움직이는 방법입니다.'],
      ['그리고 일이 끝나면, 클라이언트가 우리 없이도', '계속 굴릴 수 있는 방식까지 함께 넘깁니다.'],
    ],
    img: '/media/about/believe-1.webp',
  },
  {
    t: ['Problems first.', 'Formats later.'],
    d: [
      ['문제가 먼저고, 형식은 나중입니다.'],
      ['답이 옥외광고일 때도, 캐릭터일 때도,', '커뮤니티나 직접 만든 브랜드일 때도 있습니다.'],
      ['매체의 경계도, 업종의 경계도 미리 정해 두지 않습니다.', '크리에이티브가 필요한 곳이라면 어디든 갑니다.'],
    ],
    img: '/media/about/believe-4.webp',
  },
];

const STRIPS = 5;      // 다섯 명이 하나의 뇌처럼 — 사진은 다섯 줄기로 떨어진다
const SCENE = 1.25;    // 한 장면에 쓰는 스크롤 길이(화면 높이의 배수)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 위에서 떨어지는 줄기 모양. r 은 0(안 보임) ~ 1(다 덮음) */
function strips(r: number, order: number[]) {
  if (r <= 0) return 'inset(0 0 100% 0)';
  if (r >= 1) return 'none';
  const pts = ['0% 0%', '100% 0%'];
  for (let k = STRIPS - 1; k >= 0; k--) {
    const t = clamp01(r * 1.8 - order[k] * 0.2), y = (1 - (1 - t) ** 3) * 100;
    pts.push(`${((k + 1) / STRIPS) * 100 + 0.05}% ${y}%`, `${(k / STRIPS) * 100}% ${y}%`);
  }
  return `polygon(${pts.join(',')})`;
}
const ORDERS = [[0, 1, 2, 3, 4], [2, 0, 3, 1, 4], [4, 2, 0, 1, 3], [1, 3, 4, 2, 0]];

/** 화면은 멈춰 있고 다음 사진이 다섯 줄기로 떨어져 덮는다. 문장은 위에서 밀고 내려온다. 움직임 줄이기를 켜면 네 장면을 그냥 세로로 놓는다 */
function Beliefs() {
  const track = useRef<HTMLDivElement | null>(null);
  const [still] = useState(prefersReducedMotion);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const el = track.current;
    if (!el || still) return;
    const photos = Array.from(el.querySelectorAll<HTMLElement>('.wb__photo'));
    const imgs = photos.map((x) => x.querySelector<HTMLElement>('.wb__pic')!);
    const draw = (px: number) => {
      const t = px / (window.innerHeight * SCENE);
      const r = photos.map((_, k) => (k === 0 ? 1 : clamp01((t - (k - 1) - 0.35) / 0.6)));
      photos.forEach((ph, k) => {
        ph.style.clipPath = strips(r[k], ORDERS[k % ORDERS.length]);
        // 떨어지는 사진은 가까이서 멀어지고, 덮이는 사진은 아래로 밀린다
        imgs[k].style.transform = `translateY(${(r[k + 1] ?? 0) * 7}%) scale(${1.16 - r[k] * 0.16 + (r[k + 1] ?? 0) * 0.14})`;
      });
      setNow(r.filter((v) => v > 0.5).length - 1);
    };
    const st = ScrollTrigger.create({ trigger: el, start: () => `top ${parseFloat(getComputedStyle(el.querySelector('.wb__pin')!).top) || 0}px`, end: 'bottom bottom', onUpdate: (x) => draw(x.scroll() - x.start), onRefresh: (x) => draw(x.scroll() - x.start) });
    draw(st.scroll() - st.start);
    return () => st.kill();
  }, [still]);
  return (
    <section className={`wb ${still ? 'is-still' : ''}`}>
      <div className="wrap wb__head"><Statement className="hd2" lines={['What we', 'believe']} /></div>
      <div className="wb__track" ref={track} style={still ? undefined : { height: `calc(${100 + (PHILOSOPHY.length - 0.6) * SCENE * 100}svh - var(--header-h))` }}>
        <div className="wb__pin">
          {PHILOSOPHY.map((it, i) => (
            <article className={`wb__scene ${still || i === now ? 'is-on' : i < now ? 'is-past' : ''}`} key={it.img}>
              {/* 사진은 자르지 않고 전부 보이고, 남는 자리는 같은 사진을 흐리게 이어 채운다 */}
              <div className="wb__photo"><div className="wb__pic"><img className="wb__fill" src={it.img.replace('.webp', '-blur.webp')} alt="" /><img className="wb__full" src={it.img} alt="" /></div></div>
              <div className="wb__say">
                <h3 className="wb__t">{it.t.map((l) => <span key={l}><i>{l} </i></span>)}</h3>
              </div>
              <div className="wb__d">{it.d.map((lines) => <p key={lines[0]}>{lines.map((l) => <span key={l}>{l} </span>)}</p>)}</div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- 5. Founder ---------------- */
const LETTER = [
  '안녕하십니까, 저희 팀을 소개해 드릴 수 있어 영광입니다.',
  '열 살, 처음 광고라는 세계를 알게 되었습니다. 잠들기 직전 떠오른 아이디어 하나에 가슴이 뛰어 밤을 지새우던 소년은 그때부터 줄곧 한 가지 질문을 품고 살아왔습니다. “어떻게 하면 사람들의 마음을 움직일 수 있을까?”',
  '열아홉 살, 그 질문에 처음으로 답해 보았습니다. 직접 기획한 첫 옥외광고가 검색량을 집계 최고치로 끌어올린 것입니다. 아이디어 하나가 실제로 사람들의 행동을 바꾸는 순간을 목격했고, 지금까지 저는 그 창의력이 가진 힘을 확신하며 살아오고 있습니다.',
  'IMBY는 그 확신에서 출발했습니다. 그리고 저희는 좋은 크리에이티브에는 반드시 ‘그래야만 하는 이유’가 있다고 믿습니다. 잘 만든 제품 디자인에 이유 없는 선이 하나도 없듯, 매체를 고르는 이유부터 카피 한 줄을 쓰는 이유까지, 모든 요소에 당위성을 쌓아 올려 논리적으로 정답에 가까운 크리에이티브를 찾아갑니다. 저희는 이것을 ‘렐러번스(Relevance)’라고 부릅니다.',
  '브랜드가 가진 고민을 저희의 고민처럼 붙잡고, ‘왜 꼭 이것이어야 하는가’에 답할 수 있을 때까지 머리를 맞댑니다.',
  '저희는 일을 받아 처리하는 곳에 머물고 싶지 않습니다. 같은 테이블에 앉아 함께 고민하고, 함께 웃고, 결과 앞에서 함께 기뻐하는 진짜 파트너가 되고 싶습니다.',
];

/* ---------------- 5. Greetings — 대표 편지. 스크롤에 맞춰 한 문단씩 떠오른다 ---------------- */
function Founder() {
  return (
    <section className="nl wrap">
      <h2 className="nl__title">Greetings</h2>
      <div className="nl__list">
        <div className="nl__item nl__item--letter">
          <div className="nl__body gl">
            {LETTER.map((p, i) => (
              <Rv as="p" key={i} className={`gl__p ${i === 0 ? 'gl__p--first' : ''}`} delay={i === 0 ? 0 : 80}>{p}</Rv>
            ))}
            <Rv as="p" className="gl__sign" delay={120}>이주헌 드림</Rv>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 6. NOW HIRING ---------------- */
function Hiring() {
  const { data } = useOpenings();
  return (
    <section className="nh wrap">
      <h2 className="nh__big">Join the<br />backyard</h2>
      <div className="nh__side">
        <p className="nh__d"><span>무엇을 만들지보다 무엇을 말할지 먼저 묻는 사람을 찾습니다. </span><span>그 답을 끝까지 직접 만들어 볼 사람이라면, 연차와 직무는 그다음입니다.</span></p>
        <ul className="nh__list">
          {data.length > 0 ? data.map((o) => (
            <li key={o.id}><span>{[o.title, o.experience, 'Open'].filter(Boolean).join(' / ')}</span><Link to={`/contact/join?role=${encodeURIComponent(o.title)}`}>Apply</Link></li>
          )) : (
            <>
              <li><span>상시 지원 / 포트폴리오 / Open</span><Link to="/contact/join">Apply</Link></li>
              <li><span>커피챗 / 합류 고민 / Open</span><Link to="/contact/coffee-chat">Coffee Chat</Link></li>
            </>
          )}
        </ul>
      </div>
    </section>
  );
}

export default function About() {
  useDocTitle('About — IMBY', 'In My BackYard, 가장 가까운 곳에서 가장 멀리 가는 생각을 찾는 크리에이티브 & 인사이트 에이전시.');
  const { hash } = useLocation();
  useEffect(() => { const t = window.setTimeout(() => ScrollTrigger.refresh(), 300); return () => window.clearTimeout(t); }, []);
  // /about#team 처럼 들어오면 해당 섹션으로
  useEffect(() => {
    if (!hash) return;
    const t = window.setTimeout(() => document.querySelector(hash)?.scrollIntoView({ block: 'start' }), 450);
    return () => window.clearTimeout(t);
  }, [hash]);
  return (
    <>
      <Hero />
      <Beliefs />
      <TeamMembers />
      <Founder />
      <Hiring />
    </>
  );
}
