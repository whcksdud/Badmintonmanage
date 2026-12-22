# 🏸 Badminton Manager

배드민턴 모임의 참석자, 경기 편성, 코트 배정과 기록을 관리하는 설치형 웹 앱입니다.

**[웹 앱 실행하기](https://whcksdud.github.io/Badmintonmanage/)**

[![예시 데이터로 촬영한 코트판과 대기 코트](./docs/screenshots/court-overview.jpg)](./docs/screenshots/court-overview.jpg)

## 빠른 시작

1. **참석자 선택** — `대기실 → 참석자 추가`에서 오늘 참가할 회원을 불러옵니다.
2. **경기 편성** — 일반 코트를 추가한 뒤 대기 코트에서 `자동 편성` 또는 `수동`으로 네 명을 편성합니다.
3. **코트 배정** — 편성 카드를 선택하고 `코트 배정`(휴대폰은 화면 아래)을 눌러 대상 코트의 `다음 대기`에 넣습니다.
4. **경기 진행** — `경기 시작 · 선수 입장`(휴대폰은 `시작`)으로 시작하고, `경기 종료`(휴대폰은 `종료`)로 기록을 저장합니다.

## 화면 둘러보기

| 대기실 | 참석자 선택 |
| --- | --- |
| [![선수별 대기 시간과 현재·다음 코트](./docs/screenshots/roster-overview.jpg)](./docs/screenshots/roster-overview.jpg) | [![회원 명단에서 참석자를 선택하는 화면](./docs/screenshots/attendee-selection.jpg)](./docs/screenshots/attendee-selection.jpg) |

| 경기 기록 | 설정 및 관리 |
| --- | --- |
| [![최근 경기의 팀 구성과 점수·승패](./docs/screenshots/match-history.jpg)](./docs/screenshots/match-history.jpg) | [![새 모임 시작과 백업·복구](./docs/screenshots/settings.jpg)](./docs/screenshots/settings.jpg) |

## 자주 쓰는 기능

| 할 일 | 앱에서 누를 곳 |
| --- | --- |
| 팀 변경·선수 교체 | 코트의 선수 이름 |
| 예약 이동·취소 | `다음 대기` 제목 옆 화살표 또는 `×` |
| 회원 등록·명단 공유 | `참석자 추가 → 등록·관리`에서 `회원 등록` 또는 `명단 공유`(코드·QR) |
| 다음 모임 준비 | `설정 → 새 모임 시작`에서 기존 경기 기록을 비우고 참석자 다시 선택 |
| 점수·출전 통계 | `기록`에서 점수 입력 · `통계`에서 선수별 출전 확인 |

## Android에서 앱으로 설치하기

Chrome 기준 설치 방법입니다. Play 스토어를 이용하지 않습니다.

1. Android 기기에서 **Chrome**을 엽니다.
2. [Badminton Manager](https://whcksdud.github.io/Badmintonmanage/)에 접속합니다.
3. 주소 표시줄 오른쪽의 `⋮` 메뉴를 누릅니다.
4. `설치 및 바로가기 만들기`를 누른 다음 `설치`를 선택합니다.
5. 화면 안내를 완료하면 홈 화면 또는 앱 목록에 **BM** 아이콘이 생성됩니다.
6. 이후 BM 아이콘을 누르면 주소창이 없는 앱 화면으로 실행됩니다.

Chrome 버전에 따라 메뉴가 `앱 설치` 또는 `홈 화면에 추가`로 표시될 수 있습니다. 사이트 안의 `설정 → 앱으로 설치` 버튼을 사용해도 됩니다.

공식 안내: [Google Chrome 웹 앱 사용 방법](https://support.google.com/chrome/answer/9658361?hl=ko&co=GENIE.Platform%3DAndroid)

## iPhone/iPad에서 앱으로 설치하기

Safari 기준 설치 방법입니다. App Store 등록이나 Apple 개발자 계정이 필요하지 않습니다.

1. iPhone 또는 iPad에서 **Safari**를 엽니다.
2. [Badminton Manager](https://whcksdud.github.io/Badmintonmanage/)에 접속합니다.
3. Safari의 `공유` 버튼(사각형 위쪽 화살표)을 누릅니다. 화면 구성에 따라 먼저 `더 보기`를 누른 뒤 `공유`를 선택할 수도 있습니다.
4. 목록을 아래로 내려 `홈 화면에 추가`를 누릅니다.
5. `웹 앱으로 열기`를 켭니다.
6. 오른쪽 위의 `추가`를 누릅니다.
7. 홈 화면의 **BM** 아이콘을 누르면 앱처럼 독립된 화면으로 실행됩니다.

`홈 화면에 추가`가 보이지 않으면 공유 목록 맨 아래의 `동작 편집`에서 해당 항목을 추가하세요. 카카오톡·네이버 등의 앱 내부 브라우저에서는 설치 메뉴가 보이지 않을 수 있으므로 Safari에서 주소를 직접 여는 것을 권장합니다.

공식 안내: [Apple의 iPhone 웹 앱 설치 방법](https://support.apple.com/ko-kr/guide/iphone/iphea86e5236/ios)

## 데이터 백업

> [!IMPORTANT]
> 데이터는 현재 기기와 브라우저에 저장됩니다. 기기 변경이나 초기화 전에 `설정 → 백업 파일 저장`에서 JSON 백업을 내려받으세요.

## 더 보기

앱에서는 `설정 → 사용 방법`을 확인하세요. [기능명세](./docs/functional-specification.md) · [매칭 기준](./algorithm.md) · [향후 계획](./BACKLOG.md)

## 라이선스

[Apache License 2.0](./LICENSE) · 개발자 JCY

QR 라이브러리 라이선스 [qrcode-generator](./js/vendor/qrcode.LICENSE) · [jsQR](./js/vendor/jsQR.LICENSE)
