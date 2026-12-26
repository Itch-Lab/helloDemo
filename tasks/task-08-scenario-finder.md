# task-08: Scenario Finder

상태: 완료

## 목표와의 연결

깨끗한 영상(성질 1)의 앞 절반이다. AI가 헤매며 찾은 것 중 성공한 동작만 시나리오로 남긴다.

## 선행

task-07. 사이트 로그인 세션이 있어야 한다. 없으면 `막힘`으로 두고 task-09, task-10을 먼저 한다.

## 읽을 문서

- `docs/agents.md` 4장
- `docs/system-design.md` 2장의 "동작 찾기와 녹화의 분리", 4장
- `docs/data-schemas.md`의 `scenario.json`, `Locator`, `Condition`

## 만들 것

- `scenario` 단계: 선택된 기능을 순서대로 수행하고 결과를 받아 `scenario.json`을 만든다
- 실행된 조작의 기록과 번호. 에이전트가 고른 번호로 동작 목록을 만든다
- `content_varies`인 동작의 `Locator`를 `use_name: false`로 만든다
- 이어서 찾기: 재생에 성공한 앞부분과 어긋난 지점을 받아 그 화면에서 계속 찾는 방식. task-11이 부른다
- `repeatable`이 false일 때 `mode: "direct"`로 표시한다. 직접 녹화 자체는 task-11에서 만든다

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 가짜 클라이언트 테스트: 기록에 없는 번호를 고른 결과는 검증에서 거부된다.
- [x] 가짜 클라이언트 테스트: 에이전트가 번호 3개 중 2개만 고르면 `scenario.json`의 동작이 2개다.
- [x] 실제 실행: task-07의 프로젝트에서 `acetate input --set <챗봇에 보낼 글들> --mask all`을 실행하면 `scenario.json`이 스키마에 맞고 `outcome`이 성공이다. (뒤 단계의 "구현되지 않음"에서 멈추는 것이 정상이다.)
- [x] `scenario.json`의 마지막 동작이 `wait`이다.
- [x] 챗봇의 답에 나온 항목을 누르는 동작이 `content_varies: true`이고 그 대상이 `use_name: false`다.
- [x] 그 실행의 로그에 "허가 필요"로 판정되고도 실행된 조작이 없다.
- [x] 도구 호출이 상한 80 안에서 끝났다.
- [x] 스크린샷으로 직접 확인: 마지막 화면에 논문의 요약 답이 있다.

## 결과

시나리오 탐색 도구 23회, 성공 기록 11개, 마지막 s11 wait. s5는 답변에서 열린 논문으로 content_varies=true, use_name=false다. 허가 필요 판정 후 실행된 건은 0건이다. scenario-end.png로 논문과 우측 한국어 요약을 대조했다.
