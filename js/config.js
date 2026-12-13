// 언어·난이도·활동 목록과 결과를 보낼 구글 시트 주소를 모아 둔 설정

// 구글 시트 Apps Script 웹 앱(학생용 배포) 주소. README의 '구글 시트 설정'을 마친 뒤 붙여 넣는다.
// 결과를 이 주소로 보내고, 단원도 이 주소(?units=1)에서 받는다.
// 비어 있으면 결과를 보내지 않고 이 기기에 모아 둔다. 주소를 넣으면 다음에 열 때 한꺼번에 보낸다
const RESULTS_URL = 'https://script.google.com/macros/s/AKfycbwwC7zMQknZHRRVVPDbbmQoU9Grtpn0gIrqjWsdJrgomfrI6FohaCBDDmWa9fQEgyT2/exec';

const LANGS = [
  { code: 'en', name: 'English',      flag: '🇺🇸' },
  { code: 'zh', name: '中文',         flag: '🇨🇳' },
  { code: 'ja', name: '日本語',       flag: '🇯🇵' },
  { code: 'th', name: 'ภาษาไทย',    flag: '🇹🇭' },
  { code: 'es', name: 'Español',     flag: '🇪🇸' },
  { code: 'vi', name: 'Tiếng Việt', flag: '🇻🇳' },
  { code: 'ne', name: 'नेपाली',      flag: '🇳🇵' },
  { code: 'hi', name: 'हिन्दी',      flag: '🇮🇳' }
];

// 단원 난이도 4단계. 단원 목록을 이 순서대로 묶어 보여 준다
const LEVELS = [
  { code: 'basic',        name: '기초',   icon: 'sprout',      color: '#326852' },
  { code: 'intermediate', name: '중급',   icon: 'trending-up', color: '#47739e' },
  { code: 'advanced',     name: '고급',   icon: 'flame',       color: '#ad5029' },
  { code: 'master',       name: '마스터', icon: 'crown',       color: '#6a58a8' }
];
const DEFAULT_LEVEL = 'basic';

const ACTIVITIES = {
  flashcard: { name: '단어카드',      icon: 'copy',           type: 'vocab',   desc: '단어 카드' },
  quiz:      { name: '4지선다 퀴즈', icon: 'help-circle',    type: 'vocab',   desc: '답 맞히기' },
  matching:  { name: '매칭 게임',    icon: 'puzzle',         type: 'vocab',   desc: '쌍 맞추기' },
  linematch: { name: 'SVG 선잇기',   icon: 'git-branch',     type: 'vocab',   desc: '선으로 연결' },
  dictation: { name: '받아쓰기',     icon: 'mic',            type: 'vocab',   desc: '듣고 받아쓰기' },
  fillblank: { name: '빈칸 채우기',  icon: 'edit-3',         type: 'grammar', desc: '문장 완성' },
  sentorder: { name: '문장 순서',    icon: 'align-left',     type: 'grammar', desc: '단어 배열' },
  oxquiz:    { name: 'OX 퀴즈',      icon: 'check-square',   type: 'grammar', desc: '문법 판단' },
  pdfquiz:   { name: 'PDF 퀴즈',     icon: 'file-text',      type: 'pdfquiz', desc: '학습지 문제' }
};
