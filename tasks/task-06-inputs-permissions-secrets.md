# task-06: 입력, 허가, 민감한 값

상태: 완료

## 목표와의 연결

사용자가 정한 것만 일어나게 하는 통로다(성질 2). 민감한 값이 AI, 파일, 로그 어디에도 남지 않게 한다.

## 선행

task-05

## 읽을 문서

- `docs/safety-policy.md` 4장, 5장, 6장
- `docs/cli.md` 3장의 "단계 중간의 질문", 4장의 `select`와 `input`
- `docs/data-schemas.md`의 `requirements.json`, `inputs.json`, `pending.json`

## 만들 것

- `acetate select`와 `acetate input`의 입력 처리: `--set`, `--mask`, 사람이 있을 때의 질문, 없을 때의 기본값과 오류
- `request_input` 도구: 이미 받은 값이면 바로 돌려주고, 아니면 사람에게 묻거나 멈춘다
- 허가 묻기: 이번만, 계속, 거부. "계속"은 `permissions.json`에 덧붙인다
- 사람이 없을 때의 멈춤: `pending.json`에 이유와 이어가는 방법을 쓰고 종료 코드 2
- 민감한 값: 환경 변수나 보이지 않는 입력으로 받기, `value_ref`로 넣기
- 가리기: `observe`의 구조와 스크린샷, 로그에서 민감한 값을 가린다

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] `acetate input --set`에 민감한 이름을 주면 종료 코드 1이고 값이 어느 파일에도 쓰이지 않는다.
- [x] 사람이 없고 필수 입력값이 빠지면 종료 코드 1이다.
- [x] 사람이 없고 `--mask`가 없으면 `inputs.json`의 `mask_ids`가 모든 후보다.
- [x] 조각 HTML을 쓴 테스트: 환경 변수로 준 민감한 값을 `value_ref`로 입력한 뒤, `observe`의 구조, 스크린샷을 글자로 읽은 결과, 로그 파일, 프로젝트 폴더의 모든 파일에 그 값이 없다. 입력칸에는 실제 값이 들어가 있다.
- [x] 같은 테스트에서 그 값이 화면의 다른 요소에 글로 나타나도 `observe`의 구조에 없다.
- [x] 사람이 없을 때 허가가 필요한 조작을 만나면 `pending.json`이 `permission`이고, `how_to_resume`대로 `permissions.json`을 고친 뒤 다시 실행하면 그 조작이 허용된다.
- [x] 받은 적 있는 이름으로 `request_input`을 부르면 묻지 않고 값을 돌려준다.
