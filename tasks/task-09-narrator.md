> Claude API 인증이 없어 실서비스 검증이 막혔습니다. ANTHROPIC_API_KEY를 환경 변수에 설정하거나 ant auth login 후 미확인 항목을 실행하세요. task-08의 시나리오가 필요합니다.

# task-09: Narrator

상태: 막힘

## 목표와의 연결

보는 사람이 영상에서 무엇이 일어나는지 자막으로 알게 한다. 자막의 길이가 재생의 속도를 정한다.

## 선행

task-04. 실제 실행은 task-08의 `scenario.json`이 있어야 한다.

## 읽을 문서

- `docs/agents.md` 5장
- `docs/data-schemas.md`의 `script.json`

## 만들 것

- `script` 단계: 한 번 출력으로 대본을 받고 교차 검증한다

## 완료 조건

- [x] `npm run typecheck`와 `npm test`가 통과한다.
- [x] 가짜 클라이언트 테스트: 시나리오에 없는 `step_ids`, 순서가 뒤바뀐 줄, 40자를 넘는 줄은 각각 다시 받는다.
- [ ] 실제 실행: task-08의 프로젝트에서 `acetate run`을 하면 `script.json`이 스키마와 교차 검증에 맞다.
- [ ] `script.json`의 `language`가 `brief.json`과 같다.
- [ ] 직접 읽어 확인: `content_varies`인 동작에 붙은 줄에 그 실행에서 나온 논문 제목이나 이름이 없다.
- [ ] 직접 읽어 확인: 각 줄이 그 줄의 동작들이 하는 일(`intent`)과 맞다.
