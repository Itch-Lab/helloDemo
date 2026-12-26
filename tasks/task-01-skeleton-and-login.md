# task-01: 저장소 뼈대와 acetate login

상태: 완료

## 목표와의 연결

모든 task의 바탕이다. `acetate login`은 사용자가 자리를 비우기 전에 해야 하는 유일한 일(사이트 로그인)을 가능하게 한다.

## 선행

없음

## 읽을 문서

- `docs/cli.md` 3장, 4장의 `acetate login`
- `docs/safety-policy.md` 5장의 로그인 부분
- `docs/decisions.md` 1장

## 만들 것

- TypeScript 프로젝트: `package.json`, `tsconfig.json`, 스크립트 `build`, `typecheck`, `test`
- `.gitignore`: `node_modules/`, `dist/`, `projects/`, `tools/`, `.env*`
- `acetate` 명령의 진입점: `--help`, `--version`, 알 수 없는 명령은 종료 코드 1
- 전용 브라우저 프로필을 여는 부품: 사이트마다 폴더 하나, 닫았다 다시 열어도 로그인 상태가 남는다
- `acetate login <url>`: 프로필로 창을 열고, 사용자가 창을 닫으면 종료 코드 0으로 끝난다
- `README.md`: 설치와 실행 방법 다섯 줄 이내

## 알아둘 것

- 구글 로그인은 자동화용 Chromium을 거부하는 일이 있다. 전용 프로필을 여는 모든 곳(`acetate login`과 이후의 모든 브라우저 세션)은 컴퓨터에 설치된 Chrome을 쓴다. 프로필을 만든 브라우저와 여는 브라우저가 다르면 저장된 로그인 상태를 읽지 못한다.
- `~/.acetate/profiles/paperswithcode.co/`는 2026-12-26에 설치된 Chrome으로 미리 만들었고, 사용자가 거기에 로그인해 두기로 했다. 이 폴더를 지우거나 새로 만들지 않는다. 테스트는 다른 이름의 프로필을 쓴다.

## 완료 조건

- [x] `npm run typecheck`가 통과한다.
- [x] `npm test`가 통과한다. 포함하는 테스트: 프로필을 열어 값을 저장하고 닫은 뒤, 다시 열었을 때 그 값이 남아 있다.
- [x] `acetate --help`의 출력에 `login`이 있다.
- [x] `acetate login`을 주소 없이 실행하면 종료 코드 1이다.
- [x] 프로필 폴더가 저장소 밖(`~/.acetate/profiles/`)에 만들어진다.

## 끝난 뒤

바로 task-02로 간다. 로그인은 미리 되어 있다. 뒤 task에서 로그인 화면으로 보내지면 세션이 만료된 것이므로 `AGENTS.md`의 "멈추는 경우"대로 한다.
