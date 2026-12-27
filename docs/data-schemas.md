# Acetate Data Schemas

이 문서는 프로젝트 폴더에 있는 모든 파일의 필드와, 단계마다 읽고 쓰는 파일을 정의한다.

코드의 스키마(`src/schemas/`)는 이 문서와 같아야 한다. 읽을 때와 쓸 때 모두 스키마로 검증한다.

## 1. 공통 규칙

- JSON은 UTF-8, 들여쓰기 2칸으로 쓴다. 사용자가 직접 고칠 수 있어야 한다.
- 시각은 밀리초 정수다. `t_`로 시작하는 필드는 따로 적지 않으면 `raw.mp4`의 시각이다.
- 좌표와 크기는 영상 픽셀이다. `Box`는 `{ x, y, w, h }`다.
- id는 종류별 접두어와 번호다: 기능 `f1`, 시나리오 동작 `s1`, 대본 줄 `l1`, 가림 후보 `m1`, 허가 `p1`.
- 민감한 값은 어떤 파일에도 쓰지 않는다. 이름(`value_ref`)만 쓴다.

## 2. 프로젝트 폴더

```
projects/<host>-<YYYYMMDD-HHmmss>/
  brief.json  feature-map.json  selection.json  requirements.json  inputs.json
  scenario.json  script.json  raw.mp4  action-log.json  edit-plan.json
  final.mp4  render-map.json  review.json
  state.json  config.json  permissions.json  pending.json
  frames/raw/  frames/final/  logs/
```

윗줄 세 줄의 12개 파일은 `system-design.md` 5장의 파일이다. 나머지는 이 문서가 더한 것이다.

## 3. 단계

`system-design.md` 2장의 표에 단계 id와 추가 입력을 더했다. 재실행 판정은 이 표의 입력 파일로 한다.

| id | 단계 | 실행 | 입력 파일 | 출력 파일 |
|---|---|---|---|---|
| `brief` | Communicator | AI | 없음 (명령 인자) | `brief.json` |
| `feature-map` | Reverse Engineer: 기능 분석 | AI | `brief.json` | `feature-map.json` |
| `selection` | 기능 선택 | 사용자 | `feature-map.json` | `selection.json` |
| `requirements` | Reverse Engineer: 필요 정보 | AI | `feature-map.json`, `selection.json` | `requirements.json` |
| `inputs` | 정보 입력 | 사용자 | `requirements.json` | `inputs.json` |
| `scenario` | Scenario Finder | AI | `feature-map.json`, `selection.json`, `inputs.json`, `permissions.json` | `scenario.json` |
| `script` | Narrator | AI | `scenario.json`, `brief.json` | `script.json` |
| `replay` | Replay | 코드 | `scenario.json`, `script.json`, `inputs.json` | `raw.mp4`, `action-log.json` |
| `edit-plan` | Editor | AI | `raw.mp4`, `action-log.json`, `script.json`, `brief.json` | `edit-plan.json` |
| `render` | 렌더러 | 코드 | `raw.mp4`, `action-log.json`, `edit-plan.json`, `script.json`, `brief.json` | `final.mp4`, `render-map.json` |
| `review` | Reviewer | AI | `final.mp4`, `render-map.json`, `feature-map.json`, `selection.json`, `inputs.json`, `script.json` | `review.json` |

`feature-map`은 `brief.json`에서 `url`만 읽는다. 그래서 `brief.json`의 다른 필드가 바뀌어도 다시 실행하지 않는다.

직접 녹화는 `scenario` 단계가 한다. 시나리오가 직접 녹화 방식(`mode: "direct"`)이면 `scenario` 단계가 `raw.mp4`와 `action-log.json`도 만들고, `replay` 단계는 대본에 맞춘 `line_times`만 채운다.

직접 녹화가 되는 경우는 둘이다. Scenario Finder가 반복할 수 없다고 판단한 경우, 그리고 재생이 `config.limits.replay_mismatches`만큼 어긋난 경우다. 뒤의 경우 `replay` 단계가 `state.json`의 `force_direct`를 true로 쓰고 `scenario`부터 다시 실행한다.

## 4. 파일

### brief.json — 요청서

```ts
{
  url: string,          // 대상 서비스 주소
  goal: string,         // 영상으로 보여줄 것. 기본 "서비스의 주요 기능 소개"
  audience: string,     // 기본 "처음 쓰는 사용자"
  language: string,     // 자막 언어. 기본 "ko"
  tone: string,         // 기본 "간결한 설명체"
  emphasis: string[],   // 강조할 점. 기본 []
  avoid: string[],      // 피할 것. 기본 []
  allow_zoom?: boolean  // 영상 확대 명시 요청 시에만 true. 생략하면 확대하지 않음
  notes: string[]       // 그 밖의 요청. 수정 요청이 쌓인다. 기본 []
}
```

### feature-map.json — 기능 지도

```ts
{
  url: string,
  features: [{
    id: string,               // "f1"
    name: string,
    description: string,      // 사용자가 이 기능으로 얻는 것
    entry: { url: string, how: string },  // 시작하는 곳과 들어가는 방법
    needs_login: boolean,
    state_changing: boolean,  // 수행하면 서비스의 상태가 바뀌는가 (관찰에 근거한 추정)
    evidence: string          // 이 기능이 있다고 본 근거
  }],
  unexplored: string[]        // 상태를 바꾸지 않고는 확인하지 못한 부분
}
```

### selection.json — 선택한 기능

```ts
{
  feature_ids: string[]   // 수행할 순서. 한 영상으로 이어 찍는다. 1개 이상
}
```

### requirements.json — 필요 정보 목록

```ts
{
  inputs: [{
    name: string,          // 영문 소문자와 밑줄. 예: "chat_question"
    label: string,         // 사용자에게 보일 이름
    description: string,
    feature_id: string,
    sensitive: boolean,    // true면 값은 저장하지 않는다
    required: boolean,
    example?: string
  }],
  mask_candidates: [{
    id: string,            // "m1"
    description: string,   // 예: "오른쪽 위 계정 이메일"
    target: Locator,
    reason: string
  }],
  permissions_needed: [{   // 수행 중 허가가 필요할 것으로 보이는 조작
    description: string,
    reason: string
  }]
}
```

### inputs.json — 입력값

```ts
{
  values: { [name: string]: string },  // 민감하지 않은 값만
  sensitive_names: string[],           // 실행할 때 받을 민감한 값의 이름
  mask_ids: string[]                   // 가리기로 확정한 후보의 id
}
```

### scenario.json — 시나리오

```ts
{
  start_url: string,
  mode: "replay" | "direct",   // direct: 재생할 수 없어 찾으면서 바로 녹화함
  mode_reason?: string,
  steps: [{
    id: string,                // "s1"
    feature_id: string,
    action: "open" | "click" | "fill" | "press" | "select" | "hover" | "scroll" | "wait",
    target?: Locator,          // open, wait(idle), press(전역 키)에는 없음
    url?: string,              // open
    value?: string,            // fill, select
    value_ref?: string,        // fill에 쓸 입력값의 이름. value와 둘 중 하나
    key?: string,              // press
    until?: Condition,         // wait
    intent: string,            // 이 동작이 하는 일. Narrator가 읽는다
    content_varies: boolean,   // 대상의 글이 실행마다 달라지는가
    permission_id?: string     // 이 동작을 허용한 허가
  }],
  result_summary: string       // 마지막 화면이 보여주는 것
}
```

### Locator와 Condition

화면 요소는 문구가 아니라 구조로 가리킨다. 실행마다 글이 달라지는 화면에서도 같은 요소를 찾기 위해서다.

```ts
Locator = {
  role: string,              // 접근성 역할. 예: "link", "textbox", "button"
  name?: string,             // 접근성 이름
  use_name: boolean,         // false면 name은 참고용이고 role, scope, nth로 찾는다
  scope: Locator[],          // 바깥에서 안쪽 순서의 조상. 없으면 []
  nth: number                // scope 안에서 조건이 같은 요소 중 순서. 0부터
}

Condition =
  | { kind: "visible" | "hidden", target: Locator, timeout_ms: number }
  | { kind: "text_stable", target: Locator, quiet_ms: number, timeout_ms: number }  // 글이 quiet_ms 동안 변하지 않음
  | { kind: "url", pattern: string, timeout_ms: number }
  | { kind: "idle", quiet_ms: number, timeout_ms: number }                          // 네트워크와 화면이 조용함
```

`Locator`는 코드가 조작 시점의 요소에서 만든다. AI는 만들지 않는다. `content_varies`가 true인 동작의 대상은 `use_name: false`로 만든다.

### script.json — 대본

```ts
{
  language: string,
  title: string,
  lines: [{
    id: string,           // "l1"
    step_ids: string[],   // 이 줄이 보이는 동안 일어나는 동작. 이어진 동작이어야 한다
    text: string          // 자막 한 줄. 40자 이하
  }]
}
```

모든 `step_ids`는 `scenario.json`에 있어야 하고, 줄의 순서는 동작의 순서와 같아야 한다.

### action-log.json — 동작 로그

```ts
{
  video: { width: number, height: number, fps: number, duration_ms: number },
  mode: "replay" | "direct",
  entries: [{
    step_id?: string,        // 시나리오에 남은 동작이면 그 id
    keep: boolean,           // false인 구간은 렌더러가 반드시 잘라낸다 (direct 방식의 헤맨 구간)
    action: string,
    t_start_ms: number,
    t_end_ms: number,
    pointer?: { x: number, y: number },   // 클릭이나 입력이 일어난 위치
    target_box?: Box,
    value_ref?: string
  }],
  pointer_path: [{ t_ms: number, x: number, y: number }],
  masks: [{
    mask_id: string,
    samples: [{ t_ms: number, box: Box | null }]   // 100ms 간격. 화면에 없으면 null
  }],
  line_times: [{ line_id: string, t_start_ms: number, t_end_ms: number }]
}
```

`action-log.json`의 시각과 `raw.mp4`의 실제 장면은 100ms 안에서 맞아야 한다.

### edit-plan.json — 편집 계획

```ts
{
  ops: [
    | { type: "cut", t_start_ms: number, t_end_ms: number, reason: string }
    | { type: "zoom", t_start_ms: number, t_end_ms: number, region: Box, reason: string }
    | { type: "highlight", t_start_ms: number, t_end_ms: number, region: Box, reason: string }
  ]
}
```

코드가 검증하는 조건은 다음과 같다.

- 모든 구간은 영상 길이 안에 있고, 영역은 화면 안에 있다.
- 같은 종류의 구간은 서로 겹치지 않는다.
- `cut`은 `keep: true`인 동작의 `t_start_ms`부터 `t_end_ms`까지를 포함하지 않는다.
- `keep: false`인 구간은 이 파일에 적지 않는다. 렌더러가 항상 잘라낸다.

### render-map.json — 정지 구간 단축 기록

렌더러는 기존 컷과 커서, 자막 등 모든 효과를 적용한 다음 같은 화면이 3초 이상 이어지지 않도록 가운데를 덜어낸다. 검수용 이미지의 시각을 구할 때는 기존 컷에 이어 이 기록을 적용한다. 원본과 편집 계획은 유지한다.

```ts
{
  source_frames: number,     // 기존 컷 적용 후 정지 구간을 줄이기 전의 프레임 수
  removed: { start_frame: number, end_frame: number }[]
}
```

프레임 번호는 0부터 시작하고 초당 프레임 수는 동작 로그와 같다. 삭제 구간은 시작을 포함하고 끝은 제외하며, 시간순으로 정렬하고 서로 겹치지 않는다. 단축이 없으면 빈 배열이다.

### review.json — 검수 결과

```ts
{
  verdict: "pass" | "fail",
  checks: [{
    id: "feature_complete" | "no_exposure" | "subtitles_match",
    pass: boolean,
    evidence: string         // 근거가 된 장면의 시각 (final.mp4 기준)
  }],
  issues: [{
    description: string,
    t_ms: number[],          // final.mp4 기준
    rerun_from: StageId      // 이 문제를 고치려면 다시 실행할 단계
  }]
}
```

`verdict`는 세 `checks`가 모두 통과일 때만 `pass`다.

### state.json — 진행 상태

```ts
{
  url: string,
  created_at: string,        // ISO 8601
  force_direct: boolean,     // true면 scenario 단계가 직접 녹화로 실행한다. 기본 false
  stages: {
    [id: StageId]: {
      status: "pending" | "running" | "done" | "failed" | "waiting_user",
      attempts: number,
      error?: string,
      input_hashes: { [file: string]: string },   // 이 단계가 마지막으로 성공했을 때 입력 파일의 SHA-256
      output_hashes: { [file: string]: string }
    }
  }
}
```

어떤 단계의 현재 입력 파일 해시가 `input_hashes`와 다르면 그 단계는 다시 실행할 대상이다. 사용자가 파일을 고친 경우와 앞 단계의 결과가 바뀐 경우를 이 한 가지 규칙으로 처리한다.

사용자 단계(`selection`, `inputs`)가 다시 실행할 대상이 되면, 기존 파일의 id가 새 입력에서도 모두 유효할 때는 그대로 통과시키고, 아니면 `waiting_user`로 멈춘다.

`rerun_from`은 지정한 단계와 그 뒤를 다시 실행할 대상으로 만들고, 그 앞 단계의 `input_hashes`는 현재 파일로 다시 기록한다. 중단된 `running` 또는 `pending` 단계는 성공 시의 출력 해시 기록과 파일이 모두 남아 있고 JSON 검증을 통과할 때만 재사용한다. 허가나 입력을 기다리는 단계는 건너뛰지 않는다.

### config.json — 설정

`acetate new`가 기본값으로 만든다. 사용자가 고칠 수 있다.

```ts
{
  model: string,                 // 기본 "claude-opus-5-6"
  effort: string,                // 기본 "medium"
  video: { width: 1920, height: 1080, fps: 30 },
  headless: boolean,             // 기본 true
  limits: {
    tool_calls: { communicator: 10, "reverse-engineer": 60, "scenario-finder": 80 },
    stage_attempts: 3,           // 같은 단계의 최대 시도 횟수
    replay_mismatches: 2,        // 이만큼 어긋나면 직접 녹화로 바꾼다
    wait_timeout_ms: 30000       // wait_until의 기본 제한. 최대 120000
  },
  pacing: {
    min_step_ms: 800,            // 동작 사이 최소 간격
    type_ms_per_char: 40,
    read_ms_per_char: 70         // 자막 한 글자를 읽는 시간. 줄의 최소 표시 시간 계산에 쓴다
  },
  frames: { interval_ms: 2000, width: 1280 },
  subtitle_font: string,         // 한글이 있는 글꼴 파일 경로. Windows 기본 "C:/Windows/Fonts/malgun.ttf"
  ffmpeg_path: string            // 기본 "tools/ffmpeg/bin/ffmpeg.exe"
}
```

### permissions.json — 허가

필드와 판정 규칙은 `safety-policy.md` 4장에 있다.

### pending.json — 사용자 조치 대기

명령이 사용자 조치를 기다리며 멈출 때 쓴다. 다음 명령이 성공하면 지운다.

```ts
{
  stage: StageId,
  kind: "input" | "permission" | "limit" | "login" | "blocked" | "error",
  message: string,         // 무엇이 필요한지
  how_to_resume: string    // 사용자가 할 일. 예: "permissions.json의 allow에 p3를 추가하고 acetate run"
}
```

### frames/

Editor와 Reviewer에게 줄 장면 이미지다. `frames/raw/`는 `raw.mp4`에서, `frames/final/`은 `final.mp4`에서 뽑는다.

- 파일 이름은 `<t_ms>.jpg`이고, 폭은 `config.frames.width`로 줄인다.
- `frames/raw/`는 `keep: true`인 동작마다 끝난 직후 한 장, 그 사이는 `config.frames.interval_ms`마다 한 장이다.
- `frames/final/`은 `config.frames.interval_ms`마다 한 장과, 각 동작이 완성 영상에서 끝난 직후 한 장이다. 이 시각들에 한 번도 충분히 잡히지 않는 자막은 구간 가운데 한 장을 더 뽑는다.

### logs/

실행마다 `logs/<YYYYMMDD-HHmmss>.jsonl` 하나를 쓴다. 한 줄이 한 사건이다(단계 시작과 끝, 도구 호출과 판정, API 사용량). 민감한 값은 `[secret:<name>]`으로 바꿔 쓴다.

검증 구현은 src/schemas/index.ts에 있다. cut과 동작 구간은 겹치지 않게 하고 끝 시각은 제외한다. feature-map의 brief.json 해시는 URL 문자열의 SHA-256이다.

허가나 입력 오류가 아닌 명시적 사용자 대기 상태에서는 기존 파일이 있어도 사용자가 select 또는 input 명령으로 다시 제출할 때까지 기다린다.
