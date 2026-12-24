const BRAND_SUB = '- 신길한국어센터';
// 언어·난이도·활동 목록과 결과를 보낼 구글 시트 주소를 모아 둔 설정

// 구글 시트 Apps Script 웹 앱(학생용 배포) 주소. README의 '구글 시트 설정'을 마친 뒤 붙여 넣는다.
// 결과를 이 주소로 보내고, 단원도 이 주소(?units=1)에서 받는다.
// 비어 있으면 결과를 보내지 않고 이 기기에 모아 둔다. 주소를 넣으면 다음에 열 때 한꺼번에 보낸다
const RESULTS_URL = 'https://script.google.com/macros/s/AKfycbwwC7zMQknZHRRVVPDbbmQoU9Grtpn0gIrqjWsdJrgomfrI6FohaCBDDmWa9fQEgyT2/exec';

// 다른 선생님의 학생용 배포 주소. 학생 링크 끝에 ?t=코드를 붙이면 그 선생님 시트에서 단원을 받고 결과를 보낸다.
// 코드는 영어 소문자·숫자·- 로 짓는다. 이 파일은 공개되니 실명은 쓰지 않는다. 고친 뒤 npm test로 모양을 확인한다.
// 예) b: 'https://script.google.com/macros/s/.../exec',
const TEACHERS = {
};

const LANGS = [
  { code: 'en', name: 'English' },
  { code: 'zh', name: '中文' },
  { code: 'ja', name: '日本語' },
  { code: 'th', name: 'ภาษาไทย' },
  { code: 'es', name: 'Español' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'ne', name: 'नेपाली' },
  { code: 'hi', name: 'हिन्दी' }
];

// 고정 입문 과정과 단원 난이도 4단계. 단원 목록을 이 순서대로 묶어 보여 준다. 화면 이름은 i18n.js의 level_코드
const LEVELS = [
  { code: 'intro', icon: 'book-open', color: '#91551e' },
  { code: 'basic',        icon: 'sprout',      color: '#326852' },
  { code: 'intermediate', icon: 'trending-up', color: '#47739e' },
  { code: 'advanced',     icon: 'flame',       color: '#ad5029' },
  { code: 'master',       icon: 'crown',       color: '#6a58a8' }
];
const DEFAULT_LEVEL = 'basic';

// 활동. name은 결과와 함께 시트로 가서 선생님이 읽는 한국어 이름이다. 학생 화면 이름·설명은 i18n.js의 act_·actDesc_
const ACTIVITIES = {
  blocks: { name: '글자 조합', icon: 'blocks', type: 'intro' },
  parts: { name: '글자 분해', icon: 'layers', type: 'intro' },
  picture: { name: '그림 퀴즈', icon: 'image', type: 'intro' },
  flashcard: { name: '단어카드',      icon: 'copy',           type: 'vocab' },
  quiz:      { name: '4지선다 퀴즈', icon: 'help-circle',    type: 'vocab' },
  matching:  { name: '매칭 게임',    icon: 'puzzle',         type: 'vocab' },
  linematch: { name: '선 잇기',      icon: 'git-branch',     type: 'vocab' },
  dictation: { name: '받아쓰기',     icon: 'mic',            type: 'vocab' },
  fillblank: { name: '빈칸 채우기',  icon: 'edit-3',         type: 'grammar' },
  sentorder: { name: '문장 순서',    icon: 'align-left',     type: 'grammar' },
  oxquiz:    { name: 'OX 퀴즈',      icon: 'check-square',   type: 'grammar' },
  pdfquiz:   { name: 'PDF 퀴즈',     icon: 'file-text',      type: 'pdfquiz' }
};
