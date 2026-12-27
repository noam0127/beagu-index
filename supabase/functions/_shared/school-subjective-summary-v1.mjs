// v2.02.28s · 학교 주관식 정보 댓글 → 「연도 + 일반화 한 문장」 재가공 도우미
// 석담님 원칙(2026-12-27): 무조건 1문장으로 압축(주제별로 쪼개지 않음).
// 초기에는 보수적으로 — 특정인·학년·성별·나이·사건·날짜·학교명·지역명·따옴표·숫자가
// 조금이라도 있으면 생략·일반화한다. 로컬(테스트)·Edge(AI) 양쪽에서 같은 검사를 쓴다.

export const SUMMARY_MIN_CHARS = 8;
export const SUMMARY_MAX_CHARS = 80;
export const COMMENT_MIN_CHARS = 10;
export const COMMENT_MAX_CHARS = 400;

// 개인·특정 단서 패턴(하나라도 있으면 공개 문장으로 부적합).
export const IDENTITY_PATTERNS = Object.freeze([
  { key: 'digits', re: /[0-9]/ },
  { key: 'html', re: /[<>]/ },
  { key: 'newline', re: /[\r\n]/ },
  { key: 'url_or_mail', re: /@|https?:\/\/|www\./i },
  { key: 'quotes', re: /["'“”‘’()[\]{}]/ },
  { key: 'named_teacher', re: /[가-힣]{2,4}(선생님|쌤)/ },
  { key: 'school_name', re: /[가-힣]{2,6}(초등학교|중학교|고등학교|초교|유치원)|[가-힣]{2,4}초([^등]|$)/ },
  { key: 'first_person', re: /(^|[^가-힣])(제가|저는|내가|나는)(?=[^가-힣]|$)|우리 반|담임/ },
  { key: 'time_cue', re: /어제|오늘|그날|지난주|이번 주|지난달/ },
  // v2.02.30d(#54271 석담님: 「연령·성별·신원을 유추할 수 있는 단어·문장을 모두 빼야 해」)
  // 요약이 아니라도 이 말이 한 번이라도 들어간 문장은 공개 문장으로 부적합 — 지우지 않고 통째로 보류한다.
  { key: 'age', re: /나이|연세|연령|젊|어린(?!이집)|어리|최연소|최고령|고령|노년|중년|장년|정년|퇴직|은퇴|신규\s*(교사|교원|선생|임용)|새내기|초임|저연차|고연차|연차가\s*(높|낮|많|적)|[0-9]{2}대|[0-9]{2}살/ },
  { key: 'gender', re: /남자|여자|남성|여성|남교사|여교사|남선생|여선생|남쌤|여쌤|남교원|여교원|그녀|아저씨|아줌마|할머니|할아버지/ },
  { key: 'family', re: /아빠|엄마|아버지|어머니|부친|모친|남편|아내|배우자|부인|결혼|미혼|비혼|기혼|이혼|자녀|아들|딸|임신|출산|육아|산전|산후/ },
  { key: 'religion', re: /종교|기독|불교|천주교|가톨릭|개신교|교회|성당|법당|목사|신부님|스님|신자|전도/ },
  { key: 'origin', re: /출신|동문|모교|학벌|고향|향토|국적|귀화|탈북|다문화\s*가정/ },
  { key: 'politics', re: /정치|좌파|우파|당원|지지자|보수적|진보적|보수\s*성향|진보\s*성향|시위/ },
  { key: 'health', re: /병원|진단|질환|질병|장애|수술|투병|우울|공황|요양|간병/ },
  { key: 'looks', re: /외모|못생|예쁘|잘생|뚱뚱|날씬|키가\s*(크|작)/ },
]);

// Edge·SQL 의 school_note_sentence_ok_v1 과 같은 규칙(한 문장·끝 마침표·길이·단서 금지).
export function isSafeSummary(sentence) {
  if (typeof sentence !== 'string') return false;
  const s = sentence.trim();
  if (s.length < SUMMARY_MIN_CHARS || s.length > SUMMARY_MAX_CHARS) return false;
  if (!s.endsWith('.')) return false;
  if (/[.!?。！？]/.test(s.slice(0, -1))) return false; // 끝 마침표 전에 문장 부호가 또 있으면 두 문장 이상
  for (const p of IDENTITY_PATTERNS) if (p.re.test(s)) return false;
  return true;
}

// AI 응답 정리: 첫 줄·문장 하나만, 따옴표·목록 기호 제거, 마침표 1개 보장.
export function normalizeAiOutput(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.replace(/\r/g, '\n').split('\n').map((x) => x.trim()).filter(Boolean)[0] || '';
  s = s.replace(/^[-*•\s]+/, '').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  if (!s) return null;
  // 첫 문장만 남긴다(무조건 1문장).
  const m = s.match(/^(.+?[.!?。！？])(?:\s|$)/);
  if (m) s = m[1];
  s = s.replace(/\s+/g, ' ').trim();
  if (!/[.!?。！？]$/.test(s)) s += '.';
  s = s.replace(/[。！？!?]$/, '.');
  return isSafeSummary(s) ? s : null;
}

// AI 호출용 프롬프트 — 원문(선생님 댓글)만 넘긴다. 회원번호·학교명·지역은 넣지 않는다.
export function buildSummaryPrompt(rawText, year) {
  const text = String(rawText || '').trim().slice(0, COMMENT_MAX_CHARS);
  return [
    '너는 초등학교 교직문화 조사 사이트의 편집자다.',
    `아래 선생님이 남긴 학교 경험(연도 ${Number(year) || '미상'})을 게시할 "일반화된 한 문장"으로 요약하라.`,
    '규칙:',
    '1. 무조건 한 문장(마침표 하나)으로만 쓴다. 어절 목록·주제별 문장으로 쪼개지 않는다.',
    `2. ${SUMMARY_MAX_CHARS}자 이내로 짧게 쓴다.`,
    '3. 특정 인물·성별·나이·직책·학년·반·사건·날짜·숫자·학교명·지역명·따옴표·비속어는 지우거나 일반화한다.',
    '3-1. 연령·성별·신원을 유추할 수 있는 말은 남기지 않는다 — 나이(젊은·신규·초임·정년·퇴직·은퇴·연차), 성별(남교사·여교사·남자·여자), 가족(결혼·임신·출산·육아·아내·남편·자녀), 종교, 출신(교대·고향·모교), 정치 성향, 건강(병원·질환·장애), 외모. 그런 내용뿐이면 SKIP.',
    '4. 조금이라도 누가 누구인지 유추될 수 있으면 그 내용을 과감히 빼고, 남은 일반적인 학교 경험만 쓴다.',
    '5. 교사가 쓰는 자연스러운 한국어로, "~라는 응답이 있었어요." 같은 담백한 문장으로 끝낸다. 1인칭("저는")·존댓말 과장·번역투 금지.',
    '6. 남길 사실이 없으면 "SKIP"이라고만 답한다.',
    '7. 출력은 문장 하나만. 설명·번호·따옴표·JSON 금지.',
    '',
    '선생님 댓글:',
    text,
  ].join('\n');
}

// AI를 못 쓸 때의 보수적 로컬 폴백 — 첫 문장을 정리해 안전할 때만 돌려준다(아니면 null → 보류).
export function fallbackSummary(rawText) {
  const text = String(rawText || '').replace(/\r/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length < COMMENT_MIN_CHARS) return null;
  const first = (text.match(/^(.+?[.!?。！？])(?:\s|$)/) || [null, text])[1].trim();
  let s = first.replace(/["'“”‘’]/g, '').replace(/\s+/g, ' ').trim();
  if (!/[.!?。！？]$/.test(s)) s += '.';
  s = s.replace(/[。！？!?]$/, '.');
  if (s.length > SUMMARY_MAX_CHARS) return null; // 줄여서 일반화하는 일은 AI 몫 — 폴백은 보류한다.
  return isSafeSummary(s) ? s : null;
}

// Edge 가 Gemini/Groq 에 넘기는 본문을 만들기(간단한 문자열 검증).
export function isCommentTextValid(rawText) {
  if (typeof rawText !== 'string') return false;
  const s = rawText.trim();
  if (s.length < COMMENT_MIN_CHARS || s.length > COMMENT_MAX_CHARS) return false;
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s)) return false;
  return true;
}
