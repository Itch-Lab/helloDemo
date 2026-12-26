# task-11: Replay

상태: 완료

## 목표와의 연결

깨끗한 영상(성질 1)의 뒤 절반이다. AI 없이 시나리오만 재생하며 녹화하므로 헤맨 과정이 영상에 남지 않고, 고칠 때는 재생만 다시 하면 된다(성질 3).

## 선행

task-08, task-09, task-10

## 읽을 문서

- `docs/system-design.md` 2장의 "동작 찾기와 녹화의 분리", 6장
- `docs/data-schemas.md`의 `scenario.json`, `action-log.json`, `config.json`의 `pacing`
- `docs/safety-policy.md` 3장의 Replay, 6장

## 만들 것

- `replay` 단계: 시나리오의 동작을 순서대로 실행하며 녹화한다. 모든 조작은 조작 검사를 거친다
- 속도: 동작 사이 간격, 입력 속도, 자막 줄마다 읽을 시간만큼 머물기
- 기록: 동작의 시각과 위치, 커서의 경로, 가림 대상의 위치(100ms 간격), 자막 줄의 구간
- `raw.mp4` 만들기(1920x1080)
- 어긋남 처리: 대상을 찾지 못하거나 기다림이 시간을 넘기면 어긋난 것이다. 그 화면에서 Scenario Finder의 이어서 찾기를 부르고, 새 시나리오로 처음부터 다시 녹화한다
- 어긋남이 `config.limits.replay_mismatches`에 이르면 `state.json`의 `force_direct`를 켜고 `scenario`부터 다시 실행한다
- 직접 녹화: `scenario` 단계에 더한다. Scenario Finder가 수행하는 동안 녹화하고, 남기지 않은 동작의 구간을 `keep: false`로 기록한다. 이때 `replay` 단계는 `line_times`만 채운다

## 알아둘 것

녹화가 시작되는 시각과 첫 동작의 시각이 어긋나기 쉽다. 아래 시각 맞춤 테스트를 먼저 만들고 그것이 통과하도록 기록 방법을 정한다.

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 시각 맞춤: 누르면 배경색이 바뀌는 조각 HTML을 재생해 녹화한 뒤, 기록된 클릭 시각의 100ms 전 장면은 바뀌기 전 색이고 200ms 뒤 장면은 바뀐 색이다.
- [x] 가림 위치: 스크롤하면 움직이는 요소를 가림 대상으로 둔 조각 HTML에서, 기록된 위치가 스크롤 전후 각각 장면의 실제 위치와 8픽셀 안에서 맞는다.
- [x] 자막 시간: 40자 줄의 구간 길이가 `40 × read_ms_per_char` 이상이다.
- [x] 어긋남: 시나리오의 대상이 없는 조각 HTML에서 이어서 찾기가 불린다(가짜 Scenario Finder).
- [x] 어긋남이 두 번이면 `force_direct`가 켜지고 `scenario`부터 다시 실행되어, `scenario.json`이 `mode: "direct"`이고 `action-log.json`에 `keep: false`인 구간이 있다(가짜 Scenario Finder).
- [x] 조작 검사가 거부하는 동작이 든 시나리오는 그 동작을 실행하지 않고 실패한다.
- [x] 실제 실행: task-09까지 끝난 프로젝트에서 `acetate run`을 하면 `raw.mp4`(1920x1080)와 스키마에 맞는 `action-log.json`이 생긴다.
- [x] `frames/raw/`를 직접 보고 확인: 시나리오의 동작이 순서대로 보이고 마지막 장면에 요약 답이 있다.

## 결과

개인 구독을 연결한 프로젝트에서 `run --from replay`로 11개 동작을 재생했다. ffprobe로 raw.mp4의 H.264, 1920×1080, 70초를 확인했다. action-log.json 검증과 타입 검사, 테스트 38개가 통과했다. frames/raw의 46장을 대조했다. 7788.jpg 질문, 33174.jpg 응답, 36000.jpg 논문, 44000.jpg 본문을 거쳐 69982.jpg에서 오른쪽 요약 답변과 출처를 확인했다. 성공 동작만 재생하고 가림을 유지했다. 서비스별 코드와 범위 밖 기능은 추가하지 않았다.
