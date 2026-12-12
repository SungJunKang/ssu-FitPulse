# 💪 FitPulse

**인바디 체성분 데이터 기반 AI 맞춤형 운동 · 식단 · 영양제 코칭 플랫폼**

*고급 웹프로그래밍 프로젝트*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-fitpulse--aicoach.vercel.app-4F46E5?style=for-the-badge&logo=vercel&logoColor=white)](https://fitpulse-aicoach.vercel.app/)

---

## 📌 프로젝트 소개

**FitPulse**는 사용자의 인바디(InBody) 결과지 사진과 12가지 체성분 지표, 건강 프로필(목표 · 활동량 · 식이제한 · 복용약 · 기저질환)을 종합 분석해 **개인 맞춤형 주간 운동 계획, 하루 식단, 영양제 성분 추천**과 **장기 기억 기반 1:1 AI 코칭**을 제공하는 풀스택 헬스케어 웹 애플리케이션입니다.

단순 프롬프트 응답을 넘어 **병렬 Function Calling**, **대화 기반 장기 기억 자동 저장 · 삭제**, **백그라운드 병렬 플랜 생성**, **실행 예산 및 도메인 보안 가드레일**을 구현해 실제 서비스 수준의 안정성과 사용자 경험을 갖추었습니다.

---

## 📸 주요 화면

### 홈 대시보드 (체성분 추이 · 목표 칼로리 요약)
![홈 대시보드](./docs/images/main.png)

### 핵심 기능 화면
| 인바디 결과지 AI 스캔 · 기록 관리 | AI 전담 코치 · 장기 기억 자동 연동 |
| :---: | :---: |
| ![인바디 기록](./docs/images/inbody.png) | ![AI 코치](./docs/images/aicoach.png) |

| 목표 칼로리 기반 하루 식단 플랜 | 기저질환 · 알레르기 반영 맞춤 영양제 추천 |
| :---: | :---: |
| ![하루 식단](./docs/images/diet.png) | ![영양제 추천](./docs/images/supplement.png) |

---

## ✨ 주요 기능

### 1. 홈 대시보드 & 과학적 칼로리 산출
* **목표 칼로리 및 탄·단·지 자동 계산:** 인바디 측정 BMR(미측정 시 Katch-McArdle / Mifflin-St Jeor 적용)과 활동계수를 바탕으로 TDEE와 목표별 칼로리 · 영양소 비율을 계산합니다.
* **산출 근거 투명화:** 대시보드 카드에 BMR 산출 방식(`bmrMethod`)과 활동계수(`activityFactor`) 배지를 노출하며, `?` 버튼으로 상세 계산식을 확인할 수 있습니다. (감량 목표 시 기초대사량 하한선 보호)
* **기간별 체성분 변화 추이:** `전체 / 1개월 / 3개월 / 6개월` 기간 필터로 체중 · 골격근량 · 체지방률 꺾은선 그래프와 기간 내 증감 배지를 조회합니다.

### 2. 인바디 12개 지표 관리 & AI 사진 스캔 (Vision OCR)
* **결과지 사진 OCR 스캔 & 검수 워크플로우:** 인바디 사진을 업로드하면 Gemini Vision이 12개 체성분 수치와 측정일을 추출해 `pending` 상태로 저장하고, 이상치 · 불일치 경고(`warnings`)를 표시한 뒤 사용자 확인 · 수정 후 `confirmed`로 확정합니다.
* **12개 전체 지표 지원:** 기본 6종(체중, 골격근량, 체지방률, 체지방량, BMR, BMI)과 상세 6종(내장지방레벨, 인바디점수, 체수분, 단백질, 무기질, 복부지방률)을 모두 직접 입력 · 열람할 수 있습니다.
* **확정 기록 관리:** 확정된 기록도 수치 · 측정일 · 메모를 즉시 수정(`PATCH`)하거나 삭제할 수 있으며, 인증 토큰 기반 Blob URL로 원본 결과지 사진을 안전하게 열람합니다.

### 3. AI 맞춤 플랜 생성기 (병렬 생성 & 보관함)
* **3종 맞춤 설계:**
  * 🏋️ **주간 운동 플랜:** 요일별 분할 루틴, 세트 · 반복 · 휴식, 유산소 가이드, 점진적 과부하 전략, 관절 · 부상 주의사항
  * 🥗 **하루 식단 플랜:** 목표 칼로리 · 탄단지 기준 끼니별 메뉴, 대체 메뉴, 실천 팁, 식이제한(알레르기 · 유당불내증 등) 반영
  * 💊 **영양제 성분 추천:** 복용약 · 기저질환 · 현재 증상 기반 성분 추천, 섭취 타이밍, 비추천 성분, 복용 주의사항 및 의학적 면책 문구 자동 포함
* **유형별 독립 병렬 생성:** 모듈 레벨 세션 스토어를 적용해 주간 운동 · 하루 식단 · 영양제 추천을 **동시에 병렬 생성**할 수 있으며, 다른 탭으로 이동해도 백그라운드에서 계속 진행됩니다.
* **실시간 진행 표시 & DB 보관함:** 상단 네비게이션 및 서브 탭에 진행 중 배지가 표시되며, 완성된 플랜은 DB 보관함에 자동 저장됩니다.

### 4. AI 전담 코치 에이전트 (Function Calling & 장기 기억)
* **SSE 실시간 스트리밍 피드백:** 코치가 어떤 건강 데이터를 조회하고 있는지 단계별 진행 상태를 실시간으로 표시합니다.
* **대화 기반 장기 기억 자동 관리:** 대화 중 언급한 부상 · 관절 통증 · 식습관 등을 에이전트가 판단해 자동으로 장기 기억(`facts`)에 저장하거나 회복 시 삭제합니다. 변경된 기억은 우측 메모 패널에 실시간 동기화(`AI 자동 저장` 배지)되며 이후 **맞춤 플랜 생성에도 자동 교차 반영**됩니다.
* **대화 영속성 및 세션 유지:** 대화 내역은 DB에 저장되어 새로고침 후에도 유지되며, 탭 이동 중 답변이 진행되어도 상태가 끊기지 않습니다.

---

## 🏗️ 시스템 아키텍처

```mermaid
flowchart LR
    User["👤 User (Browser / Mobile)"] --> FE["⚛️ Frontend (Vercel)<br/>React + Vite + TS + Tailwind v4"]

    FE -->|HTTPS / JWT| Proxy["🔀 Edge Function<br/>api-proxy"]
    FE -->|HTTPS / JWT| RecAgent["✨ Edge Function<br/>recommend-agent"]
    FE -->|HTTPS / SSE| CoachAgent["🤖 Edge Function<br/>coach-agent"]

    Proxy --> Upstream["🖥️ Healthcare REST API<br/>Node.js + Express + MongoDB<br/>(Auth · InBody OCR · Targets · Memory)"]
    RecAgent --> Upstream
    CoachAgent -->|Read: Promise.all / Write: Sequential| Upstream

    Upstream --> Vision["🔍 Google Gemini API<br/>(인바디 사진 Vision OCR)"]

    RecAgent --> DB[("🗄️ Supabase PostgreSQL<br/>Saved Plans · Coach History")]
    CoachAgent --> DB

    RecAgent --> Gemini["🧠 Google Gemini API<br/>(gemini-3.5-flash-lite)"]
    CoachAgent --> Gemini
```

---

## 🤖 AI 에이전트 엔지니어링 포인트

### 1. 병렬 도구 호출 & 쓰기 경합 방지 (`coach-agent`)

| 구분 | 도구명 | 실행 방식 | 역할 |
| :--- | :--- | :--- | :--- |
| **Read** | `get_user_profile` | `Promise.all` 병렬 | 목표, 식이제한, 복용약, 기저질환 조회 |
| **Read** | `get_latest_inbody` | `Promise.all` 병렬 | 최근 확정 인바디 12개 지표 조회 |
| **Read** | `get_inbody_trend` | `Promise.all` 병렬 | 기간별 시계열 추이 및 증감량 조회 |
| **Read** | `get_nutrition_targets` | `Promise.all` 병렬 | BMR · TDEE · 목표 칼로리 · 탄단지 조회 |
| **Read** | `get_chat_memory` | `Promise.all` 병렬 | 기존 대화 요약 및 장기 기억 목록 조회 |
| **Write** | `save_memory_fact` | 순차 실행 | 부상 · 선호 등 지속적 건강 정보 자동 저장 |
| **Write** | `remove_memory_fact` | 순차 실행 | 회복 · 변경된 장기 기억 항목 자동 제거 |

* 복합 질문 시 필요한 조회 도구를 한 턴에 동시 호출하도록 설계해 **LLM 왕복 횟수와 응답 지연 시간을 단축**했습니다.
* 장기 기억 쓰기 도구는 `PUT` 덮어쓰기 경합(Race Condition)을 막기 위해 순차 실행합니다.

### 2. 실행 안정성 및 리소스 가드레일
* **요청 타임아웃 & 재시도:** `gemini-3.5-flash-lite` 호출 시 요청 타임아웃(28초)과 일시적 오류(`429`/`5xx`) 재시도 로직을 적용했습니다.
* **에이전트 예산 제한:** 최대 호출 횟수(`MAX_LLM_CALLS = 6`), 입력 토큰 상한(`MAX_INPUT_TOKENS = 40,000`), 시간 제한(`TIME_BUDGET_MS = 90s`) 및 중복 도구 호출 방지를 통해 무한 루프를 원천 차단합니다.

### 3. 도메인 가드레일 및 보안
* 헬스케어(인바디 · 운동 · 식단 · 영양제) 외 주제와 프롬프트 인젝션 · 기억 오염 시도를 시스템 프롬프트 레벨에서 차단합니다.
* 극단적 단식(800kcal 이하)이나 처방약 임의 중단 요청을 거절하고 전문의 · 약사 상담 권고를 포함합니다.
* 모든 백엔드 엔드포인트 및 API 키는 서버 측 환경변수(Supabase Secrets)로 격리되어 클라이언트에 노출되지 않습니다.

---

## 🛠️ 기술 스택

| 영역 | 기술 |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4 |
| **AI & Serverless** | Supabase Edge Functions (Deno), Google Gemini API (`gemini-3.5-flash-lite`), SSE |
| **Database** | Supabase PostgreSQL (플랜 보관함 · 대화 이력), MongoDB (회원 · 인바디 · 기억) |
| **Backend API** | Node.js, Express, JWT Auth, Multer, Gemini Vision OCR |
| **Deployment** | Vercel (Frontend), Supabase Cloud (Edge Functions & DB) |

---

## 🔌 연동 백엔드 API 요약

프론트엔드와 Supabase 에이전트는 도메인 백엔드 API 서버와 JWT(`Authorization: Bearer <token>`) 기반으로 통신합니다.

| 도메인 | 주요 엔드포인트 | 핵심 역할 |
| :--- | :--- | :--- |
| **Auth / User** | `POST /api/auth/register`, `POST /api/auth/login`, `GET·PATCH /api/users/me` | 회원가입 · 로그인 · 건강 프로필 관리 |
| **InBody** | `POST /api/inbody/analyze`, `PATCH /api/inbody/:id/confirm`, `GET·POST·PATCH·DELETE /api/inbody` | 사진 OCR 추출 · 검수 확정 · 시계열 추이 조회 |
| **Targets** | `GET /api/recommendations/targets` | BMR · TDEE · 목표 칼로리 및 탄단지 산출 |
| **Memory** | `GET /api/chat/memory`, `PUT /api/chat/memory/facts` | 사용자 장기 기억 조회 및 동기화 |

---

## 📂 프로젝트 구조

```text
fitpulse-ai/
├── docs/
│   └── images/                  # README 스크린샷 (main, inbody, aicoach, diet, supplement)
├── frontend/                    # React + Vite + TypeScript 프론트엔드
│   ├── src/
│   │   ├── components/          # TrendChart, CoachMarkdown, ProfileModal
│   │   ├── lib/                 # API 클라이언트 및 세션 스토어
│   │   ├── pages/               # Dashboard, Inbody, Recommend, Coach, Auth
│   │   └── types/               # 공통 타입 정의
│   └── .env.example             # 프론트엔드 환경변수 예시
└── supabase/
    └── functions/
        ├── _shared/             # Gemini 클라이언트, Health API, DB 유틸
        ├── api-proxy/           # 백엔드 API 보안 프록시
        ├── coach-agent/         # Function Calling · SSE AI 코치 에이전트
        └── recommend-agent/     # 운동 · 식단 · 영양제 맞춤 플랜 에이전트
```

---

## 🚀 실행 가이드

### 1. 배포된 서비스 바로 실행하기 (권장)
별도의 환경변수나 API 키 설정 없이 배포된 웹 앱에서 모든 기능을 바로 확인할 수 있습니다.

- **접속 주소:** https://fitpulse-aicoach.vercel.app/
- **테스트 계정 (가상 인바디 4건 · 맞춤 플랜 · AI 기억 사전 세팅 완료):**
  - 이메일: `demo.minsoo@fitpulse.kr`
  - 비밀번호: `DemoUser1234!`
  *(신규 회원가입을 통해 빈 계정에서 인바디 사진 OCR 스캔부터 직접 테스트하는 것도 가능합니다.)*

---

### 2. 로컬 환경에서 실행하기

#### 사전 요구사항
- Node.js `v18` 이상 및 `npm`
- (Edge Functions 직접 배포 시) Supabase CLI

#### ① 저장소 클론 및 프론트엔드 패키지 설치
```bash
git clone [https://github.com/SungJunKang/ssu-FitPulse.git](https://github.com/SungJunKang/ssu-FitPulse.git)
cd ssu-FitPulse/frontend
npm install
