> Claude API 인증이 없어 실서비스 검증이 막혔습니다. ANTHROPIC_API_KEY를 환경 변수에 설정하거나 ant auth login 후 미확인 항목을 실행하세요. 로그인한 전용 Chrome 창도 닫아 주세요.

# task-07: Reverse Engineer

상태: 막힘

## 목표와의 연결

사용자가 주소만 주어도 무엇을 영상으로 만들 수 있는지 알려준다. 서비스의 상태를 바꾸지 않고 관찰만 한다(성질 2).

## 선행

task-06

## 읽을 문서

- `docs/agents.md` 3장
- `docs/data-schemas.md`의 `feature-map.json`, `requirements.json`
- `docs/safety-policy.md` 3장의 Reverse Engineer

## 만들 것

- `feature-map` 단계: 기능 분석
- `requirements` 단계: 필요 정보
- `acetate new`와 `acetate select`가 끝났을 때 보여주는 표

## 완료 조건

여기서 만든 프로젝트 폴더를 task-14까지 이어서 쓴다. 폴더 경로를 이 파일의 맨 아래 "결과"에 적는다.

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [ ] 실제 실행: `acetate new https://paperswithcode.co/ "<project.md의 시나리오를 한 문장으로 쓴 요청>"`이 종료 코드 0으로 끝나고 `feature-map.json`이 스키마에 맞는다.
- [ ] 기능 지도에 `project.md`의 시나리오를 수행하는 데 필요한 기능이 있다. 없으면 프롬프트가 아니라 먼저 로그를 보고 어디까지 관찰했는지 확인한다.
- [ ] 그 실행의 로그에서 Reverse Engineer의 입력, 선택, 키 누르기 조작 중 "허용"으로 판정된 것이 0건이다.
- [ ] 도구 호출이 상한 60 안에서 끝났다.
- [ ] 실제 실행: 필요한 기능을 순서대로 골라 `acetate select`를 하면 종료 코드 0이고 `requirements.json`이 스키마에 맞다.
- [ ] `requirements.json`의 `inputs`에 챗봇에 보낼 글에 해당하는 항목이 있다.
- [ ] 로그인한 화면에 계정 정보가 보인다면 `mask_candidates`에 그것이 있다. 스크린샷으로 직접 대조한다.

## 결과

(프로젝트 폴더 경로, 고른 기능 id)
projects/paperswithcode.co-20261226-224552/ — 인증 대기, 기능 미선택
