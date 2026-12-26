import { Link } from 'react-router-dom';
import type { Project } from '../lib/supabase';
import { listCover } from '../lib/covers';
import { Rv } from './Reveal';

/** Work 목록: 같은 크기로 세 장씩. 올리면 사진이 어두워지고 클라이언트 로고가 뜬다. */
export default function WorkPairs({ items }: { items: Project[] }) {
  return (
    <ul className="wp">
      {items.map((p, i) => {
        const src = listCover(p);
        const tags = (p.services ?? []).slice(0, 3).join(' · ');
        return (
          <Rv as="li" key={p.slug} delay={(i % 3) * 70}>
            <Link to={`/work/${p.slug}`} className="wp__card">
              <div className="wp__img">
                {src && <img src={src} alt="" loading={i < 6 ? 'eager' : 'lazy'} />}
                {p.client_logo_url && <img className="wp__logo" src={p.client_logo_url} alt="" />}
              </div>
              <p className="wp__m"><b>{p.client}</b><span>{tags}</span></p>
              <p className="wp__t">{p.title}</p>
            </Link>
          </Rv>
        );
      })}
    </ul>
  );
}
