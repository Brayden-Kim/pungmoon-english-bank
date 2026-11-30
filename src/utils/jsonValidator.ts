import { Question, QuestionCategory, MultipleChoiceQuestion, ScrambleQuestion, GrammarSelectQuestion } from '../types/exam';

export interface ParseResult {
  success: boolean;
  questions?: Question[];
  suggestedTitle?: string;
  error?: string;
}

function extractUnitFromCourse(course: string): string {
  const trimmed = course.trim();
  if (!trimmed) return 'Unit 일반';
  const match = trimmed.match(/^(Lesson\s*\d+|Unit\s*\d+)/i);
  if (match) {
    return match[1]
      .replace(/\s+/g, ' ')
      .replace(/^[a-z]/, (ch) => ch.toUpperCase());
  }
  return trimmed;
}

function formatOptionItem(opt: unknown): string {
  if (opt && typeof opt === 'object' && !Array.isArray(opt)) {
    return Object.entries(opt as Record<string, unknown>)
      .map(([k, v]) => `(${k}) ${String(v ?? '').trim()}`)
      .join('  —  ');
  }
  return String(opt ?? '').trim();
}

function normalizeParagraphs(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const text = String(val ?? '').trim();
    if (text) result[key] = text;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function buildFallbackPassage(item: any, originalText?: string): string {
  if (typeof item.passage === 'string' && item.passage.trim()) {
    return item.passage;
  }
  if (item.given_text || item.paragraphs) {
    const parts: string[] = [];
    if (item.given_text) {
      parts.push(`[주어진 글]\n${String(item.given_text)}`);
    }
    if (item.paragraphs && typeof item.paragraphs === 'object' && !Array.isArray(item.paragraphs)) {
      for (const [label, content] of Object.entries(item.paragraphs)) {
        parts.push(`(${label}) ${String(content ?? '')}`);
      }
    }
    return parts.join('\n\n');
  }
  return typeof originalText === 'string' ? originalText : '';
}

function parseCategory(raw: unknown): QuestionCategory | undefined {
  return raw === 'textbook' || raw === 'workbook' || raw === 'mock' || raw === 'other'
    ? raw
    : undefined;
}

function parseCoursePassagesObject(obj: any, prefix = ''): ParseResult {
  if (!Array.isArray(obj.passages) || obj.passages.length === 0) {
    return { success: false, error: `${prefix}"passages" 배열이 비어 있거나 올바르지 않습니다.` };
  }

  const courseName = obj.course ? String(obj.course).trim() : '';
  const unit = extractUnitFromCourse(courseName);
  const questions: Question[] = [];

  for (let pIdx = 0; pIdx < obj.passages.length; pIdx++) {
    const p = obj.passages[pIdx];
    if (!p || typeof p !== 'object') {
      return { success: false, error: `${prefix}[지문 ${pIdx + 1}] 지문 객체가 올바르지 않습니다.` };
    }

    const passageId = p.passage_id ? String(p.passage_id).trim() : '';
    const rawTitle = p.title ? String(p.title).trim() : '';
    const passageTitle =
      passageId && rawTitle && !rawTitle.includes(passageId)
        ? `[${passageId}] ${rawTitle}`
        : rawTitle || passageId || `${unit} 지문 ${pIdx + 1}`;
    const originalText = typeof p.original_text === 'string' ? p.original_text : '';

    if (!Array.isArray(p.questions)) {
      return { success: false, error: `${prefix}[${passageTitle}] "questions" 배열이 누락되었습니다.` };
    }

    for (let qIdx = 0; qIdx < p.questions.length; qIdx++) {
      const q = p.questions[qIdx];
      const qNum = q?.number ?? qIdx + 1;
      const label = `${prefix}[${passageId || passageTitle} - ${qNum}번]`;

      if (!q || typeof q !== 'object') {
        return { success: false, error: `${label} 문항 데이터가 유효한 객체가 아닙니다.` };
      }
      if (!q.question || typeof q.question !== 'string') {
        return { success: false, error: `${label} "question"(질문) 필드가 누락되었습니다.` };
      }
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 5) {
        return {
          success: false,
          error: `${label} "options"는 2~5개의 보기 배열이어야 합니다. (현재: ${Array.isArray(q.options) ? q.options.length : 0}개)`,
        };
      }
      if (
        typeof q.answer !== 'number'
        || !Number.isInteger(q.answer)
        || q.answer < 1
        || q.answer > q.options.length
      ) {
        return {
          success: false,
          error: `${label} "answer"는 1부터 ${q.options.length}까지의 정수여야 합니다. (입력값: ${q.answer})`,
        };
      }

      const category = parseCategory(q.category ?? obj.category);
      const paragraphs = normalizeParagraphs(q.paragraphs);
      const id = q.id
        ? String(q.id)
        : `${passageId || unit}-q${String(qNum).padStart(2, '0')}`;

      const mc: MultipleChoiceQuestion = {
        id,
        unit: q.unit ? String(q.unit) : unit,
        passageTitle,
        type: 'multiple_choice',
        subType: q.subType ? String(q.subType) : q.type ? String(q.type) : '객관식',
        explanation: q.explanation ? String(q.explanation) : '',
        ...(category ? { category } : {}),
        passage: buildFallbackPassage(q, originalText),
        question: q.question,
        options: q.options.map(formatOptionItem),
        answer: q.answer - 1,
        ...(q.summary ? { summary: String(q.summary) } : {}),
        ...(q.given_text ? { givenText: String(q.given_text) } : {}),
        ...(paragraphs ? { paragraphs } : {}),
        ...(q.given_sentence ? { givenSentence: String(q.given_sentence) } : {}),
        ...(q.underlined ? { underlined: String(q.underlined) } : {}),
      };

      questions.push(mc);
    }
  }

  if (questions.length === 0) {
    return { success: false, error: `${prefix}파싱된 문항이 0개입니다.` };
  }

  return {
    success: true,
    questions,
    suggestedTitle: courseName || undefined,
  };
}

export function parseAndValidateExamJson(rawJson: string): ParseResult {
  if (!rawJson.trim()) {
    return { success: false, error: 'JSON 데이터가 비어 있습니다. 데이터를 입력하거나 파일을 업로드해 주세요.' };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err: any) {
    return { 
      success: false, 
      error: `유효한 JSON 문법이 아닙니다.\n오류 상세: ${err.message}` 
    };
  }

  let rawList: any[] = [];
  let suggestedTitle: string | undefined;

  // 0-A. { course, passages: [...] } 단일 과목/단원 구조 지원
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray(parsed.passages)) {
    return parseCoursePassagesObject(parsed);
  }

  // 0-B. [{ course, passages: [...] }, ...] 복수 과목 배열 구조 지원
  if (Array.isArray(parsed) && parsed.length > 0 && parsed[0] && Array.isArray(parsed[0].passages)) {
    const mergedQuestions: Question[] = [];
    const courseTitles: string[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const res = parseCoursePassagesObject(parsed[i], `[단원 ${i + 1}] `);
      if (!res.success || !res.questions) {
        return res;
      }
      mergedQuestions.push(...res.questions);
      if (res.suggestedTitle) courseTitles.push(res.suggestedTitle);
    }
    return {
      success: true,
      questions: mergedQuestions,
      suggestedTitle: courseTitles.join(' / ') || '통합 업로드 문제 세트',
    };
  }

  // 1. 객체 내 questions 프로퍼티가 있는 경우
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    if (parsed.title) suggestedTitle = String(parsed.title);
    if (Array.isArray(parsed.questions)) {
      rawList = parsed.questions;
    } else {
      return { 
        success: false, 
        error: 'JSON 객체 안에 "questions" 또는 "passages" 배열이 존재하지 않습니다.' 
      };
    }
  } 
  // 2. 최상위가 배열인 경우 (여러 세트의 배열이거나 문항들의 배열)
  else if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return { success: false, error: '배열이 비어 있습니다. 최소 1개 이상의 문항이 필요합니다.' };
    }
    // all_exams.json 처럼 ExamSet[] 배열 형태인 경우 병합 처리 지원
    if (parsed[0] && Array.isArray(parsed[0].questions)) {
      suggestedTitle = parsed[0].title || '통합 업로드 문제 세트';
      rawList = parsed.flatMap((set: any) => set.questions || []);
    } else {
      rawList = parsed;
    }
  } else {
    return { success: false, error: '최상위 데이터는 문항 배열 [ ... ], { "questions": [ ... ] }, 또는 { "course": ..., "passages": [ ... ] } 형태여야 합니다.' };
  }

  if (rawList.length === 0) {
    return { success: false, error: '파싱된 문항이 0개입니다. 데이터를 확인해 주세요.' };
  }

  // 문항 하나하나 상세 유효성 검사
  const validatedQuestions: Question[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    const indexLabel = `[문항 ${i + 1}번]`;

    if (!item || typeof item !== 'object') {
      return { success: false, error: `${indexLabel} 문항 데이터가 유효한 객체 형식이 아닙니다.` };
    }

    // 공통 필드 검증
    const id = item.id ? String(item.id) : `q-${Date.now()}-${i + 1}`;
    const unit = item.unit ? String(item.unit) : 'Unit 일반';
    const passageTitle = item.passageTitle ? String(item.passageTitle) : `${unit} 지문`;
    const subType = item.subType ? String(item.subType) : '변형문제';
    const explanation = item.explanation ? String(item.explanation) : '';
    const category = parseCategory(item.category);

    if (!item.type) {
      return { success: false, error: `${indexLabel} 필수 필드 "type"이 누락되었습니다. (multiple_choice, scramble, grammar_select 중 하나)` };
    }

    if (!['multiple_choice', 'scramble', 'grammar_select'].includes(item.type)) {
      return { 
        success: false, 
        error: `${indexLabel} 알 수 없는 type: "${item.type}". multiple_choice, scramble, grammar_select 중 하나여야 합니다.` 
      };
    }

    // 1. 객관식 (multiple_choice) 검증
    if (item.type === 'multiple_choice') {
      if (!item.question || typeof item.question !== 'string') {
        return { success: false, error: `${indexLabel} 객관식의 "question"(질문) 필드가 누락되었거나 문자열이 아닙니다.` };
      }
      if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 5) {
        return { 
          success: false, 
          error: `${indexLabel} 객관식의 "options"는 2~5개의 보기 배열이어야 합니다. (현재: ${item.options ? item.options.length : 0}개)` 
        };
      }
      if (typeof item.answer !== 'number' || item.answer < 0 || item.answer >= item.options.length) {
        return { 
          success: false, 
          error: `${indexLabel} 객관식의 "answer"는 0부터 ${item.options.length - 1}까지의 숫자 인덱스여야 합니다. (입력값: ${item.answer})` 
        };
      }

      const paragraphs = normalizeParagraphs(item.paragraphs);
      const mc: MultipleChoiceQuestion = {
        id,
        unit,
        passageTitle,
        type: 'multiple_choice',
        subType,
        explanation,
        ...(category ? { category } : {}),
        passage: item.passage ? String(item.passage) : '',
        question: item.question,
        options: item.options.map(formatOptionItem),
        answer: item.answer,
        ...(item.summary ? { summary: String(item.summary) } : {}),
        ...(item.givenText ? { givenText: String(item.givenText) } : {}),
        ...(paragraphs ? { paragraphs } : {}),
        ...(item.givenSentence ? { givenSentence: String(item.givenSentence) } : {}),
        ...(item.underlined ? { underlined: String(item.underlined) } : {}),
      };
      validatedQuestions.push(mc);
    }

    // 2. 문장 배열 (scramble) 검증
    else if (item.type === 'scramble') {
      if (!item.korean || typeof item.korean !== 'string') {
        return { success: false, error: `${indexLabel} 문장 배열의 "korean"(한국어 해석) 필드가 누락되었습니다.` };
      }
      if (!Array.isArray(item.chunks) || item.chunks.length === 0) {
        return { success: false, error: `${indexLabel} 문장 배열의 "chunks"(단어/어구 조각 배열) 필드가 누락되었거나 비어 있습니다.` };
      }
      if (!item.answer || typeof item.answer !== 'string') {
        return { success: false, error: `${indexLabel} 문장 배열의 "answer"(정답 완성 문장) 필드가 누락되었습니다.` };
      }

      const sc: ScrambleQuestion = {
        id,
        unit,
        passageTitle,
        type: 'scramble',
        subType: subType || '서술형-문장배열',
        explanation,
        ...(category ? { category } : {}),
        korean: item.korean,
        chunks: item.chunks.map(String),
        answer: item.answer,
      };
      validatedQuestions.push(sc);
    }

    // 3. 어법 선택 (grammar_select) 검증
    else if (item.type === 'grammar_select') {
      if (!Array.isArray(item.sentenceParts) || item.sentenceParts.length === 0) {
        return { success: false, error: `${indexLabel} 어법 선택의 "sentenceParts"(문장 조각 배열)이 누락되었습니다.` };
      }
      if (!Array.isArray(item.choices) || item.choices.length === 0) {
        return { success: false, error: `${indexLabel} 어법 선택의 "choices"(2차원 선택지 쌍 배열)이 누락되었습니다.` };
      }
      if (!Array.isArray(item.answers) || item.answers.length === 0) {
        return { success: false, error: `${indexLabel} 어법 선택의 "answers"(정답 문자열 배열)이 누락되었습니다.` };
      }
      if (item.choices.length !== item.answers.length) {
        return { 
          success: false, 
          error: `${indexLabel} 어법 선택의 choices 쌍의 개수(${item.choices.length})와 answers 개수(${item.answers.length})가 일치하지 않습니다.` 
        };
      }

      const gs: GrammarSelectQuestion = {
        id,
        unit,
        passageTitle,
        type: 'grammar_select',
        subType: subType || '서술형-어법선택',
        explanation,
        ...(category ? { category } : {}),
        sentenceParts: item.sentenceParts.map(String),
        choices: item.choices.map((pair: any) => [String(pair[0] || ''), String(pair[1] || '')]),
        answers: item.answers.map(String),
      };
      validatedQuestions.push(gs);
    }
  }

  return {
    success: true,
    questions: validatedQuestions,
    suggestedTitle,
  };
}
