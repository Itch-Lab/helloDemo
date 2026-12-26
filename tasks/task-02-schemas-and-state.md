# task-02: 파일 스키마와 상태

상태: 완료

## 목표와의 연결

단계는 파일로만 결과를 주고받는다. 파일의 모양과 "무엇이 바뀌었는가"의 판정이 정확해야 부분 재실행(성질 3)이 성립한다.

## 선행

task-01

## 읽을 문서

- `docs/data-schemas.md` 전체
- `docs/system-design.md` 5장, 6장

## 만들 것

- `data-schemas.md` 4장의 모든 JSON 파일에 대한 스키마와, 검증하며 읽고 쓰는 함수
- 스키마만으로 잡히지 않는 교차 검증: `script.json`의 `step_ids`가 시나리오에 있고 순서가 맞는가, `selection.json`의 id가 기능 지도에 있는가, `edit-plan.json`의 조건
- `data-schemas.md` 3장의 단계 표를 코드의 자료로 옮긴 것 하나. 다른 코드는 이 자료만 본다
- 파일 해시와 `state.json` 읽고 쓰기
- 다시 실행할 단계를 정하는 함수: 현재 파일과 `state.json`을 받아 다시 실행할 단계의 목록을 낸다
- `rerun_from`의 상태 변경
- 기본값으로 `config.json`과 `brief.json`을 만드는 함수

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 12개 파일 중 JSON 10개와 `state.json`, `config.json`, `permissions.json`, `pending.json` 각각에 유효한 예와 무효한 예의 테스트가 있다.
- [x] 교차 검증 세 가지 각각에 실패하는 예의 테스트가 있다.
- [x] 다시 실행 판정 테스트가 다음을 모두 다룬다.
  - 아무것도 바뀌지 않으면 빈 목록이다.
  - `script.json`을 고치면 `replay`부터다.
  - `edit-plan.json`을 고치면 `render`부터다.
  - `brief.json`의 `tone`을 고치면 `script`부터이고 `feature-map`은 아니다.
  - `selection.json`을 유효한 다른 id로 고치면 `requirements`부터다.
  - 기능 지도가 바뀌어 `selection.json`의 id가 무효가 되면 `selection`이 `waiting_user`다.
  - `rerun_from("edit-plan")` 뒤에는 `edit-plan`, `render`, `review`만이다.
