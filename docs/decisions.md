# Acetate Decisions

문서에 없던 것을 정한 기록이다. 문서를 쓸 때 정한 기본값이 먼저 있고, 그 아래에 구현하면서 내린 결정을 덧붙인다.

## 1. 문서를 쓸 때 정한 기본값

사용자가 문서 검토 때 확인할 항목이다. 바꾸려면 해당 문서와 이 표를 함께 고친다.

### system-design.md에 더하거나 풀어 쓴 것

| 항목 | 정한 것 | 이유 |
|---|---|---|
| 기능 선택 | 여러 기능을 순서대로 골라 한 영상으로 잇는다 | 사용자가 정함. 최종 시나리오가 기능 네 개를 잇는 흐름이다 |
| 실행마다 달라지는 화면 | 시나리오의 대상을 구조로 기록한다. 재생이 두 번 어긋나면 직접 녹화로 바꾼다 | 사용자가 정함. 챗봇의 답은 실행마다 달라 문구로는 재생할 수 없다 |
| 시나리오 제출 | Scenario Finder는 남길 동작을 기록 번호로 고르고, 요소의 위치 정보는 코드가 만든다 | AI가 없는 요소를 지어내지 못하게 한다 |
| 단계 중간의 질문 | 사람이 있으면 그 자리에서 묻고 이어간다. 없으면 멈추고, 답을 받은 뒤 그 단계를 처음부터 다시 실행한다 | 명령이 끝나면 브라우저와 대화가 사라져 중간부터 이어갈 수 없다 |
| 메시지 없는 `new` | Communicator를 부르지 않고 코드가 기본 요청서를 쓴다 | 해석할 말이 없다 |
| `update_brief` | 요청서만 고친다. 다시 실행할 단계는 `rerun_from`으로만 정한다 | 요청서가 바뀔 때마다 대본부터 다시 만들면 편집만 고치는 요청에도 녹화를 다시 한다 |
| Reviewer의 입력 | 완성 영상, 선택한 기능에 더해 가리기로 한 정보의 설명과 대본을 준다 | 무엇이 가려져야 하는지 알아야 판정할 수 있다 |
| 영상을 AI에 주는 방법 | 장면 이미지와 동작 로그를 준다. 동작마다 한 장, 그 사이 2초마다 한 장 | 사용자가 정함 |
| 직접 녹화의 헤맨 구간 | 동작 로그의 `keep: false`로 표시하고 렌더러가 반드시 잘라낸다 | Editor가 빠뜨려도 헤맨 과정이 영상에 남지 않는다 |
| 커서 | 렌더러가 동작 로그를 보고 커서와 클릭 표시를 그린다 | 사용자가 정함. 브라우저 녹화에는 마우스가 찍히지 않는다 |

### 자잘한 기본값

| 항목 | 정한 것 |
|---|---|
| 프로젝트 폴더 | 명령을 실행한 폴더 아래 `projects/<host>-<YYYYMMDD-HHmmss>/`. 마지막으로 쓴 프로젝트는 `projects/.current` |
| 브라우저 프로필 | `~/.acetate/profiles/<host>/`. 설치된 Chrome으로만 연다 |
| 설치한 도구 | 저장소의 `tools/` (커밋하지 않음) |
| 설정 | 프로젝트 폴더의 `config.json`. 값은 `data-schemas.md` |
| 민감한 값의 환경 변수 | `ACETATE_SECRET_<이름의 대문자>` |
| 사람 없이 실행할 때 가림 | 모든 후보를 가린다 |
| 로그 | 실행마다 `logs/<시각>.jsonl` |
| 종료 코드 | 0 정상, 1 오류, 2 사용자 조치 필요 |
| 언어와 도구 | TypeScript, Node 22, Playwright, 테스트는 vitest |
| 모델 | `claude-opus-5-6`, effort `medium` |
| 자막 글꼴 | 시스템의 한글 글꼴. Windows는 맑은 고딕 |
| 소스 구조 | `src/` 아래 `cli`, `orchestrator`, `stages`, `tools`, `guard`, `browser`, `replay`, `renderer`, `llm`, `schemas` |

### 확인이 필요한 것

| 항목 | 상태 |
|---|---|
| ffmpeg 라이선스 | LGPL 빌드만 쓰기로 함. 보안관리부서 확인 필요 |
| `safety-policy.md` | 초안. 보안관리부서 검토 필요 |
| paperswithcode.co의 자동 조작 허용 여부 | 약관을 찾지 못함. 사용자가 확인 |
| Read paper가 사이트 밖으로 나가는 경우 | 미리 허가되지 않음. 그런 경우 멈추고 알린다 |

## 2. 구현하면서 내린 결정

아래 형식으로 덧붙인다. 지우지 않는다. 뒤집을 때는 새 항목을 쓰고 앞 항목을 가리킨다.

```
### YYYY-MM-DD task-NN: <무엇을 정했나>
- 정한 것:
- 이유:
- 되돌리는 방법:
```

의존성을 추가했을 때는 이름, 버전, 라이선스를 적는다.

### 2026-12-26 task-01: Chrome 전용 프로필과 CLI 초기화
- 정한 것: typescript 5.9.3 Apache-2.0, @types/node 22.18.6 MIT, vitest 3.2.6 MIT, playwright 1.56.1 Apache-2.0. 테스트는 별도 프로필로 격리한다.
- 이유: Chrome 전용 프로필과 CLI 초기화에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-02: 파일 검증과 단계별 변경 판정
- 정한 것: zod 4.1.12 MIT. 파일 읽기와 쓰기에 같은 스키마를 적용하고 임시 파일을 교체한다.
- 이유: 파일 검증과 단계별 변경 판정에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-03: 단계 실행과 CLI 중단 및 재개
- 정한 것: JSON 상태 출력에는 stages와 pending도 포함한다.
- 이유: 단계 실행과 CLI 중단 및 재개에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-04: Claude 도구 루프와 인증 대기 처리
- 정한 것: @anthropic-ai/sdk 1.25.0 Apache-2.0. beta.messages.stream, fallbacks default, output_config.format으로 도구 루프의 최종 응답까지 받는다. 등록 도메인 검사에 사용할 tldts 7.0.19 MIT도 설치했다.
- 이유: Claude 도구 루프와 인증 대기 처리에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-05: 브라우저 관찰과 역할별 조작 검사
- 정한 것: 로그인용 프로필이 열려 있어 관찰 전용 테스트 프로필로 공개 화면만 확인했다. 외부 이동은 가능하면 탐색 요청 전에 차단한다.
- 이유: 브라우저 관찰과 역할별 조작 검사에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-06: 입력값 수집과 민감 정보 가림 및 허가 재개
- 정한 것: Windows 내장 OCR로 테스트 스크린샷을 확인한다. 루트 tools 폴더만 제외한다.
- 이유: 입력값 수집과 민감 정보 가림 및 허가 재개에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-07: 기능 분석과 필요 정보 수집 단계 연결
- 정한 것: pngjs 7.0.0 및 @types/pngjs 6.0.5 MIT로 Claude에 전달할 화면만 폭 1280으로 축소한다.
- 이유: 기능 분석과 필요 정보 수집 단계 연결에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-08: 기록 번호로 성공 동작 선택 및 이어서 찾기
- 정한 것: 실행한 조작의 오름차순 부분집합만 허용하고 마지막 대기를 검증한다.
- 이유: 기록 번호로 성공 동작 선택 및 이어서 찾기에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-09: 자막 생성과 동작 순서 검증
- 정한 것: Narrator에 필요한 동작 정보만 보내고 언어를 교차 검증한다.
- 이유: 자막 생성과 동작 순서 검증에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-10: ffmpeg 빌드
- 정한 것: [FFmpeg n8.1.4-49-gaa9f7a5289-20261226](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-12-26-12-40/ffmpeg-n8.1.4-49-gaa9f7a5289-win64-lgpl-shared-8.1.zip) LGPL-3.0 별도 실행, libopenh264 인코딩. SHA256 FB5CFAAAE79A99030C4F906D8B58B6107213960C9CEDAFC9A9AB60FC9AEEACAB
- 이유: GPL 및 nonfree 비활성화, 실제 1080p H.264 출력 확인.
- 되돌리는 방법: tools/ffmpeg 교체 후 재검증.

    configuration: --prefix=/ffbuild/prefix --pkg-config-flags=--static --pkg-config=pkg-config --cross-prefix=x86_64-w64-mingw32- --arch=x86_64 --target-os=mingw32 --enable-version3 --disable-debug --enable-shared --disable-static --disable-w32threads --enable-pthreads --enable-iconv --enable-zlib --enable-libxml2 --enable-libzimg --enable-libvmaf --enable-fontconfig --enable-libharfbuzz --enable-libfreetype --enable-libfribidi --enable-lcms2 --enable-vulkan --enable-libshaderc --enable-libdav1d --enable-libvorbis --enable-librav1e --enable-librsvg --disable-libxcb --disable-xlib --disable-libpulse --enable-gmp --enable-lzma --enable-liblcevc-dec --enable-opencl --enable-amf --enable-libaom --disable-avisynth --enable-chromaprint --disable-libdavs2 --disable-libdvdread --disable-libdvdnav --disable-libfdk-aac --enable-ffnvcodec --enable-cuda-llvm --disable-frei0r --enable-libgme --enable-libkvazaar --enable-libaribb24 --enable-libaribcaption --enable-libass --enable-libbluray --enable-libjxl --enable-libmp3lame --enable-libopus --enable-libplacebo --enable-librist --enable-libssh --enable-libtheora --enable-libvpx --enable-libwebp --enable-libzmq --enable-lv2 --enable-libvpl --enable-openal --enable-liboapv --enable-libopencore-amrnb --enable-libopencore-amrwb --enable-libopenh264 --enable-libopenjpeg --enable-libopenmpt --disable-librubberband --enable-schannel --enable-sdl2 --enable-libsnappy --enable-libsoxr --enable-libsrt --enable-libsvtav1 --enable-libtwolame --enable-libuavs3d --disable-libdrm --enable-vaapi --enable-vapoursynth --disable-libvidstab --enable-libvvenc --disable-whisper --disable-libx264 --disable-libx265 --disable-libxavs2 --disable-libxvid --disable-libzvbi --extra-cflags=-DLIBTWOLAME_STATIC --extra-cxxflags= --extra-libs=-lgomp --extra-ldflags=-pthread --extra-ldexeflags= --cc=x86_64-w64-mingw32-gcc --cxx=x86_64-w64-mingw32-g++ --ar=x86_64-w64-mingw32-gcc-ar --ranlib=x86_64-w64-mingw32-gcc-ranlib --nm=x86_64-w64-mingw32-gcc-nm --extra-version=20261226

### 2026-12-26 task-11: Chrome 장면 시각에 맞춘 녹화와 재생 복구
- 정한 것: Chrome이 전달한 JPEG 장면을 메모리에 보관한 뒤 프레임 시각에 맞춰 ffmpeg 파이프로 보낸다. 한 번만 가능한 동작을 반복하지 않도록 탐색부터 캡처하고 직접 모드일 때만 저장한다.
- 이유: Chrome 장면 시각에 맞춘 녹화와 재생 복구에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-12: 장면 기반 편집 계획과 검수 실패 재실행
- 정한 것: 원본 장면은 가림 필터를 적용한 후 추출하며 검수 지적 중 가장 앞 단계부터 다시 실행한다.
- 이유: 장면 기반 편집 계획과 검수 실패 재실행에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-13: 입력 재개와 편집 부분 재실행 검증
- 정한 것: prettier 3.6.2 MIT로 소스와 테스트를 정리했다. 명시적 사용자 대기 중에는 기존 응답을 재사용하지 않는다. 전용 프로필이 잠긴 경우 창 닫기 안내를 남긴다.
- 이유: 입력 재개와 편집 부분 재실행 검증에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-14: 최종 시나리오 인증 중단과 목표 점검 기록
- 정한 것: Claude 전달용 JSON 스키마에서 pattern처럼 검증 키워드와 이름이 같은 도구 인자도 보존한다. 새 프로젝트의 인증 대기 상태는 수정하지 않았다.
- 이유: 최종 시나리오 인증 중단과 목표 점검 기록에 필요한 범위로 한정한다.
- 되돌리는 방법: 해당 task 커밋을 되돌린다.

### 2026-12-26 task-04: 개인 구독 경로와 유료 API 분리
- 정한 것: 사용자가 요청한 대로 설치된 Claude Code 2.1.358을 별도 프로세스로 호출한다. 새 패키지는 없다. 기본값은 개인 구독이다. SDK는 ACETATE_PROVIDER=api에서만 호출한다. 계정 전환이나 과금 설정 변경은 직접 하지 않는다.
- 이유: 회사 계정 사용과 유료 전환을 막고 기존 브라우저 정책을 유지한다. 추가 사용 비활성화는 첫 요청 전에 계정에서 확인해야 한다. 한도 이벤트는 응답 시점에만 오며 같은 세션 내에서는 상태가 바뀔 때 갱신된다.
- 되돌리는 방법: SDK 명시 선택 또는 이 변경 커밋을 되돌린다.

### 2026-12-26 task-07: 반복 선택된 기능의 맥락 전달
- 정한 것: 최초 분석에서 선택한 세 단계의 두 질문을 한 입력으로 합친 경우가 있어, 필요 정보와 탐색에 요청서를 참고로 제공한다. 화면은 현재 영역과 주요 조작 요소 중심으로 압축하며 원래 요소 번호를 유지한다.
- 이유: 같은 기능을 두 번 수행해도 단계별 입력을 구분하고 구독 사용량을 줄인다.
- 되돌리는 방법: 참고 요청과 화면 압축을 제거한다.

### 2026-12-26 task-08: 새 창과 동적 목록의 재생
- 정한 것: 새 탭의 첫 요청에 프레임이 없으면 최상위 이동으로 검사한다. 고정 버튼은 이름을 우선하고 동적 결과는 순서로 찾는다. 긴 입력은 글자 수에 맞춰 제한 시간을 늘린다. 확인용 마지막 가림 화면은 프로젝트의 scenario-end.png에 둔다.
- 이유: 새 탭 생성 직전 브라우저 요청이 먼저 왔고, 이전 대화가 늘면서 고정 버튼의 위치가 바뀌었다.
- 되돌리는 방법: 해당 커밋을 되돌린다.

### 2026-12-27 task-11: 녹화 전환과 연락처 보호
- 정한 것: 대기 조건의 결과를 보여 줄 시간을 두고, 나중에 뜨는 로딩 표시를 다시 확인한다. 메일 기호가 있는 줄은 문서 영역에 맞춰 가린다. 세로 문서 캔버스에 텍스트 레이어가 없을 때는 첫 화면의 연락처 예상 영역을 보호한다. 가림을 앞뒤로 연장하고 하나의 마스크 영상으로 합성한다.
- 이유: DOM이 먼저 바뀐 뒤에도 이전 화면이 녹화된 장면이 있었다. 긴 녹화에서 영역마다 영상을 분할해 합성하면 처리 시간이 지나치게 늘어난다. 이미지에만 있는 연락처는 자동 검출을 보장하지 못하므로 검수를 유지한다.
- 되돌리는 방법: 이 커밋의 녹화기와 렌더러를 되돌린다.

### 2026-12-27 task-12: 편집과 검수 근거
- 정한 것: 자를 수 있는 빈 구간을 Editor에 제공한다. Reviewer는 요청서와 단계별 목적을 같이 읽고 실제 요청의 기능, 가림, 자막을 모두 검수한다. 정기 표본 사이에만 나오는 자막은 중앙 시각에 한 장 더 뽑는다. 연락처 예측 영역은 이전 장면까지 번지지 않게 시작 여유를 줄였다.
- 이유: 대기 동작과 겹치는 편집과 요청 밖 부가 기능을 요구하는 검수가 있었다. 1.3초인 자막이 2초 간격의 장면에서 빠졌다.
- 중단된 검수 뒤 시작 단계를 명시하면 이전에 완성한 파일을 검증해 재사용한다. 입력과 허가 대기는 그대로 유지한다.
- 되돌리는 방법: 이 커밋의 단계 입력, 추출, 재시작 변경을 함께 되돌린다.

### 2026-12-27 task-14: 부가 표시가 붙은 고정 링크 재생
- 정한 것: 이름에 줄바꿈이 있는 짧은 고정 버튼과 링크도 이름으로 찾는다. 접근성 이름이 화면 표시와 다르면 줄바꿈을 정규화한 전체 문구를 같은 역할 안에서 찾는다. 변하는 응답 항목은 기존대로 순서로 참조한다.
- 이유: 첫 실행에서 응답마다 결과가 달라져 상세 페이지에서 링크 순서가 한 칸 이동했다. 조각 HTML에서 앞에 다른 링크가 생기고 표시 일부가 접근성 트리에서 빠져도 대기와 클릭 모두 맞는 대상을 찾는지 확인했다.
- 되돌리는 방법: 고정 대상의 줄바꿈 제외 조건을 복원하고 여러 줄 문구를 찾는 분기를 제거한다.

### 2026-12-27 task-14: 이름을 쓰는 가림 대상의 순번
- 정한 것: 이름으로 찾는 가림 대상의 순번이 0보다 크면 첫 일치 항목도 함께 보호한다. 조작에는 적용하지 않는다. 분석 안내에도 이름 안의 순번과 역할 전체 순번을 구분했다.
- 이유: 두 번째 프로젝트의 입력 전 검사에서 역할 전체의 순번이 이름 조건과 함께 지정됐다. 하나만 일치하면 원래 순번으로는 가림이 빠질 수 있어 화면 관찰과 영상에 같은 보완을 적용했다. 같은 이름이 여러 번 표시되면 두 위치 사이까지 더 가려질 수 있다.
- 되돌리는 방법: 가림 조회를 일반 대상 조회로 복원한다.

### 2026-12-27 task-14: 대소문자와 긴 녹화 처리
- 정한 것: 두 줄짜리 고정 이름은 전체 문구를 공백과 영문 대소문자 차이만 허용해 대조한다. 2차 실행 중 첫 메뉴가 일치하지 않아 실제 페이지를 읽기 전용으로 검사했다. CSS로 대문자화한 표시와 DOM 텍스트가 달랐다. 수정 뒤 첫 메뉴와 상세 화면의 읽기 링크가 각각 한 개씩 일치했다.
- 두 번째 새 실행은 직접 녹화로 전환한 뒤 318초 원본의 장면 추출식이 ffmpeg의 식 깊이 한도를 넘어 중단됐다. 같은 실행의 자동 재시도 3회가 동일한 오류였다. 장면과 잘라낼 구간의 합을 균형 있게 묶어 171개 시각 모두 디코딩되는지 확인했다. 원본 표본은 유지하고, 이미 제거하기로 확정한 실패 구간의 이미지는 Editor에 보내지 않는다.
- 되돌리는 방법: 전체 이름 대조 및 추출식 생성과 표본 전달 변경을 되돌린다.

### 2026-12-27 편집 기본값과 포인터 표시
- 사용자 피드백에 따라 확대를 기본으로 끈다. 요청서의 allow_zoom이 true인 경우에만 편집 계획과 렌더링에 적용한다. 기존 요청서에 필드가 없는 경우도 전체 화면을 유지한다. 확대를 요청한 경우에는 1.35배로 제한하고 0.8초보다 짧은 구간은 생략한다.
- 렌더러는 기록한 위치 사이를 부드럽게 보간해 흰 외곽선의 화살표를 표시하고, 클릭할 때 0.5초간 파란 원을 넓힌다. 입력 중에는 커서를 글자 아래로 옮긴다. 실제 마우스 움직임을 추가로 수집하지 않는다. 잘린 구간은 경로에서 제외하고 자막은 화면 변환 뒤에 그린다.
- 기존의 pngjs와 FFmpeg로 커서 이미지를 메모리에서 전달한다. 새 의존성이나 외부 애셋은 없다. 이전 동작으로 되돌릴 때는 이 커밋을 되돌린다.

### 2026-12-27 동일한 화면의 재생 시간 제한
- 사용자 요청에 따라 렌더러가 정지 구간을 3초 미만으로 줄인다. FFmpeg로 커서, 자막, 가림 처리를 마친 화면을 480×270에서 매 프레임 비교한다. 압축 오차를 고려해 정지 판정 임계값은 0.0001, 유지 시간은 2.9초로 정했다. 30fps에서 앞 44장과 뒤 43장을 남긴다. 영상 끝에서 멈춘 경우에도 적용한다.
- 기존 컷과 효과를 적용한 뒤 정지 구간 가운데를 덜어낸다. 분석에 한 번 더 시간이 들지만 중간 영상을 다시 압축할 필요가 없고 원본과 동작 로그가 보존된다. 검수 장면은 render-map.json의 삭제 구간을 반영한다. 기존 실행에 이 파일이 없으면 렌더링부터 다시 한다.
- 이전 동작으로 되돌리려면 이 커밋을 되돌리고 원본에서 다시 렌더링한다.
