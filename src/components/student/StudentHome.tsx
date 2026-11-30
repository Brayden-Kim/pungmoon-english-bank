import React, { useState, useEffect, useMemo } from 'react';
import { Question, QuestionCategory, StudentSubmission } from '../../types/exam';
import { storage } from '../../services/storage';
import {
  MAIN_CATEGORIES,
  getCategoryMeta,
  getQuestionCategory,
  formatPassageReference,
  sortUnitsNaturally,
} from '../../utils/questionCategory';
import { 
  Sparkles, 
  Shuffle, 
  Flame, 
  Award, 
  User, 
  ArrowRight, 
  RotateCcw,
  Trophy,
  ShieldCheck,
  FileQuestion,
  Hash,
  BookOpen,
  CheckCircle2
} from 'lucide-react';

interface StudentHomeProps {
  studentName: string;
  onStudentNameChange: (name: string) => void;
  allQuestions: Question[];
  onStartExam: (questions: Question[], title: string, mode: 'random_shuffle' | 'incorrect_quest') => void;
  submissions: StudentSubmission[];
  onViewSubmission: (sub: StudentSubmission) => void;
  onOpenTeacherMode?: () => void;
  resumeDraft?: { title: string; mode: 'random_shuffle' | 'incorrect_quest'; questionIds: string[] } | null;
  onResumeDraft?: () => void;
  onDiscardDraft?: () => void;
}

// 피셔-예이츠 셔플 알고리즘
function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const StudentHome: React.FC<StudentHomeProps> = ({
  studentName,
  onStudentNameChange,
  allQuestions,
  onStartExam,
  submissions,
  onViewSubmission,
  onOpenTeacherMode,
  resumeDraft,
  onResumeDraft,
  onDiscardDraft,
}) => {
  const [nameInput, setNameInput] = useState(studentName);
  const [nameError, setNameError] = useState(false);

  // 출제 영역 및 단원(과) 선택
  const [selectedCategory, setSelectedCategory] = useState<'all' | QuestionCategory>('all');
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [excludeCorrect, setExcludeCorrect] = useState(true);

  // 문항 수 선택: 프리셋(5, 10, 20, 30, 'all') 또는 학생 직접 입력 숫자
  const [selectedCountPreset, setSelectedCountPreset] = useState<number | 'all' | 'custom'>(10);
  const [customCountInput, setCustomCountInput] = useState<string>('15');

  // 오답 보관함 상태 및 영역 필터
  const [incorrectList, setIncorrectList] = useState<Question[]>([]);
  const [vaultCategory, setVaultCategory] = useState<'all' | QuestionCategory>('all');
  const normalizedName = nameInput.trim().replace(/\s+/g, '').toLowerCase();
  const studentSubmissions = useMemo(() => {
    if (!normalizedName) return [];
    return submissions.filter(
      (submission) =>
        submission.studentName.trim().replace(/\s+/g, '').toLowerCase() === normalizedName,
    );
  }, [submissions, normalizedName]);

  // 학생 이름에 따른 오답 보관함 로드
  useEffect(() => {
    if (studentName.trim()) {
      storage.getIncorrectQuestions(studentName).then((list) => {
        setIncorrectList(list);
      });
    } else {
      setIncorrectList([]);
    }
  }, [studentName]);

  // 영역별 문항 수 계산
  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | QuestionCategory, number> = {
      all: allQuestions.length,
      textbook: 0,
      workbook: 0,
      mock: 0,
      other: 0,
    };
    for (const q of allQuestions) {
      counts[getQuestionCategory(q)] += 1;
    }
    return counts;
  }, [allQuestions]);

  // 선택한 영역의 문항 및 세부 단원(과) 목록
  const categoryQuestions = useMemo(() => {
    if (selectedCategory === 'all') return allQuestions;
    return allQuestions.filter((q) => getQuestionCategory(q) === selectedCategory);
  }, [allQuestions, selectedCategory]);

  const unitCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of categoryQuestions) {
      const unit = (q.unit || '기타').trim();
      map.set(unit, (map.get(unit) || 0) + 1);
    }
    return map;
  }, [categoryQuestions]);

  const availableUnits = useMemo(
    () => sortUnitsNaturally(Array.from(unitCountMap.keys())),
    [unitCountMap],
  );

  const validSelectedUnits = useMemo(
    () => selectedUnits.filter((u) => unitCountMap.has(u)),
    [selectedUnits, unitCountMap],
  );

  const filteredQuestions = useMemo(() => {
    if (validSelectedUnits.length === 0) return categoryQuestions;
    const unitSet = new Set(validSelectedUnits);
    return categoryQuestions.filter((q) => unitSet.has((q.unit || '기타').trim()));
  }, [categoryQuestions, validSelectedUnits]);

  // 해당 학생이 이미 맞힌 문항 ID 집합 (현재 오답 보관함에 있는 문항은 제외)
  const masteredQuestionIds = useMemo(() => {
    const mastered = new Set<string>();
    if (!normalizedName) return mastered;
    const incorrectIds = new Set(incorrectList.map((q) => q.id));
    for (const sub of studentSubmissions) {
      for (const qr of sub.questionResults || []) {
        if (qr.isCorrect && qr.questionId && !incorrectIds.has(qr.questionId)) {
          mastered.add(qr.questionId);
        }
      }
    }
    return mastered;
  }, [normalizedName, studentSubmissions, incorrectList]);

  const masteredInScopeCount = useMemo(
    () => filteredQuestions.filter((q) => masteredQuestionIds.has(q.id)).length,
    [filteredQuestions, masteredQuestionIds],
  );

  const eligibleShuffleQuestions = useMemo(() => {
    if (!excludeCorrect || masteredQuestionIds.size === 0) return filteredQuestions;
    return filteredQuestions.filter((q) => !masteredQuestionIds.has(q.id));
  }, [filteredQuestions, excludeCorrect, masteredQuestionIds]);

  // 오답 보관함 영역별 필터 & 지문 번호 요약
  const vaultCategoryCounts = useMemo(() => {
    const counts: Record<'all' | QuestionCategory, number> = {
      all: incorrectList.length,
      textbook: 0,
      workbook: 0,
      mock: 0,
      other: 0,
    };
    for (const q of incorrectList) {
      counts[getQuestionCategory(q)] += 1;
    }
    return counts;
  }, [incorrectList]);

  const filteredIncorrectList = useMemo(() => {
    if (vaultCategory === 'all') return incorrectList;
    return incorrectList.filter((q) => getQuestionCategory(q) === vaultCategory);
  }, [incorrectList, vaultCategory]);

  const incorrectPassageSummary = useMemo(() => {
    const map = new Map<string, { ref: string; category: QuestionCategory; count: number }>();
    for (const q of filteredIncorrectList) {
      const ref = formatPassageReference(q);
      const existing = map.get(ref);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(ref, { ref, category: getQuestionCategory(q), count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.ref.localeCompare(b.ref, 'ko', { numeric: true, sensitivity: 'base' }),
    );
  }, [filteredIncorrectList]);

  const handleToggleUnit = (unit: string) => {
    setSelectedUnits((prev) =>
      prev.includes(unit) ? prev.filter((u) => u !== unit) : [...prev, unit],
    );
  };

  // 최종 출제할 문항 수 계산
  const getResolvedQuestionCount = (): number => {
    const totalAvailable = eligibleShuffleQuestions.length;
    if (totalAvailable === 0) return 0;

    if (selectedCountPreset === 'all') {
      return totalAvailable;
    }
    if (selectedCountPreset === 'custom') {
      const parsed = parseInt(customCountInput, 10);
      if (isNaN(parsed) || parsed <= 0) return Math.min(10, totalAvailable);
      return Math.min(parsed, totalAvailable);
    }
    return Math.min(selectedCountPreset, totalAvailable);
  };

  // 모드 1: 랜덤 셔플 모의고사 시작
  const handleStartShuffle = () => {
    if (!nameInput.trim()) {
      setNameError(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setNameError(false);
    onStudentNameChange(nameInput.trim());

    if (allQuestions.length === 0) {
      alert('현재 등록된 문제가 없습니다. 선생님 모드에서 JSON 문제 파일을 먼저 업로드해 주세요.');
      return;
    }

    if (filteredQuestions.length === 0) {
      alert('선택한 영역에 등록된 문제가 없습니다. 다른 영역을 선택해 주세요.');
      return;
    }

    if (eligibleShuffleQuestions.length === 0) {
      alert('선택한 범위의 모든 문제를 이미 맞혔습니다! 복습하려면 "맞힌 문제 포함"을 선택해 주세요.');
      return;
    }

    const resolvedCount = getResolvedQuestionCount();
    if (resolvedCount <= 0) {
      alert('출제할 문항 수를 올바르게 입력해 주세요.');
      return;
    }

    const shuffled = shuffleArray(eligibleShuffleQuestions);
    const selectedQuestions = shuffled.slice(0, resolvedCount);
    const scopeLabel =
      selectedCategory === 'all'
        ? '전체 랜덤 셔플'
        : validSelectedUnits.length === 0
          ? `${getCategoryMeta(selectedCategory).label} 전체`
          : `${getCategoryMeta(selectedCategory).label} · ${validSelectedUnits.join(', ')}`;
    const examTitle = `[${scopeLabel}] 실전 셔플 모의고사 (${selectedQuestions.length}문항)`;

    onStartExam(selectedQuestions, examTitle, 'random_shuffle');
  };

  // 모드 2: 오답 완전 정복 퀘스트 시작
  const handleStartIncorrectQuest = () => {
    if (!nameInput.trim()) {
      setNameError(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setNameError(false);
    onStudentNameChange(nameInput.trim());

    if (filteredIncorrectList.length === 0) {
      alert('선택한 범위의 오답 보관함이 비어 있습니다! 먼저 모의고사를 풀어보세요.');
      return;
    }

    const shuffled = shuffleArray(filteredIncorrectList);
    const categoryPrefix =
      vaultCategory === 'all'
        ? '오답 완전 정복 퀘스트'
        : `오답 완전 정복 · ${getCategoryMeta(vaultCategory).label}`;
    const examTitle = `[${categoryPrefix}] ${nameInput.trim()} 학생의 틀린 문제 다시 풀기 (${shuffled.length}제)`;

    onStartExam(shuffled, examTitle, 'incorrect_quest');
  };

  const hasQuestions = allQuestions.length > 0;
  const currentResolvedCount = getResolvedQuestionCount();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 sm:py-12 space-y-10 animate-in fade-in duration-200">
      {resumeDraft && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5">
          <div>
            <div className="text-sm font-black text-amber-900">이전 시험이 임시 저장되어 있습니다</div>
            <div className="text-xs text-amber-700 mt-1 line-clamp-1">{resumeDraft.title}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onDiscardDraft && (
              <button
                type="button"
                onClick={onDiscardDraft}
                className="px-3 py-2 rounded-xl border border-amber-200 text-xs font-bold text-amber-800 hover:bg-white"
              >
                저장 삭제
              </button>
            )}
            {onResumeDraft && (
              <button
                type="button"
                onClick={onResumeDraft}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black shadow-sm"
              >
                이어서 풀기
              </button>
            )}
          </div>
        </div>
      )}
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 rounded-3xl p-6 sm:p-10 text-white shadow-xl shadow-blue-500/10">
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-blue-100 text-xs font-semibold backdrop-blur-xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>풍문고 2학년 영어 내신 1등급 완벽 대비</span>
          </div>

          <h2 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
            스마트폰과 PC로 언제 어디서나<br />
            <span className="text-amber-300">풍문고 영어 변형문제은행</span>
          </h2>

          <p className="text-blue-100 text-sm sm:text-base leading-relaxed">
            원하는 문항 수를 선택하거나 직접 입력해 무작위 셔플 모의고사를 치르고,
            틀린 문제는 <strong className="text-white underline decoration-amber-300 underline-offset-4 ml-1">오답이 0개가 될 때까지 무한 반복 정복</strong>하세요!
          </p>

          {/* Student Name Input Box */}
          <div className="pt-2">
            <label className="block text-xs font-bold text-blue-100 mb-1.5">
              응시자 이름 (학생 성명을 입력해 주세요)
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-md">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  placeholder="예: 홍길동 (2학년 3반)"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (nameError) setNameError(false);
                    if (e.target.value.trim()) onStudentNameChange(e.target.value.trim());
                  }}
                  onBlur={() => {
                    if (nameInput.trim()) onStudentNameChange(nameInput.trim());
                  }}
                  className={`w-full pl-10 pr-4 py-3 rounded-xl bg-white text-slate-900 font-semibold text-sm shadow-sm placeholder:text-slate-400 focus:outline-hidden ${
                    nameError ? 'ring-3 ring-rose-400' : 'focus:ring-2 focus:ring-amber-300'
                  }`}
                />
              </div>
            </div>
            {nameError && (
              <p className="text-rose-200 text-xs font-semibold mt-1.5 animate-pulse">
                ⚠️ 문제를 풀기 전 학생 이름을 먼저 입력해 주세요!
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Empty State: If no questions uploaded yet */}
      {!hasQuestions && (
        <div className="bg-white rounded-3xl border-2 border-dashed border-amber-300 p-8 sm:p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <FileQuestion className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900">
              현재 문제 은행에 등록된 문제가 없습니다
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1 leading-relaxed">
              외부(파이썬 스크립트 또는 Gemini)에서 생성한 JSON 문제 파일(<span className="font-mono font-bold text-slate-700">all_exams.json</span> 등)을 선생님 모드에서 등록하면 즉시 문제가 채워집니다.
            </p>
          </div>
          {onOpenTeacherMode && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenTeacherMode}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md shadow-blue-500/20 transition-all cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>선생님 모드로 이동하여 JSON 업로드하기</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Two Core Learning Modes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Mode 1: Random Shuffle Mock Exam (문항 수 선택 & 직접 입력만 남김) */}
        <div className="bg-white rounded-3xl border-2 border-slate-200 hover:border-blue-400 transition-all p-6 sm:p-8 shadow-xs flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                <Shuffle className="w-6 h-6" />
              </div>
              <span className="text-xs font-black text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                실전 무작위 셔플
              </span>
            </div>

            <div>
              <h3 className="text-xl font-black text-slate-900">
                ① 영역별 랜덤 셔플 모의고사
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                교과서 · 부교재 · 모의고사 중 원하는 영역(현재 선택 범위 <strong className="text-slate-700">{filteredQuestions.length}제</strong> / 전체 {allQuestions.length}제)을 골라 무작위로 풀어보세요.
              </p>
            </div>

            {/* Category & Unit Selection */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-xs sm:text-sm font-bold text-slate-700 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>출제 영역 선택</span>
                </label>
                <span className="text-xs font-semibold text-blue-700">
                  출제 가능 <strong>{eligibleShuffleQuestions.length}</strong>문항
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedUnits([]);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  전체 ({categoryCounts.all})
                </button>
                {MAIN_CATEGORIES.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.key);
                      setSelectedUnits([]);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedCategory === cat.key
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat.label} ({categoryCounts[cat.key]})
                  </button>
                ))}
                {categoryCounts.other > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('other');
                      setSelectedUnits([]);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedCategory === 'other'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    기타 ({categoryCounts.other})
                  </button>
                )}
              </div>

              {selectedCategory !== 'all' && availableUnits.length > 0 && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>세부 단원(과) 선택 (복수 선택 가능)</span>
                    {validSelectedUnits.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedUnits([])}
                        className="text-blue-600 hover:underline cursor-pointer"
                      >
                        전체 선택
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedUnits([])}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        validSelectedUnits.length === 0
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      전체 ({categoryQuestions.length})
                    </button>
                    {availableUnits.map((unit) => {
                      const isUnitActive = validSelectedUnits.includes(unit);
                      return (
                        <button
                          key={unit}
                          type="button"
                          onClick={() => handleToggleUnit(unit)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                            isUnitActive
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {unit} ({unitCountMap.get(unit) || 0})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {hasQuestions && filteredQuestions.length === 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                  선택한 영역({selectedCategory === 'all' ? '전체' : getCategoryMeta(selectedCategory).label})에 아직 등록된 문제가 없습니다.
                </div>
              )}

              {filteredQuestions.length > 0 && masteredInScopeCount > 0 && (
                <div className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                  excludeCorrect
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-slate-50 border-slate-200'
                }`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className={`w-4 h-4 shrink-0 ${excludeCorrect ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-700 leading-snug">
                      {excludeCorrect
                        ? `이미 맞힌 ${masteredInScopeCount}문제 자동 제외 (전체 ${filteredQuestions.length}제 중 ${eligibleShuffleQuestions.length}제 남음)`
                        : `이미 맞힌 ${masteredInScopeCount}문제를 포함해 전체 ${filteredQuestions.length}제로 복습 중`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExcludeCorrect((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 transition-colors cursor-pointer ${
                      excludeCorrect
                        ? 'bg-white text-slate-700 border-emerald-300 hover:bg-emerald-100'
                        : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {excludeCorrect ? '맞힌 문제 포함' : '맞힌 문제 제외'}
                  </button>
                </div>
              )}

              {filteredQuestions.length > 0 && excludeCorrect && eligibleShuffleQuestions.length === 0 && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <div className="text-sm font-black text-emerald-800">
                    🎉 선택한 범위의 모든 문제({filteredQuestions.length}제)를 이미 다 맞혔습니다!
                  </div>
                  <button
                    type="button"
                    onClick={() => setExcludeCorrect(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    맞힌 문제 포함해서 다시 복습하기
                  </button>
                </div>
              )}
            </div>

            {/* Question Count Selection & Custom Input */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-xs sm:text-sm font-bold text-slate-700 flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-blue-600" />
                  <span>출제 문항 수 선택</span>
                </label>
                <span className="text-xs font-semibold text-blue-700">
                  선택: <strong>{currentResolvedCount}</strong>문제 출제
                </span>
              </div>

              {/* Presets Grid */}
              <div className="grid grid-cols-5 gap-1.5">
                {[5, 10, 20, 30].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setSelectedCountPreset(cnt)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedCountPreset === cnt
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cnt}제
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedCountPreset('all')}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    selectedCountPreset === 'all'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  전체 ({eligibleShuffleQuestions.length})
                </button>
              </div>

              {/* Student Custom Input */}
              <div className="pt-1">
                <div 
                  onClick={() => setSelectedCountPreset('custom')}
                  className={`p-3 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    selectedCountPreset === 'custom'
                      ? 'border-blue-500 bg-blue-50/50'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  <label className="text-xs font-bold text-slate-700 cursor-pointer">
                    ✍️ 학생 직접 문제 수 입력:
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, eligibleShuffleQuestions.length)}
                      value={customCountInput}
                      onFocus={() => setSelectedCountPreset('custom')}
                      onChange={(e) => {
                        setSelectedCountPreset('custom');
                        setCustomCountInput(e.target.value);
                      }}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm font-bold text-center bg-white focus:outline-hidden focus:border-blue-500"
                    />
                    <span className="text-xs font-bold text-slate-600">문제</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={!hasQuestions || eligibleShuffleQuestions.length === 0}
              onClick={handleStartShuffle}
              className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-sm sm:text-base shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>랜덤 셔플 모의고사 응시하기</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="text-center text-[11px] text-slate-400 mt-2">
              출제 가능 {eligibleShuffleQuestions.length}문제 중 {currentResolvedCount}문제가 무작위 순서로 출제됩니다
            </div>
          </div>
        </div>

        {/* Mode 2: Incorrect Vault Quest (Infinite Loop) */}
        <div className="bg-white rounded-3xl border-2 border-slate-200 hover:border-rose-400 transition-all p-6 sm:p-8 shadow-xs flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                <Flame className="w-6 h-6" />
              </div>
              <span className="text-xs font-black text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                오답 0개 무한 루프
              </span>
            </div>

            <div>
              <h3 className="text-xl font-black text-slate-900">
                ② 오답 완전 정복 퀘스트 (무한 반복)
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                틀린 문제만 모아 무작위로 다시 풉니다. 맞히면 보관함에서 지워지고, <strong>오답이 0개가 될 때까지 계속 반복</strong>됩니다!
              </p>
            </div>

            {/* Current Vault Status Box */}
            <div className="p-4 sm:p-5 rounded-2xl bg-rose-50/50 border border-rose-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-800">
                  {nameInput ? `${nameInput} 학생의 오답 보관함` : '오답 보관함 현황'}
                </span>
                <span className="text-xs font-mono font-bold text-rose-600">
                  {incorrectList.length}문항 대기 중
                </span>
              </div>

              {incorrectList.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVaultCategory('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      vaultCategory === 'all'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-600 border-rose-200 hover:bg-rose-50'
                    }`}
                  >
                    전체 ({vaultCategoryCounts.all})
                  </button>
                  {MAIN_CATEGORIES.filter((cat) => vaultCategoryCounts[cat.key] > 0).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setVaultCategory(cat.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        vaultCategory === cat.key
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-600 border-rose-200 hover:bg-rose-50'
                      }`}
                    >
                      {cat.label} ({vaultCategoryCounts[cat.key]})
                    </button>
                  ))}
                  {vaultCategoryCounts.other > 0 && (
                    <button
                      type="button"
                      onClick={() => setVaultCategory('other')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        vaultCategory === 'other'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-600 border-rose-200 hover:bg-rose-50'
                      }`}
                    >
                      기타 ({vaultCategoryCounts.other})
                    </button>
                  )}
                </div>
              )}

              {incorrectList.length === 0 ? (
                <div className="p-4 rounded-xl bg-white text-center border border-emerald-200 space-y-1">
                  <div className="text-emerald-700 font-black text-base flex items-center justify-center gap-1.5">
                    <Trophy className="w-5 h-5 text-amber-500" />
                    <span>현재 틀린 문제가 0개입니다!</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    모든 문제를 정복했습니다. 모의고사를 풀어 새로운 오답을 정복해 보세요.
                  </p>
                </div>
              ) : filteredIncorrectList.length === 0 ? (
                <div className="p-4 rounded-xl bg-white text-center border border-rose-200 space-y-1">
                  <div className="text-slate-700 font-bold text-sm">
                    선택한 영역에 남은 오답이 없습니다
                  </div>
                  <p className="text-xs text-slate-500">
                    위의 '전체' 버튼을 눌러 다른 영역의 오답을 확인해 보세요.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="p-4 rounded-xl bg-white border border-rose-200 text-center space-y-1">
                    <div className="text-3xl font-black text-rose-600">
                      {filteredIncorrectList.length} <span className="text-sm font-bold text-slate-600">문제 미정복</span>
                    </div>
                    <p className="text-xs text-slate-500 leading-normal">
                      다시 도전하여 정답을 맞히면 오답 보관함에서 즉시 삭제됩니다.
                    </p>
                  </div>

                  <div className="bg-white rounded-xl border border-rose-200/80 p-3 space-y-1.5">
                    <div className="text-[11px] font-bold text-rose-800">
                      오답 지문 번호 목록 ({incorrectPassageSummary.length}개 지문)
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                      {incorrectPassageSummary.map((item) => {
                        const meta = getCategoryMeta(item.category);
                        return (
                          <span
                            key={item.ref}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg bg-rose-50 text-rose-900 border border-rose-200"
                          >
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                            <span>{item.ref}</span>
                            <span className="text-rose-600 font-mono font-bold">({item.count})</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handleStartIncorrectQuest}
              disabled={filteredIncorrectList.length === 0}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 disabled:opacity-40 disabled:pointer-events-none text-white font-bold text-sm sm:text-base shadow-md shadow-rose-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>오답만 다시 풀기 ({filteredIncorrectList.length}문제)</span>
            </button>
            <div className="text-center text-[11px] text-slate-400 mt-2">
              틀린 문제들이 무작위 순서로 재출제됩니다
            </div>
          </div>
        </div>
      </div>

      {/* Submissions History */}
      {studentSubmissions.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <span>최근 응시 성적 및 채점 결과 다시보기</span>
            </h3>
            <span className="text-xs text-slate-400">총 {studentSubmissions.length}회 기록</span>
          </div>

          <div className="divide-y divide-slate-100">
            {studentSubmissions.slice(0, 5).map((sub) => (
              <div
                key={sub.id}
                className="py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-xl px-2 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                      sub.mode === 'incorrect_quest' ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {sub.mode === 'incorrect_quest' ? '오답 정복' : '랜덤 셔플'}
                    </span>
                    <span className="text-sm font-bold text-slate-800 line-clamp-1">{sub.examTitle}</span>
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                    <span>{sub.studentName}</span>
                    <span>·</span>
                    <span>{new Date(sub.submittedAt).toLocaleString('ko-KR')}</span>
                    <span>·</span>
                    <span>정답 {sub.correctCount} / {sub.totalQuestions}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-lg font-black text-blue-600">{sub.totalScore}</span>
                    <span className="text-xs text-slate-500 font-bold">점</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onViewSubmission(sub)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-blue-400 text-xs font-semibold text-slate-700 hover:text-blue-600 bg-white transition-all cursor-pointer"
                  >
                    결과 보기
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
