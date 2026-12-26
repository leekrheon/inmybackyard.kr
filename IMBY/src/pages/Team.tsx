import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useLang } from '../lib/i18n';
import { useTeam } from '../lib/data';
import { Rv } from '../components/Reveal';
import { prefersReducedMotion } from '../lib/motion';

/** 화면에 들어오면 자판을 치듯 한 글자씩 써진다. 아직 안 쓴 글자도 자리는 차지해 줄이 흔들리지 않는다 */
function TypedTitle({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [n, setN] = useState(() => (prefersReducedMotion() ? text.length : 0));
  const [go, setGo] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setGo(true); io.disconnect(); } }, { threshold: 1, rootMargin: '0px 0px -12% 0px' });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!go || n >= text.length) return;
    const id = window.setTimeout(() => setN(n + 1), n === 0 ? 200 : text[n - 1] === ' ' ? 110 : 45 + Math.random() * 45);
    return () => window.clearTimeout(id);
  }, [go, n, text]);
  return (
    <h2 ref={ref} className="mb__title" aria-label={text}>
      <span aria-hidden="true">{text.slice(0, n)}{go && n < text.length && <b className="mb__caret" />}<span className="mb__rest">{text.slice(n)}</span></span>
    </h2>
  );
}

/** 팀캔디드 Members 카드 — About 안의 Team 섹션으로 쓰인다 */
export function TeamMembers() {
  const { data } = useTeam();
  const { t } = useLang();
  return (
    <section className="mb wrap" id="team">
      <div className="mb__head">
        <TypedTitle text="One team for One brain" />
        <Rv as="p" className="mb__sub" delay={260}>{t('최고의 크리에이티브를 위한 팀을 소개합니다.', 'Meet the team behind the work.')}</Rv>
      </div>
      {/* 대표 2명은 윗줄, 나머지 3명은 아랫줄 */}
      {[data.slice(0, 2), data.slice(2)].map((row, r) => (
        <ul className="mb__grid" key={r}>
          {row.map((m, i) => (
            <Rv as="li" key={m.id} delay={i * 60}>
              <a className="mb__card" href={m.link_url ?? undefined}>
                <div className="mb__photo">{m.photo_url && <img src={m.photo_url} alt={t(`${m.name} 프로필 사진`, `${m.name_en || m.name}`)} />}</div>
                <p className="mb__name">{t(m.name, m.name_en || m.name)}</p>
                <p className="mb__role">{m.role}</p>
                {m.education && <p className="mb__edu">{m.education}</p>}
                {m.career && m.career.length > 0 && (
                  <ul className="mb__career">{m.career.map((c) => <li key={c}>{c}</li>)}</ul>
                )}
              </a>
            </Rv>
          ))}
        </ul>
      ))}
    </section>
  );
}

/** 예전 /team 주소는 About의 Team 섹션으로 보낸다 */
export default function Team() {
  return <Navigate to="/about#team" replace />;
}
