# JBNU Dormi — 전북대 생활관 안내 · 합격 예측

전북대학교 **생활관 안내**(홈, 호관 소개 · 생활관비 · 식단)와, 생활관 선발 기준으로 **환산점수**를 계산하고(`/predict`) Colab 에서 학습한 딥러닝 모델로 **호실 유형별 합격률**(예: 창의관 1인실)을 예측하는 웹 서비스입니다.

```
 브라우저 ──▶ Vercel (React + Vite)  ──HTTPS──▶  Render (FastAPI + ONNX 모델)  ──▶  Supabase (Postgres)
                  │                                    ▲
                  └── 생활관 목록 읽기 (publishable 키) ─┘── UptimeRobot 이 5분마다 /health 호출 (콜드 스타트 방지)
```

| 역할 | 기술 | 위치 |
| --- | --- | --- |
| 프론트엔드 | React 19, React Router, Vite | `frontend/` → Vercel |
| 백엔드 API | FastAPI, onnxruntime | `backend/` → Render (무료 플랜) |
| 데이터베이스 | Supabase (Postgres + RLS) | `supabase/migrations/` |
| 서버 깨우기 | UptimeRobot | `/health` 모니터링 |

## 폴더 구조

```
JBNU_dormitory_sys/
├── frontend/                      React 앱 (Vercel 루트 디렉터리)
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/            Header, Footer, Layout
│   │   │   ├── predict/           ScoreInputTable(입력 표), RegionSelect(주소 드롭다운), ScoreFormula(수식), PredictionResult
│   │   │   └── common/            아이콘, 워드마크 로고, PageHeader
│   │   ├── pages/                 DormsPage(홈 = 생활관 안내), PredictPage(환산점수 계산 · 예측), MyPage(설정), AdminPage, NotFoundPage
│   │   ├── lib/                   score.js(환산점수), api.js(백엔드), supabase.js, dormitories.js
│   │   ├── hooks/                 useRegions(행정구역 지연 로딩), useServerWarmup(콜드 스타트 깨우기)
│   │   ├── data/                  regions.json(자동 생성), colleges.js, dormitories.js
│   │   └── styles/global.css      디자인 토큰(라이트/다크), 공통 스타일
│   ├── vercel.json                SPA 라우팅 rewrite
│   └── .env.example
├── backend/                       FastAPI (Render 루트 디렉터리)
│   ├── app/
│   │   ├── main.py                앱 생성, CORS, 한국어 422 메시지
│   │   ├── config.py              환경변수
│   │   ├── schemas.py             요청/응답 스키마 (학점 1.0~4.5, 상·벌점 0~99 검증)
│   │   ├── colleges.py            단과대학 code 목록
│   │   ├── dormitories.py         호실 유형(예측 단위)·지원 자격
│   │   ├── routers/               /health, /api/v1/predict
│   │   ├── services/              scoring.py(환산점수), predictor.py(ONNX/임시 예측), supabase_client.py
│   │   └── data/distance_scores.json   (자동 생성)
│   ├── models/                    ← Colab 모델(model.onnx + model_meta.json)을 넣는 곳
│   ├── tests/
│   └── requirements.txt
├── supabase/migrations/           테이블 + RLS + 초기 데이터 SQL
├── scripts/build_regions.py       행정구역·거리점수 데이터 생성기
├── data/                          거리점수 원본 표(CSV) + 설명
└── render.yaml                    Render Blueprint
```

## 환산점수 계산 방법

```
환산점수 = ((학점 + (상점 × 0.009 − 벌점 × 0.009)) / 4.5 × 90) + 거리점수(5 ~ 10점)
```

- 학점: 1.0 ~ 4.5, 소수 둘째 자리까지 · 상점/벌점: 0 ~ 99 정수 (범위를 벗어난 입력은 막고 안내 문구 표시)
- 최종 점수는 소수점 셋째 자리에서 반올림
- **거리점수**: [2026.1.1. 기준] PC 카카오맵 → 길찾기 → 거리우선(실시간 정보 미포함),
  출발지 전북대학교 생활관 관리동 → 도착지 학생 주소의 **시·군·구청**, 20km마다 0.25점 (5 ~ 10점)
  (전북대 생활관 「2026학년도 선발기준 거리 데이터」 251개 시·군·구 표를 그대로 사용 — [data/README.md](data/README.md))
- 주소지는 **시/도 → 시/군/구** 2단 드롭다운이고, 이 표에 있는 지역만 나옵니다. 시/도를 고르기 전에는 시/군/구가 비활성화됩니다.

계산 로직은 프론트엔드(`frontend/src/lib/score.js`, 입력 즉시 표시)와 백엔드(`backend/app/services/scoring.py`, 예측에 사용) 두 곳에 있습니다. 규칙이 바뀌면 둘 다 수정하세요.

## 로컬에서 실행하기

필요한 것: Node.js 22.22 이상, Python 3.12 이상

### 1. 백엔드

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env            # macOS/Linux: cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

- API 문서: <http://localhost:8000/docs>
- 테스트: `pytest`

### 2. 프론트엔드

```bash
cd frontend
npm install
copy .env.example .env.local      # macOS/Linux: cp .env.example .env.local
npm run dev
```

<http://localhost:5173> 접속. 백엔드가 꺼져 있으면 환산점수 입력을 모두 마쳤을 때 합격률 칸에 "서버에 연결할 수 없습니다" 안내가 나옵니다.

## 딥러닝 모델 연결

1. Colab 에서 학습한 모델을 **ONNX** 로 내보냅니다. (Render 무료 플랜 메모리 512MB 에 TensorFlow/PyTorch 는 무겁습니다)
2. `backend/models/model.onnx`, `backend/models/model_meta.json` 두 파일을 넣습니다.
3. 서버를 재시작하면 자동으로 모델을 사용합니다. (`/health` 응답의 `model.mode` 가 `"model"`)

내보내기 코드와 `model_meta.json` 형식은 [backend/models/README.md](backend/models/README.md) 에 있습니다.
모델이 없으면 임시 기준점으로 계산하는 **임시 예측기**가 동작하고, 화면에 "임시 예측 (모델 연결 전)" 배지가 붙습니다.

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET`, `HEAD` | `/health` | 상태 확인 (UptimeRobot, Render 헬스체크) |
| `POST` | `/api/v1/predict` | 환산점수 계산 + 호실 유형별 합격 확률 |

```jsonc
// POST /api/v1/predict
{ "collegeCode": "engineering", "gpa": 3.85, "merit": 2, "demerit": 0, "sidoCode": "11", "sigunguCode": "11110" }

// 200 OK
{
  "score": { "gradeScore": 77.36, "distanceScore": 7.5, "convertedScore": 84.86, "distanceKm": 208.0, "regionName": "서울특별시 종로구" },
  "collegeName": "공과대학",
  "predictions": [{ "code": "changui_1", "name": "창의관 1인실", "dormitory": "창의관", "roomType": "1인실", "type": "D", "genders": ["남", "여"], "probability": 0.2599 }, ...],
  "notice": null,   // 특성화캠퍼스 대상 단과대학이면 안내 문구, predictions 는 빈 배열
  "model": { "mode": "baseline", "version": "baseline-v1" }
}
```

## 배포 순서

### ① Supabase — 데이터베이스

1. <https://supabase.com> 에서 프로젝트 생성 (Region: Northeast Asia (Seoul))
2. **SQL Editor** 에서 `supabase/migrations/` 의 파일을 이름 순서대로 실행
   (`20260926000000_init.sql` → `20260927000000_roommates.sql` → `20260928000000_roommates_public_read.sql` → `20260929000000_score_submissions.sql` → `20260930000000_admission_reports.sql` → `20261001000000_roommate_comments.sql` → `20261002000000_roommate_profiles.sql` → `20261003000000_prediction_logs_emd_optional.sql` → `20261004000000_official_2026_and_comment_profiles.sql` → `20261005000000_roommate_semester.sql` → `20261006000000_roommate_requests.sql` → `20261007000000_roommate_blocks_replies.sql` → `20261008000000_roommate_reports.sql` → `20261009000000_prediction_logs_gender.sql` → `20261010000000_admin.sql` → `20261011000000_request_guard.sql` → `20261012000000_score_gender_gpa_stats.sql` → `20261013000000_site_settings.sql` → `20261014000000_checklist_v5.sql` → `20261015000000_roommate_match_sort.sql` → `20261016000000_roommate_recruit_semester.sql` → `20261017000000_admission_distance_score.sql` → `20261018000000_score_client_key.sql` → `20261019000000_match_seat_different.sql` → `20261020000000_roommate_chat.sql` → `20261021000000_roommate_chat_actions.sql` → `20261022000000_roommate_chat_leave.sql` → `20261023000000_roommate_chat_keep_on_post_delete.sql` → `20261024000000_chat_push.sql` → `20261025000000_chat_push_first_message.sql` → `20261026000000_roommate_posts_public_read.sql` → `20261027000000_roommate_room_type.sql` → `20261028000000_roommate_chat_quiet_leave.sql` → `20261029000000_roommate_post_room.sql` → `20261030000000_roommate_alerts.sql` → `20261031000000_admin_first_scores.sql` → `20261101000000_notice_alerts.sql` → `20261202000000_notices_table.sql`)
   (룸메이트 찾기 · 채팅 · 합격 결과 제보는 없앴지만, 관리자 함수들이 그 테이블을 참조하므로 마이그레이션은 그대로 순서대로 실행합니다. 테이블은 비어 있거나 예전 데이터만 남고 화면에서는 쓰지 않습니다.)
3. **Project Settings → API Keys** 에서 확인
   - Project URL
   - publishable 키 (`sb_publishable_...`) → 프론트엔드용
   - secret 키 (`sb_secret_...`) → 백엔드용, **절대 프론트엔드/깃허브에 올리지 않기**

| 테이블 | 용도 | 접근 |
| --- | --- | --- |
| `colleges` | 단과대학 | 누구나 읽기 |
| `dormitories` | 생활관(건물) | 누구나 읽기 |
| `dormitory_rooms` | 호실 유형 = 예측 단위 (창의관 1인실 등) | 누구나 읽기 |
| `room_eligibility` | 호실 유형별 지원 가능 단과대학 | 누구나 읽기 |
| `admission_cutoffs` | 과거 합격선 (모델 학습·검증용) | 누구나 읽기 |
| `prediction_logs` | 예측 요청 기록 | 서버(secret 키)만 |
| `admins` | 관리자 계정 (계정 id) | 직접 접근 불가. `is_admin()` 으로 확인만 |
| `admin_logs` | 관리 기록 (숨김·삭제·정지 등 누가 언제 무엇을) | 관리자 페이지 [기록] 탭 |
| `score_submissions` | 환산점수 계산 기록 (단과대학·성별·학점·거리점수·환산점수, 익명 + IP 를 알아볼 수 없게 바꾼 `client_key`) | 누구나 쓰기만, 조회는 관리자 페이지 [첫 계산]·[학점 통계]·[기록] 탭 |
| `site_settings` | 사이트 설정 (`support_enabled`: 후원 메뉴 켜기/끄기) | 누구나 읽기, 바꾸기는 관리자 페이지 [설정] 탭 (`admin_set_setting`) |

> `roommate_*` · `admission_reports` · `push_subscriptions` 테이블은 없앤 기능(룸메이트 찾기 · 채팅 · 알림 · 합격 결과 제보)의 것으로, 지금은 쓰지 않습니다. 예전 데이터를 지우려면 [종료한 기능](#종료한-기능)을 보세요.

### ② Render — 백엔드

1. 이 저장소를 GitHub 에 올립니다.
2. Render Dashboard → **New → Blueprint** → 저장소 선택 (`render.yaml` 을 자동 인식)
3. 환경변수 입력
   - `ALLOWED_ORIGINS`: 일단 `http://localhost:5173` (③ 이후 Vercel 주소 추가)
   - `SUPABASE_URL`, `SUPABASE_SECRET_KEY`
4. 배포 후 `https://<서비스이름>.onrender.com/health` 가 `{"status":"ok"}` 인지 확인

> 무료 플랜은 15분 동안 요청이 없으면 잠들고, 깨어나는 데 1분 가까이 걸립니다. 그래서 ④ UptimeRobot 을 씁니다.
> 무료 인스턴스 시간은 워크스페이스당 월 750시간이라, 계속 깨워 둘 수 있는 서비스는 1개입니다.

### ③ Vercel — 프론트엔드

1. Vercel → **Add New → Project** → 저장소 선택
2. **Root Directory: `frontend`** (Framework Preset: Vite 자동 인식)
3. Environment Variables
   - `VITE_API_BASE_URL` = `https://<서비스이름>.onrender.com`
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
4. 배포된 주소(예: `https://jbnu-dorm.vercel.app`)를 Render 의 `ALLOWED_ORIGINS` 에 추가
   (프리뷰 배포까지 허용하려면 `ALLOWED_ORIGIN_REGEX` 에 `https://jbnu-dorm-.*\.vercel\.app` 형태로 입력)

### ④ UptimeRobot — 콜드 스타트 방지

1. <https://uptimerobot.com> → **New Monitor**
2. Monitor Type: **HTTP(s)**, URL: `https://<서비스이름>.onrender.com/health`
3. Monitoring Interval: **5 minutes**

`/health` 는 GET/HEAD 모두 받으므로 UptimeRobot 기본 설정 그대로 동작합니다.
`/health` 는 6시간에 한 번 Supabase 를 가볍게 읽기도 합니다. Supabase 무료 프로젝트는 약 1주일 동안 요청이 없으면 일시정지되는데,
UptimeRobot 이 `/health` 를 계속 부르므로 방학처럼 방문자가 없는 기간에도 멈추지 않습니다.
그래도 서버가 잠들어 있을 때를 대비해, 프론트엔드는 사이트에 들어올 때 `/health` 를 먼저 호출해 서버를 깨우고
예측 응답이 늦으면 결과 패널에 "서버가 깨어나는 중" 안내를 보여 줍니다.

### ⑤ 공유 · 링크 미리보기

- [공유] 버튼: 환산점수 결과 · 내 정보 > 설정. 휴대폰은 휴대폰의 공유 창(카카오톡 등), PC 는 링크 복사입니다 (`frontend/src/lib/share.js`).
- 링크 미리보기 카드는 `frontend/index.html` 의 og 태그와 `frontend/public/og/og-image.png`(1200×630)입니다. **도메인을 바꾸면 og:image 주소도 바꿔 주세요** (절대 주소여야 합니다).
- 카카오톡은 미리보기를 한동안 저장해 둡니다. 그림을 바꿨는데 예전 카드가 보이면 [카카오 공유 디버거](https://developers.kakao.com/tool/debugger/sharing)에서 주소를 넣고 [캐시 초기화]를 누르세요.

### ⑥ 공지 키워드 알림 (선택)

공지사항 탭에서 키워드(최대 10개)를 등록한 기기로, 새 공지 제목에 키워드가 들어 있으면 휴대폰 알림을 보냅니다. 로그인은 필요 없습니다.
흐름: **Supabase pg_cron (매시 7분) → Render `/api/v1/notice-alerts/run` → 생활관 공지 1쪽을 새로 읽기 → 마지막으로 본 공지보다 새 글 · 키워드 비교 → 웹 푸시 → 서비스 워커(`frontend/public/sw.js`)**.
아래를 마치기 전에는 키워드 칸이 보이지 않거나(공개 키 없음) 알림이 가지 않을 뿐, 다른 기능은 그대로 동작합니다.

1. **키 한 쌍**: 내 컴퓨터 터미널에서 `npx web-push generate-vapid-keys` (예전에 만든 키가 있으면 그대로 써도 됩니다). **Private Key 는 Render 환경변수에만** 넣고 저장소 · 채팅 · 프런트엔드에는 넣지 않습니다.
2. **마이그레이션** `20261101000000_notice_alerts.sql` 실행 (SQL Editor). pg_cron 을 켜고 매시 7분 예약까지 만듭니다.
   - 실행 결과에 "pg_cron 을 켤 수 없어" 안내가 나오면 Dashboard → **Database → Extensions → pg_cron** 을 켠 뒤 이 파일을 다시 실행합니다.
3. **Render 환경변수** (Environment): `VAPID_PUBLIC_KEY` = Public Key · `VAPID_PRIVATE_KEY` = Private Key · `NOTICE_JOB_SECRET` = 긴 임의 문자열 (예: `node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"`) · (선택) `VAPID_SUBJECT` (기본 `mailto:thisiswoo04@gmail.com`)
4. **DB 에 백엔드 주소와 비밀 값 등록** (SQL Editor, 비밀 값만 바꿔서 실행 — 이 SQL 은 저장소에 두지 않습니다):
   ```sql
   insert into private.app_secrets (key, value) values
     ('notice_job_url', 'https://jbnu-dormitory-sys.onrender.com/api/v1/notice-alerts/run'),
     ('notice_job_secret', '<3번 NOTICE_JOB_SECRET 과 같은 값>')
   on conflict (key) do update set value = excluded.value;
   ```
5. **Vercel 환경변수** `VITE_VAPID_PUBLIC_KEY` = Public Key (Production 체크) → **다시 배포**
6. **확인**: 관리자 페이지 → **[알림]** 탭
   - 상태에 경고가 없어야 합니다 (알림 키 · 예약 비밀 값). [이 기기로 테스트 알림] → 폰 상단에 알림이 오면 성공
   - 공지사항 탭에서 키워드를 등록한 뒤 [최근 공지로 미리 보내기] → 최근 공지 중 키워드에 걸리는 글 하나가 [미리 보기]로 옵니다
   - [지금 확인]: 처음 한 번은 지금까지의 공지를 "이미 본 것"으로 기록만 합니다 (옛 공지로 알림이 쏟아지지 않게). 그다음부터 새 공지만 보냅니다.
   - 아이폰은 Safari → [공유] → [홈 화면에 추가]로 설치한 앱에서만 받습니다 (iOS 16.4 이상)
   - 예약이 도는지: `select * from cron.job_run_details order by start_time desc limit 5;` · 백엔드 호출 결과: `select * from net._http_response order by created desc limit 5;` · 자세한 오류는 Render → Logs

동작 방식
- 키워드는 대소문자 · 띄어쓰기를 무시하고 제목에서 찾습니다 ("합격자 발표" = "합격자발표"). 한 번 확인에 한 기기로 최대 3개.
- 알림: 제목 "새 공지 · 충원", 본문은 공지 제목. 누르면 생활관 홈페이지 원문이 열립니다.
- 키워드를 모두 지우거나 [알림 끄기]를 누르면 그 기기의 등록이 지워지고, 알림을 끈 · 앱을 지운 기기는 다음 발송 때 자동으로 지워집니다.
- 표: `notice_subscriptions`(기기 · 키워드, 직접 접근 불가 · `save/get/delete_notice_subscription` 함수로만) · `notice_alert_state`(마지막으로 본 공지 번호 · 실행 결과)

### ⑦ 공지 목록을 DB 에 저장 (공지 탭 · 검색을 빠르게)

공지 탭은 Supabase 의 `notices` 표를 브라우저에서 바로 읽습니다 (목록 · 검색 모두 0.1초 안팎). 표가 비어 있으면 예전처럼 서버(Render)가 생활관 홈페이지를 그때그때 읽습니다 (느림: 첫 검색 30초쯤).
표는 ⑥의 1시간마다 예약이 채웁니다: **새 공지는 1쪽만 읽어 매시간 · 전체(약 65쪽)는 하루 한 번 다시 읽어 지워진 글 정리**.

1. **마이그레이션** `20261202000000_notices_table.sql` 실행 (SQL Editor)
2. ⑥의 3 · 4번(`NOTICE_JOB_SECRET` · `private.app_secrets`)이 되어 있어야 1시간마다 채워집니다. 알림 키(VAPID)는 없어도 됩니다.
3. **처음 채우기**: 관리자 페이지 → **[알림]** → [지금 확인] (약 30초). "저장된 공지" 가 1,300개쯤이면 끝. 이때부터 공지 탭이 표를 읽습니다.
- 표: `notices`(글 번호 · 제목 · 등록일 · 고정 여부, 누구나 읽기만 · 쓰기는 서버만) · `notice_sync_state`(마지막으로 채운 시각 · 결과, 직접 접근 불가)

## 화면 구성

- **홈(`/`) = 생활관 안내**: 호관 소개 · 생활관비 · 식당 시간 등. 예전 주소 `/dorms` 는 홈으로 옮겨 갑니다.
- **공지사항(`/notices`)**: 생활관 홈페이지 공지를 10개씩 이어 불러오기. Supabase `notices` 표(⑦, 1시간마다 채움)를 바로 읽고, 지난번 첫 10개는 기기에 남겨 두어 다시 열면 기다림 없이 보입니다. **검색**: 글자를 치는 즉시 받아 둔 목록을 거르고, 입력을 멈추면 모든 공지(약 1,300개)의 제목에서 찾아 채웁니다. 띄어 쓴 낱말이 모두 들어간 글을 최신순으로, 일치하는 부분은 색으로 표시. 표가 비어 있으면 서버(Render)가 생활관 홈페이지에서 직접 찾습니다.
- **환산점수 계산(`/predict`)**: 페이지 제목 없이 바로 점수 입력표 → 호관별 예상 합격률 → 계산 방법.
- **내 정보(`/me`)**: 설정(테마 · 애니메이션 줄이기 · 앱 설치 · 공유 · 약관). 로그인은 관리자만 씁니다.
- 모바일 하단 탭: 홈 · 환산점수 계산 · 내 정보

## 종료한 기능

룸메이트 찾기(게시판 · 내 정보 · 채팅 · 차단 · 신고), 채팅 푸시 알림, 맞춤 룸메 알림, 공유한 룸메이트 글 미리보기(`/p/:id`), 합격 결과 제보는 화면과 코드에서 없앴습니다.
예전 주소(`/roommates`, `/chats`, `/p/…`, `/me/posts`)는 홈으로 옮겨 갑니다. 코드는 git 기록에 남아 있습니다.

- **DB**: 테이블 · 함수는 지우지 않았습니다 (되살릴 수 있게). 새 데이터는 더 들어오지 않습니다.
- **Supabase Edge Function `send-chat-push`** 와 그 비밀 값(VAPID 키 등), `private.app_secrets` 의 `push_function_url` · `push_webhook_secret` 은 더 쓰지 않습니다. Dashboard 에서 지워도 됩니다.
- **Vercel 환경변수 `VITE_VAPID_PUBLIC_KEY`** 도 더 쓰지 않습니다.
- 예전 데이터를 완전히 지우고 싶으면 Table Editor 에서 해당 테이블 행을 지우거나, 필요할 때 별도 마이그레이션으로 테이블을 지우세요 (되돌릴 수 없음).

## 구글 로그인 설정 (관리자 로그인용)

1. **Google Cloud Console** → API 및 서비스 → OAuth 동의 화면 구성 → 사용자 인증 정보 → **OAuth 클라이언트 ID**(웹 애플리케이션) 만들기
   - 승인된 JavaScript 원본: `http://localhost:5173`, `https://<vercel-도메인>`
   - 승인된 리디렉션 URI: `https://<프로젝트-ref>.supabase.co/auth/v1/callback`
2. **Supabase Dashboard** → Authentication → Sign In / Providers → **Google** 사용 설정 후 클라이언트 ID·보안 비밀번호 입력
3. Authentication → **URL Configuration**
   - Site URL: `https://<vercel-도메인>`
   - Redirect URLs: `http://localhost:5173/**`, `https://<vercel-도메인>/**`
4. Vercel 환경변수 `VITE_GOOGLE_CLIENT_ID` 에 1번의 클라이언트 ID 를 넣고 다시 배포
   - 이 값이 있으면 구글 공식 로그인 버튼(Google Identity Services)을 쓰고, 로그인 창에 Supabase 주소 대신 사이트 주소가 표시됩니다.
   - 없으면 Supabase 로그인 페이지로 이동하는 방식으로 동작합니다.
   - 로컬에서 버튼을 쓰려면 승인된 JavaScript 원본에 `http://localhost` 와 `http://localhost:5173` 을 모두 추가합니다.

## 관리자 페이지 (`/admin`)

운영자 구글 계정(`thisiswoo04@gmail.com`)으로 로그인하면 헤더에 **[관리]**, 모바일 메뉴에 **관리자** 칸이 생깁니다.
다른 사용자가 `/admin` 에 들어가면 없는 페이지처럼 보입니다.

**권한은 서버가 정합니다.** 관리자는 `admins` 테이블에 등록된 계정(id)뿐이고, 모든 관리 기능은 `admin_*` 함수(RPC)로만 하며
함수마다 관리자인지 다시 확인합니다. 화면의 이메일 비교(`frontend/src/config.js` 의 `ADMIN_EMAIL`)는 메뉴를 보여 줄지만 정합니다.

- **처음 한 번**: 운영자 계정으로 사이트에 로그인해 본 뒤 `20261010000000_admin.sql` 을 실행합니다. 맨 아래 insert 문이 그 계정을 관리자로 등록합니다.
  (실행 전에 로그인한 적이 없다면 로그인한 뒤 그 insert 문만 다시 실행. 관리자를 더 두려면 이메일만 바꿔 실행)
- **개요**: 사용자 수, 오늘의 점수 계산 · 예측 요청, 최근 14일 추이(한국 시간), 최근 관리 기록
- **첫 계산**: 같은 IP(키)에서 여러 번 계산해도 **가장 처음 1건**만 모은 환산점수 분포 (`admin_first_scores`, `20261031000000_admin_first_scores.sql`). 기간(그 IP 의 첫 계산일 기준)·성별로 보고, 2점 구간 분포 막대 · 날마다 처음 온 IP · 단과대학별 IP 수 · 평균 환산점수 · 평균 학점. IP 키가 없는 예전 기록은 빼고 몇 건인지만 알려 줍니다.
- **학점 통계**: 점수 계산 기록으로 단과대학별 학점의 건수·평균·중앙값·가운데 50%(하위 25%~상위 25%)·최저·최고. 기간(전체/90/30/7일)·성별·"같은 IP 는 최근 1건만"으로 보기, 분포 차트 + 표
  (기록은 계산 단위라 같은 사람이 여러 번 계산하면 여러 건. 5건 미만인 단과대학은 흐리게 표시)
- **설정**: 후원 메뉴(개발자 삼각김밥 사주기) 켜기/끄기. 끄면 헤더·모바일 메뉴·하단에서 사라지고 `/support` 는 없는 페이지로 보임
- **알림**: 공지 키워드 알림의 상태(알림 키 · 예약 비밀 값 설정 여부, 알림을 켠 기기 수, 마지막 확인 시각과 결과), 저장된 공지 수 · 마지막 채움(⑦), [지금 확인] · [이 기기로 테스트 알림] · [최근 공지로 미리 보내기]. 관리자인지는 서버(Render)가 Supabase 로그인 토큰과 `admins` 테이블로 다시 확인합니다.
- **기록**: 관리 기록, 점수 계산 기록(성별 · IP 키와 같은 키의 기록 수, 키를 누르면 그 키만), 예측 요청 기록 (최신순, 한국 시간 · 연도 두 자리). 쪽 번호 사이의 … 를 누르면 쪽 번호를 직접 입력
- **IP 키**: IP 주소는 저장하지 않고, DB 트리거가 요청 헤더의 IP 에 비밀 값(`private.app_secrets`, API 로 못 읽음)을 섞어 SHA-256 으로 바꾼 앞 10글자만 남깁니다. 같은 IP 면 같은 키라 반복 기록을 묶어 볼 수 있지만 키로 IP 를 되찾을 수는 없습니다.
- 데모 모드(Supabase 미연결)에서는 개발 서버(`npm run dev`)에서 데모 계정으로 로그인하면 관리자 페이지를 볼 수 있고, 이 브라우저의 데이터로 동작합니다.

## 데이터 갱신

- **새 학년도 거리표**가 나오면 `data/jbnu_distance_2026.csv` 를 새 표로 교체하고 `python scripts/build_regions.py`
- **생활관비·식당 시간**은 `frontend/src/data/dormFees.js` 를 수정합니다. (출처: 생활관 홈페이지 「생활관비 안내」)
- **생활관 정보**는 Supabase `dormitories`·`dormitory_rooms` 테이블을 수정하면 홈(생활관 안내)에 바로 반영됩니다. (기본값: `frontend/src/data/dormitories.js`)
- 호실 유형이나 지원 자격을 바꾸면 `backend/app/dormitories.py` 와 모델 `outputs` 도 맞춰 주세요.
- 단과대학이 바뀌면 `backend/app/colleges.py`, `frontend/src/data/colleges.js`, Supabase `colleges` 를 함께 수정하세요.

## 주의

본 서비스는 전북대학교 공식 서비스가 아닙니다. 실제 선발은 성별·학년·단과대학별 모집 인원과 지원자 분포에 따라 결정되므로
예측 결과는 참고용으로만 안내하세요.
