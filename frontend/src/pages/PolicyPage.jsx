import { Link } from 'react-router'
import PageHeader from '../components/common/PageHeader.jsx'
import { CONTACT_EMAIL } from '../config.js'
import './PolicyPage.css'

const EFFECTIVE_DATE = '2026년 11월 28일'

function Contact() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
}

export function PrivacyPage() {
  return (
    <>
      <title>개인정보처리방침 | JBNU Dormi</title>
      <PageHeader title="개인정보처리방침" lead={`시행일 ${EFFECTIVE_DATE}`} />
      <article className="container policy">
        <p>
          JBNU Dormi(이하 “서비스”)은 이용자의 개인정보를 꼭 필요한 만큼만 처리하며, 「개인정보 보호법」을
          지킵니다. 서비스는 전북대학교 공식 서비스가 아닌 개인이 운영하는 비영리 서비스입니다.
        </p>

        <h2>1. 처리하는 개인정보</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">구분</th>
              <th scope="col">항목</th>
              <th scope="col">언제</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>환산점수 계산</td>
              <td>단과대학, 성별, 학점, 거리점수, 환산점수, 접속 IP 를 알아볼 수 없게 바꾼 값(IP 키)</td>
              <td>단과대학·성별·학점·주소지를 입력해 환산점수가 계산될 때 (주소·상벌점·IP 주소 자체는 저장하지 않음)</td>
            </tr>
            <tr>
              <td>합격률 예측</td>
              <td>단과대학, 성별, 학점, 상점·벌점, 주소지(시·군·구)</td>
              <td>환산점수 입력을 모두 마쳐 합격률이 자동으로 계산될 때</td>
            </tr>
            <tr>
              <td>공지 키워드 알림 (선택)</td>
              <td>알림을 켠 기기의 브라우저 푸시 주소와 암호화 키, 등록한 키워드, 마지막으로 알림을 보낸 시각</td>
              <td>공지사항에서 [키워드 알림 받기]로 켤 때 (로그인 없이 기기마다 저장하고, 새 공지 알림을 보내는 데만 사용)</td>
            </tr>
            <tr>
              <td>운영자 로그인</td>
              <td>이메일 주소, 구글 계정 이름, 구글 계정 식별자</td>
              <td>운영자가 관리자 페이지에 로그인할 때 (일반 이용자는 로그인하지 않고 이용)</td>
            </tr>
          </tbody>
        </table>
        <p>서비스는 회원 가입이나 로그인 없이 이용하며, 위 기록은 누가 입력했는지 알 수 없는 형태로만 남습니다.</p>

        <h2>2. 이용 목적</h2>
        <ul>
          <li>환산점수 · 합격률 예측 결과 제공</li>
          <li>예측 모델 개선과 이용 통계 분석 (IP 키는 같은 사람이 여러 번 계산한 기록을 한 번으로 세는 데만 사용)</li>
          <li>공지 키워드 알림: 새 공지 제목에 등록한 키워드가 있을 때 그 기기로 알림 보내기</li>
          <li>관리자 페이지 접근 권한 확인</li>
        </ul>

        <h2>3. 종료한 기능의 정보</h2>
        <p>
          룸메이트 찾기(내 정보 · 게시글 · 룸메 신청 대화 · 차단 · 신고), 채팅 알림, 맞춤 룸메 알림, 합격 결과 제보는 {EFFECTIVE_DATE}에 종료했습니다.
          이 기능들에서 이전에 저장된 정보는 더 이상 새로 받거나 다른 이용자에게 보여 주지 않으며, 정리할 때까지 운영자만 접근할 수 있는 상태로
          보관합니다. 본인 정보의 삭제를 원하면 아래 문의처로 요청해 주세요. 지체 없이 파기합니다.
        </p>

        <h2>4. 보유 기간과 파기</h2>
        <ul>
          <li>환산점수 계산·합격률 예측 기록: 누구의 입력인지 알 수 없는 형태로 저장되며, 모델 개선이 끝나면 파기합니다.</li>
          <li>공지 키워드 알림: [알림 끄기]를 누르면 바로 삭제하고, 브라우저 · 휴대폰 설정에서 알림을 끄거나 앱을 지우면 다음 발송 때 삭제합니다.</li>
          <li>운영자 로그인 정보와 운영 기록: 서비스 운영에 필요한 동안 보관합니다.</li>
        </ul>

        <h2>5. 제3자 제공</h2>
        <p>개인정보를 제3자에게 제공하거나 판매하지 않습니다. 광고·분석용 추적 도구도 사용하지 않습니다.</p>

        <h2>6. 처리 위탁과 국외 이전</h2>
        <p>서비스 운영을 위해 아래 클라우드 서비스를 이용하며, 데이터가 국외 서버에 저장될 수 있습니다.</p>
        <table>
          <thead>
            <tr>
              <th scope="col">업체</th>
              <th scope="col">위탁 업무</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Supabase</td>
              <td>데이터베이스, 운영자 로그인 처리</td>
            </tr>
            <tr>
              <td>Google</td>
              <td>운영자 구글 계정 로그인</td>
            </tr>
            <tr>
              <td>Render</td>
              <td>합격률 예측 · 공지 확인 · 알림 발송 서버 운영</td>
            </tr>
            <tr>
              <td>브라우저 푸시 서비스 (Google · Apple · Mozilla 등)</td>
              <td>키워드 알림을 켠 기기로 알림 전달 (알림 내용은 암호화되어 전달)</td>
            </tr>
            <tr>
              <td>Vercel</td>
              <td>웹사이트 호스팅</td>
            </tr>
          </tbody>
        </table>

        <h2>7. 브라우저 저장소</h2>
        <p>
          화면 설정(테마 등)과 안내 확인 여부를 기억하기 위해 브라우저 저장소(localStorage, sessionStorage)를
          사용합니다. 브라우저 설정에서 언제든 지울 수 있습니다.
        </p>

        <h2>8. 이용자의 권리</h2>
        <p>
          이용자는 개인정보의 열람·정정·삭제·처리 정지를 요청할 수 있습니다. 예전에 룸메이트 찾기 등에 구글 계정으로
          로그인했다면, 구글 계정 설정의 “Google 계정에 액세스할 수 있는 서드 파티 앱”에서 연결을 끊을 수도 있습니다.
        </p>

        <h2>9. 문의</h2>
        <p>
          개인정보 관련 문의와 계정 삭제 요청: <Contact />
        </p>

        <h2>10. 변경</h2>
        <p>이 방침이 바뀌면 이 페이지에 시행일과 함께 공지합니다.</p>

        <p className="policy-foot">
          <Link to="/terms">서비스 약관 보기</Link>
        </p>
      </article>
    </>
  )
}

export function TermsPage() {
  return (
    <>
      <title>서비스 약관 | JBNU Dormi</title>
      <PageHeader title="서비스 약관" lead={`시행일 ${EFFECTIVE_DATE}`} />
      <article className="container policy">
        <h2>1. 서비스 소개</h2>
        <p>
          JBNU Dormi(이하 “서비스”)은 전북대학교 생활관 안내, 환산점수 계산, 호관별 합격률 예측을
          제공하는 개인 운영 비영리 서비스입니다. <strong>전북대학교 공식 서비스가 아닙니다.</strong>
        </p>

        <h2>2. 예측 결과</h2>
        <p>
          환산점수와 합격률은 공개된 선발 기준과 과거 자료로 계산한 <strong>참고용</strong> 정보입니다. 실제 선발
          결과와 다를 수 있으며, 서비스는 이를 근거로 한 결정에 책임을 지지 않습니다. 정확한 선발 기준은 전북대학교
          생활관 공지사항을 확인하세요.
        </p>

        <h2>3. 서비스 변경과 중단</h2>
        <p>
          서비스는 무료로 제공되며, 운영 사정에 따라 기능이 바뀌거나 중단될 수 있습니다. 무료 서버를 사용하므로 첫
          접속이 느리거나 일시적으로 이용할 수 없을 수 있습니다.
        </p>

        <h2>4. 개인정보</h2>
        <p>
          개인정보 처리는 <Link to="/privacy">개인정보처리방침</Link>을 따릅니다.
        </p>

        <h2>5. 문의</h2>
        <p>
          <Contact />
        </p>
      </article>
    </>
  )
}
