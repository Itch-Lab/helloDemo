# task-13: 재실행과 실패 처리

상태: 완료

## 목표와의 연결

부분 재실행(성질 3)을 실제 단계로 끝에서 끝까지 확인한다. `system-design.md` 6장의 여섯 상황이 모두 동작해야 한다.

## 선행

task-12

## 읽을 문서

- `docs/system-design.md` 6장
- `docs/agents.md` 2장
- `docs/cli.md` 3장, 4장의 `chat`과 `run`

## 만들 것

앞 task에서 부품은 만들어졌다. 이 task는 여섯 상황을 실제로 돌려 보고, 빠진 연결을 채운다.

| 상황 | 확인할 연결 |
|---|---|
| 사용자가 수정을 요청함 | `chat`에서 Communicator의 `rerun_from`이 실행으로 이어진다 |
| 사용자가 파일을 직접 고침 | 다음 명령이 바뀐 파일을 찾아 알리고 다시 실행한다 |
| 실행 중 정보가 더 필요함 | `request_input`이 묻거나 멈추고, 답을 받은 뒤 이어진다 |
| 재생 화면이 예상과 다름 | 이어서 찾기, 그리고 직접 녹화로 바뀜 |
| 검수에 실패함 | 가리키는 단계부터 다시 실행 |
| 같은 단계가 계속 실패함 | 상한에서 멈추고 `pending.json`과 종료 코드 2 |

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 위 여섯 상황 각각에 테스트가 하나 이상 있다. 없는 것은 이 task에서 쓴다.
- [x] 실제 실행: task-12까지 끝난 프로젝트에서 `acetate chat "확대를 더 적게 써 줘"`를 하면 `brief.json`에 요청이 반영되고, `edit-plan`부터만 다시 실행되어 `scenario.json`, `script.json`, `raw.mp4`의 해시가 그대로다.
- [x] 실제 실행: `script.json`의 한 줄을 직접 고치고 `acetate run`을 하면 출력에 `replay`부터 다시 실행한다는 줄이 있고, `scenario.json`의 해시가 그대로이며, 새 `final.mp4`의 장면 이미지에 고친 자막이 보인다.
- [x] 실제 실행: `config.json`의 Scenario Finder 도구 호출 상한을 3으로 낮추고 `acetate run --from scenario`를 하면 종료 코드 2이고 `pending.json`이 `limit`이다. 확인한 뒤 상한을 되돌린다.
- [x] `acetate status`가 위 세 실행 뒤 각각 실제 상태와 맞는 표를 보여준다.

## 결과

- 38개 테스트와 타입 검사를 통과했다. 여섯 상황은 rerun, state, cli, replay, post, llm 테스트에서 확인했다.
- 확대 축소 요청으로 brief.json에 메모가 추가됐고 확대는 4회에서 1회가 됐다. 로그에는 edit-plan, render, review만 실행됐다. 시나리오, 대본, 원본의 SHA-256은 전후 동일했다.
- 첫 수동 편집 때 셸이 한글을 물음표로 바꿔 UTF-8로 다시 저장했다. `script.json이 바뀌어 replay부터 다시 실행합니다`가 출력됐고 시나리오 해시는 그대로였다. 38000.jpg에서 “답변에 나온 첫 번째 논문을 엽니다” 자막을 직접 확인했다. 두 실행 후 status는 모두 done이고 검수 통과다.
- 호출 상한 3으로 scenario부터 실행했을 때 종료 코드 2, pending.kind=limit, status에서 scenario가 waiting_user이고 뒤 단계는 pending이었다. 상한 80을 복원했다. 이 시험 프로젝트의 대기 상태는 그대로 보존한다.
- 부분 재실행 검증에 필요한 범위만 수행했다. 서비스별 코드는 추가하지 않았다.
