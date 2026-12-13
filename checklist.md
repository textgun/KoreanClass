# 체크리스트 — KoreanClass 첫 버전

## 계획
- [x] 범위 결정 (교사 1명, DB 없음, 결과는 구글 시트)
- [x] 계획·체크리스트·컨텍스트 노트 작성

## 학생 앱
- [x] 기존 CSS 가져오기 (선생님·관리자·로그인 전용 규칙 제거)
- [x] 공통 유틸·설정 옮기기 (`js/config.js`, `js/utils.js`)
- [x] 상태·라우터·상단바·언어 선택 (`js/router.js`)
- [x] 이름 입력 화면 (처음 한 번, 이후 상단에서 바꾸기)
- [x] 단원 목록·단원 화면·활동 9종·결과 화면 (`js/views.js`)
- [x] 학습 기록 localStorage 저장 (`js/storage.js`)
- [x] 샘플 단원을 `content/units.js`로 옮기기 (깨진 번역 글자 바로잡기)

## 결과 전송
- [x] 활동이 끝나면 결과를 보낼 상자(outbox)에 넣고 보내기
- [x] 오프라인이면 남겨 두었다가 다음에 다시 보내기
- [x] Apps Script(`apps-script/Code.gs`) 작성. 중복 id 무시, 수식 주입 막기
- [x] 구글 시트 설정 안내 (README)

## 검증
- [x] 단원 파일 검사 테스트 (필수 항목, 정답 번호 범위, id 중복)
- [x] 문제 생성·진도 계산 테스트
- [x] 결과 전송·재전송 테스트
- [x] Apps Script 테스트 (가짜 SpreadsheetApp)
- [x] 브라우저에서 이름 입력 → 활동 → 결과까지 직접 확인 (단어카드·OX, 휴대폰 폭 포함)

## 남은 일 (이번 범위 밖)
- [x] Apps Script 배포하고 주소를 `js/config.js`에 넣기 (권한은 이 시트 하나로 한정)
- [x] 실제 시트로 결과가 들어오는지 확인 (쌓아 둔 결과 전송, 중복 거절까지)
- [x] 배포 위치 정하기 → GitHub Pages (https://textgun.github.io/KoreanClass/)
- [ ] 나머지 활동 7종 브라우저에서 끝까지 해 보기
- [ ] 기존 Firestore에 있는 실제 단원 옮기기
