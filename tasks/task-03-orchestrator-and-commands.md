# task-03: 오케스트레이터와 명령

상태: 완료

## 목표와의 연결

단계의 순서, 멈춤, 재실행을 코드가 제어한다. 실제 단계를 넣기 전에 가짜 단계로 전체 흐름을 끝까지 통과시켜, 뒤 task가 단계 하나씩만 바꾸면 되게 한다.

## 선행

task-02

## 읽을 문서

- `docs/system-design.md` 1장, 2장, 6장
- `docs/cli.md` 전체
- `docs/data-schemas.md` 3장, `state.json`, `pending.json`

## 만들 것

- 단계의 공통 형태: 프로젝트 폴더를 받아 입력 파일을 읽고 출력 파일을 쓴다. 단계는 다른 단계를 부르지 않는다
- 단계 등록소: 단계 id로 구현을 찾는다. 테스트는 가짜 구현을 등록한다. 아직 구현하지 않은 단계는 "구현되지 않음" 오류를 낸다
- 실행기: 다시 실행할 가장 앞 단계부터 순서대로 실행한다. 사용자 단계에서 멈춘다. 실패하면 시도 상한까지 다시 하고, 넘으면 `pending.json`을 쓰고 멈춘다
- 명령: `new`, `select`, `input`, `run`, `chat`, `status`. 출력 형식, `--project`, `--json`, 종료 코드, 마지막 줄 `다음:`
- 프로젝트 폴더 만들기와 `projects/.current`
- 실행 로그 `logs/<시각>.jsonl`

이 task에서 `chat`은 Communicator 단계를 부르는 데까지만 만든다. Communicator는 task-04에서 만든다.

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 가짜 단계 11개를 등록한 테스트에서 `new`, `select`, `input`에 해당하는 실행을 차례로 하면 12개 파일이 모두 생기고 모든 단계가 `done`이다.
- [x] 같은 테스트에서 `new` 뒤에는 `selection`이, `select` 뒤에는 `inputs`가 `waiting_user`다.
- [x] 가짜 단계가 계속 실패하면 세 번 시도한 뒤 멈추고, `pending.json`이 있고, 종료 코드가 2다.
- [x] 완성된 가짜 프로젝트에서 `script.json`을 고치고 `run`을 하면 `replay`부터 실행되고, 출력에 어느 단계부터 다시 실행하는지 한 줄이 있다.
- [x] `acetate status`가 단계 11개의 상태를 보여준다. `--json`을 주면 유효한 JSON 하나만 쓴다.
- [x] 프로젝트가 없을 때 `acetate status`는 종료 코드 1이다.
