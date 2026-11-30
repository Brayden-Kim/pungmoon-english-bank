import React, { useState } from 'react';
import { StudentProgressRecord, StudentSubmission } from '../../types/exam';
import { supabaseConfigured } from '../../services/supabase';
import {
  formatPassageReference,
  getCategoryMeta,
  getQuestionCategory,
} from '../../utils/questionCategory';
import { 
  Users, 
  BarChart3, 
  Search, 
  CheckCircle2, 
  XCircle, 
  Trash2, 
  X,
  Award,
  Filter,
  Sparkles,
  RefreshCw,
  Cloud,
  CloudOff,
  Eraser,
  Flame
} from 'lucide-react';

interface ScoreAnalyticsProps {
  submissions: StudentSubmission[];
  studentProgressList?: StudentProgressRecord[];
  onDeleteSubmission?: (id: string) => Promise<void> | void;
  onDeleteAllSubmissions?: () => Promise<void> | void;
  onDeleteStudentProgress?: (studentKey: string, studentName?: string) => Promise<void> | void;
  onDeleteAllStudentProgress?: () => Promise<void> | void;
  onClearLocalData?: () => Promise<void> | void;
  onRefreshData?: () => Promise<void> | void;
}

export const ScoreAnalytics: React.FC<ScoreAnalyticsProps> = ({
  submissions,
  studentProgressList = [],
  onDeleteSubmission,
  onDeleteAllSubmissions,
  onDeleteStudentProgress,
  onDeleteAllStudentProgress,
  onClearLocalData,
  onRefreshData,
}) => {
  const [selectedMode, setSelectedMode] = useState<string>('all');
  const [searchName, setSearchName] = useState<string>('');
  const [activeModalSub, setActiveModalSub] = useState<StudentSubmission | null>(null);
  const [deleteSubmissionTarget, setDeleteSubmissionTarget] = useState<StudentSubmission | null>(null);
  const [isDeletingSubmission, setIsDeletingSubmission] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState<string | null>(null);
  const [showClearLocalModal, setShowClearLocalModal] = useState(false);
  const [isClearingLocal, setIsClearingLocal] = useState(false);
  const [deleteProgressTarget, setDeleteProgressTarget] = useState<StudentProgressRecord | null>(null);
  const [isDeletingProgress, setIsDeletingProgress] = useState(false);
  const [deleteProgressError, setDeleteProgressError] = useState<string | null>(null);
  const [showDeleteAllProgressModal, setShowDeleteAllProgressModal] = useState(false);
  const [isDeletingAllProgress, setIsDeletingAllProgress] = useState(false);
  const [deleteAllProgressError, setDeleteAllProgressError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // 필터링된 제출 데이터
  const filteredSubmissions = submissions.filter((sub) => {
    const matchMode = selectedMode === 'all' || sub.mode === selectedMode;
    const matchName = !searchName.trim() || sub.studentName.toLowerCase().includes(searchName.trim().toLowerCase());
    return matchMode && matchName;
  });

  // 평균 점수 계산
  const avgScore = filteredSubmissions.length > 0
    ? Math.round(filteredSubmissions.reduce((acc, cur) => acc + cur.totalScore, 0) / filteredSubmissions.length)
    : 0;

  // 80점 이상 비율
  const highScorersCount = filteredSubmissions.filter((s) => s.totalScore >= 80).length;
  const highScorersRate = filteredSubmissions.length > 0
    ? Math.round((highScorersCount / filteredSubmissions.length) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Top Stat Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">총 응시 건수</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            {filteredSubmissions.length} <span className="text-sm font-semibold text-slate-500">회</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">응시생 평균 점수</span>
            <BarChart3 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            {avgScore} <span className="text-sm font-semibold text-slate-500">점</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">1~2등급권 (80점 이상)</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            {highScorersRate}% <span className="text-sm font-semibold text-slate-500">({highScorersCount}명)</span>
          </div>
        </div>
      </div>

      {/* Cloud Sync & Data Management Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {supabaseConfigured ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Cloud className="w-3.5 h-3.5" />
              <span>Supabase 클라우드 실시간 연동됨</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <CloudOff className="w-3.5 h-3.5" />
              <span>로컬 저장 모드</span>
            </span>
          )}
          {statusNotice && (
            <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
              {statusNotice}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onRefreshData && (
            <button
              type="button"
              disabled={isRefreshing}
              onClick={async () => {
                if (isRefreshing) return;
                setStatusNotice(null);
                setIsRefreshing(true);
                try {
                  await onRefreshData();
                  setStatusNotice('클라우드 최신 데이터로 새로고침했습니다.');
                } finally {
                  setIsRefreshing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>새로고침</span>
            </button>
          )}

          {onClearLocalData && (
            <button
              type="button"
              onClick={() => {
                setStatusNotice(null);
                setShowClearLocalModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-800 transition-colors cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>로컬 데이터 초기화</span>
            </button>
          )}

          {onDeleteAllSubmissions && (
            <button
              type="button"
              disabled={submissions.length === 0}
              onClick={() => {
                setDeleteAllError(null);
                setShowDeleteAllModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 disabled:pointer-events-none text-xs font-bold text-rose-700 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>전체 응시 기록 삭제</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={selectedMode}
            onChange={(e) => setSelectedMode(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-50 focus:outline-hidden"
          >
            <option value="all">전체 학습 모드 (모의고사 + 오답 퀘스트)</option>
            <option value="random_shuffle">랜덤 셔플 모의고사</option>
            <option value="incorrect_quest">오답 완전 정복 퀘스트</option>
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="학생 이름 검색..."
            value={searchName}
            onChange={(e) => setSearchName(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-slate-50 focus:bg-white focus:outline-hidden"
          />
        </div>
      </div>

      {/* Cloud Incorrect Vault Management */}
      {(onDeleteStudentProgress || onDeleteAllStudentProgress) && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                <Flame className="w-4 h-4 text-rose-600" />
                <span>학생별 클라우드 오답 보관함 관리 ({studentProgressList.length}명)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                학생 이름으로 로그인 시 자동으로 불러오는 클라우드 오답 보관함입니다. 여기서 초기화하면 모든 기기에서 오답이 비워집니다.
              </p>
            </div>
            {onDeleteAllStudentProgress && studentProgressList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDeleteAllProgressError(null);
                  setShowDeleteAllProgressModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>전체 오답 보관함 초기화</span>
              </button>
            )}
          </div>

          {studentProgressList.length === 0 ? (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-center text-xs text-slate-500">
              클라우드에 대기 중인 학생 오답 보관함이 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {studentProgressList.map((item) => (
                <div
                  key={item.studentKey}
                  className="p-3.5 rounded-2xl border border-rose-200/80 bg-rose-50/30 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {item.studentName}
                    </div>
                    <div className="text-xs text-rose-700 font-bold mt-0.5">
                      {item.incorrectCount}문제 미정복
                    </div>
                    {item.updatedAt && (
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {new Date(item.updatedAt).toLocaleString('ko-KR', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    )}
                  </div>
                  {onDeleteStudentProgress && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteProgressError(null);
                        setDeleteProgressTarget(item);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-700 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>오답 초기화</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Submissions Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <th className="py-3.5 px-4 sm:px-6">학생 이름</th>
                <th className="py-3.5 px-4">학습 모드</th>
                <th className="py-3.5 px-4">시험지명</th>
                <th className="py-3.5 px-4 text-center">점수</th>
                <th className="py-3.5 px-4 text-center">정답수</th>
                <th className="py-3.5 px-4">문항별 정오답</th>
                <th className="py-3.5 px-4">응시 일시</th>
                <th className="py-3.5 px-4 text-center">상세</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    제출된 학생 응시 데이터가 없습니다.
                  </td>
                </tr>
              ) : (
                filteredSubmissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 sm:px-6 font-bold text-slate-900">
                      {sub.studentName}
                    </td>

                    <td className="py-3.5 px-4">
                      {sub.mode === 'incorrect_quest' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                          <Sparkles className="w-3 h-3 text-rose-500" />
                          오답 정복
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                          랜덤 셔플
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-slate-700 font-medium max-w-[200px] truncate" title={sub.examTitle}>
                      {sub.examTitle}
                    </td>

                    <td className="py-3.5 px-4 text-center font-black">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-black ${
                        sub.totalScore >= 80 ? 'bg-emerald-100 text-emerald-800' : sub.totalScore >= 60 ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {sub.totalScore}점
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center text-slate-600 font-semibold">
                      {sub.correctCount} / {sub.totalQuestions}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                        {sub.questionResults.map((qr, qIdx) => (
                          <span
                            key={qr.questionId || qIdx}
                            className={`w-6 h-6 rounded-md flex items-center justify-center font-mono font-bold text-[11px] ${
                              qr.isCorrect
                                ? 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                                : 'bg-rose-100 text-rose-700 border border-rose-300'
                            }`}
                            title={`Q${qIdx + 1}: ${qr.isCorrect ? '정답' : '오답'}`}
                          >
                            {qr.isCorrect ? 'O' : 'X'}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-slate-400 text-xs">
                      {new Date(sub.submittedAt).toLocaleString('ko-KR', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveModalSub(sub)}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition-colors"
                        >
                          오답 확인
                        </button>
                        {onDeleteSubmission && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteSubmissionTarget(sub);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                            title="기록 삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Student Result Detail Modal */}
      {activeModalSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                  응시 상세 분석
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1">
                  {activeModalSub.studentName} 학생의 제출 답안 및 채점 결과
                </h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  {activeModalSub.examTitle} · 총점 <strong className="text-blue-600">{activeModalSub.totalScore}점</strong> ({activeModalSub.correctCount}/{activeModalSub.totalQuestions})
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModalSub(null)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {activeModalSub.questionResults.map((qr, idx) => {
                const categoryMeta = getCategoryMeta(
                  getQuestionCategory({
                    id: qr.questionId,
                    unit: qr.unit,
                    passageTitle: qr.passageTitle,
                    category: qr.rawQuestion?.category,
                  }),
                );
                const passageRef = formatPassageReference({
                  id: qr.questionId,
                  unit: qr.unit,
                  passageTitle: qr.passageTitle,
                });

                return (
                <div
                  key={idx}
                  className={`p-4 rounded-2xl border-2 space-y-2.5 ${
                    qr.isCorrect ? 'bg-emerald-50/30 border-emerald-200' : 'bg-rose-50/30 border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-slate-700">문항 {idx + 1}</span>
                      <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${categoryMeta.badgeClass}`}>
                        {categoryMeta.label}
                      </span>
                      <span className="text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {passageRef}
                      </span>
                      <span className="text-slate-500">· {qr.subType}</span>
                    </div>
                    <span className={qr.isCorrect ? 'text-emerald-700' : 'text-rose-700'}>
                      {qr.isCorrect ? '✓ 정답' : '✗ 오답'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-500 block mb-0.5">학생 답안:</span>
                      <span className={qr.isCorrect ? 'text-emerald-800 font-semibold' : 'text-rose-700 font-bold'}>
                        {String(qr.studentAnswer)}
                      </span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-500 block mb-0.5">정답:</span>
                      <span className="text-blue-800 font-bold">{String(qr.correctAnswer)}</span>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModalSub(null)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteSubmissionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
            <h3 className="font-black text-lg text-slate-900">응시 기록을 삭제할까요?</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {deleteSubmissionTarget.studentName} 학생의 <strong>{deleteSubmissionTarget.totalScore}점</strong> 기록이 클라우드와 목록에서 제거됩니다.
            </p>
            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-left leading-relaxed">
                {deleteError}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isDeletingSubmission}
                onClick={() => {
                  setDeleteError(null);
                  setDeleteSubmissionTarget(null);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isDeletingSubmission}
                onClick={async () => {
                  if (isDeletingSubmission) return;
                  setDeleteError(null);
                  setIsDeletingSubmission(true);
                  try {
                    await onDeleteSubmission?.(deleteSubmissionTarget.id);
                    setDeleteSubmissionTarget(null);
                    setStatusNotice('응시 기록이 클라우드에서 삭제되었습니다.');
                  } catch (err: any) {
                    setDeleteError(err?.message || '응시 기록 삭제 중 오류가 발생했습니다.');
                  } finally {
                    setIsDeletingSubmission(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-60"
              >
                {isDeletingSubmission ? '삭제 중...' : '삭제하기'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
            <h3 className="font-black text-lg text-slate-900">전체 응시 기록을 삭제할까요?</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              클라우드(Supabase)와 현재 기기에 저장된 <strong>{submissions.length}건</strong>의 학생 응시 기록이 모두 삭제되며 복구할 수 없습니다.
            </p>
            {deleteAllError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-left leading-relaxed">
                {deleteAllError}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isDeletingAll}
                onClick={() => {
                  setDeleteAllError(null);
                  setShowDeleteAllModal(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isDeletingAll}
                onClick={async () => {
                  if (isDeletingAll) return;
                  setDeleteAllError(null);
                  setIsDeletingAll(true);
                  try {
                    await onDeleteAllSubmissions?.();
                    setShowDeleteAllModal(false);
                    setStatusNotice('전체 응시 기록을 클라우드에서 삭제했습니다.');
                  } catch (err: any) {
                    setDeleteAllError(err?.message || '전체 삭제 중 오류가 발생했습니다.');
                  } finally {
                    setIsDeletingAll(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-60"
              >
                {isDeletingAll ? '전체 삭제 중...' : '모두 삭제하기'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showClearLocalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
            <h3 className="font-black text-lg text-slate-900">브라우저 로컬 데이터를 초기화할까요?</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              현재 브라우저에 남아 있는 로컬 캐시(응시 기록·문제 세트·오답 캐시·임시 저장)를 모두 지우고, 클라우드(Supabase) 데이터만 다시 불러옵니다.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isClearingLocal}
                onClick={() => setShowClearLocalModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isClearingLocal}
                onClick={async () => {
                  if (isClearingLocal) return;
                  setIsClearingLocal(true);
                  try {
                    await onClearLocalData?.();
                    setShowClearLocalModal(false);
                    setStatusNotice('로컬 캐시를 모두 지우고 클라우드 데이터를 다시 불러왔습니다.');
                  } finally {
                    setIsClearingLocal(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold disabled:opacity-60"
              >
                {isClearingLocal ? '초기화 중...' : '로컬 초기화'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteProgressTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
            <h3 className="font-black text-lg text-slate-900">학생 오답 보관함을 초기화할까요?</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              <strong className="text-slate-800">{deleteProgressTarget.studentName}</strong> 학생의 클라우드 오답 보관함(<strong>{deleteProgressTarget.incorrectCount}문제</strong>)이 모든 기기에서 초기화됩니다.
            </p>
            {deleteProgressError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-left leading-relaxed">
                {deleteProgressError}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isDeletingProgress}
                onClick={() => {
                  setDeleteProgressError(null);
                  setDeleteProgressTarget(null);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isDeletingProgress}
                onClick={async () => {
                  if (isDeletingProgress) return;
                  setDeleteProgressError(null);
                  setIsDeletingProgress(true);
                  try {
                    await onDeleteStudentProgress?.(deleteProgressTarget.studentKey, deleteProgressTarget.studentName);
                    setDeleteProgressTarget(null);
                    setStatusNotice(`${deleteProgressTarget.studentName} 학생의 오답 보관함을 클라우드에서 초기화했습니다.`);
                  } catch (err: any) {
                    setDeleteProgressError(err?.message || '오답 보관함 초기화 중 오류가 발생했습니다.');
                  } finally {
                    setIsDeletingProgress(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-60"
              >
                {isDeletingProgress ? '초기화 중...' : '오답 초기화'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteAllProgressModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4">
            <h3 className="font-black text-lg text-slate-900">전체 오답 보관함을 초기화할까요?</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              클라우드(Supabase)에 저장된 <strong>{studentProgressList.length}명</strong>의 오답 보관함 데이터가 모두 삭제됩니다.
            </p>
            {deleteAllProgressError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs text-left leading-relaxed">
                {deleteAllProgressError}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isDeletingAllProgress}
                onClick={() => {
                  setDeleteAllProgressError(null);
                  setShowDeleteAllProgressModal(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isDeletingAllProgress}
                onClick={async () => {
                  if (isDeletingAllProgress) return;
                  setDeleteAllProgressError(null);
                  setIsDeletingAllProgress(true);
                  try {
                    await onDeleteAllStudentProgress?.();
                    setShowDeleteAllProgressModal(false);
                    setStatusNotice('전체 학생 오답 보관함을 클라우드에서 초기화했습니다.');
                  } catch (err: any) {
                    setDeleteAllProgressError(err?.message || '전체 오답 초기화 중 오류가 발생했습니다.');
                  } finally {
                    setIsDeletingAllProgress(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-60"
              >
                {isDeletingAllProgress ? '초기화 중...' : '모두 초기화'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
