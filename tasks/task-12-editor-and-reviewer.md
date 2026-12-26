> Claude API 인증이 없어 실서비스 검증이 막혔습니다. ANTHROPIC_API_KEY를 환경 변수에 설정하거나 ant auth login 후 미확인 항목을 실행하세요. task-11의 녹화도 필요합니다.

# task-12: Editor와 Reviewer

상태: 막힘

## 목표와의 연결

Editor는 영상을 알아보기 쉽게 다듬는다. Reviewer는 사람 대신 세 성질 중 둘을 판정한다: 기능이 끝까지 보이는가, 가릴 정보가 드러나지 않는가.

## 선행

task-11

## 읽을 문서

- `docs/agents.md` 6장, 7장
- `docs/data-schemas.md`의 `edit-plan.json`, `review.json`, `frames/`
- `docs/system-design.md` 6장

## 만들 것

- `edit-plan` 단계: 장면 이미지와 동작 로그를 주고 편집 계획을 받아 검증한다
- `review` 단계: 완성 영상의 장면 이미지를 주고 검수 결과를 받는다
- 검수 실패의 처리: `issues`의 `rerun_from` 중 가장 앞 단계부터 다시 실행한다. `inputs`를 가리키면 사용자 차례로 멈춘다

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 가짜 클라이언트 테스트: `data-schemas.md`의 편집 계획 조건 네 가지를 각각 어긴 계획은 다시 받는다.
- [x] 가짜 단계 테스트: 검수가 `rerun_from: "script"`로 실패하면 `script`부터 다시 실행되고, 계속 실패하면 시도 상한에서 멈춘다.
- [x] 가짜 단계 테스트: 세 `checks` 중 하나라도 실패인데 `verdict`가 `pass`인 결과는 거부된다.
- [ ] 실제 호출: 이메일 주소가 또렷이 보이는 조각 HTML의 장면 이미지와 "계정 이메일을 가리기로 함"을 Reviewer에 주면 `no_exposure`가 실패다.
- [ ] 실제 실행: task-11까지 끝난 프로젝트에서 `acetate run`을 하면 `edit-plan.json`, `final.mp4`, `review.json`이 생기고 모두 스키마에 맞다.
- [ ] `edit-plan.json`의 `cut`을 직접 대조: 잘린 구간의 `frames/raw/` 장면이 실제로 기다리는 화면이다.
- [ ] `review.json`의 각 `evidence`가 가리키는 시각의 `frames/final/` 장면을 직접 보고, 판정의 근거가 그 장면에 실제로 있는지 확인한다.
