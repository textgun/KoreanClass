const PRIMER_NAME = '신길 선교 한국어';
// 고정 교재는 시트 캐시와 별도로 관리한다. 페이지 번호는 인쇄본 기준이다.
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const MEDIALS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const FINALS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
function splitBlock(ch) {
  const n = ch.charCodeAt(0) - 0xac00;
  if (n < 0 || n >= 11172) return [];
  return [INITIALS[Math.floor(n / 588)], MEDIALS[Math.floor(n / 28) % 21], FINALS[n % 28].trim()].filter(Boolean);
}
// 13과 자모 조합표(자음 14 × 모음 10). 교재 화면에 표로 그리고, 글자 문제도 여기서 낸다.
// 13과 letters(가~하)는 모음이 모두 ㅏ라 모음 자리를 비우면 정답이 늘 ㅏ가 된다
const PRIMER_TABLE = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ'].flatMap(c => [...'ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ'].map(v =>
  String.fromCharCode(0xac00 + (INITIALS.indexOf(c) * 21 + MEDIALS.indexOf(v)) * 28))).join('');

const PRIMER_TEXT = {
  refreshUnits: 'Refresh units|刷新单元|単元を更新|โหลดบทเรียนใหม่|Actualizar unidades|Cập nhật bài học|पाठ ताजा गर्नुहोस्|पाठ अपडेट करें',
  waitingForUnits: 'No units are open yet. Refresh after your teacher opens a unit.|老师还未开放单元，开放后请刷新。|先生が単元を公開したら更新してください。|เมื่อครูเปิดบทเรียนแล้วให้โหลดใหม่|Actualiza cuando tu docente abra una unidad.|Hãy cập nhật khi giáo viên mở bài học.|शिक्षकले पाठ खोलेपछि ताजा गर्नुहोस्।|शिक्षक के पाठ खोलने के बाद अपडेट करें।',
  level_intro: 'Hangul primer|韩文入门|ハングル入門|เริ่มเรียนฮันกึล|Iniciación al hangul|Nhập môn Hangul|हान्गुल परिचय|हंगुल परिचय',
  act_blocks: 'Build syllables|拼音节|音節作り|สร้างพยางค์|Forma sílabas|Ghép âm tiết|अक्षर बनाउनुहोस्|अक्षर बनाएं',
  actDesc_blocks: 'Choose the tile that completes the block|选择缺少的字母|抜けた文字を選ぶ|เลือกตัวที่หายไป|Elige la letra que falta|Chọn chữ còn thiếu|छुटेको वर्ण छान्नुहोस्|छूटा हुआ वर्ण चुनें',
  act_picture: 'Picture quiz|看图测验|絵クイズ|เกมภาพ|Imágenes|Đố hình|चित्र प्रश्न|चित्र प्रश्न',
  actDesc_picture: 'Find the Korean word for the picture|看图选单词|絵に合う単語を選ぶ|เลือกคำให้ตรงกับภาพ|Elige la palabra correcta|Chọn từ đúng với hình|मिल्ने शब्द छान्नुहोस्|सही शब्द चुनें',
  act_parts: 'Take apart|拆分|分解|แยกส่วน|Descompón|Tách chữ|छुट्याउनुहोस्|अलग करें',
  actDesc_parts: 'Choose the letters in order|选择正确的字母组合|正しい文字の組み合わせを選ぶ|เลือกชุดตัวอักษรที่ถูกต้อง|Elige las letras en orden|Chọn tổ hợp chữ đúng|सही क्रम छान्नुहोस्|सही क्रम चुनें',
  firstSound: 'Initial|初声|初声|พยัญชนะต้น|Inicial|Âm đầu|सुरुको व्यञ्जन|आरंभिक व्यंजन',
  vowelSound: 'Vowel|元音|母音|สระ|Vocal|Nguyên âm|स्वर|स्वर',
  finalSound: 'Final consonant|收音|パッチム|ตัวสะกด|Consonante final|Phụ âm cuối|अन्तिम व्यञ्जन|अंतिम व्यंजन',
  tapSound: 'Tap to hear|点按听发音|タップして聞く|แตะเพื่อฟัง|Toca para escuchar|Chạm để nghe|सुन्न थिच्नुहोस्|सुनने के लिए दबाएं',
  originNote: 'King Sejong created Hangul. The basic consonants show how the mouth and tongue make sounds. The three vowel elements represent sky, earth and a person.|世宗大王创制了韩文。基本辅音模仿发音器官，元音的三个要素代表天、地、人。|世宗大王が作ったハングル。基本子音は発音器官の形、母音の三要素は天地人を表します。|พระเจ้าเซจงทรงประดิษฐ์อักษรฮันกึล พยัญชนะพื้นฐานมาจากรูปอวัยวะที่ใช้เปล่งเสียง สระมีพื้นฐานจากฟ้า ดิน และคน|El rey Sejong creó el hangul. Las consonantes básicas imitan los órganos del habla. Las vocales parten del cielo, la tierra y la persona.|Vua Sejong sáng tạo ra Hangul. Phụ âm cơ bản mô phỏng cơ quan phát âm. Ba yếu tố nguyên âm biểu thị trời, đất và người.|राजा सेजोङले हान्गुल बनाए। मूल व्यञ्जनले उच्चारण अङ्ग र स्वरका तीन तत्त्वले आकाश, जमिन र मानिस जनाउँछन्।|राजा सेजोंग ने हंगुल बनाया। मूल व्यंजन उच्चारण अंगों के आकार पर आधारित हैं। स्वरों के तीन तत्व आकाश, धरती और मनुष्य दर्शाते हैं।'
};
for (const [key, line] of Object.entries(PRIMER_TEXT)) {
  const values = line.split('|');
  LANGS.forEach(({code}, i) => { STRINGS[code][key] = values[i]; });
}

const PRIMER = [
  ['한글의 원리', '가나다마사아', 0, 'ㆍ  ㅡ  ㅣ'],
  ['자음과 모음', '가나다라마바사아자차카타파하', 0, INITIALS + ' · ' + MEDIALS],
  ['ㅏ ㅓ ㅗ ㅜ', '아어오우', 1],
  ['ㄱ ㄴ ㅁ ㅅ ㅇ', '가너모수아', 0],
  ['ㄱ ㅋ ㄷ ㅌ', '가카다타코토', 0],
  ['ㅂ ㅍ ㅈ ㅊ', '바파자차포주', 0],
  ['ㄹ ㅇ ㅎ', '라아하러오후', 0],
  ['ㅡ ㅣ ㅢ', '으이의스지', 1],
  ['ㅑ ㅕ ㅛ ㅠ', '야여요유', 1],
  ['ㅐ ㅒ ㅔ ㅖ', '애얘에예새', 1],
  ['ㅚ ㅘ ㅙ ㅟ ㅝ ㅞ', '외와왜위워웨과귀돼회', 1],
  ['쌍자음', '꼬뛰뿌쓰찌꿈', 0, 'ㄲ ㄸ ㅃ ㅆ ㅉ'],
  ['자모 조합표', '가나다라마바사아자차카타파하', 1],
  ['음절의 구조', '예수믿음사랑', 1, '예수 · 믿음 · 사랑'],
  ['받침 ㄱ ㅋ ㄲ ㄴ', '책박엌밖손눈은원', 2],
  ['받침 ㄷ ㅌ ㅅ ㅈ ㅊ ㅎ ㅆ', '걷밭옷낮꽃빛좋있', 2],
  ['받침 ㅁ ㅂ ㅍ', '밤음쁨님입십숲옆', 2],
  ['받침 ㄹ ㅇ', '물굴늘열활공방경양령랑', 2],
  ['겹받침', '앉많밝젊넓핥싫읽없값', 2, 'ㄳ ㄵ ㄶ ㄺ ㄻ ㄼ ㄽ ㄾ ㄿ ㅀ ㅄ'],
  ['종합 복습', '가너모우의회꽃밤손물공값', 2]
].map(([title, letters, focus, note], i) => {
  const number = i + 1;
  const rows = PRIMER_WORDS[number] || [];
  const vocabulary = rows.map(([image, word, ...meanings]) => ({
    word, image, translations: Object.fromEntries(LANGS.map(({code}, j) => [code, meanings[j]]))
  }));
  return { id: 'intro:' + number, title: number + '단원 - ' + title, level: 'intro',
    number, letters, focus, note, pages: (6 + i * 2) + '–' + (7 + i * 2),
    vocabulary, grammar: [], quizzes: [] };
});

function primerImage(card, alt = '') {
  const img = el('img', { class: 'primer-img', 'data-picture': card.image, alt, loading: 'lazy' });
  setPrimerSource(img, card.image);
  return img;
}

function setPrimerSource(img, id) {
  const original = 'assets/hangul/' + id + '.webp';
  const src = state.pictures?.[id];
  img.onerror = null;
  if (typeof src === 'string' && /^data:image\/(webp|png|jpeg);base64,/.test(src)) {
    img.onerror = () => { img.onerror = null; img.src = original; };
    img.src = src;
  } else img.src = original;
}

function primerGuide(unit) {
  const box = el('section', { class: 'panel primer' });
  box.appendChild(el('p', { class: 'eyebrow' }, '신길 선교 한국어 · ' + unit.pages + ' · ' + t('tapSound')));
  if (unit.number === 1) box.appendChild(el('p', {}, t('originNote')));
  if (unit.number === 19) {
    const clusters = 'ㄱㅅ ㄴㅈ ㄴㅎ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅂㅅ'.split(' ');
    const pairs = el('div',{class:'primer-grid'});
    unit.note.split(' ').forEach((letter,i) => {
      pairs.appendChild(el('span',{class:'primer-tile'},clusters[i].split('').join(' + ') + ' → ' + letter));
    });
    box.appendChild(pairs);
  } else if (unit.note) box.appendChild(el('h3', {}, unit.note));
  // 받침이 있는 글자가 없는 과에서는 범례에 '받침'을 두지 않는다
  const hasFinal = [...unit.letters].some(ch => splitBlock(ch).length === 3);
  const labels = ['firstSound','vowelSound','finalSound'].slice(0, hasFinal ? 3 : 2);
  box.appendChild(el('div', { class: 'primer-key' }, labels.map((name,i) => el('span', {class:'part-' + i}, t(name)))));
  const grid = el('div', { class: 'primer-grid' });
  for (const ch of unit.letters) {
    const pieces = splitBlock(ch);
    const parts = el('span', {});
    pieces.forEach((part,i) => {
      if (i) parts.appendChild(document.createTextNode(' + '));
      parts.appendChild(el('b', {class:'part-' + i}, part));
    });
    grid.appendChild(el('button', {class:'primer-tile',onClick:()=>speakKorean(ch)}, [el('strong',{},ch),parts]));
  }
  box.appendChild(grid);
  if (unit.number === 13) {
    const table = el('div',{class:'primer-table'});
    for (const ch of PRIMER_TABLE) table.appendChild(el('button',{class:'primer-tile',onClick:()=>speakKorean(ch)},ch));
    box.appendChild(table);
  }
  if (unit.vocabulary.length) {
    const cards = el('div',{class:'primer-grid'});
    for (const v of unit.vocabulary) cards.appendChild(el('button',{class:'primer-tile',onClick:()=>speakKorean(v.word)},
      [primerImage(v),el('strong',{},v.word),el('span',{},getTranslation(v.translations))]));
    box.appendChild(cards);
  }
  return box;
}

function primerQuestions(unit, activity) {
  const pictures = activity === 'picture';
  const items = pictures ? unit.vocabulary : [...(unit.number === 13 ? PRIMER_TABLE : unit.letters)];
  return shuffle(items).slice(0,8).map(item => {
    const parts = pictures ? [] : splitBlock(item);
    const pos = Math.min(unit.focus, parts.length - 1);
    let answer, pool, prompt;
    if (pictures) {
      answer = item.word;
      pool = items.map(v => v.word);
    } else if (activity === 'parts') {
      answer = parts.join(' + ');
      pool = items.map(ch => splitBlock(ch).join(' + '));
      prompt = item;
    } else {
      answer = parts[pos];
      pool = items.map(ch => splitBlock(ch)[pos]).filter(Boolean);
      if (new Set(pool).size < 3) pool.push(...['ㄱㄴㅁㅅ','ㅏㅓㅗㅜ','ㄱㄴㄹㅁ'][pos]);
      prompt = parts.map((v,i) => i === pos ? '□' : v).join(' + ') + ' = ' + item;
    }
    const other = shuffle([...new Set(pool)].filter(v => v !== answer)).slice(0,3);
    return { item, prompt, answer, options: shuffle([answer,...other]) };
  });
}

function renderPrimerGame() {
  const g = state.game;
  const q = g.questions[g.index];
  const root = el('div',{class:'panel primer'});
  root.appendChild(el('p',{class:'quiz-hint'},t('actDesc_' + g.activity)));
  root.appendChild(g.activity === 'picture' ? primerImage(q.item,t('act_picture')) : el('h2',{},q.prompt));
  const choices = el('div',{class:'quiz-options'});
  for (const option of q.options) {
    choices.appendChild(el('button',{class:'quiz-option',onClick:()=>{
      if (state.game !== g || !lockAnswer(g,q)) return;
      const right = option === q.answer;
      for (const b of choices.children) {
        b.disabled = true;
        if (b.textContent === q.answer) b.classList.add('correct');
        else if (b.textContent === option) b.classList.add('wrong');
      }
      if (right) {
        g.correct++; g.score += 10; g.combo++; g.maxCombo = Math.max(g.maxCombo,g.combo);
        earnXP(8); state.stats.streak++;
        toast(t('correctPlus',{n:10}),'success');
      } else {
        g.wrong++; g.combo = 0; state.stats.streak = 0;
        toast(t('wrongAnswer',{a:q.answer}),'danger');
      }
      speakKorean(q.item.word || q.item);
      scheduleGameTask(g,()=>{
        g.answering = false;
        if (++g.index >= g.total) showResult(); else render();
      },1600);
    }},option));
  }
  root.appendChild(choices);
  return root;
}
