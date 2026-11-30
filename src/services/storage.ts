import { ExamSet, Question, StudentProgressRecord, StudentSubmission } from '../types/exam';
import { parseAndValidateExamJson } from '../utils/jsonValidator';
import { supabase, supabaseConfigured } from './supabase';

const STORAGE_KEYS = {
  EXAM_SETS: 'pungmoon_exam_sets_v3',
  BUNDLED_DELETED: 'pungmoon_bundled_deleted_v3',
  SUBMISSIONS: 'pungmoon_submissions_v3',
  INCORRECT_VAULT_PREFIX: 'pungmoon_incorrect_v3_',
  TEACHER_PASSWORD: 'pungmoon_teacher_pw',
  LOCAL_CLEANUP_VERSION: 'pungmoon_local_cleanup_v4',
} as const;

const BUNDLED_SET_ID = 'bundled-all-exams';

class LocalStorageService {
  private bundledSetCache: ExamSet | null = null;
  private bundledAttempted = false;

  constructor() {
    this.initializeDefaults();
  }

  private initializeDefaults() {
    try {
      if (localStorage.getItem(STORAGE_KEYS.LOCAL_CLEANUP_VERSION) !== 'done') {
        this.clearLocalBrowserData();
        localStorage.setItem(STORAGE_KEYS.LOCAL_CLEANUP_VERSION, 'done');
      }

      const existing = localStorage.getItem(STORAGE_KEYS.EXAM_SETS);
      if (!existing) {
        localStorage.setItem(STORAGE_KEYS.EXAM_SETS, JSON.stringify([]));
      }
      localStorage.removeItem('pungmoon_exams_v1');
      localStorage.removeItem('pungmoon_exam_sets_v2');
      localStorage.removeItem('pungmoon_submissions_v1');

      if (!localStorage.getItem(STORAGE_KEYS.TEACHER_PASSWORD)) {
        localStorage.setItem(STORAGE_KEYS.TEACHER_PASSWORD, '5272');
      }
    } catch {
      // ignore
    }
  }

  clearLocalBrowserData(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.SUBMISSIONS);
      localStorage.removeItem(STORAGE_KEYS.EXAM_SETS);
      localStorage.removeItem(STORAGE_KEYS.BUNDLED_DELETED);
      localStorage.removeItem('pungmoon_recent_student_name');

      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(STORAGE_KEYS.INCORRECT_VAULT_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore localStorage cleanup errors
    }

    try {
      const sessionKeys: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key?.startsWith('pungmoon_exam_draft_v1:')) {
          sessionKeys.push(key);
        }
      }
      for (const key of sessionKeys) {
        sessionStorage.removeItem(key);
      }
    } catch {
      // ignore sessionStorage cleanup errors
    }

    this.bundledSetCache = null;
    this.bundledAttempted = false;
  }

  /**
   * 프로젝트 내 public/all_exams.json 파일이 있으면 자동으로 읽어와
   * 클라우드 배포 시 전교생에게 영구 서비스할 수 있도록 지원합니다.
   */
  private async loadBundledFileIfAvailable(): Promise<ExamSet | null> {
    if (this.bundledAttempted) return this.bundledSetCache;
    this.bundledAttempted = true;

    try {
      const res = await fetch('/all_questions.json');
      if (res.ok) {
        const text = await res.text();
        const validation = parseAndValidateExamJson(text);
        if (validation.success && validation.questions && validation.questions.length > 0) {
          this.bundledSetCache = {
            id: BUNDLED_SET_ID,
            title: validation.suggestedTitle || '기본 탑재 문제 세트 (all_exams.json)',
            createdAt: new Date().toISOString(),
            questions: validation.questions,
          };
          return this.bundledSetCache;
        }
      }
    } catch {
      // all_exams.json 파일이 없는 경우 정상 패스
    }
    return null;
  }

  private isBundledDeletedLocally(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEYS.BUNDLED_DELETED) === 'true';
    } catch {
      return false;
    }
  }

  private setBundledDeletedLocally(deleted: boolean): void {
    try {
      if (deleted) {
        localStorage.setItem(STORAGE_KEYS.BUNDLED_DELETED, 'true');
      } else {
        localStorage.removeItem(STORAGE_KEYS.BUNDLED_DELETED);
      }
    } catch {
      // ignore localStorage errors
    }
  }

  private getLocalExamSets(): ExamSet[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.EXAM_SETS);
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? (parsed as ExamSet[]) : [];
    } catch (e) {
      console.error('Failed to parse exam sets from localStorage:', e);
      return [];
    }
  }

  private setLocalExamSets(sets: ExamSet[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.EXAM_SETS, JSON.stringify(sets));
    } catch (e) {
      console.warn('Failed to cache exam sets in localStorage:', e);
    }
  }

  private pushUniqueExamSet(sets: ExamSet[], candidate: ExamSet): void {
    if (!sets.some((existing) => existing.id === candidate.id)) {
      sets.push(candidate);
    }
  }

  // ================= EXAM SETS =================
  async getExamSets(): Promise<ExamSet[]> {
    if (supabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('exam_sets_v2')
        .select('id, title, created_at, questions, is_deleted')
        .order('created_at', { ascending: false });

      if (!error && data) {
        const deletedIds = new Set(
          data
            .filter((row: any) => Boolean(row.is_deleted))
            .map((row: any) => String(row.id)),
        );
        const activeSets: ExamSet[] = data
          .filter((row: any) => !row.is_deleted)
          .map((row: any) => ({
            id: String(row.id),
            title: String(row.title),
            createdAt: String(row.created_at),
            questions: Array.isArray(row.questions) ? (row.questions as Question[]) : [],
          }));

        const bundledDeleted = deletedIds.has(BUNDLED_SET_ID);
        this.setBundledDeletedLocally(bundledDeleted);
        this.setLocalExamSets(activeSets);

        const sets: ExamSet[] = [];
        if (!bundledDeleted && !activeSets.some((s) => s.id === BUNDLED_SET_ID)) {
          const bundled = await this.loadBundledFileIfAvailable();
          if (bundled) {
            sets.push(bundled);
          }
        }

        for (const s of activeSets) {
          this.pushUniqueExamSet(sets, s);
        }
        return sets;
      }

      if (error) {
        console.error('Failed to load cloud exam sets:', error);
      }
    }

    const sets: ExamSet[] = [];
    const bundledDeleted = this.isBundledDeletedLocally();

    // 1. 클라우드/프로젝트 내장 all_exams.json 확인 (로컬 삭제 이력이 없는 경우만)
    if (!bundledDeleted) {
      const bundled = await this.loadBundledFileIfAvailable();
      if (bundled) {
        sets.push(bundled);
      }
    }

    // 2. 브라우저 localStorage에 업로드된 세트 로드
    for (const s of this.getLocalExamSets()) {
      if (bundledDeleted && s.id === BUNDLED_SET_ID) continue;
      this.pushUniqueExamSet(sets, s);
    }

    return sets;
  }

  async saveExamSet(newSet: ExamSet): Promise<void> {
    if (supabaseConfigured && supabase) {
      const { error } = await supabase.from('exam_sets_v2').upsert({
        id: newSet.id,
        title: newSet.title,
        created_at: newSet.createdAt,
        questions: newSet.questions,
        is_deleted: false,
      }, { onConflict: 'id' });

      if (error) {
        console.error('Failed to save cloud exam set:', error);
        throw new Error(
          `클라우드(Supabase) 저장에 실패했습니다. supabase_schema.sql의 exam_sets_v2 테이블 적용 여부를 확인해 주세요. (${error.message})`,
        );
      }
    }

    const userSets = this.getLocalExamSets();
    const existingIdx = userSets.findIndex((s) => s.id === newSet.id);
    if (existingIdx >= 0) {
      userSets[existingIdx] = newSet;
    } else {
      userSets.unshift(newSet);
    }
    this.setLocalExamSets(userSets);

    if (newSet.id === BUNDLED_SET_ID) {
      this.setBundledDeletedLocally(false);
    }
  }

  async deleteExamSet(id: string): Promise<void> {
    if (supabaseConfigured && supabase) {
      const { error } = id === BUNDLED_SET_ID
        ? await supabase.from('exam_sets_v2').upsert({
            id: BUNDLED_SET_ID,
            title: '기본 탑재 문제 세트 (삭제됨)',
            created_at: new Date().toISOString(),
            questions: [],
            is_deleted: true,
          }, { onConflict: 'id' })
        : await supabase.from('exam_sets_v2').delete().eq('id', id);

      if (error) {
        console.error('Failed to delete cloud exam set:', error);
        throw new Error(
          `클라우드(Supabase) 삭제에 실패했습니다. supabase_schema.sql의 exam_sets_v2 테이블 적용 여부를 확인해 주세요. (${error.message})`,
        );
      }
    }

    const filtered = this.getLocalExamSets().filter((s) => s.id !== id);
    this.setLocalExamSets(filtered);

    if (id === BUNDLED_SET_ID) {
      this.setBundledDeletedLocally(true);
      this.bundledSetCache = null;
    }
  }

  extractQuestionsFromSets(sets: ExamSet[]): Question[] {
    const map = new Map<string, Question>();
    for (const set of sets) {
      for (const q of set.questions) {
        if (!map.has(q.id)) {
          map.set(q.id, q);
        }
      }
    }
    return Array.from(map.values());
  }

  // 등록된 모든 시험지의 전체 문제 풀 반환
  async getAllQuestions(): Promise<Question[]> {
    const sets = await this.getExamSets();
    return this.extractQuestionsFromSets(sets);
  }

  // ================= INCORRECT VAULT (오답 보관함) =================
  private getVaultKey(studentName: string): string {
    const cleanName = studentName.trim().toLowerCase();
    return `${STORAGE_KEYS.INCORRECT_VAULT_PREFIX}${cleanName}`;
  }

  private getStudentKey(studentName: string): string {
    return studentName.trim().replace(/\s+/g, '').toLowerCase();
  }

  async getIncorrectQuestions(studentName: string): Promise<Question[]> {
    if (!studentName.trim()) return [];
    if (supabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('student_progress_v2')
        .select('incorrect_questions')
        .eq('student_key', this.getStudentKey(studentName))
        .maybeSingle();
      if (!error) {
        const list = Array.isArray(data?.incorrect_questions)
          ? (data.incorrect_questions as Question[])
          : [];
        try {
          if (list.length > 0) {
            localStorage.setItem(this.getVaultKey(studentName), JSON.stringify(list));
          } else {
            localStorage.removeItem(this.getVaultKey(studentName));
          }
        } catch {
          // ignore localStorage quota errors
        }
        return list;
      }
      console.error('Failed to load cloud student progress:', error);
    }
    try {
      const key = this.getVaultKey(studentName);
      const data = localStorage.getItem(key);
      if (!data) return [];
      return JSON.parse(data);
    } catch {
      return [];
    }
  }

  async addIncorrectQuestions(studentName: string, questions: Question[]): Promise<void> {
    if (!studentName.trim() || questions.length === 0) return;
    const current = await this.getIncorrectQuestions(studentName);
    const map = new Map<string, Question>();
    current.forEach((q) => map.set(q.id, q));
    questions.forEach((q) => map.set(q.id, q));
    const updated = Array.from(map.values());
    try {
      localStorage.setItem(this.getVaultKey(studentName), JSON.stringify(updated));
    } catch {
      // ignore localStorage quota errors
    }
    await this.saveStudentProgress(studentName, updated);
  }

  async removeCorrectQuestions(studentName: string, correctQuestionIds: string[]): Promise<void> {
    if (!studentName.trim() || correctQuestionIds.length === 0) return;
    const current = await this.getIncorrectQuestions(studentName);
    const removeSet = new Set(correctQuestionIds);
    const updated = current.filter((q) => !removeSet.has(q.id));
    try {
      localStorage.setItem(this.getVaultKey(studentName), JSON.stringify(updated));
    } catch {
      // ignore localStorage quota errors
    }
    await this.saveStudentProgress(studentName, updated);
  }

  async clearIncorrectVault(studentName: string): Promise<void> {
    if (!studentName.trim()) return;
    try {
      localStorage.removeItem(this.getVaultKey(studentName));
    } catch {
      // ignore
    }
    await this.saveStudentProgress(studentName, []);
  }

  private async saveStudentProgress(studentName: string, incorrectQuestions: Question[]): Promise<void> {
    if (!supabaseConfigured || !supabase) return;
    const { error } = await supabase.from('student_progress_v2').upsert({
      student_key: this.getStudentKey(studentName),
      student_name: studentName.trim(),
      incorrect_questions: incorrectQuestions,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'student_key' });
    if (error) console.error('Failed to save student progress:', error);
  }

  async getAllStudentProgress(): Promise<StudentProgressRecord[]> {
    if (supabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('student_progress_v2')
        .select('student_key, student_name, incorrect_questions, updated_at')
        .order('updated_at', { ascending: false });

      if (!error && data) {
        return data
          .filter((row: any) => Array.isArray(row.incorrect_questions) && row.incorrect_questions.length > 0)
          .map((row: any) => ({
            studentKey: String(row.student_key),
            studentName: String(row.student_name || row.student_key),
            incorrectCount: row.incorrect_questions.length,
            updatedAt: String(row.updated_at || ''),
          }));
      }
      if (error) {
        console.error('Failed to load cloud student progress list:', error);
      }
    }

    const localList: StudentProgressRecord[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(STORAGE_KEYS.INCORRECT_VAULT_PREFIX)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const name = key.slice(STORAGE_KEYS.INCORRECT_VAULT_PREFIX.length);
          localList.push({
            studentKey: this.getStudentKey(name),
            studentName: name,
            incorrectCount: parsed.length,
            updatedAt: '',
          });
        }
      }
    } catch {
      // ignore
    }
    return localList;
  }

  async deleteStudentProgress(studentKey: string, studentName?: string): Promise<void> {
    if (supabaseConfigured && supabase) {
      const { error } = await supabase
        .from('student_progress_v2')
        .delete()
        .eq('student_key', studentKey);
      if (error) {
        console.error('Failed to delete cloud student progress:', error);
        throw new Error(`클라우드(Supabase) 오답 보관함 초기화 실패: ${error.message}`);
      }
    }

    try {
      if (studentName) {
        localStorage.removeItem(this.getVaultKey(studentName));
      }
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(STORAGE_KEYS.INCORRECT_VAULT_PREFIX)) continue;
        const suffix = key.slice(STORAGE_KEYS.INCORRECT_VAULT_PREFIX.length);
        if (this.getStudentKey(suffix) === studentKey) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
  }

  async deleteAllStudentProgress(): Promise<void> {
    if (supabaseConfigured && supabase) {
      const { error } = await supabase
        .from('student_progress_v2')
        .delete()
        .neq('student_key', '');
      if (error) {
        console.error('Failed to delete all cloud student progress:', error);
        throw new Error(`클라우드(Supabase) 전체 오답 보관함 초기화 실패: ${error.message}`);
      }
    }

    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(STORAGE_KEYS.INCORRECT_VAULT_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
  }

  // ================= SUBMISSIONS =================
  async getSubmissions(): Promise<StudentSubmission[]> {
    if (supabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('student_submissions')
        .select('*')
        .order('submitted_at', { ascending: false });
      if (!error && data) {
        const mapped = data.map((row: any) => ({
          id: row.id,
          examTitle: row.exam_title,
          mode: row.mode,
          studentName: row.student_name,
          submittedAt: row.submitted_at,
          totalScore: row.total_score,
          correctCount: row.correct_count,
          totalQuestions: row.total_questions,
          questionResults: row.question_results || [],
        })) as StudentSubmission[];
        try {
          localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(mapped));
        } catch {
          // ignore localStorage quota errors
        }
        return mapped;
      }
      console.error('Failed to load cloud submissions:', error);
    }
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SUBMISSIONS);
      if (!data) return [];
      return JSON.parse(data);
    } catch (e) {
      console.error('Failed to parse submissions from localStorage:', e);
      return [];
    }
  }

  async saveSubmission(submission: StudentSubmission): Promise<void> {
    if (supabaseConfigured && supabase) {
      const { error } = await supabase.from('student_submissions').upsert({
        id: submission.id,
        exam_title: submission.examTitle,
        mode: submission.mode,
        student_name: submission.studentName,
        student_key: this.getStudentKey(submission.studentName),
        submitted_at: submission.submittedAt,
        total_score: submission.totalScore,
        correct_count: submission.correctCount,
        total_questions: submission.totalQuestions,
        question_results: submission.questionResults,
      }, { onConflict: 'id' });
      if (error) {
        console.error('Failed to save cloud submission:', error);
        throw new Error(`클라우드(Supabase) 응시 기록 저장 실패: ${error.message}`);
      }
    }

    try {
      const submissions = (await this.getLocalSubmissions()).filter((s) => s.id !== submission.id);
      submissions.unshift(submission);
      localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(submissions));
    } catch {
      // ignore localStorage quota errors
    }
  }

  async deleteSubmission(id: string): Promise<void> {
    if (supabaseConfigured && supabase) {
      const { error } = await supabase.from('student_submissions').delete().eq('id', id);
      if (error) {
        console.error('Failed to delete cloud submission:', error);
        throw new Error(`클라우드(Supabase) 응시 기록 삭제 실패: ${error.message}`);
      }
    }

    try {
      const submissions = await this.getLocalSubmissions();
      const filtered = submissions.filter((s) => s.id !== id);
      localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(filtered));
    } catch {
      // ignore
    }
  }

  async deleteAllSubmissions(): Promise<void> {
    if (supabaseConfigured && supabase) {
      const { error } = await supabase.from('student_submissions').delete().neq('id', '');
      if (error) {
        console.error('Failed to delete all cloud submissions:', error);
        throw new Error(`클라우드(Supabase) 전체 응시 기록 삭제 실패: ${error.message}`);
      }
    }

    try {
      localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify([]));
    } catch {
      // ignore
    }
  }

  private async getLocalSubmissions(): Promise<StudentSubmission[]> {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SUBMISSIONS);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  private subscribeToTable(
    channelName: string,
    table: string,
    onChange: () => void,
  ): (() => void) | null {
    if (!supabaseConfigured || !supabase) return null;
    const client = supabase;
    const channel = client
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        onChange,
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }

  subscribeToSubmissions(onChange: () => void): (() => void) | null {
    return this.subscribeToTable('submissions-live', 'student_submissions', onChange);
  }

  subscribeToExamSets(onChange: () => void): (() => void) | null {
    return this.subscribeToTable('exam-sets-live', 'exam_sets_v2', onChange);
  }

  // ================= TEACHER PASSWORD =================
  getTeacherPassword(): string {
    return localStorage.getItem(STORAGE_KEYS.TEACHER_PASSWORD) || '5272';
  }

  setTeacherPassword(pw: string): void {
    localStorage.setItem(STORAGE_KEYS.TEACHER_PASSWORD, pw.trim());
  }
}

export const storage = new LocalStorageService();
