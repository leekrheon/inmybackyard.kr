import { Link } from 'react-router-dom';
import type { Project } from '../lib/supabase';
import { Rv } from './Reveal';

const Arrow = () => <svg viewBox="0 0 22 22" aria-hidden="true"><path d="M6 16 16 6M7.5 6H16v8.5" /></svg>;

/** Work 목록: 다섯 번째마다 한 장을 가로로 꽉 채우고, 그 사이는 두 장씩 나란히.
 *  마우스를 올리면 사진이 어두워지며 클라이언트 로고가 뜨고, 화살표가 한 칸 밀려 나간다. */
export default function WorkPairs({ items }: { items: Project[] }) {
  return (
    <ul className="wp">
      {items.map((p, i) => {
        // 마지막에 한 장만 남으면 그것도 가로로 채워 빈칸을 없앤다
        const wide = i % 5 === 0 || (i === items.length - 1 && i % 5 % 2 === 1);
        const src = (wide ? p.cover_url ?? p.thumbnail_url : p.thumbnail_url ?? p.cover_url) ?? '';
        const tags = [p.year, ...(p.services ?? []).slice(0, 3)].filter(Boolean).join(' · ');
        return (
          <Rv as="li" key={`${p.slug}-${wide}`} className={wide ? 'is-wide' : ''}>
            <Link to={`/work/${p.slug}`} className="wp__card">
              <div className="wp__img">
                {src && <img src={src} alt="" loading={i < 3 ? 'eager' : 'lazy'} />}
                {p.client_logo_url && <img className="wp__logo" src={p.client_logo_url} alt="" />}
              </div>
              <div className="wp__meta">
                <p className="wp__t">{p.client && <span>{p.client}</span>}{p.title}</p>
                <span className="wp__go"><Arrow /><Arrow /></span>
                {tags && <p className="wp__tags">{tags}</p>}
              </div>
            </Link>
          </Rv>
        );
      })}
    </ul>
  );
}
