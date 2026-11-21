# 출발 도우미 램프 웹

자연어로 램프 설정을 제안받고, 설정을 편집·저장한 뒤 소유자가 USB로 램프에 적용하는 Next.js 앱이다. LLM은 기본 `stub`이며 `LLM_PROVIDER=claude|codex|gemini|ollama`로 Claude, GPT(ChatGPT 구독의 Codex CLI), Gemini(무료 등급), 로컬 Ollama를 쓸 수 있다(`openai`는 미구현으로 `/api/plan`이 502를 반환한다). `/simulate`는 3D 가상 램프로 동작을 확인하는 화면이다.

## 로컬 실행

저장소 루트에서 실행한다.

```bash
pnpm install --frozen-lockfile
cp apps/web/.env.example apps/web/.env.local
pnpm --filter './packages/*' build
pnpm --filter web dev
```

브라우저에서 http://localhost:3000 을 연다.

## 방문자와 소유자

방문자는 홈(`/`), 대화(`/chat`), 설정(`/customize`, `/customize/items`, `/customize/detail`, `/customize/summary`), 미리보기(`/simulate`)를 이용한다. 편집은 `draft`에 반영되며 저장·버리기로 확정하고 요약은 저장된 `config`를 읽는다.

소유자는 `/login`에서 로그인한 뒤 `/apply`의 연결·설정 전송·센서 확인을 포함한 5단계 흐름을 이용한다. `src/proxy.ts`가 `/apply`를 보호하며 인증 쿠키는 서명된 `lamp_owner`다. 인증 API는 `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`이다.

## 환경변수와 비밀번호

| 변수 | 설정 |
|------|------|
| `LLM_PROVIDER` | `stub`(기본) · `claude` · `codex` · `gemini` · `ollama` |
| `CODEX_BIN` | `LLM_PROVIDER=codex`일 때 실행 파일 경로, 기본 `codex`(PATH) |
| `ANTHROPIC_API_KEY` | `LLM_PROVIDER=claude`일 때 필수, 서버 전용, 로그·응답에 싣지 않음 |
| `GEMINI_API_KEY` | `LLM_PROVIDER=gemini`일 때 필수, 서버 전용, 로그·응답에 싣지 않음 |
| `OLLAMA_BASE_URL` | `LLM_PROVIDER=ollama`일 때 사용, 기본 `http://localhost:11434/v1` |
| `LLM_MODEL` | 모든 공급자 공통 모델 덮어쓰기. 기본: claude `claude-opus-5-5`, codex `gpt-6.2-astra`, gemini `gemini-3.1-flash-lite`, ollama `qwen3:8b` |
| `OWNER_PASSWORD_HASH` | 소유자 비밀번호의 bcrypt 해시 |
| `AUTH_COOKIE_SECRET` | 32자 이상의 무작위 문자열 |
| `PLAN_DAILY_CAP` | `/api/plan` 인스턴스 전체 일일 상한, 기본 `2000` |
| `NEXT_PUBLIC_DEFAULT_TRANSPORT` | `serial`(기본) 또는 `mock`; http는 Stretch |
| `NODE_ENV` | 실행 환경이 설정하는 값 |

저장소 루트에서 해시를 만든다.

```bash
pnpm tsx tools/hash-password.ts '<비밀번호>'
```

출력된 해시를 `apps/web/.env.local`의 `OWNER_PASSWORD_HASH`에 넣고, `AUTH_COOKIE_SECRET`에는 별도로 생성한 32자 이상의 무작위 문자열을 넣는다. Next.js의 `.env.local`에서 `$`가 포함된 bcrypt 해시를 보존하도록 각 `$`를 `\$`로 이스케이프한다. 두 인증 값이 모두 유효하게 설정되기 전에는 로그인이 503 `auth_not_configured`를 반환한다. 환경변수 변경 후 개발 서버를 재시작한다. LLM 키는 서버 전용이며 `OPENAI_API_KEY`는 읽지 않는다.

아래는 형식 예시다. `...` 부분까지 그대로 사용하지 말고 CLI가 출력한 실제 해시의 각 `$` 앞에 백슬래시 하나를 붙인다.

```dotenv
OWNER_PASSWORD_HASH=\$2b\$10\$...
```

## Claude 연결

`apps/web/.env.local`에 `LLM_PROVIDER=claude`와 `ANTHROPIC_API_KEY=...`를 넣고 개발 서버를 재시작한다. 공개 모드에서는 요청 제한(아래 "요청 제한")과 토큰 비용에 주의한다. 키가 없으면 로그인 503이 아니라 `/api/plan`이 502와 기본 설정 폴백을 돌려준다.

## 무료 공급자 (Codex · Gemini · Ollama)

**Codex (ChatGPT 구독)**: 서버 PC에 Codex CLI가 설치되고 `codex login`이 되어 있으면 키 없이 GPT를 쓴다. `LLM_PROVIDER=codex`로 설정하면 `/api/plan`이 `codex exec -m gpt-6.2-astra`를 읽기 전용 샌드박스·임시 폴더·`--ephemeral`로 실행하고 `--output-schema`로 JSON 답만 받는다. 호출당 10~20초. 로컬 시연 전용이며 배포 서버에는 codex가 없으니 gemini를 쓴다. Orca 터미널처럼 존재하지 않는 `CODEX_HOME`이 넘어오면 어댑터가 그 변수를 지운다.

둘 다 OpenAI 호환 어댑터(`src/lib/llm/openaiCompat.ts`)를 쓰며 요청·응답 계약과 도구 스키마는 Claude와 같다. 모델 변경은 공통 `LLM_MODEL`로 한다.

**Gemini**: https://aistudio.google.com 에서 API 키를 발급한다(카드 불필요). 무료 등급은 분당·일일 요청 제한이 있고 입력이 학습에 쓰일 수 있으니 민감한 내용을 넣지 않는다. `apps/web/.env.local`에 아래를 넣고 개발 서버를 재시작한다. 기본 모델은 `gemini-3.1-flash-lite`이며 429·503 같은 일시 오류 시 예비 모델 `gemini-3-flash-preview`로 1회 전환한다(`LLM_MODEL`을 지정하면 전환하지 않는다).

```dotenv
LLM_PROVIDER=gemini
GEMINI_API_KEY=...
```

**Ollama**: 로컬 PC에서만 쓴다(배포 불가). 설치와 모델 받기 후 `LLM_PROVIDER=ollama`로 설정한다. 기본 모델은 `qwen3:8b`다. 첫 응답은 모델 로드로 10~20초 걸릴 수 있다. 모델이 내는 `<think>` 태그는 어댑터가 제거한다.

```bash
brew install ollama
ollama serve
ollama pull qwen3:8b
```

## 가상 미리보기

`/simulate`는 "상황 테스트" 버튼 6개(접근 감지 · 열쇠 누락 · 열쇠 챙기기 · 모두 챙김 · 문 열림 경고 · 대기로 초기화)로 이벤트를 주입하고, 프리셋 시나리오 7개를 재생한다. 일시정지·확대·회전을 지원하며 설정 수정과 설정 저장으로 이어진다. 홈 상단 미리보기는 "열쇠 두고 가기"를 반복 재생한다. WebGL이 없는 기기는 텍스트 폴백을 보여 준다. 모델 교체는 설계서 §5.6의 `public/models/lamp.glb`(2차)로 한다.

## USB 없이 적용 흐름 확인

`.env.local`에 `NEXT_PUBLIC_DEFAULT_TRANSPORT=mock`을 설정하고 개발 서버를 재시작한다. 소유자로 로그인하고 설정을 저장한 뒤 `/apply`에서 MockTransport로 5단계 흐름을 확인한다. 실제 장치 적용은 `serial`로 바꾸고 USB 램프를 연결한다. Web Serial은 Chrome/Edge 데스크톱에서 지원하며 HTTPS 또는 localhost에서 사용한다. 모바일에서는 Mock으로 확인하고 실제 USB 연결은 지원 브라우저의 데스크톱에서 진행한다.

## 요청 제한

`/api/plan`은 IP별 분당 10회·일일 100회와 인스턴스 전체 `PLAN_DAILY_CAP`을 적용한다. 로그인은 IP별 분당 5회다. 두 엔드포인트의 rate-limit 카운터는 서버 인스턴스별 메모리에 저장된다. 재시작 시 초기화되며 서버리스 배포에서는 각 인스턴스가 별도로 집계하므로 배포 전체의 공통 상한이 아니다.

## Vercel 배포

1. 저장소를 Vercel 프로젝트로 연결하고 모노레포의 `apps/web`을 앱 루트로 선택한다. 공유 패키지를 포함하도록 루트 밖 소스 접근을 허용하고, 저장소 루트 기준 `pnpm install --frozen-lockfile`과 `pnpm build`가 실행되도록 구성한다.
2. 서버 환경변수 4개 `LLM_PROVIDER=stub`, `OWNER_PASSWORD_HASH`, `AUTH_COOKIE_SECRET`, `PLAN_DAILY_CAP=2000`을 등록한다. Vercel 값 입력란에는 해시 자체를 넣는다. USB 없이 시연할 때는 별도로 `NEXT_PUBLIC_DEFAULT_TRANSPORT=mock`을 빌드 전에 설정한다. 기본 전송은 `serial`이다.
3. 배포 후 공개 화면과 소유자 로그인·`/apply`를 확인한다. 공개 배포는 HTTPS에서 제공한다. Ollama는 로컬 전용이므로 Vercel에서 LLM을 쓰려면 `gemini` 또는 `claude`를 선택한다. 환경변수를 바꾸면 다시 배포한다.
4. 배포 주소를 아무 QR 생성기에 넣어 QR을 만든다. QR로 접속해도 실제 USB 적용에는 Chrome/Edge 데스크톱이 필요하다.

## 검증

저장소 루트에서 `tools/check.sh`를 실행한다. 패키지 빌드, lint, 테스트, 웹 빌드, PlatformIO native 테스트를 포함한다.
