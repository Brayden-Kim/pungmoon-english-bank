import React from 'react';
import { MultipleChoiceQuestion } from '../../types/exam';

interface PassageContentProps {
  question: MultipleChoiceQuestion;
  compact?: boolean;
}

export function hasPassageContent(q: MultipleChoiceQuestion): boolean {
  return Boolean(
    q.passage?.trim()
    || q.givenSentence?.trim()
    || q.givenText?.trim()
    || (q.paragraphs && Object.keys(q.paragraphs).length > 0)
    || q.summary?.trim(),
  );
}

function renderPassageWithUnderline(
  passage: string,
  underlined?: string,
): { node: React.ReactNode; matched: boolean } {
  const target = underlined?.trim();
  if (!target) {
    return { node: passage, matched: false };
  }

  let matchIndex = passage.indexOf(target);
  if (matchIndex === -1) {
    matchIndex = passage.toLowerCase().indexOf(target.toLowerCase());
  }

  if (matchIndex === -1) {
    return { node: passage, matched: false };
  }

  const before = passage.slice(0, matchIndex);
  const exactSlice = passage.slice(matchIndex, matchIndex + target.length);
  const after = passage.slice(matchIndex + target.length);

  return {
    matched: true,
    node: (
      <>
        {before}
        <span className="underline decoration-2 decoration-blue-600 underline-offset-4 font-semibold text-slate-950 bg-blue-100/70 px-0.5 rounded">
          {exactSlice}
        </span>
        {after}
      </>
    ),
  };
}

export const PassageContent: React.FC<PassageContentProps> = ({ question, compact = false }) => {
  const hasOrderLayout = Boolean(
    question.givenText?.trim()
    || (question.paragraphs && Object.keys(question.paragraphs).length > 0),
  );
  const textSizeClass = compact
    ? 'text-xs sm:text-sm leading-relaxed'
    : 'text-sm sm:text-base leading-7';

  const underlinedRender = question.passage
    ? renderPassageWithUnderline(question.passage, question.underlined)
    : { node: null, matched: false };

  return (
    <div className="space-y-3 font-sans font-normal text-slate-800 select-text">
      {question.givenSentence && (
        <div className="rounded-xl bg-indigo-50/80 border border-indigo-200 p-3.5 space-y-1">
          <div className="text-[11px] font-extrabold text-indigo-800">주어진 문장</div>
          <p className={`${textSizeClass} font-medium text-slate-900 whitespace-pre-line`}>
            {question.givenSentence}
          </p>
        </div>
      )}

      {hasOrderLayout ? (
        <div className="space-y-2.5">
          {question.givenText && (
            <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-1">
              <div className="text-[11px] font-extrabold text-blue-700">주어진 글</div>
              <p className={`${textSizeClass} text-slate-800 whitespace-pre-line`}>
                {question.givenText}
              </p>
            </div>
          )}
          {question.paragraphs && Object.entries(question.paragraphs).map(([label, content]) => (
            <div
              key={label}
              className="rounded-xl bg-white border border-slate-200 p-3.5 flex items-start gap-2.5"
            >
              <span className="text-xs font-black px-2 py-0.5 rounded-md bg-slate-900 text-white shrink-0 mt-0.5">
                ({label})
              </span>
              <p className={`${textSizeClass} text-slate-800 whitespace-pre-line flex-1`}>
                {content}
              </p>
            </div>
          ))}
        </div>
      ) : (
        question.passage && (
          <div className={`whitespace-pre-line ${textSizeClass} text-slate-800`}>
            {underlinedRender.node}
          </div>
        )
      )}

      {question.underlined && !underlinedRender.matched && (
        <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 text-xs text-blue-950">
          <span className="font-bold text-blue-700 mr-1.5">밑줄 친 표현:</span>
          <span className="underline decoration-2 decoration-blue-600 underline-offset-4 font-semibold">
            {question.underlined}
          </span>
        </div>
      )}

      {question.summary && (
        <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 space-y-1">
          <div className="text-[11px] font-extrabold text-amber-800">요약문</div>
          <p className={`${textSizeClass} font-medium text-slate-900 whitespace-pre-line`}>
            {question.summary}
          </p>
        </div>
      )}
    </div>
  );
};
