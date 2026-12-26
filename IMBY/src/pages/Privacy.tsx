import type { ReactNode } from 'react';
import { PageTitle } from '../components/Titles';
import { COMPANY as C } from '../lib/company';
import { useDocTitle } from '../lib/useDocTitle';

const Table = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <div className="pv__scroll">
    <table>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

/** 실제로 받는 항목(contact_messages · coffee_chats)과 쓰는 서비스에 맞춘 내용. 폼 항목이나 서비스를 바꾸면 여기도 고친다. */
const SECTIONS: { h: string; body: ReactNode }[] = [
  { h: '처리 목적, 항목, 보유 기간', body: (
    <>
      <p>아래 정보를 동의를 받아 수집하며, 적힌 목적으로만 씁니다.</p>
      <Table head={['구분', '필수 항목', '선택 항목', '목적', '보유 기간']} rows={[
        ['프로젝트 문의', '이름, 이메일, 문의 내용', '회사·브랜드, 연락처, 관심 분야, 예산, 일정', '문의 확인과 회신', '문의 처리 후 1년'],
        ['커피챗 신청', '이름, 이메일, 메뉴, 방식, 가능한 시간', '연락처, 소속, 남긴 말', '일정 조율과 연락', '문의 처리 후 1년'],
        ['팀 합류 지원', '이름, 이메일, 소개', '연락처, 하고 싶은 일, 포트폴리오 링크', '지원 검토와 회신', '검토 종료 후 1년'],
      ]} />
      <p>동의하지 않을 수 있습니다. 다만 필수 항목에 동의하지 않으면 해당 문의나 신청을 접수할 수 없습니다.</p>
      <p>Lab에서 진행하는 연구에 참여할 때는 수집 항목과 보유 기간을 참여 전 별도 동의 화면에서 안내합니다.</p>
    </>
  ) },
  { h: '파기 절차와 방법', body: <p>보유 기간이 지나거나 목적을 이룬 개인정보는 지체 없이 파기합니다. 전자 파일은 복구할 수 없도록 삭제합니다. 법령에 따라 보관해야 하는 정보는 그 기간 동안 따로 보관합니다.</p> },
  { h: '제3자 제공', body: <p>개인정보를 제3자에게 제공하지 않습니다. 정보주체가 동의하거나 법률에 특별한 규정이 있는 경우는 예외입니다.</p> },
  { h: '처리 위탁과 국외 이전', body: (
    <>
      <p>사이트 운영을 위해 아래와 같이 처리를 맡기고 있으며, 서버가 국외에 있어 개인정보가 국외에 보관됩니다.</p>
      <Table head={['받는 곳', '맡긴 일', '항목', '국가', '시기와 방법', '보유 기간']} rows={[
        [<>Supabase, Inc.<br /><a href="mailto:privacy@supabase.io">privacy@supabase.io</a></>, '데이터베이스 운영', '1항에서 수집한 항목', '일본(도쿄)', '폼을 보낼 때 암호화 통신으로 전송', '1항의 보유 기간'],
        [<>Vercel Inc.<br /><a href="mailto:privacy@vercel.com">privacy@vercel.com</a></>, '웹사이트 호스팅', '접속 IP, 브라우저 정보, 접속 기록', '미국 등', '사이트에 접속할 때 자동 전송', '각 사의 보관 정책에 따름'],
      ]} />
      <p>국외 이전을 원하지 않으면 폼을 보내지 않고 이메일로 문의할 수 있습니다. 이 경우 폼을 통한 접수는 이용할 수 없습니다.</p>
    </>
  ) },
  { h: '안전성 확보 조치', body: <p>개인정보는 암호화된 통신으로 전송되고, 접수된 내용은 권한을 받은 관리자만 로그인해 볼 수 있습니다.</p> },
  { h: '자동 수집 장치', body: <p>광고나 방문 분석용 쿠키를 쓰지 않습니다. 언어 설정, 화면에 그린 메모와 메모에 적은 메일 주소는 방문자의 브라우저 저장소에만 남고 IMBY로 전송되지 않습니다. 브라우저 설정에서 사이트 데이터를 지우면 함께 삭제됩니다.</p> },
  { h: '정보주체의 권리', body: <p>언제든지 개인정보의 열람, 정정, 삭제, 처리 정지를 요구하거나 동의를 철회할 수 있습니다. <a href={`mailto:${C.email}`}>{C.email}</a>로 요청하면 본인 또는 정당한 대리인인지 확인한 뒤 지체 없이 처리합니다.</p> },
  { h: '개인정보 보호책임자', body: <p>{C.ceo} (대표)<br /><a href={`mailto:${C.email}`}>{C.email}</a></p> },
  { h: '권익 침해 구제', body: (
    <ul>
      <li>개인정보분쟁조정위원회 1833-6972 <a href="https://www.kopico.go.kr" target="_blank" rel="noreferrer">kopico.go.kr</a></li>
      <li>개인정보침해신고센터 118 <a href="https://privacy.kisa.or.kr" target="_blank" rel="noreferrer">privacy.kisa.or.kr</a></li>
      <li>대검찰청 1301 <a href="https://www.spo.go.kr" target="_blank" rel="noreferrer">spo.go.kr</a></li>
      <li>경찰청 182 <a href="https://ecrm.police.go.kr" target="_blank" rel="noreferrer">ecrm.police.go.kr</a></li>
    </ul>
  ) },
  { h: '처리방침의 변경', body: <p>이 처리방침은 2026년 12월 26일부터 적용합니다. 내용이 바뀌면 이 페이지에서 알립니다.</p> },
];

export default function Privacy() {
  useDocTitle('개인정보 처리방침 — IMBY', 'IMBY 개인정보 처리방침');
  return (
    <>
      <PageTitle>개인정보 처리방침</PageTitle>
      <article className="pv wrap" lang="ko">
        <p className="pv__lead">{C.name}(이하 ‘IMBY’)는 개인정보 보호법에 따라 정보주체의 개인정보를 보호하고, 관련한 고충을 신속하게 처리하기 위해 다음과 같이 처리방침을 공개합니다.</p>
        <ol>
          {SECTIONS.map((s, i) => (
            <li key={s.h}>
              <h2><span className="tnum">{i + 1}</span>{s.h}</h2>
              <div>{s.body}</div>
            </li>
          ))}
        </ol>
      </article>
    </>
  );
}
