import { Rv } from './Reveal';
import { BrainField } from './LazyGraphic';

/**
 * 홈 — "제작은 무한해졌고, 인사이트는 희소해졌습니다."
 * About의 What we believe 와 같은 레이아웃(왼쪽 고정 헤드라인 · 오른쪽 번호 목록)에,
 * 뇌 · Relevance 와 같은 은색 픽셀 3D 그래픽을 붙였다.
 * 내용: IMBY Team Profile 2026 — Prologue(Tacit Knowledge) · AX System Build.
 */
export const HANDOVER = [
  { t: 'Prompt Playbook', d: '브랜드 톤과 레퍼런스, 금지어를 정리한 프롬프트 설계서' },
  { t: 'Photo & Asset Kit', d: '촬영 원본, 누끼 컷, 로고, 폰트, 컬러 파일' },
  { t: 'MCP Template', d: '사진과 문구만 바꾸면 릴스 한 편이 나오는 템플릿' },
  { t: 'Hand-off Session', d: '프로젝트가 끝난 뒤 직접 콘텐츠를 만들 수 있게 알려드리는 실무 교육' },
];

export const INSIGHT_ITEMS: { n: string; t: string; d: string; fx: string; handover?: boolean }[] = [
  {
    n: '말보다 깊은 암묵지', // 왼쪽 목록에 쓰는 명사형 이름
    t: '우리는 말할 수 있는 것보다\n더 많이 알고 있다',
    d: 'AI는 글로 남은 것을 배웁니다. 현장 분위기나 사람들 표정처럼 글로 적히지 않은 건 프롬프트로 검색해도 나오지 않습니다. 저희는 거기서 광고의 실마리를 찾습니다.',
    fx: '/media/fx-iceberg.png',
  },
  {
    n: 'AI가 바꾸지 못한 최초의 입력값',
    t: 'AI가 바꾸지 못한 것,\n최초의 입력값',
    d: '카피나 이미지, 영상 시안은 이제 몇 분이면 나옵니다. 다들 같은 AI를 쓰니 결과물도 비슷해지고, 차이는 처음에 무엇을 넣느냐에서 생깁니다. 그래서 저희는 할 말부터 정하고, 그걸 브리프와 프롬프트에 옮겨 적습니다.',
    fx: '/media/fx-pen.png',
  },
  {
    n: '스스로 굴러가는 시스템',
    t: '프로젝트가 끝나도\n계속 쓸 수 있는 시스템을 드립니다',
    d: '반복되는 제작은 시스템으로 만들어 넘겨드립니다. 사진과 문구만 바꾸면 브랜드에서 직접 콘텐츠를 만들 수 있습니다. 저희는 그렇게 아낀 시간을 인사이트와 기획에 씁니다.',
    fx: '/media/fx-gears.png',
    handover: true,
  },
  {
    n: '기획한 사람의 직접 제작',
    t: '기획한 사람이\n끝까지 직접 만듭니다',
    d: '무엇을 말할지 정한 사람이 카피를 쓰고 디자인과 영상도 만듭니다. 여러 사람을 거치다 처음 생각이 흐려지는 일이 없게 하려는 겁니다. 외부 파트너와 함께할 때도 방향을 잡고 마무리하는 일은 저희가 합니다.',
    fx: '/media/fx-mobius.png',
  },
];

export default function InsightSystem() {
  return (
    <section className="nl ins wrap">
      <div className="ins__head">
        <h2 className="nl__title">제작은 무한해졌고,<br />인사이트는 희소해졌습니다.</h2>
      </div>
      <ol className="nl__list">
        {INSIGHT_ITEMS.map((it, i) => (
          <Rv as="li" key={it.fx} className="nl__item">
            <span className="nl__no tnum">{String(i + 1).padStart(2, '0')}</span>
            <div className="nl__body">
              <h3 className="nl__t">{it.t.split('\n').map((l, k) => <span key={k}>{l}{k === 0 && <br />}</span>)}</h3>
              <p className="nl__d">{it.d}</p>
              {it.handover && (
                <ul className="ins__hand">
                  {HANDOVER.map((h, k) => (
                    <li key={h.t}><span className="tnum">0{k + 1}</span><strong>{h.t}</strong><em>{h.d}</em></li>
                  ))}
                </ul>
              )}
              <div className="nl__fx">
                <BrainField src={it.fx} mode="image" grid={300} fit tilt={0.7} dissolve={false} />
              </div>
            </div>
          </Rv>
        ))}
      </ol>
    </section>
  );
}
