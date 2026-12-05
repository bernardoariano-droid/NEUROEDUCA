/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Gestão de Anos Lectivos, Encerramento e Transição/Promoção de Alunos
 * Exclusivo do Administrador Escolar. Preserva 100% do histórico de todos os anos anteriores.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  ArrowRightLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  History,
  Copy,
  Users,
  School,
  GraduationCap,
  Search,
  Sparkles,
  Eye,
  Clock,
  ShieldCheck,
  CheckSquare,
  Square,
  RotateCcw,
  FileCheck2
} from 'lucide-react';
import {
  AcademicYearEntry,
  AcademicYearStatus,
  AttendanceRecord,
  ClassRoom,
  EducationSubsystemCode,
  GradeRecord,
  Institution,
  Invoice,
  SchoolSubject,
  Student,
  StudentEnrollmentHistoryEntry,
  StudentSubjectHistorySnapshot,
  StudentTransitionOutcome
} from '../../types';
import { ANGOLA_EDUCATION_SUBSYSTEMS } from '../../data/angolaCurriculum';
import {
  computeAnnualSubjectSummary,
  evaluateAnnualCouncilDecision,
  isExamAndRecourseEligible,
  isRetentionDecision,
  resolveSubjectsForClass
} from '../../utils/evaluationEngine';
import {
  buildTargetClassCode,
  buildTargetClassName,
  compareAcademicYearsAsc,
  getNextAcademicYearLabel,
  getNextGradeProgression,
  getStudentForAcademicYear,
  getStudentHistoryEntryForYear,
  matchesGradeForYearAndClass,
  normalizeAcademicYear,
  resolveActiveAcademicYear,
  resolveInstitutionAcademicYears
} from '../../utils/academicYear';
import { formatAngolaDate } from '../../utils/currency';
import { StudentAcademicHistoryModal } from '../common/StudentAcademicHistoryModal';

export type TransitionActionType =
  | 'promote'
  | 'repeat'
  | 'graduate'
  | 'transfer'
  | 'dropout'
  | 'skip';

export interface StudentTransitionExecutionItem {
  studentId: string;
  action: Exclude<TransitionActionType, 'skip'>;
  targetSubsystemCode: EducationSubsystemCode;
  targetGradeLevel: string;
  targetCourseName?: string;
  targetClassId: string; // '__auto__' para auto-criar turma no destino
  targetShift: ClassRoom['shift'];
  historyEntry: StudentEnrollmentHistoryEntry;
  sourceClassId: string;
}

export interface ExecuteYearTransitionPayload {
  sourceYear: string;
  targetYear: string;
  items: StudentTransitionExecutionItem[];
  newClassesToCreate: ClassRoom[];
  resetEnrollmentFeeStatus: boolean;
  closeSourceYear: boolean;
  setTargetYearAsActive: boolean;
}

interface AcademicYearTransitionManagerProps {
  currentInstitution: Institution;
  selectedAcademicYear: string;
  onSelectAcademicYear: (year: string) => void;
  classes: ClassRoom[];
  students: Student[];
  grades: GradeRecord[];
  invoices: Invoice[];
  attendanceRecords: AttendanceRecord[];
  customSubjects: SchoolSubject[];
  currentUserName: string;
  onSaveAcademicYears: (
    updatedYears: AcademicYearEntry[],
    activeAcademicYear: string,
    auditDetails: string
  ) => void;
  onCreateClassesBatch: (newClasses: ClassRoom[], auditDetails: string) => void;
  onExecuteYearTransition: (payload: ExecuteYearTransitionPayload) => Promise<void> | void;
}

interface EvaluatedStudentPlan {
  student: Student;
  projectedSourceStudent: Student;
  sourceClass?: ClassRoom;
  alreadyTransitionedEntry?: StudentEnrollmentHistoryEntry;
  councilDecision: string;
  decisionReason: string;
  overallAverage?: number;
  positivesCount: number;
  negativesCount: number;
  evaluatedCount: number;
  totalSubjects: number;
  subjectSnapshots: StudentSubjectHistorySnapshot[];
  recommendedAction: TransitionActionType;
  recommendedSubsystem: EducationSubsystemCode;
  recommendedGradeLevel: string;
  isCycleTransition: boolean;
  isTerminalGrade: boolean;
  progressionReason: string;
}

interface StudentOverride {
  action?: TransitionActionType;
  targetSubsystemCode?: EducationSubsystemCode;
  targetGradeLevel?: string;
  targetClassId?: string;
  notes?: string;
}

const YEAR_STATUS_BADGE: Record<AcademicYearStatus, { label: string; cls: string }> = {
  activo: {
    label: 'Ano Activo',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-200'
  },
  planeado: {
    label: 'Planeado',
    cls: 'bg-blue-50 text-blue-700 border-blue-200'
  },
  encerrado: {
    label: 'Encerrado (Histórico)',
    cls: 'bg-slate-100 text-slate-700 border-slate-300'
  }
};

export const AcademicYearTransitionManager: React.FC<AcademicYearTransitionManagerProps> = ({
  currentInstitution,
  selectedAcademicYear,
  onSelectAcademicYear,
  classes,
  students,
  grades,
  invoices,
  attendanceRecords,
  customSubjects,
  currentUserName,
  onSaveAcademicYears,
  onCreateClassesBatch,
  onExecuteYearTransition
}) => {
  const [subTab, setSubTab] = useState<'years' | 'transition' | 'history'>('transition');
  const [feedbackNotice, setFeedbackNotice] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);

  // Dados da instituição actual (todos os anos, sem corte!)
  const instClasses = useMemo(
    () => classes.filter((c) => c.institutionId === currentInstitution.id),
    [classes, currentInstitution.id]
  );
  const instStudents = useMemo(
    () => students.filter((s) => s.institutionId === currentInstitution.id),
    [students, currentInstitution.id]
  );
  const instGrades = useMemo(
    () => grades.filter((g) => g.institutionId === currentInstitution.id),
    [grades, currentInstitution.id]
  );
  const instInvoices = useMemo(
    () => invoices.filter((i) => i.institutionId === currentInstitution.id),
    [invoices, currentInstitution.id]
  );
  const instAttendance = useMemo(
    () =>
      attendanceRecords.filter(
        (a) => !a.institutionId || a.institutionId === currentInstitution.id
      ),
    [attendanceRecords, currentInstitution.id]
  );

  const classYearMap = useMemo(() => {
    const map = new Map<string, string>();
    instClasses.forEach((c) => map.set(c.id, normalizeAcademicYear(c.academicYear)));
    return map;
  }, [instClasses]);

  const activeAcademicYear = useMemo(
    () => resolveActiveAcademicYear(currentInstitution, instClasses, instStudents),
    [currentInstitution, instClasses, instStudents]
  );

  const academicYears = useMemo(
    () =>
      resolveInstitutionAcademicYears(
        currentInstitution,
        instClasses,
        instStudents,
        instGrades,
        instInvoices
      ),
    [currentInstitution, instClasses, instStudents, instGrades, instInvoices]
  );

  // Modal Criar Novo Ano Lectivo
  const [showNewYearModal, setShowNewYearModal] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState(() =>
    getNextAcademicYearLabel(activeAcademicYear)
  );
  const [newYearStart, setNewYearStart] = useState('');
  const [newYearEnd, setNewYearEnd] = useState('');
  const [newYearStatus, setNewYearStatus] = useState<AcademicYearStatus>('planeado');
  const [newYearNotes, setNewYearNotes] = useState('');
  const [cloneFromYear, setCloneFromYear] = useState<string>('');

  // Estados da Aba de Transição
  const [sourceYear, setSourceYear] = useState<string>(() => activeAcademicYear);
  const [targetYear, setTargetYear] = useState<string>(() => {
    const nextSuggested = getNextAcademicYearLabel(activeAcademicYear);
    return nextSuggested;
  });
  const [filterSubsystem, setFilterSubsystem] = useState<string>('');
  const [filterGrade, setFilterGrade] = useState<string>('');
  const [filterClassId, setFilterClassId] = useState<string>('');
  const [filterDecision, setFilterDecision] = useState<string>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [overrides, setOverrides] = useState<Record<string, StudentOverride>>({});
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());

  // Opções do Modal de Confirmação da Transição
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [resetEnrollmentFeeStatus, setResetEnrollmentFeeStatus] = useState(true);
  const [closeSourceYear, setCloseSourceYear] = useState(false);
  const [setTargetYearAsActive, setSetTargetYearAsActive] = useState(true);
  const [isExecuting, setIsExecuting] = useState(false);

  // Histórico Escolar Modal
  const [historyStudentModal, setHistoryStudentModal] = useState<Student | null>(null);

  // Filtros da Aba Histórico
  const [historyYearFilter, setHistoryYearFilter] = useState<string>('todos');
  const [historyOutcomeFilter, setHistoryOutcomeFilter] = useState<string>('todos');
  const [historySearch, setHistorySearch] = useState<string>('');

  useEffect(() => {
    setOverrides({});
    setSelectedStudentIds(new Set());
  }, [sourceYear, targetYear]);

  // Se o ano de origem for igual ao de destino, ajusta destino automaticamente
  useEffect(() => {
    if (normalizeAcademicYear(sourceYear) === normalizeAcademicYear(targetYear)) {
      setTargetYear(getNextAcademicYearLabel(sourceYear));
    }
  }, [sourceYear, targetYear]);

  const showNotice = (type: 'success' | 'info' | 'warning', text: string) => {
    setFeedbackNotice({ type, text });
    setTimeout(() => setFeedbackNotice(null), 7000);
  };

  // Estatísticas por Ano Lectivo
  const yearStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { classesCount: number; studentsCount: number; historicalCount: number; gradesCount: number; invoicesCount: number }
    >();
    academicYears.forEach((entry) => {
      const y = normalizeAcademicYear(entry.year);
      const clsCount = instClasses.filter((c) => normalizeAcademicYear(c.academicYear) === y).length;
      const activeStuCount = instStudents.filter(
        (s) => normalizeAcademicYear(s.academicYear) === y
      ).length;
      const histStuCount = instStudents.filter(
        (s) =>
          normalizeAcademicYear(s.academicYear) !== y &&
          (s.academicHistory || []).some((h) => normalizeAcademicYear(h.academicYear) === y)
      ).length;
      const grdCount = instGrades.filter((g) => {
        const gy = g.academicYear
          ? normalizeAcademicYear(g.academicYear)
          : classYearMap.get(g.classId);
        return gy === y;
      }).length;
      const invCount = instInvoices.filter((inv) => {
        if (inv.academicYear) return normalizeAcademicYear(inv.academicYear) === y;
        return `${inv.monthReference} ${inv.description}`.includes(y);
      }).length;
      map.set(y, {
        classesCount: clsCount,
        studentsCount: activeStuCount + histStuCount,
        historicalCount: histStuCount,
        gradesCount: grdCount,
        invoicesCount: invCount
      });
    });
    return map;
  }, [academicYears, instClasses, instStudents, instGrades, instInvoices, classYearMap]);

  // Turmas de Origem e de Destino
  const sourceClasses = useMemo(
    () =>
      instClasses.filter(
        (c) => normalizeAcademicYear(c.academicYear) === normalizeAcademicYear(sourceYear)
      ),
    [instClasses, sourceYear]
  );

  const targetClasses = useMemo(
    () =>
      instClasses.filter(
        (c) => normalizeAcademicYear(c.academicYear) === normalizeAcademicYear(targetYear)
      ),
    [instClasses, targetYear]
  );

  const targetYearExists = useMemo(
    () =>
      academicYears.some(
        (y) => normalizeAcademicYear(y.year) === normalizeAcademicYear(targetYear)
      ),
    [academicYears, targetYear]
  );

  // Avaliar todos os alunos do Ano de Origem usando evaluationEngine + pedagogicalConfig da escola
  const evaluatedPlans = useMemo<EvaluatedStudentPlan[]>(() => {
    const normSource = normalizeAcademicYear(sourceYear);
    const list: EvaluatedStudentPlan[] = [];

    instStudents.forEach((stu) => {
      const projected = getStudentForAcademicYear(stu, normSource);
      if (!projected) return;

      const histEntry = getStudentHistoryEntryForYear(stu, normSource);
      const isAlreadyMoved =
        Boolean(histEntry) && normalizeAcademicYear(stu.academicYear) !== normSource;
      const srcClass = instClasses.find((c) => c.id === projected.classId);

      const subjects = resolveSubjectsForClass(
        projected.subsystemCode,
        projected.gradeLevel,
        projected.courseName,
        customSubjects,
        srcClass?.subjects
      );
      const hasExam = isExamAndRecourseEligible(projected.subsystemCode, projected.gradeLevel);
      const stuYearGrades = instGrades.filter(
        (g) =>
          g.studentId === stu.id &&
          matchesGradeForYearAndClass(g, {
            classId: projected.classId || undefined,
            academicYear: normSource,
            classYearMap
          })
      );

      const snapshots: StudentSubjectHistorySnapshot[] = subjects.map((sub) => {
        const subGrades = stuYearGrades.filter(
          (g) =>
            g.subjectId === sub.id ||
            g.subjectName.trim().toLowerCase() === sub.name.trim().toLowerCase()
        );
        const summary = computeAnnualSubjectSummary(
          subGrades,
          projected.subsystemCode,
          hasExam,
          currentInstitution.pedagogicalConfig
        );
        return {
          subjectId: sub.id,
          subjectName: sub.name,
          mt1: summary.mt1,
          mt2: summary.mt2,
          mt3: summary.mt3,
          en: summary.en,
          rec: summary.rec,
          mfd: summary.mf,
          statusLabel: summary.statusLabel
        };
      });

      const council = evaluateAnnualCouncilDecision(
        snapshots.map((s, idx) => ({
          mf: s.mfd,
          isTerminalExam: subjects[idx]?.isTerminalExam
        })),
        hasExam,
        projected.subsystemCode,
        currentInstitution.pedagogicalConfig
      );

      const prog = getNextGradeProgression(
        projected.subsystemCode,
        projected.gradeLevel,
        currentInstitution.subsystems
      );

      let recommendedAction: TransitionActionType = 'promote';
      let recommendedSubsystem = projected.subsystemCode;
      let recommendedGradeLevel = projected.gradeLevel;

      if (projected.academicStatus === 'transferido') {
        recommendedAction = 'transfer';
      } else if (projected.academicStatus === 'desistente') {
        recommendedAction = 'dropout';
      } else if (projected.academicStatus === 'concluido') {
        recommendedAction = 'graduate';
      } else if (isRetentionDecision(council.decision)) {
        recommendedAction = 'repeat';
        recommendedSubsystem = projected.subsystemCode;
        recommendedGradeLevel = projected.gradeLevel;
      } else if (council.decision === 'Recurso' || council.decision === 'Admitido a Exame') {
        recommendedAction = 'skip'; // Aguarda decisão da direcção ou lançamento do recurso
        recommendedSubsystem = prog.nextSubsystemCode;
        recommendedGradeLevel = prog.nextGradeLevel || projected.gradeLevel;
      } else if (council.decision === 'Em Curso') {
        // Sem notas lançadas: deixa disponível para o admin escolher (por padrão promover se quiser, ou manter pendente)
        if (prog.isTerminal) {
          recommendedAction = 'graduate';
        } else {
          recommendedAction = 'promote';
          recommendedSubsystem = prog.nextSubsystemCode;
          recommendedGradeLevel = prog.nextGradeLevel || projected.gradeLevel;
        }
      } else {
        // Transita / Aprovado
        if (prog.isTerminal || !prog.nextGradeLevel) {
          recommendedAction = 'graduate';
        } else {
          recommendedAction = 'promote';
          recommendedSubsystem = prog.nextSubsystemCode;
          recommendedGradeLevel = prog.nextGradeLevel;
        }
      }

      list.push({
        student: stu,
        projectedSourceStudent: projected,
        sourceClass: srcClass,
        alreadyTransitionedEntry: isAlreadyMoved ? histEntry : undefined,
        councilDecision: histEntry ? histEntry.councilDecision : council.decision,
        decisionReason: histEntry?.decisionReason || council.decisionReason || '',
        overallAverage: histEntry?.overallAverage ?? council.overallAverage,
        positivesCount: histEntry ? histEntry.positivesCount : council.positivesCount,
        negativesCount: histEntry ? histEntry.negativesCount : council.negativesCount,
        evaluatedCount: histEntry ? histEntry.evaluatedCount : council.evaluatedCount,
        totalSubjects: histEntry ? histEntry.totalSubjects : council.totalSubjects,
        subjectSnapshots:
          histEntry?.subjectSnapshots && histEntry.subjectSnapshots.length > 0
            ? histEntry.subjectSnapshots
            : snapshots,
        recommendedAction,
        recommendedSubsystem,
        recommendedGradeLevel,
        isCycleTransition: prog.isCycleTransition,
        isTerminalGrade: prog.isTerminal,
        progressionReason: prog.reason
      });
    });

    return list.sort((a, b) => {
      const clsCmp = (a.projectedSourceStudent.className || '').localeCompare(
        b.projectedSourceStudent.className || ''
      );
      if (clsCmp !== 0) return clsCmp;
      return a.student.fullName.localeCompare(b.student.fullName);
    });
  }, [
    instStudents,
    instClasses,
    instGrades,
    sourceYear,
    customSubjects,
    classYearMap,
    currentInstitution.pedagogicalConfig,
    currentInstitution.subsystems
  ]);

  const getEffectivePlan = (plan: EvaluatedStudentPlan) => {
    const ov = overrides[plan.student.id] || {};
    const action = ov.action ?? plan.recommendedAction;
    const targetSubsystemCode =
      ov.targetSubsystemCode ??
      (action === 'repeat' ? plan.projectedSourceStudent.subsystemCode : plan.recommendedSubsystem);
    const targetGradeLevel =
      ov.targetGradeLevel ??
      (action === 'repeat' ? plan.projectedSourceStudent.gradeLevel : plan.recommendedGradeLevel);

    // Tentar encontrar turma compatível no Ano de Destino
    const compatibleClasses = targetClasses.filter(
      (c) =>
        c.subsystemCode === targetSubsystemCode &&
        c.gradeLevel.trim().toLowerCase() === targetGradeLevel.trim().toLowerCase() &&
        (!plan.projectedSourceStudent.courseName ||
          !c.courseName ||
          c.courseName.toLowerCase() === plan.projectedSourceStudent.courseName.toLowerCase())
    );

    const expectedName = buildTargetClassName(plan.sourceClass, targetGradeLevel);
    const bestMatch =
      compatibleClasses.find(
        (c) => c.name.trim().toLowerCase() === expectedName.trim().toLowerCase()
      ) ||
      compatibleClasses.find((c) => c.shift === plan.projectedSourceStudent.shift) ||
      compatibleClasses[0];

    const targetClassId =
      ov.targetClassId !== undefined
        ? ov.targetClassId
        : bestMatch
        ? bestMatch.id
        : '__auto__';

    return {
      action,
      targetSubsystemCode,
      targetGradeLevel,
      targetClassId,
      compatibleClasses,
      expectedAutoClassName: expectedName,
      notes: ov.notes || ''
    };
  };

  // Opções dinâmicas de filtro
  const availableSubsystems = useMemo(() => {
    const codes = new Set(evaluatedPlans.map((p) => p.projectedSourceStudent.subsystemCode));
    return ANGOLA_EDUCATION_SUBSYSTEMS.filter((s) => codes.has(s.code));
  }, [evaluatedPlans]);

  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    evaluatedPlans.forEach((p) => {
      if (!filterSubsystem || p.projectedSourceStudent.subsystemCode === filterSubsystem) {
        set.add(p.projectedSourceStudent.gradeLevel);
      }
    });
    return Array.from(set);
  }, [evaluatedPlans, filterSubsystem]);

  const filteredPlans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return evaluatedPlans.filter((p) => {
      if (filterSubsystem && p.projectedSourceStudent.subsystemCode !== filterSubsystem) {
        return false;
      }
      if (filterGrade && p.projectedSourceStudent.gradeLevel !== filterGrade) {
        return false;
      }
      if (filterClassId && p.projectedSourceStudent.classId !== filterClassId) {
        return false;
      }
      if (filterDecision === 'pendentes' && p.alreadyTransitionedEntry) return false;
      if (filterDecision === 'transitados' && !p.alreadyTransitionedEntry) return false;
      if (
        filterDecision === 'aprovados' &&
        (p.alreadyTransitionedEntry || p.councilDecision !== 'Transita')
      ) {
        return false;
      }
      if (
        filterDecision === 'retidos' &&
        (p.alreadyTransitionedEntry || !isRetentionDecision(p.councilDecision))
      ) {
        return false;
      }
      if (
        filterDecision === 'recurso' &&
        (p.alreadyTransitionedEntry ||
          (p.councilDecision !== 'Recurso' && p.councilDecision !== 'Admitido a Exame'))
      ) {
        return false;
      }
      if (
        filterDecision === 'em_curso' &&
        (p.alreadyTransitionedEntry || p.councilDecision !== 'Em Curso')
      ) {
        return false;
      }
      if (filterDecision === 'concluintes' && !p.isTerminalGrade) return false;

      if (q) {
        const hay = `${p.student.fullName} ${p.student.processNumber} ${p.projectedSourceStudent.className} ${p.projectedSourceStudent.gradeLevel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    evaluatedPlans,
    filterSubsystem,
    filterGrade,
    filterClassId,
    filterDecision,
    searchTerm
  ]);

  // KPIs da Transição
  const kpis = useMemo(() => {
    let pending = 0;
    let promote = 0;
    let repeat = 0;
    let recourse = 0;
    let graduate = 0;
    let done = 0;
    evaluatedPlans.forEach((p) => {
      if (p.alreadyTransitionedEntry) {
        done += 1;
        return;
      }
      pending += 1;
      const eff = getEffectivePlan(p);
      if (eff.action === 'promote') promote += 1;
      else if (eff.action === 'repeat') repeat += 1;
      else if (eff.action === 'graduate') graduate += 1;
      if (p.councilDecision === 'Recurso' || p.councilDecision === 'Admitido a Exame') {
        recourse += 1;
      }
    });
    return {
      total: evaluatedPlans.length,
      pending,
      promote,
      repeat,
      recourse,
      graduate,
      done
    };
  }, [evaluatedPlans, overrides, targetClasses]);

  // Selecção em massa
  const eligibleFilteredPlans = useMemo(
    () => filteredPlans.filter((p) => !p.alreadyTransitionedEntry),
    [filteredPlans]
  );

  const toggleStudentSelection = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectBulk = (mode: 'all_pending' | 'approved' | 'retained' | 'none') => {
    if (mode === 'none') {
      setSelectedStudentIds(new Set());
      return;
    }
    const next = new Set<string>();
    eligibleFilteredPlans.forEach((p) => {
      const eff = getEffectivePlan(p);
      if (mode === 'all_pending' && eff.action !== 'skip') next.add(p.student.id);
      if (
        mode === 'approved' &&
        (p.councilDecision === 'Transita' || eff.action === 'promote' || eff.action === 'graduate')
      ) {
        next.add(p.student.id);
      }
      if (mode === 'retained' && (isRetentionDecision(p.councilDecision) || eff.action === 'repeat')) {
        next.add(p.student.id);
      }
    });
    setSelectedStudentIds(next);
  };

  // Criar Novo Ano Lectivo (com clonagem opcional de turmas)
  const handleCreateAcademicYear = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanYear = normalizeAcademicYear(newYearLabel);
    if (!cleanYear || cleanYear.length < 4) {
      showNotice('warning', 'Informe um nome válido para o ano lectivo (ex: 2027/2028 ou 2027).');
      return;
    }

    if (academicYears.some((y) => normalizeAcademicYear(y.year) === cleanYear)) {
      showNotice('warning', `O ano lectivo ${cleanYear} já existe nesta instituição.`);
      return;
    }

    const newEntry: AcademicYearEntry = {
      year: cleanYear,
      status: newYearStatus,
      startDate: newYearStart || undefined,
      endDate: newYearEnd || undefined,
      createdAt: new Date().toISOString(),
      notes: newYearNotes.trim() || undefined
    };

    const nextActive = newYearStatus === 'activo' ? cleanYear : activeAcademicYear;
    const updatedList: AcademicYearEntry[] = [
      ...academicYears.map((y) =>
        newYearStatus === 'activo' && y.status === 'activo'
          ? { ...y, status: 'planeado' as const }
          : y
      ),
      newEntry
    ].sort((a, b) => compareAcademicYearsAsc(b.year, a.year));

    onSaveAcademicYears(
      updatedList,
      nextActive,
      `Criação do ano lectivo ${cleanYear} (estado: ${newYearStatus}).`
    );

    if (cloneFromYear) {
      const created = buildClonedClasses(cloneFromYear, cleanYear);
      if (created.length > 0) {
        onCreateClassesBatch(
          created,
          `Clonagem de ${created.length} turma(s) de ${cloneFromYear} para o ano lectivo ${cleanYear}.`
        );
      }
    }

    setTargetYear(cleanYear);
    setShowNewYearModal(false);
    setNewYearLabel(getNextAcademicYearLabel(cleanYear));
    setNewYearStart('');
    setNewYearEnd('');
    setNewYearNotes('');
    setCloneFromYear('');
    showNotice(
      'success',
      `Ano lectivo ${cleanYear} criado e sincronizado com o Supabase.${
        cloneFromYear ? ` Estrutura de turmas copiada de ${cloneFromYear}.` : ''
      }`
    );
  };

  const handleQuickEnsureNextYear = () => {
    const cleanTarget = normalizeAcademicYear(targetYear);
    if (targetYearExists) return;
    const updatedList: AcademicYearEntry[] = [
      ...academicYears,
      {
        year: cleanTarget,
        status: 'planeado' as const,
        createdAt: new Date().toISOString(),
        notes: `Criado para transição a partir de ${sourceYear}`
      }
    ].sort((a, b) => compareAcademicYearsAsc(b.year, a.year));
    onSaveAcademicYears(
      updatedList,
      activeAcademicYear,
      `Criação rápida do ano lectivo ${cleanTarget} para transição de alunos.`
    );
    showNotice('success', `Ano lectivo ${cleanTarget} adicionado à instituição.`);
  };

  const handleSetYearStatus = (year: string, nextStatus: AcademicYearStatus) => {
    const norm = normalizeAcademicYear(year);
    const updatedList: AcademicYearEntry[] = academicYears.map((entry) => {
      if (normalizeAcademicYear(entry.year) === norm) {
        return {
          ...entry,
          status: nextStatus,
          ...(nextStatus === 'encerrado'
            ? { closedAt: new Date().toISOString(), closedBy: currentUserName }
            : { closedAt: undefined, closedBy: undefined })
        };
      }
      if (nextStatus === 'activo' && entry.status === 'activo') {
        return { ...entry, status: 'planeado' as const };
      }
      return entry;
    });

    const nextActive = nextStatus === 'activo' ? norm : activeAcademicYear;
    onSaveAcademicYears(
      updatedList,
      nextActive,
      `Alteração do estado do ano lectivo ${norm} para "${nextStatus}".`
    );
    if (nextStatus === 'activo') {
      onSelectAcademicYear(norm);
    }
    showNotice('success', `Ano lectivo ${norm} actualizado para "${YEAR_STATUS_BADGE[nextStatus].label}".`);
  };

  const buildClonedClasses = (fromYear: string, toYear: string): ClassRoom[] => {
    const normFrom = normalizeAcademicYear(fromYear);
    const normTo = normalizeAcademicYear(toYear);
    const fromClasses = instClasses.filter((c) => normalizeAcademicYear(c.academicYear) === normFrom);
    const existingTo = instClasses.filter((c) => normalizeAcademicYear(c.academicYear) === normTo);
    const existingCodes = new Set(instClasses.map((c) => c.code.toUpperCase()));
    const created: ClassRoom[] = [];

    fromClasses.forEach((src, idx) => {
      const duplicate = existingTo.some(
        (t) =>
          t.name.trim().toLowerCase() === src.name.trim().toLowerCase() &&
          t.subsystemCode === src.subsystemCode &&
          t.gradeLevel === src.gradeLevel
      );
      if (duplicate) return;

      const code = buildTargetClassCode(src, src.gradeLevel, normTo, existingCodes);
      existingCodes.add(code.toUpperCase());

      created.push({
        ...src,
        id: `class-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        code,
        academicYear: normTo,
        enrolledStudentsCount: 0,
        status: 'aberta'
      });
    });
    return created;
  };

  const handleCloneClassesAction = (fromYear: string, toYear: string) => {
    const created = buildClonedClasses(fromYear, toYear);
    if (created.length === 0) {
      showNotice(
        'info',
        `Todas as turmas de ${fromYear} já possuem correspondência no ano lectivo ${toYear}.`
      );
      return;
    }
    onCreateClassesBatch(
      created,
      `Clonagem de ${created.length} turma(s) de ${fromYear} para ${toYear}.`
    );
    showNotice(
      'success',
      `${created.length} turma(s) criada(s) automaticamente em ${toYear} a partir de ${fromYear}.`
    );
  };

  // Gerar automaticamente turmas em falta no destino para o plano de transição
  const computeMissingClassesForPlans = (plans: EvaluatedStudentPlan[]): ClassRoom[] => {
    const normTarget = normalizeAcademicYear(targetYear);
    const existingCodes = new Set(instClasses.map((c) => c.code.toUpperCase()));
    const created: ClassRoom[] = [];
    const createdKeyMap = new Map<string, ClassRoom>();

    plans.forEach((plan, idx) => {
      if (plan.alreadyTransitionedEntry) return;
      const eff = getEffectivePlan(plan);
      if (eff.action !== 'promote' && eff.action !== 'repeat') return;
      if (eff.targetClassId !== '__auto__') return;

      const shift = (plan.sourceClass?.shift ||
        plan.projectedSourceStudent.shift ||
        'manha') as ClassRoom['shift'];
      const course =
        eff.targetSubsystemCode === plan.projectedSourceStudent.subsystemCode
          ? plan.projectedSourceStudent.courseName
          : undefined;
      const className = buildTargetClassName(plan.sourceClass, eff.targetGradeLevel);
      const key = `${eff.targetSubsystemCode}|${eff.targetGradeLevel.toLowerCase()}|${(
        course || ''
      ).toLowerCase()}|${className.toLowerCase()}`;

      if (createdKeyMap.has(key)) return;
      const existsInTarget = targetClasses.some(
        (c) =>
          c.subsystemCode === eff.targetSubsystemCode &&
          c.gradeLevel.trim().toLowerCase() === eff.targetGradeLevel.trim().toLowerCase() &&
          c.name.trim().toLowerCase() === className.trim().toLowerCase()
      );
      if (existsInTarget) return;

      const code = buildTargetClassCode(plan.sourceClass, eff.targetGradeLevel, normTarget, existingCodes);
      existingCodes.add(code.toUpperCase());
      const resolvedSubs = resolveSubjectsForClass(
        eff.targetSubsystemCode,
        eff.targetGradeLevel,
        course,
        customSubjects
      );

      const newCls: ClassRoom = {
        id: `class-tr-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        institutionId: currentInstitution.id,
        code,
        name: className,
        subsystemCode: eff.targetSubsystemCode,
        gradeLevel: eff.targetGradeLevel,
        courseName: course,
        curriculumPlanId: 'cur-default',
        subjects: resolvedSubs,
        shift,
        room: plan.sourceClass?.room || 'Sala A',
        academicYear: normTarget,
        classDirectorId: plan.sourceClass?.classDirectorId,
        classDirectorName: plan.sourceClass?.classDirectorName,
        maxCapacity: plan.sourceClass?.maxCapacity || 45,
        enrolledStudentsCount: 0,
        status: 'aberta'
      };
      createdKeyMap.set(key, newCls);
      created.push(newCls);
    });

    return created;
  };

  const handlePrepareTargetClasses = () => {
    const cleanTarget = normalizeAcademicYear(targetYear);
    if (!targetYearExists) {
      handleQuickEnsureNextYear();
    }
    const missing = computeMissingClassesForPlans(evaluatedPlans);
    if (missing.length === 0) {
      showNotice(
        'info',
        `Todas as turmas necessárias para a transição já existem no ano lectivo ${cleanTarget}.`
      );
      return;
    }
    onCreateClassesBatch(
      missing,
      `Preparação automática de ${missing.length} turma(s) de destino em ${cleanTarget} para transição de ${sourceYear}.`
    );
    showNotice(
      'success',
      `${missing.length} turma(s) de destino criada(s) em ${cleanTarget} com as respectivas disciplinas curriculares.`
    );
  };

  // Preparar resumo dos alunos seleccionados para o Modal de Confirmação
  const selectedExecutablePlans = useMemo(() => {
    return evaluatedPlans.filter((p) => {
      if (p.alreadyTransitionedEntry) return false;
      if (!selectedStudentIds.has(p.student.id)) return false;
      const eff = getEffectivePlan(p);
      return eff.action !== 'skip';
    });
  }, [evaluatedPlans, selectedStudentIds, overrides, targetClasses]);

  const confirmSummary = useMemo(() => {
    let promote = 0;
    let repeat = 0;
    let graduate = 0;
    let transfer = 0;
    let dropout = 0;
    selectedExecutablePlans.forEach((p) => {
      const a = getEffectivePlan(p).action;
      if (a === 'promote') promote += 1;
      else if (a === 'repeat') repeat += 1;
      else if (a === 'graduate') graduate += 1;
      else if (a === 'transfer') transfer += 1;
      else if (a === 'dropout') dropout += 1;
    });
    const autoClasses = computeMissingClassesForPlans(selectedExecutablePlans);
    return { promote, repeat, graduate, transfer, dropout, autoClasses };
  }, [selectedExecutablePlans, overrides, targetClasses]);

  const handleConfirmExecution = async () => {
    if (selectedExecutablePlans.length === 0) return;
    setIsExecuting(true);
    try {
      const normSource = normalizeAcademicYear(sourceYear);
      const normTarget = normalizeAcademicYear(targetYear);
      const nowIso = new Date().toISOString();

      // Criar turmas em falta para os alunos seleccionados em '__auto__'
      const autoCreatedClasses = computeMissingClassesForPlans(selectedExecutablePlans);
      const poolTargetClasses = [...targetClasses, ...autoCreatedClasses];

      const items: StudentTransitionExecutionItem[] = selectedExecutablePlans.map((plan) => {
        const eff = getEffectivePlan(plan);
        const action = eff.action as Exclude<TransitionActionType, 'skip'>;
        const proj = plan.projectedSourceStudent;
        const shift = (plan.sourceClass?.shift || proj.shift || 'manha') as ClassRoom['shift'];
        const course =
          eff.targetSubsystemCode === proj.subsystemCode ? proj.courseName : undefined;

        let resolvedTargetClass: ClassRoom | undefined;
        if (action === 'promote' || action === 'repeat') {
          if (eff.targetClassId && eff.targetClassId !== '__auto__') {
            resolvedTargetClass = poolTargetClasses.find((c) => c.id === eff.targetClassId);
          }
          if (!resolvedTargetClass) {
            const expectedName = buildTargetClassName(plan.sourceClass, eff.targetGradeLevel);
            resolvedTargetClass =
              poolTargetClasses.find(
                (c) =>
                  c.subsystemCode === eff.targetSubsystemCode &&
                  c.gradeLevel.trim().toLowerCase() === eff.targetGradeLevel.trim().toLowerCase() &&
                  c.name.trim().toLowerCase() === expectedName.trim().toLowerCase()
              ) ||
              poolTargetClasses.find(
                (c) =>
                  c.subsystemCode === eff.targetSubsystemCode &&
                  c.gradeLevel.trim().toLowerCase() === eff.targetGradeLevel.trim().toLowerCase()
              );
          }
        }

        const outcomeMap: Record<Exclude<TransitionActionType, 'skip'>, StudentTransitionOutcome> = {
          promote: 'transita',
          repeat: 'retido',
          graduate: 'concluido',
          transfer: 'transferido',
          dropout: 'desistente'
        };

        const finalDecisionLabel =
          action === 'graduate'
            ? 'Concluído'
            : action === 'transfer'
            ? 'Transferido'
            : action === 'dropout'
            ? 'Desistente'
            : action === 'repeat' && !isRetentionDecision(plan.councilDecision)
            ? 'Retido'
            : action === 'promote' && plan.councilDecision === 'Em Curso'
            ? 'Transita'
            : plan.councilDecision;

        const historyEntry: StudentEnrollmentHistoryEntry = {
          id: `hist-${normSource.replace(/\W+/g, '')}-${plan.student.id}-${Date.now()}`,
          academicYear: normSource,
          classId: proj.classId,
          className: proj.className,
          subsystemCode: proj.subsystemCode,
          gradeLevel: proj.gradeLevel,
          courseName: proj.courseName,
          shift: proj.shift,
          processNumber: proj.processNumber,
          academicStatus:
            action === 'graduate'
              ? 'concluido'
              : action === 'transfer'
              ? 'transferido'
              : action === 'dropout'
              ? 'desistente'
              : proj.academicStatus,
          councilDecision: finalDecisionLabel,
          decisionReason: plan.decisionReason || undefined,
          finalOutcome: outcomeMap[action],
          overallAverage: plan.overallAverage,
          positivesCount: plan.positivesCount,
          negativesCount: plan.negativesCount,
          evaluatedCount: plan.evaluatedCount,
          totalSubjects: plan.totalSubjects,
          ...(action === 'promote' || action === 'repeat'
            ? {
                promotedToAcademicYear: normTarget,
                promotedToGradeLevel: eff.targetGradeLevel,
                promotedToClassId: resolvedTargetClass?.id,
                promotedToClassName: resolvedTargetClass?.name
              }
            : {}),
          enrollmentFeePaid: proj.enrollmentFeePaid,
          enrollmentReceiptNumber: proj.enrollmentReceiptNumber,
          enrollmentAmountAoa: proj.enrollmentAmountAoa,
          subjectSnapshots: plan.subjectSnapshots,
          transitionedAt: nowIso,
          transitionedBy: currentUserName,
          notes: eff.notes.trim() || undefined
        };

        return {
          studentId: plan.student.id,
          action,
          targetSubsystemCode: eff.targetSubsystemCode,
          targetGradeLevel: eff.targetGradeLevel,
          targetCourseName: course,
          targetClassId: resolvedTargetClass?.id || '',
          targetShift: shift,
          historyEntry,
          sourceClassId: proj.classId
        };
      });

      await onExecuteYearTransition({
        sourceYear: normSource,
        targetYear: normTarget,
        items,
        newClassesToCreate: autoCreatedClasses,
        resetEnrollmentFeeStatus,
        closeSourceYear,
        setTargetYearAsActive
      });

      setShowConfirmModal(false);
      setSelectedStudentIds(new Set());
      setOverrides({});
      showNotice(
        'success',
        `Transição concluída com sucesso! ${items.length} aluno(s) processado(s) de ${normSource} → ${normTarget} com todo o histórico académico preservado no Supabase.`
      );
    } finally {
      setIsExecuting(false);
    }
  };

  // Lista agregada de todo o histórico escolar registado na instituição
  const allHistoryRows = useMemo(() => {
    const rows: Array<{ student: Student; entry: StudentEnrollmentHistoryEntry }> = [];
    instStudents.forEach((stu) => {
      (stu.academicHistory || []).forEach((entry) => {
        rows.push({ student: stu, entry });
      });
    });
    return rows.sort((a, b) => {
      const yCmp = compareAcademicYearsAsc(b.entry.academicYear, a.entry.academicYear);
      if (yCmp !== 0) return yCmp;
      return b.entry.transitionedAt.localeCompare(a.entry.transitionedAt);
    });
  }, [instStudents]);

  const filteredHistoryRows = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return allHistoryRows.filter(({ student, entry }) => {
      if (
        historyYearFilter !== 'todos' &&
        normalizeAcademicYear(entry.academicYear) !== normalizeAcademicYear(historyYearFilter)
      ) {
        return false;
      }
      if (historyOutcomeFilter !== 'todos' && entry.finalOutcome !== historyOutcomeFilter) {
        return false;
      }
      if (q) {
        const hay = `${student.fullName} ${entry.processNumber} ${entry.className} ${entry.gradeLevel} ${entry.promotedToClassName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allHistoryRows, historyYearFilter, historyOutcomeFilter, historySearch]);

  const historyYearsAvailable = useMemo(() => {
    const set = new Set(allHistoryRows.map((r) => normalizeAcademicYear(r.entry.academicYear)));
    return Array.from(set).sort((a, b) => compareAcademicYearsAsc(b, a));
  }, [allHistoryRows]);

  // Lista de opções para ano de destino (anos existentes != sourceYear + próximo sugerido)
  const targetYearOptions = useMemo(() => {
    const set = new Set<string>();
    const normSrc = normalizeAcademicYear(sourceYear);
    academicYears.forEach((y) => {
      const ny = normalizeAcademicYear(y.year);
      if (ny !== normSrc) set.add(ny);
    });
    set.add(getNextAcademicYearLabel(normSrc));
    set.add(getNextAcademicYearLabel(getNextAcademicYearLabel(normSrc)));
    return Array.from(set).sort(compareAcademicYearsAsc);
  }, [academicYears, sourceYear]);

  const renderDecisionBadge = (decision: string, reason?: string) => {
    let cls = 'bg-slate-100 text-slate-700 border-slate-200';
    if (decision === 'Transita' || decision === 'Aprovado' || decision === 'Concluído') {
      cls = 'bg-emerald-100 text-emerald-800 border-emerald-200';
    } else if (decision === 'Recurso' || decision === 'Admitido a Exame') {
      cls = 'bg-amber-100 text-amber-800 border-amber-200';
    } else if (isRetentionDecision(decision)) {
      cls = 'bg-red-100 text-red-800 border-red-200';
    }
    return (
      <span
        title={reason || decision}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${cls}`}
      >
        {decision}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho Principal */}
      <div className="bg-gradient-to-r from-[#015a29] via-[#067836] to-[#149a45] rounded-2xl p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-100 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Gestão Multi-Ano Lectivo · Exclusivo do Administrador Escolar</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
              Anos Lectivos &amp; Transição de Alunos
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 max-w-2xl">
              Crie e gira qualquer ano lectivo, promova ou retenha alunos no final do ano com base nas
              regras pedagógicas da escola e preserve 100% do histórico de notas, pautas, faltas e propinas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="bg-white/15 border border-white/20 rounded-xl px-3.5 py-2 text-xs">
              <span className="text-[10px] uppercase font-bold text-emerald-100 block">
                Ano Activo da Escola
              </span>
              <span className="font-display text-sm font-extrabold tabular-nums">
                {activeAcademicYear}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewYearLabel(getNextAcademicYearLabel(academicYears[0]?.year || activeAcademicYear));
                setShowNewYearModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#015a29] hover:bg-emerald-50 font-bold text-xs shadow-xs transition cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Novo Ano Lectivo</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedbackNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedbackNotice.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>{feedbackNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="opacity-70 hover:opacity-100 font-bold px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="bg-white border border-[#dce7df] rounded-2xl p-1.5 flex flex-wrap gap-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setSubTab('transition')}
          className={`flex-1 min-w-[180px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'transition'
              ? 'bg-[#067836] text-white shadow-xs'
              : 'text-slate-600 hover:bg-[#f3f7f4]'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>Transição de Alunos</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('years')}
          className={`flex-1 min-w-[180px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'years'
              ? 'bg-[#067836] text-white shadow-xs'
              : 'text-slate-600 hover:bg-[#f3f7f4]'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Anos Lectivos ({academicYears.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`flex-1 min-w-[180px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'history'
              ? 'bg-[#067836] text-white shadow-xs'
              : 'text-slate-600 hover:bg-[#f3f7f4]'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Histórico de Transições ({allHistoryRows.length})</span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* ABA 1: GESTÃO DE ANOS LECTIVOS                                     */}
      {/* ================================================================= */}
      {subTab === 'years' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {academicYears.map((entry) => {
            const norm = normalizeAcademicYear(entry.year);
            const stats = yearStatsMap.get(norm) || {
              classesCount: 0,
              studentsCount: 0,
              historicalCount: 0,
              gradesCount: 0,
              invoicesCount: 0
            };
            const isViewing = normalizeAcademicYear(selectedAcademicYear) === norm;
            const isActive = norm === activeAcademicYear;
            const badge = YEAR_STATUS_BADGE[entry.status];
            const nextY = getNextAcademicYearLabel(norm);
            const hasNextY = academicYears.some(
              (a) => normalizeAcademicYear(a.year) === normalizeAcademicYear(nextY)
            );

            return (
              <div
                key={norm}
                className={`bg-white rounded-2xl border p-5 flex flex-col justify-between gap-4 transition ${
                  isViewing
                    ? 'border-[#067836] ring-2 ring-[#067836]/15 shadow-sm'
                    : 'border-[#dce7df] hover:border-[#b9d6c2]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                          {norm}
                        </h3>
                        {isViewing && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#eaf6ee] text-[#067836] border border-[#cde6d5]">
                            Em Consulta
                          </span>
                        )}
                      </div>
                      {(entry.startDate || entry.endDate) && (
                        <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {entry.startDate ? formatAngolaDate(entry.startDate) : '—'} até{' '}
                          {entry.endDate ? formatAngolaDate(entry.endDate) : '—'}
                        </p>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-md border whitespace-nowrap ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Contadores */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-[#f3f7f4] rounded-xl p-2.5 border border-[#e3ede6]">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        Turmas
                      </span>
                      <span className="text-base font-extrabold text-slate-900 tabular-nums">
                        {stats.classesCount}
                      </span>
                    </div>
                    <div className="bg-[#f3f7f4] rounded-xl p-2.5 border border-[#e3ede6]">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        Alunos
                      </span>
                      <span className="text-base font-extrabold text-slate-900 tabular-nums">
                        {stats.studentsCount}
                      </span>
                      {stats.historicalCount > 0 && (
                        <span className="text-[10px] text-slate-500 block">
                          {stats.historicalCount} em histórico
                        </span>
                      )}
                    </div>
                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        Registos de Notas
                      </span>
                      <span className="text-sm font-extrabold text-slate-800 tabular-nums">
                        {stats.gradesCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        Facturas
                      </span>
                      <span className="text-sm font-extrabold text-slate-800 tabular-nums">
                        {stats.invoicesCount}
                      </span>
                    </div>
                  </div>

                  {entry.closedAt && (
                    <p className="text-[11px] text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                      Encerrado em {formatAngolaDate(entry.closedAt.slice(0, 10))}
                      {entry.closedBy ? ` por ${entry.closedBy}` : ''}.
                    </p>
                  )}
                  {entry.notes && (
                    <p className="text-[11px] text-slate-600 italic">{entry.notes}</p>
                  )}
                </div>

                {/* Acções do Cartão */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectAcademicYear(norm);
                      showNotice('info', `Painel actualizado para consultar o ano lectivo ${norm}.`);
                    }}
                    className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-[#cde6d5] bg-[#eaf6ee] hover:bg-[#d8efe0] text-[#055827] transition cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isViewing ? 'A Consultar' : 'Consultar Ano'}</span>
                  </button>

                  {!isActive && entry.status !== 'encerrado' && (
                    <button
                      type="button"
                      onClick={() => handleSetYearStatus(norm, 'activo')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold bg-[#067836] hover:bg-[#055f2a] text-white transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Activar</span>
                    </button>
                  )}

                  {entry.status !== 'encerrado' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSourceYear(norm);
                        setTargetYear(nextY);
                        setSubTab('transition');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-slate-200 hover:bg-slate-50 text-slate-700 transition cursor-pointer"
                      title="Transitar alunos deste ano para o próximo"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 text-[#067836]" />
                      <span>Transitar</span>
                    </button>
                  ) : null}

                  {entry.status === 'encerrado' ? (
                    <button
                      type="button"
                      onClick={() => handleSetYearStatus(norm, 'planeado')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 transition cursor-pointer"
                      title="Reabrir ano lectivo para correcções"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Reabrir</span>
                    </button>
                  ) : (
                    academicYears.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleSetYearStatus(norm, 'encerrado')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-600 transition cursor-pointer"
                        title="Encerrar e arquivar ano lectivo (preserva histórico)"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Encerrar</span>
                      </button>
                    )
                  )}

                  {stats.classesCount > 0 && hasNextY && (
                    <button
                      type="button"
                      onClick={() => handleCloneClassesAction(norm, nextY)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold border border-dashed border-[#b9d6c2] text-[#067836] hover:bg-[#eaf6ee]/60 transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar estrutura de turmas para {nextY}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* ABA 2: ASSISTENTE DE TRANSIÇÃO / PROMOÇÃO DE ALUNOS                */}
      {/* ================================================================= */}
      {subTab === 'transition' && (
        <div className="space-y-5">
          {/* Painel de Origem -> Destino */}
          <div className="bg-white border border-[#dce7df] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-4">
                <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1.5">
                  1. Ano Lectivo de Origem (a terminar)
                </label>
                <select
                  value={sourceYear}
                  onChange={(e) => setSourceYear(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce7df] bg-[#f7faf8] text-sm font-bold text-slate-900 focus:outline-none focus:border-[#067836]"
                >
                  {academicYears.map((y) => (
                    <option key={y.year} value={y.year}>
                      {y.year} — {YEAR_STATUS_BADGE[y.status].label} (
                      {yearStatsMap.get(normalizeAcademicYear(y.year))?.studentsCount || 0} alunos)
                    </option>
                  ))}
                </select>
              </div>

              <div className="hidden lg:flex lg:col-span-1 justify-center pb-2.5">
                <div className="w-9 h-9 rounded-full bg-[#eaf6ee] border border-[#cde6d5] flex items-center justify-center text-[#067836]">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>

              <div className="lg:col-span-4">
                <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1.5">
                  2. Ano Lectivo de Destino (novo ano)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={targetYear}
                    onChange={(e) => setTargetYear(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#dce7df] bg-[#eaf6ee]/50 text-sm font-bold text-[#055827] focus:outline-none focus:border-[#067836]"
                  >
                    {targetYearOptions.map((y) => {
                      const exists = academicYears.some(
                        (a) => normalizeAcademicYear(a.year) === normalizeAcademicYear(y)
                      );
                      const clsCnt = instClasses.filter(
                        (c) => normalizeAcademicYear(c.academicYear) === normalizeAcademicYear(y)
                      ).length;
                      return (
                        <option key={y} value={y}>
                          {y} {exists ? `(${clsCnt} turmas)` : '(será criado)'}
                        </option>
                      );
                    })}
                  </select>
                  {!targetYearExists && (
                    <button
                      type="button"
                      onClick={handleQuickEnsureNextYear}
                      className="px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold whitespace-nowrap transition cursor-pointer"
                      title={`Registar o ano lectivo ${targetYear}`}
                    >
                      + Criar
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handlePrepareTargetClasses}
                  disabled={evaluatedPlans.length === 0}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#cde6d5] bg-[#eaf6ee] hover:bg-[#d8efe0] disabled:opacity-50 text-[#055827] text-xs font-bold transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Preparar Turmas em {targetYear}</span>
                </button>
              </div>
            </div>

            <div className="bg-[#f3f7f4] border border-[#dce7df] rounded-xl px-3.5 py-2.5 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#067836] shrink-0" />
                <span>
                  As recomendações abaixo aplicam automaticamente as{' '}
                  <strong>Configurações Pedagógicas</strong> da escola. Todos os registos de{' '}
                  <strong>{sourceYear}</strong> (notas, pautas, faltas e propinas) ficam guardados no{' '}
                  <strong>Histórico</strong>.
                </span>
              </span>
              <span className="font-bold text-[#067836] tabular-nums">
                {targetClasses.length} turma(s) em {targetYear}
              </span>
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white border border-[#dce7df] rounded-2xl p-3.5">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">
                Total em {sourceYear}
              </span>
              <span className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                {kpis.total}
              </span>
            </div>
            <div className="bg-white border border-emerald-200 rounded-2xl p-3.5">
              <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                A Transitar
              </span>
              <span className="text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5 block">
                {kpis.promote}
              </span>
            </div>
            <div className="bg-white border border-red-200 rounded-2xl p-3.5">
              <span className="text-[10px] font-bold uppercase text-red-700 block">
                A Repetir (Retidos)
              </span>
              <span className="text-xl font-extrabold text-red-700 tabular-nums mt-0.5 block">
                {kpis.repeat}
              </span>
            </div>
            <div className="bg-white border border-amber-200 rounded-2xl p-3.5">
              <span className="text-[10px] font-bold uppercase text-amber-700 block">
                Recurso / Exame
              </span>
              <span className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5 block">
                {kpis.recourse}
              </span>
            </div>
            <div className="bg-white border border-blue-200 rounded-2xl p-3.5">
              <span className="text-[10px] font-bold uppercase text-blue-700 block">
                Concluem Ciclo
              </span>
              <span className="text-xl font-extrabold text-blue-700 tabular-nums mt-0.5 block">
                {kpis.graduate}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">
                Já Transitados
              </span>
              <span className="text-xl font-extrabold text-slate-700 tabular-nums mt-0.5 block">
                {kpis.done}
              </span>
            </div>
          </div>

          {/* Barra de Filtros & Selecção Rápida */}
          <div className="bg-white border border-[#dce7df] rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Pesquisar aluno ou processo..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#067836]"
                />
              </div>

              <select
                value={filterSubsystem}
                onChange={(e) => {
                  setFilterSubsystem(e.target.value);
                  setFilterGrade('');
                  setFilterClassId('');
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#067836]"
              >
                <option value="">Todos os Subsistemas</option>
                {availableSubsystems.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.shortName}
                  </option>
                ))}
              </select>

              <select
                value={filterGrade}
                onChange={(e) => {
                  setFilterGrade(e.target.value);
                  setFilterClassId('');
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#067836]"
              >
                <option value="">Todas as Classes</option>
                {availableGrades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#067836]"
              >
                <option value="">Todas as Turmas de Origem</option>
                {sourceClasses
                  .filter(
                    (c) =>
                      (!filterSubsystem || c.subsystemCode === filterSubsystem) &&
                      (!filterGrade || c.gradeLevel === filterGrade)
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.gradeLevel})
                    </option>
                  ))}
              </select>

              <select
                value={filterDecision}
                onChange={(e) => setFilterDecision(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#067836]"
              >
                <option value="todos">Todas as Situações</option>
                <option value="pendentes">Pendentes de Transição</option>
                <option value="aprovados">Aprovados / Transita</option>
                <option value="retidos">Retidos / Reprovados</option>
                <option value="recurso">Em Recurso / Exame</option>
                <option value="em_curso">Em Curso (Sem notas)</option>
                <option value="concluintes">Classes Terminais</option>
                <option value="transitados">Já Transitados</option>
              </select>
            </div>

            {/* Acções de Selecção em Massa + Botão Executar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-slate-500 mr-1">Seleccionar:</span>
                <button
                  type="button"
                  onClick={() => selectBulk('all_pending')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold transition cursor-pointer"
                >
                  Todos pendentes ({eligibleFilteredPlans.filter((p) => getEffectivePlan(p).action !== 'skip').length})
                </button>
                <button
                  type="button"
                  onClick={() => selectBulk('approved')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200 transition cursor-pointer"
                >
                  Só Aprovados
                </button>
                <button
                  type="button"
                  onClick={() => selectBulk('retained')}
                  className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-semibold border border-red-200 transition cursor-pointer"
                >
                  Só Retidos
                </button>
                {selectedStudentIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => selectBulk('none')}
                    className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Limpar ({selectedStudentIds.size})
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={selectedExecutablePlans.length === 0}
                onClick={() => setShowConfirmModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#067836] to-[#149a45] hover:from-[#055f2a] hover:to-[#0f8139] disabled:opacity-45 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>
                  Transitar {selectedExecutablePlans.length} Aluno(s) para {targetYear}
                </span>
              </button>
            </div>
          </div>

          {/* Tabela de Decisão de Transição */}
          <div className="bg-white border border-[#dce7df] rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[980px]">
                <thead>
                  <tr className="bg-[#f3f7f4] border-b border-[#dce7df] text-[10px] font-extrabold uppercase text-slate-600">
                    <th className="px-3 py-3 text-center w-10">Sel.</th>
                    <th className="px-3 py-3 text-left">Aluno / Processo</th>
                    <th className="px-3 py-3 text-left">Origem ({sourceYear})</th>
                    <th className="px-3 py-3 text-center">Média / Disc.</th>
                    <th className="px-3 py-3 text-center">Deliberação</th>
                    <th className="px-3 py-3 text-left">Acção de Transição</th>
                    <th className="px-3 py-3 text-left">Classe de Destino</th>
                    <th className="px-3 py-3 text-left">Turma em {targetYear}</th>
                    <th className="px-3 py-3 text-center">Hist.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPlans.map((plan) => {
                    const eff = getEffectivePlan(plan);
                    const isDone = Boolean(plan.alreadyTransitionedEntry);
                    const isSelected = selectedStudentIds.has(plan.student.id);
                    const subMeta = ANGOLA_EDUCATION_SUBSYSTEMS.find(
                      (s) => s.code === eff.targetSubsystemCode
                    );
                    const gradeChoices = subMeta?.gradesOrYears || [eff.targetGradeLevel];

                    return (
                      <tr
                        key={plan.student.id}
                        className={`transition ${
                          isDone
                            ? 'bg-slate-50/80 text-slate-500'
                            : isSelected
                            ? 'bg-[#eaf6ee]/60'
                            : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center">
                          {isDone ? (
                            <CheckCircle2
                              className="w-4 h-4 text-emerald-600 mx-auto"
                              aria-label="Já transitado"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleStudentSelection(plan.student.id)}
                              className="text-[#067836] hover:scale-105 transition cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-300" />
                              )}
                            </button>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">{plan.student.fullName}</div>
                          <div className="text-[10px] text-slate-500 tabular-nums">
                            Proc. {plan.projectedSourceStudent.processNumber}
                            {(plan.student.academicHistory?.length || 0) > 0 && (
                              <span className="ml-1.5 text-[#067836] font-semibold">
                                · {plan.student.academicHistory!.length} ano(s) no hist.
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800">
                            {plan.projectedSourceStudent.gradeLevel}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {plan.projectedSourceStudent.className}
                            {plan.projectedSourceStudent.courseName
                              ? ` · ${plan.projectedSourceStudent.courseName}`
                              : ''}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 text-center tabular-nums">
                          {plan.overallAverage !== undefined ? (
                            <>
                              <div className="font-extrabold text-slate-900">
                                {plan.overallAverage.toFixed(1)} val.
                              </div>
                              <div className="text-[10px]">
                                <span className="text-emerald-700 font-semibold">
                                  {plan.positivesCount}+
                                </span>{' '}
                                /{' '}
                                <span
                                  className={
                                    plan.negativesCount > 0
                                      ? 'text-red-600 font-semibold'
                                      : 'text-slate-400'
                                  }
                                >
                                  {plan.negativesCount}-
                                </span>
                              </div>
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-400">Sem notas</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-center">
                          {renderDecisionBadge(plan.councilDecision, plan.decisionReason)}
                          {plan.isCycleTransition && !isDone && (
                            <div className="text-[9px] font-bold text-blue-700 mt-0.5">
                              Mudança de Ciclo
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          {isDone ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                              <FileCheck2 className="w-3.5 h-3.5" />
                              Transitado ({plan.alreadyTransitionedEntry?.finalOutcome})
                            </span>
                          ) : (
                            <select
                              value={eff.action}
                              onChange={(e) => {
                                const nextAction = e.target.value as TransitionActionType;
                                setOverrides((prev) => ({
                                  ...prev,
                                  [plan.student.id]: {
                                    ...prev[plan.student.id],
                                    action: nextAction,
                                    targetSubsystemCode:
                                      nextAction === 'repeat'
                                        ? plan.projectedSourceStudent.subsystemCode
                                        : plan.recommendedSubsystem,
                                    targetGradeLevel:
                                      nextAction === 'repeat'
                                        ? plan.projectedSourceStudent.gradeLevel
                                        : plan.recommendedGradeLevel,
                                    targetClassId: undefined
                                  }
                                }));
                                if (nextAction === 'skip') {
                                  setSelectedStudentIds((prev) => {
                                    const n = new Set(prev);
                                    n.delete(plan.student.id);
                                    return n;
                                  });
                                }
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-[#067836]"
                            >
                              <option value="promote">Transitar (Promover)</option>
                              <option value="repeat">Repetir (Mesma Classe)</option>
                              <option value="graduate">Concluir / Diplomar</option>
                              <option value="transfer">Transferido</option>
                              <option value="dropout">Desistente</option>
                              <option value="skip">Aguardar / Não transitar</option>
                            </select>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          {isDone ? (
                            <span className="text-[11px] font-medium text-slate-600">
                              {plan.alreadyTransitionedEntry?.promotedToGradeLevel || 'Concluído / Saiu'}
                            </span>
                          ) : eff.action === 'promote' || eff.action === 'repeat' ? (
                            <div className="space-y-1">
                              <select
                                value={eff.targetGradeLevel}
                                onChange={(e) =>
                                  setOverrides((prev) => ({
                                    ...prev,
                                    [plan.student.id]: {
                                      ...prev[plan.student.id],
                                      targetGradeLevel: e.target.value,
                                      targetClassId: undefined
                                    }
                                  }))
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-[#067836]"
                              >
                                {!gradeChoices.includes(eff.targetGradeLevel) && (
                                  <option value={eff.targetGradeLevel}>{eff.targetGradeLevel}</option>
                                )}
                                {gradeChoices.map((gr) => (
                                  <option key={gr} value={gr}>
                                    {gr}
                                  </option>
                                ))}
                              </select>
                              {currentInstitution.subsystems.length > 1 && (
                                <select
                                  value={eff.targetSubsystemCode}
                                  onChange={(e) => {
                                    const newSub = e.target.value as EducationSubsystemCode;
                                    const meta = ANGOLA_EDUCATION_SUBSYSTEMS.find(
                                      (s) => s.code === newSub
                                    );
                                    setOverrides((prev) => ({
                                      ...prev,
                                      [plan.student.id]: {
                                        ...prev[plan.student.id],
                                        targetSubsystemCode: newSub,
                                        targetGradeLevel:
                                          meta?.gradesOrYears[0] || eff.targetGradeLevel,
                                        targetClassId: undefined
                                      }
                                    }));
                                  }}
                                  className="w-full px-2 py-1 rounded border border-slate-100 bg-slate-50 text-[10px] text-slate-600 focus:outline-none"
                                >
                                  {ANGOLA_EDUCATION_SUBSYSTEMS.filter((s) =>
                                    currentInstitution.subsystems.includes(s.code)
                                  ).map((s) => (
                                    <option key={s.code} value={s.code}>
                                      {s.shortName}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              {eff.action === 'graduate'
                                ? 'Ciclo Concluído'
                                : eff.action === 'skip'
                                ? 'Pendente'
                                : 'Sem nova matrícula'}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          {isDone ? (
                            <span className="text-[11px] font-medium text-slate-600">
                              {plan.alreadyTransitionedEntry?.promotedToClassName
                                ? `${plan.alreadyTransitionedEntry.promotedToClassName} (${plan.alreadyTransitionedEntry.promotedToAcademicYear})`
                                : '—'}
                            </span>
                          ) : eff.action === 'promote' || eff.action === 'repeat' ? (
                            <select
                              value={eff.targetClassId}
                              onChange={(e) =>
                                setOverrides((prev) => ({
                                  ...prev,
                                  [plan.student.id]: {
                                    ...prev[plan.student.id],
                                    targetClassId: e.target.value
                                  }
                                }))
                              }
                              className={`w-full px-2 py-1.5 rounded-lg border text-[11px] font-semibold focus:outline-none focus:border-[#067836] ${
                                eff.targetClassId === '__auto__'
                                  ? 'border-emerald-300 bg-emerald-50/70 text-[#055827]'
                                  : 'border-slate-200 bg-white text-slate-800'
                              }`}
                            >
                              {eff.compatibleClasses.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.enrolledStudentsCount}/{c.maxCapacity})
                                </option>
                              ))}
                              <option value="__auto__">
                                + Auto-criar: {eff.expectedAutoClassName}
                              </option>
                              {targetClasses
                                .filter((c) => !eff.compatibleClasses.some((cc) => cc.id === c.id))
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    [Outra] {c.name} · {c.gradeLevel}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => setHistoryStudentModal(plan.student)}
                            className="p-1.5 rounded-lg hover:bg-[#eaf6ee] text-[#067836] transition cursor-pointer"
                            title="Consultar Histórico Escolar completo do aluno"
                          >
                            <History className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredPlans.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                        <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-700">
                          Nenhum aluno encontrado no ano lectivo {sourceYear} com os filtros actuais.
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Experimente limpar os filtros ou seleccionar outro ano lectivo de origem.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ABA 3: HISTÓRICO PERMANENTE DE TRANSIÇÕES                          */}
      {/* ================================================================= */}
      {subTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#dce7df] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Pesquisar aluno, processo ou turma..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#067836]"
              />
            </div>

            <select
              value={historyYearFilter}
              onChange={(e) => setHistoryYearFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#067836]"
            >
              <option value="todos">Todos os Anos Arquivados</option>
              {historyYearsAvailable.map((y) => (
                <option key={y} value={y}>
                  Ano Lectivo {y}
                </option>
              ))}
            </select>

            <select
              value={historyOutcomeFilter}
              onChange={(e) => setHistoryOutcomeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#067836]"
            >
              <option value="todos">Todos os Resultados</option>
              <option value="transita">Transitados (Promovidos)</option>
              <option value="retido">Retidos (Repetentes)</option>
              <option value="concluido">Concluídos / Diplomados</option>
              <option value="transferido">Transferidos</option>
              <option value="desistente">Desistentes</option>
            </select>
          </div>

          <div className="bg-white border border-[#dce7df] rounded-2xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-[#f3f7f4] border-b border-[#dce7df] text-[10px] font-extrabold uppercase text-slate-600">
                    <th className="px-3 py-3 text-left">Ano</th>
                    <th className="px-3 py-3 text-left">Aluno / Processo</th>
                    <th className="px-3 py-3 text-left">Classe &amp; Turma Frequentada</th>
                    <th className="px-3 py-3 text-center">Média / Disc.</th>
                    <th className="px-3 py-3 text-center">Deliberação</th>
                    <th className="px-3 py-3 text-left">Destino</th>
                    <th className="px-3 py-3 text-center">Data</th>
                    <th className="px-3 py-3 text-center">Ficha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistoryRows.map(({ student, entry }) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-extrabold text-[#067836] tabular-nums">
                        {entry.academicYear}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">{student.fullName}</div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          Proc. {entry.processNumber}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-800">{entry.gradeLevel}</div>
                        <div className="text-[10px] text-slate-500">{entry.className}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums">
                        {entry.overallAverage !== undefined ? (
                          <>
                            <span className="font-bold text-slate-900">
                              {entry.overallAverage.toFixed(1)} val.
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              {entry.positivesCount}+ / {entry.negativesCount}-
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {renderDecisionBadge(entry.councilDecision, entry.decisionReason)}
                      </td>
                      <td className="px-3 py-2.5">
                        {entry.promotedToAcademicYear ? (
                          <div>
                            <span className="font-semibold text-slate-800">
                              {entry.promotedToGradeLevel} ({entry.promotedToAcademicYear})
                            </span>
                            {entry.promotedToClassName && (
                              <span className="block text-[10px] text-slate-500">
                                Turma {entry.promotedToClassName}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500 capitalize">{entry.finalOutcome}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center text-[11px] text-slate-500 tabular-nums">
                        {formatAngolaDate(entry.transitionedAt.slice(0, 10))}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => setHistoryStudentModal(student)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eaf6ee] hover:bg-[#d8efe0] text-[#055827] text-[11px] font-bold transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver</span>
                        </button>
                      </td>
                    </tr>
                  ))}

                  {filteredHistoryRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                        <GraduationCap className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-700">
                          Ainda não existem transições arquivadas no histórico.
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Quando executar a transição de alunos para um novo ano lectivo, cada registo ficará
                          guardado permanentemente aqui e na ficha individual do aluno.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CRIAR NOVO ANO LECTIVO                                      */}
      {/* ================================================================= */}
      {showNewYearModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#dce7df] w-full max-w-lg overflow-hidden">
            <div className="bg-gradient-to-r from-[#015a29] to-[#149a45] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CalendarPlus className="w-5 h-5" />
                <h2 className="font-display text-base font-extrabold">Criar Novo Ano Lectivo</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewYearModal(false)}
                className="text-emerald-100 hover:text-white font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAcademicYear} className="p-5 space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Identificação do Ano Lectivo *
                </label>
                <input
                  type="text"
                  required
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  placeholder="Ex: 2027/2028 ou 2027"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:border-[#067836]"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Pode usar o formato oficial angolano (ex: 2025/2026, 2027/2028) ou ano civil (ex: 2027).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Data de Início</label>
                  <input
                    type="date"
                    value={newYearStart}
                    onChange={(e) => setNewYearStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#067836]"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Data de Encerramento</label>
                  <input
                    type="date"
                    value={newYearEnd}
                    onChange={(e) => setNewYearEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#067836]"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Estado Inicial</label>
                <select
                  value={newYearStatus}
                  onChange={(e) => setNewYearStatus(e.target.value as AcademicYearStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold text-slate-800 focus:outline-none focus:border-[#067836]"
                >
                  <option value="planeado">Planeado (preparar turmas e transição)</option>
                  <option value="activo">Activo (definir imediatamente como ano em curso)</option>
                  <option value="encerrado">Encerrado (para registo de histórico anterior)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Copiar Estrutura de Turmas (Opcional)
                </label>
                <select
                  value={cloneFromYear}
                  onChange={(e) => setCloneFromYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-[#067836]"
                >
                  <option value="">Não copiar turmas agora</option>
                  {academicYears
                    .filter((y) => (yearStatsMap.get(normalizeAcademicYear(y.year))?.classesCount || 0) > 0)
                    .map((y) => (
                      <option key={y.year} value={y.year}>
                        Copiar turmas de {y.year} (
                        {yearStatsMap.get(normalizeAcademicYear(y.year))?.classesCount || 0} turmas)
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={newYearNotes}
                  onChange={(e) => setNewYearNotes(e.target.value)}
                  placeholder="Ex: Calendário escolar aprovado pelo MED..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#067836]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewYearModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#067836] hover:bg-[#055f2a] text-white font-bold cursor-pointer"
                >
                  Guardar Ano Lectivo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CONFIRMAÇÃO DE EXECUÇÃO DA TRANSIÇÃO                        */}
      {/* ================================================================= */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#dce7df] w-full max-w-xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#015a29] to-[#149a45] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ArrowRightLeft className="w-5 h-5" />
                <h2 className="font-display text-base font-extrabold">
                  Confirmar Transição ({sourceYear} → {targetYear})
                </h2>
              </div>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => setShowConfirmModal(false)}
                className="text-emerald-100 hover:text-white font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-center">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                    Promovidos
                  </span>
                  <span className="text-xl font-extrabold text-emerald-800 tabular-nums">
                    {confirmSummary.promote}
                  </span>
                </div>
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-center">
                  <span className="text-[10px] font-bold uppercase text-red-700 block">
                    Retidos (Repetem)
                  </span>
                  <span className="text-xl font-extrabold text-red-800 tabular-nums">
                    {confirmSummary.repeat}
                  </span>
                </div>
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-center">
                  <span className="text-[10px] font-bold uppercase text-blue-700 block">
                    Concluídos
                  </span>
                  <span className="text-xl font-extrabold text-blue-800 tabular-nums">
                    {confirmSummary.graduate}
                  </span>
                </div>
              </div>

              {(confirmSummary.transfer > 0 || confirmSummary.dropout > 0) && (
                <p className="text-[11px] text-slate-600 text-center">
                  Inclui ainda {confirmSummary.transfer} transferido(s) e {confirmSummary.dropout}{' '}
                  desistente(s) arquivados no histórico.
                </p>
              )}

              {confirmSummary.autoClasses.length > 0 && (
                <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 space-y-1">
                  <div className="font-bold text-blue-900 flex items-center gap-1.5">
                    <School className="w-4 h-4" />
                    <span>
                      {confirmSummary.autoClasses.length} turma(s) será(ão) criada(s) automaticamente em{' '}
                      {targetYear}:
                    </span>
                  </div>
                  <p className="text-[11px] text-blue-800">
                    {confirmSummary.autoClasses.map((c) => `${c.name} (${c.gradeLevel})`).join(', ')}
                  </p>
                </div>
              )}

              <div className="space-y-2.5 bg-[#f7faf8] border border-[#dce7df] rounded-xl p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetEnrollmentFeeStatus}
                    onChange={(e) => setResetEnrollmentFeeStatus(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#067836] focus:ring-[#067836]"
                  />
                  <span>
                    <strong className="text-slate-900 block">
                      Reiniciar estado da taxa de confirmação para {targetYear}
                    </strong>
                    <span className="text-[11px] text-slate-500">
                      Os recibos e pagamentos de {sourceYear} permanecem guardados no histórico e na
                      tesouraria; a nova matrícula entra como pendente de confirmação.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setTargetYearAsActive}
                    onChange={(e) => setSetTargetYearAsActive(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#067836] focus:ring-[#067836]"
                  />
                  <span>
                    <strong className="text-slate-900 block">
                      Definir {targetYear} como Ano Lectivo Activo da escola
                    </strong>
                    <span className="text-[11px] text-slate-500">
                      Poderá sempre voltar a consultar {sourceYear} no selector de Ano Lectivo no topo.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={closeSourceYear}
                    onChange={(e) => setCloseSourceYear(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#067836] focus:ring-[#067836]"
                  />
                  <span>
                    <strong className="text-slate-900 block">
                      Encerrar e arquivar o Ano Lectivo {sourceYear}
                    </strong>
                    <span className="text-[11px] text-slate-500">
                      Marca {sourceYear} como encerrado (modo histórico) e arquiva as suas turmas. Pode
                      reabrir mais tarde se necessário.
                    </span>
                  </span>
                </label>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-[11px] text-emerald-900 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Garantia de Preservação:</strong> Nenhum dado de {sourceYear} será eliminado ou
                  sobrescrito. As pautas, mini-pautas, faltas, recibos e o snapshot completo das
                  classificações de cada aluno serão preservados permanentemente.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={handleConfirmExecution}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#067836] hover:bg-[#055f2a] disabled:opacity-60 text-white font-extrabold cursor-pointer"
                >
                  {isExecuting ? (
                    <>
                      <Clock className="w-4 h-4 animate-spin" />
                      <span>A executar transição...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirmar e Guardar Histórico</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Histórico Individual do Aluno */}
      {historyStudentModal && (
        <StudentAcademicHistoryModal
          student={historyStudentModal}
          currentInstitution={currentInstitution}
          classes={instClasses}
          grades={instGrades}
          invoices={instInvoices}
          attendanceRecords={instAttendance}
          customSubjects={customSubjects}
          onClose={() => setHistoryStudentModal(null)}
          onSelectAcademicYear={(yr) => onSelectAcademicYear(yr)}
        />
      )}
    </div>
  );
};
