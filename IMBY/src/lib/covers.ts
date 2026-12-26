/**
 * 목록에 쓰는 대표 사진 한 장 (3:2 로 잘라 둔 것).
 * 여러 장을 모은 예전 썸네일만 새 사진으로 바꾼다. 관리자 › Work 에서 썸네일을 바꾸면 그 사진이 그대로 쓰인다.
 */
const SINGLE: Record<string, string> = {
  '/media/works/keycap/site-phones.jpg': 'keycap',
  '/media/hackathon-screening-1.jpg': 'screening',
  '/media/works/sns/namu-poster.jpg': 'hackathon',
  '/media/lockin-mock.jpg': 'lockin',
  '/media/works/narrative/event-02.jpg': 'narrative-club',
  '/media/narrative-ooh-1.jpg': 'narrative-ooh',
  '/media/tiro-sagwan-1.jpg': 'tiro',
  '/media/works/nego/bi-guide.jpg': 'nego',
};

export function listCover(p: { thumbnail_url: string | null; cover_url: string | null }) {
  const src = p.thumbnail_url ?? p.cover_url ?? '';
  return SINGLE[src] ? `/media/works/covers/${SINGLE[src]}.webp` : src;
}
