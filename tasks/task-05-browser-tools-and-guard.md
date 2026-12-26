# task-05: 브라우저 도구와 조작 검사

상태: 완료

## 목표와의 연결

허가된 조작(성질 2)을 지키는 곳이다. 모든 브라우저 조작이 실행 전에 조작 검사를 거친다.

## 선행

task-04

## 읽을 문서

- `docs/safety-policy.md` 1장부터 4장, 8장
- `docs/system-design.md` 4장
- `docs/data-schemas.md`의 `Locator`와 `Condition`, `permissions.json`

## 만들 것

- 브라우저 세션: 전용 프로필, `config.video`의 화면 크기, `config.headless`
- `open_page`, `observe`, `act`, `wait_until`
  - `observe`는 접근성 구조(요소마다 임시 번호, 역할, 이름, 글, 상태, 위치)와 스크린샷을 낸다
  - `act`는 임시 번호로 요소를 받는다. 실행할 때 그 요소의 `Locator`를 코드가 만들어 기록한다
  - `wait_until`은 `Condition`을 받는다
- `Locator`를 만드는 함수와, `Locator`로 요소를 다시 찾는 함수
- 조작 검사: `safety-policy.md` 2장, 3장의 규칙. 위험 목록은 자료 파일 하나
- `permissions.json`의 `allow`와 `allowed_origins`로 판정하기. 사람에게 묻는 부분은 task-06에서 만든다
- 조작 뒤의 확인: 주소가 대상 사이트 밖으로 바뀌면 되돌리기, 새 탭 처리, 알림창 처리
- 모든 호출과 판정의 로그

## 알아둘 것

사이트의 봇 차단은 화면 없는 브라우저에 더 자주 걸린다. 차단 화면을 만나면 `config.headless`를 false로 바꿔 한 번 더 해 보고, 그래도 차단되면 멈춘다. 그 밖의 방법으로 차단을 피하지 않는다.

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 조작 검사 테스트가 `safety-policy.md` 2장과 3장의 표에 있는 모든 줄을 하나 이상씩 다룬다. 위험 목록의 네 갈래마다 한국어와 영어 낱말 하나씩을 다룬다.
- [x] `post`가 `poster`에 맞지 않는 테스트가 있다.
- [x] `name_pattern`과 `url_pattern`이 둘 다 없는 허가 항목을 받지 않는 테스트가 있다.
- [x] 조각 HTML을 쓴 브라우저 테스트가 다음을 모두 다룬다.
  - 목록의 세 번째 링크를 누른 뒤, 링크들의 글을 바꾼 같은 구조의 화면에서 그 `Locator`가 세 번째 링크를 찾는다(`use_name: false`).
  - 글이 조금씩 늘어나다 멈추는 요소에 `text_stable`이 멈춘 뒤에야 끝난다.
  - 밖으로 가는 링크를 누르면 거부되고 화면이 그대로다.
  - Reverse Engineer 역할로 입력칸에 입력하면 거부된다.
- [x] 실제 사이트: `open_page`와 `observe`로 https://paperswithcode.co/ 의 구조와 스크린샷을 받는다. 스크린샷이 1920x1080이다.
