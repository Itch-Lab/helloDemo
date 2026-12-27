# Acetate System Design

이 문서는 Acetate의 구성 요소, 실행 흐름, 에이전트와 도구, 단계 사이에 오가는 데이터를 정의한다.

제품 범위, 에이전트별 프롬프트, 파일의 상세 필드, 보안 정책은 이 문서에서 다루지 않는다.

## 1. 전체 구조

```mermaid
flowchart TB
    U(["사용자"]):::user
    CM["Communicator"]:::ai
    OR[["오케스트레이터"]]:::code

    U -- "대화" --> CM
    CM -- "작업 도구" --> OR
    U -- "선택 · 입력" --> OR

    OR --> RE["Reverse<br/>Engineer"]:::ai
    OR --> SF["Scenario<br/>Finder"]:::ai
    OR --> NR["Narrator"]:::ai
    OR --> ED["Editor"]:::ai
    OR --> RV["Reviewer"]:::ai

    RE --> BT[["브라우저 도구"]]:::code
    SF --> BT
    SF --> IT[["입력 요청 도구"]]:::code
    NR --> SO[["스키마 출력"]]:::code
    ED --> SO
    RV --> SO

    classDef ai fill:#EEEDFE,stroke:#534AB7,color:#3C3489
    classDef code fill:#EFEFEF,stroke:#5E5E5E,color:#2C2C2C
    classDef user fill:#E1F5EE,stroke:#0F6E56,color:#085041
```

보라색은 AI, 회색은 코드, 초록색은 사용자다.

- 사용자의 말은 Communicator가 먼저 받아 요청서로 바꾼 뒤 오케스트레이터에 넘긴다.
- 기능 선택과 정보 입력은 해석이 필요 없으므로 오케스트레이터로 바로 간다.
- 단계의 순서는 오케스트레이터가 코드로 제어한다. 에이전트는 다음 단계를 직접 실행하지 않는다.
- 에이전트끼리는 서로 호출하지 않고, 프로젝트 폴더의 파일로 결과를 주고받는다.

## 2. 실행 흐름

```mermaid
flowchart LR
    subgraph P1["1. 분석"]
        direction TB
        IN(["URL · 요청"]):::user --> CM["Communicator"]:::ai --> RE1["Reverse Engineer<br/>기능 분석"]:::ai --> PICK(["기능 선택"]):::user
    end
    subgraph P2["2. 준비"]
        direction TB
        RE2["Reverse Engineer<br/>필요 정보"]:::ai --> FORM(["정보 입력"]):::user --> SF["Scenario Finder"]:::ai --> NR["Narrator"]:::ai
    end
    subgraph P3["3. 제작"]
        direction TB
        RP[["Replay"]]:::code --> ED["Editor"]:::ai --> RD[["렌더러"]]:::code --> RV["Reviewer"]:::ai
    end
    P1 --> P2 --> P3 --> OUT(["영상 확인"]):::user

    classDef ai fill:#EEEDFE,stroke:#534AB7,color:#3C3489
    classDef code fill:#EFEFEF,stroke:#5E5E5E,color:#2C2C2C
    classDef user fill:#E1F5EE,stroke:#0F6E56,color:#085041
```

| 순서 | 단계 | 입력 | 출력 |
|---|---|---|---|
| 1 | Communicator | URL, 사용자 메시지(선택) | 요청서 |
| 2 | Reverse Engineer: 기능 분석 | URL | 기능 지도 |
| 3 | 사용자: 기능 선택 | 기능 지도 | 선택한 기능 |
| 4 | Reverse Engineer: 필요 정보 | 선택한 기능 | 필요 정보 목록 |
| 5 | 사용자: 정보 입력 | 필요 정보 목록 | 입력값 |
| 6 | Scenario Finder | 선택한 기능, 입력값 | 시나리오 |
| 7 | Narrator | 시나리오, 요청서 | 대본 |
| 8 | Replay | 시나리오, 대본, 입력값 | 원본 영상, 동작 로그 |
| 9 | Editor | 원본 영상, 동작 로그, 대본, 요청서 | 편집 계획 |
| 10 | 렌더러 | 원본 영상, 동작 로그, 편집 계획, 대본, 요청서 | 완성 영상, 정지 구간 단축 기록 |
| 11 | Reviewer | 완성 영상, 정지 구간 단축 기록, 선택한 기능 | 검수 결과 |

### 동작 찾기와 녹화의 분리

Scenario Finder는 AI가 화면을 보고 판단하면서 기능을 끝까지 수행하고, 성공한 동작만 시나리오로 남긴다. Replay는 AI 없이 그 시나리오를 코드로 재생하면서 녹화한다. 이렇게 하면 AI가 헤맨 과정이 영상에 남지 않고, 수정할 때 재생만 다시 하면 된다.

한 번 실행하면 상태가 바뀌어 반복할 수 없는 기능은 예외로 한다. 이 경우 Scenario Finder의 조작을 바로 녹화하고, 불필요한 구간은 편집에서 잘라낸다.

## 3. 구성 요소

### 에이전트 (AI)

| 이름 | 역할 | 도구 | 결과 |
|---|---|---|---|
| Communicator | 사용자의 말을 요청서로 바꾸고, 수정 요청이면 다시 실행할 단계를 정한다. 영상 작업과 무관한 말은 처리하지 않는다. 메시지가 없으면 기본값으로 요청서를 만든다. | 작업 도구 | 요청서 |
| Reverse Engineer | 서비스를 관찰해 기능을 나눈다. 기능을 고른 뒤에는 그 기능에 필요한 정보를 찾는다. | 브라우저 도구 | 기능 지도, 필요 정보 목록 |
| Scenario Finder | 고른 기능을 끝까지 수행해 성공하는 동작 순서를 찾는다. | 브라우저 도구, 입력 요청 도구 | 시나리오 |
| Narrator | 시나리오에 맞춰 설명과 자막을 쓴다. | 없음 | 대본 |
| Editor | 확대, 강조, 컷을 계획한다. | 없음 | 편집 계획 |
| Reviewer | 완성 영상이 고른 기능을 끝까지 보여주는지, 가려야 할 정보가 드러나지 않는지 판정한다. | 없음 | 검수 결과 |

### 코드

| 이름 | 역할 |
|---|---|
| 오케스트레이터 | 단계 실행, 중단, 재실행, 도구 호출 중계 |
| 조작 검사 | 브라우저 조작을 실행하기 전에 허용 여부 판정 |
| Replay | 시나리오 재생, 녹화, 클릭 위치와 시각 기록 |
| 렌더러 | 편집 계획과 자막을 원본 영상에 적용 |

## 4. 도구

다음 행동을 결과에 따라 정해야 하는 Communicator, Reverse Engineer, Scenario Finder만 도구를 쓴다. Narrator, Editor, Reviewer는 정해진 스키마로 결과를 한 번 출력한다.

| 묶음 | 도구 | 하는 일 |
|---|---|---|
| 작업 | `update_brief` | 요청서 수정 |
| | `get_status` | 현재 진행 단계 조회 |
| | `rerun_from` | 지정한 단계부터 다시 실행 |
| 브라우저 | `open_page` | 주소 열기 |
| | `observe` | 현재 화면의 구조와 스크린샷 받기 |
| | `act` | 화면 요소 하나 조작 |
| | `wait_until` | 지정한 상태가 될 때까지 대기 |
| 입력 요청 | `request_input` | 실행을 멈추고 사용자에게 필요한 정보 받기 |

### 호출 과정

```mermaid
sequenceDiagram
    participant A as Scenario Finder
    participant O as 오케스트레이터
    participant G as 조작 검사
    participant B as 브라우저
    loop 목표 달성까지
        A->>O: 도구 호출
        O->>G: 허용 여부 확인
        alt 허용
            G->>B: 조작 실행
            B-->>O: 바뀐 화면
            O-->>A: 결과
        else 허가 필요
            G-->>O: 중단
            O-->>A: 사용자 답변 후 재개
        end
    end
    A->>O: 시나리오 제출
```

### 호출 규칙

- 모든 도구 호출은 오케스트레이터를 거친다.
- 모든 브라우저 조작은 조작 검사를 통과해야 한다. Replay의 조작도 같다.
- Reverse Engineer는 서비스의 상태를 바꾸는 조작을 할 수 없다.
- Scenario Finder는 되돌릴 수 없거나 외부에 영향을 주는 조작을 사용자가 허가한 경우에만 할 수 있다.
- 민감한 값은 AI에 이름만 전달한다. 실제 값은 실행 직전에 코드가 넣는다.
- 단계마다 호출 횟수에 상한을 둔다. 넘으면 멈추고 사용자에게 알린다.

## 5. 데이터

프로젝트마다 로컬 폴더 하나를 쓴다. 사용자는 파일을 직접 고칠 수 있다.

| 파일 | 내용 | 만드는 단계 |
|---|---|---|
| `brief.json` | 요청서 | Communicator |
| `feature-map.json` | 기능 지도 | Reverse Engineer |
| `selection.json` | 선택한 기능 | 사용자 |
| `requirements.json` | 필요 정보 목록 | Reverse Engineer |
| `inputs.json` | 입력값. 민감한 값은 저장하지 않음 | 사용자 |
| `scenario.json` | 시나리오 | Scenario Finder |
| `script.json` | 대본 | Narrator |
| `raw.mp4` | 원본 영상 | Replay |
| `action-log.json` | 동작 로그 | Replay |
| `edit-plan.json` | 편집 계획 | Editor |
| `final.mp4` | 완성 영상 | 렌더러 |
| `render-map.json` | 검수용 장면 시각을 보정하는 정지 구간 단축 기록 | 렌더러 |
| `review.json` | 검수 결과 | Reviewer |

## 6. 재실행과 실패 처리

기본 규칙은 하나다. 어떤 단계의 결과가 바뀌면 그 결과를 쓰는 다음 단계부터 다시 실행한다.

| 상황 | 처리 |
|---|---|
| 사용자가 수정을 요청함 | Communicator가 다시 실행할 단계를 정함 |
| 사용자가 파일을 직접 고침 | 그 파일을 입력으로 쓰는 단계부터 다시 실행 |
| 실행 중 정보가 더 필요함 | 멈추고 사용자에게 받은 뒤 이어서 진행 |
| 재생 화면이 예상과 다름 | 그 지점부터 Scenario Finder를 다시 실행 |
| 검수에 실패함 | 검수 결과가 가리키는 단계부터 다시 실행 |
| 같은 단계가 계속 실패함 | 상한에 이르면 멈추고 사용자에게 알림 |