import { BaseQuestion, QuestionCategory } from '../types/exam';

export const MAIN_CATEGORIES: ReadonlyArray<{
  key: Exclude<QuestionCategory, 'other'>;
  label: string;
  shortDesc: string;
}> = [
  { key: 'textbook', label: '교과서', shortDesc: '3·4·5과 등' },
  { key: 'workbook', label: '부교재', shortDesc: '16·17·18과 등' },
  { key: 'mock', label: '모의고사', shortDesc: '학평·모의고사' },
];

const CATEGORY_META: Record<QuestionCategory, { label: string; badgeClass: string }> = {
  textbook: {
    label: '교과서',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  workbook: {
    label: '부교재',
    badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
  },
  mock: {
    label: '모의고사',
    badgeClass: 'bg-violet-50 text-violet-700 border border-violet-200',
  },
  other: {
    label: '기타',
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
  },
};

export function getCategoryMeta(category: QuestionCategory) {
  return CATEGORY_META[category];
}

function classifyText(text: string): QuestionCategory | null {
  if (!text) return null;
  if (/교과서|lesson\s*\d*|\bL\d+\b|^(?:[1-9]|1[0-2])과$/i.test(text)) {
    return 'textbook';
  }
  if (/부교재|수능특강|수특|올림포스|리딩파워|unit\s*\d+/i.test(text)) {
    return 'workbook';
  }
  if (/모의고사|모고|학평|학력평가|교육청|평가원|수능|mock|\d{1,2}월/i.test(text)) {
    return 'mock';
  }
  return null;
}

export function getQuestionCategory(
  q: Pick<BaseQuestion, 'unit' | 'passageTitle' | 'id'> & { category?: QuestionCategory },
): QuestionCategory {
  if (
    q.category === 'textbook'
    || q.category === 'workbook'
    || q.category === 'mock'
    || q.category === 'other'
  ) {
    return q.category;
  }

  // Check unit first so e.g. unit="Unit 16" with passageTitle="Unit 16 - 학평ANALYSIS" stays workbook.
  const byUnit = classifyText((q.unit || '').trim());
  if (byUnit) return byUnit;

  const byTitleOrId = classifyText(`${q.passageTitle || ''} ${q.id || ''}`.trim());
  if (byTitleOrId) return byTitleOrId;

  return 'other';
}

export function formatPassageReference(q: {
  unit?: string;
  passageTitle?: string;
  id?: string;
}): string {
  const unit = (q.unit || '').trim();
  const title = (q.passageTitle || '').trim();

  if (title) {
    if (unit && title.toLowerCase().startsWith(unit.toLowerCase())) {
      return title;
    }
    if (unit && unit !== 'Unit 일반') {
      return `${unit} · ${title}`;
    }
    return title;
  }

  if (unit) return unit;

  const idMatch = (q.id || '').match(/(?:^|-)p-?(\d+)/i);
  if (idMatch) {
    return `${idMatch[1]}번 지문`;
  }
  return '지문 정보 없음';
}

export function sortUnitsNaturally(units: string[]): string[] {
  return [...units].sort((a, b) =>
    a.localeCompare(b, 'ko', { numeric: true, sensitivity: 'base' }),
  );
}
