/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Modal de Histórico Escolar Multi-Ano Lectivo do Aluno
 * Preserva e exibe todas as matrículas, turmas, deliberações, notas, faltas e propinas por ano lectivo.
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  History,
  GraduationCap,
  Award,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Calendar,
  BookOpen,
  DollarSign,
  UserCheck
} from 'lucide-react';
import {
  AttendanceRecord,
  ClassRoom,
  GradeRecord,
  Institution,
  Invoice,
  SchoolSubject,
  Student,
  StudentEnrollmentHistoryEntry,
  StudentSubjectHistorySnapshot
} from '../../types';
import { ANGOLA_EDUCATION_SUBSYSTEMS } from '../../data/angolaCurriculum';
import {
  computeAnnualSubjectSummary,
  evaluateAnnualCouncilDecision,
  formatRoundedGrade,
  getGradingScaleConfig,
  isExamAndRecourseEligible,
  isRetentionDecision,
  resolveSubjectsForClass
} from '../../utils/evaluationEngine';
import {
  compareAcademicYearsAsc,
  matchesGradeForYearAndClass,
  normalizeAcademicYear,
  resolveAttendanceAcademicYear,
  resolveInvoiceAcademicYear
} from '../../utils/academicYear';
import { formatKwanza, formatAngolaDate } from '../../utils/currency';
import { OfficialDocumentHeader } from './OfficialDocumentHeader';
import { DocumentExportBar } from './DocumentExportBar';

interface StudentAcademicHistoryModalProps {
  student: Student;
  currentInstitution: Institution;
  classes: ClassRoom[];
  grades: GradeRecord[];
  invoices?: Invoice[];
  attendanceRecords?: AttendanceRecord[];
  customSubjects?: SchoolSubject[];
  onClose: () => void;
  onSelectAcademicYear?: (year: string) => void;
}

interface YearRecordCardData {
  key: string;
  academicYear: string;
  isCurrentEnrollment: boolean;
  classId: string;
  className: string;
  subsystemCode: Student['subsystemCode'];
  subsystemName: string;
  gradeLevel: string;
  courseName?: string;
  shift: string;
  academicStatus: Student['academicStatus'];
  councilDecision: string;
  decisionReason?: string;
  overallAverage?: number;
  positivesCount: number;
  negativesCount: number;
  evaluatedCount: number;
  totalSubjects: number;
  hasExamAndRecourse: boolean;
  passingThreshold: number;
  subjects: StudentSubjectHistorySnapshot[];
  promotedToAcademicYear?: string;
  promotedToGradeLevel?: string;
  promotedToClassName?: string;
  transitionedAt?: string;
  transitionedBy?: string;
  enrollmentFeePaid?: boolean;
  enrollmentReceiptNumber?: string;
  notes?: string;
  attendanceSummary: {
    total: number;
    present: number;
    justified: number;
    unjustified: number;
  };
  financialSummary: {
    totalInvoiced: number;
    totalPaid: number;
    balance: number;
    invoicesCount: number;
  };
}

const SHIFT_LABELS: Record<string, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
  integral: 'Integral'
};

const STATUS_LABELS: Record<Student['academicStatus'], string> = {
  matriculado: 'Matriculado',
  confirmado: 'Confirmado',
  transferido: 'Transferido',
  desistente: 'Desistente',
  concluido: 'Concluído / Diplomado'
};

export const StudentAcademicHistoryModal: React.FC<StudentAcademicHistoryModalProps> = ({
  student,
  currentInstitution,
  classes,
  grades,
  invoices = [],
  attendanceRecords = [],
  customSubjects = [],
  onClose,
  onSelectAcademicYear
}) => {
  const printRef = useRef<HTMLDivElement>(null);
  const [expandedYears, setExpandedYears] = useState<Record<string, boolean>>({});

  const classYearMap = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      if (c.academicYear) map.set(c.id, normalizeAcademicYear(c.academicYear));
    });
    return map;
  }, [classes]);

  const timeline = useMemo<YearRecordCardData[]>(() => {
    const items: YearRecordCardData[] = [];
    const seenYears = new Set<string>();

    const buildAttendanceSummary = (year: string, classId: string) => {
      const normYear = normalizeAcademicYear(year);
      const recs = attendanceRecords.filter((r) => {
        if (r.studentId !== student.id) return false;
        const rYear = resolveAttendanceAcademicYear(r, classYearMap);
        if (rYear) return rYear === normYear;
        return r.classId === classId;
      });
      return {
        total: recs.length,
        present: recs.filter((r) => r.status === 'presente' || r.status === 'atraso').length,
        justified: recs.filter((r) => r.status === 'falta_justificada').length,
        unjustified: recs.filter((r) => r.status === 'falta_injustificada').length
      };
    };

    const buildFinancialSummary = (year: string, isCurrent: boolean) => {
      const normYear = normalizeAcademicYear(year);
      const invs = invoices.filter((inv) => {
        if (inv.studentId !== student.id) return false;
        const invYear = resolveInvoiceAcademicYear(
          inv,
          isCurrent ? student.academicYear : undefined
        );
        return invYear === normYear;
      });
      return {
        totalInvoiced: invs.reduce((sum, i) => sum + (i.totalAoa || 0), 0),
        totalPaid: invs.reduce((sum, i) => sum + (i.amountPaidAoa || 0), 0),
        balance: invs.reduce((sum, i) => sum + (i.balanceAoa || 0), 0),
        invoicesCount: invs.length
      };
    };

    const computeLiveSnapshots = (
      year: string,
      classId: string,
      subsystemCode: Student['subsystemCode'],
      gradeLevel: string,
      courseName?: string
    ) => {
      const cls = classes.find((c) => c.id === classId);
      const resolvedSubjects = resolveSubjectsForClass(
        subsystemCode,
        gradeLevel,
        courseName,
        customSubjects,
        cls?.subjects
      );
      const hasExam = isExamAndRecourseEligible(subsystemCode, gradeLevel);
      const scale = getGradingScaleConfig(subsystemCode, currentInstitution.pedagogicalConfig);
      const yearGrades = grades.filter(
        (g) =>
          g.studentId === student.id &&
          matchesGradeForYearAndClass(g, {
            classId: classId || undefined,
            academicYear: year,
            classYearMap
          })
      );

      const snapshots: StudentSubjectHistorySnapshot[] = resolvedSubjects.map((sub) => {
        const subGrades = yearGrades.filter(
          (g) =>
            g.subjectId === sub.id ||
            g.subjectName.trim().toLowerCase() === sub.name.trim().toLowerCase()
        );
        const summary = computeAnnualSubjectSummary(
          subGrades,
          subsystemCode,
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
          isTerminalExam: resolvedSubjects[idx]?.isTerminalExam
        })),
        hasExam,
        subsystemCode,
        currentInstitution.pedagogicalConfig
      );

      return { snapshots, council, hasExam, passingThreshold: scale.passingThreshold };
    };

    // 1. Histórico gravado (Student.academicHistory)
    const historyEntries: StudentEnrollmentHistoryEntry[] = [...(student.academicHistory || [])];
    historyEntries.forEach((entry) => {
      const normYear = normalizeAcademicYear(entry.academicYear);
      seenYears.add(normYear);
      const subObj = ANGOLA_EDUCATION_SUBSYSTEMS.find((s) => s.code === entry.subsystemCode);
      const hasExam = isExamAndRecourseEligible(entry.subsystemCode, entry.gradeLevel);
      const scale = getGradingScaleConfig(
        entry.subsystemCode,
        currentInstitution.pedagogicalConfig
      );
      const live =
        entry.subjectSnapshots && entry.subjectSnapshots.length > 0
          ? null
          : computeLiveSnapshots(
              entry.academicYear,
              entry.classId,
              entry.subsystemCode,
              entry.gradeLevel,
              entry.courseName
            );

      items.push({
        key: entry.id || `hist-${normYear}-${entry.classId}`,
        academicYear: normYear,
        isCurrentEnrollment: false,
        classId: entry.classId,
        className: entry.className,
        subsystemCode: entry.subsystemCode,
        subsystemName: subObj?.shortName || entry.subsystemCode,
        gradeLevel: entry.gradeLevel,
        courseName: entry.courseName,
        shift: entry.shift,
        academicStatus: entry.academicStatus,
        councilDecision: entry.councilDecision,
        decisionReason: entry.decisionReason,
        overallAverage: entry.overallAverage ?? live?.council.overallAverage,
        positivesCount: entry.positivesCount,
        negativesCount: entry.negativesCount,
        evaluatedCount: entry.evaluatedCount,
        totalSubjects: entry.totalSubjects,
        hasExamAndRecourse: hasExam,
        passingThreshold: scale.passingThreshold,
        subjects:
          entry.subjectSnapshots && entry.subjectSnapshots.length > 0
            ? entry.subjectSnapshots
            : live?.snapshots || [],
        promotedToAcademicYear: entry.promotedToAcademicYear,
        promotedToGradeLevel: entry.promotedToGradeLevel,
        promotedToClassName: entry.promotedToClassName,
        transitionedAt: entry.transitionedAt,
        transitionedBy: entry.transitionedBy,
        enrollmentFeePaid: entry.enrollmentFeePaid,
        enrollmentReceiptNumber: entry.enrollmentReceiptNumber,
        notes: entry.notes,
        attendanceSummary: buildAttendanceSummary(normYear, entry.classId),
        financialSummary: buildFinancialSummary(normYear, false)
      });
    });

    // 2. Matrícula actual (se não coincidir exactamente com um registo já encerrado do mesmo ano)
    const currentNormYear = normalizeAcademicYear(student.academicYear);
    if (!seenYears.has(currentNormYear)) {
      const subObj = ANGOLA_EDUCATION_SUBSYSTEMS.find((s) => s.code === student.subsystemCode);
      const live = computeLiveSnapshots(
        currentNormYear,
        student.classId,
        student.subsystemCode,
        student.gradeLevel,
        student.courseName
      );
      items.push({
        key: `current-${currentNormYear}-${student.classId}`,
        academicYear: currentNormYear,
        isCurrentEnrollment: true,
        classId: student.classId,
        className: student.className,
        subsystemCode: student.subsystemCode,
        subsystemName: subObj?.shortName || student.subsystemCode,
        gradeLevel: student.gradeLevel,
        courseName: student.courseName,
        shift: student.shift,
        academicStatus: student.academicStatus,
        councilDecision:
          student.academicStatus === 'concluido' ? 'Concluído' : live.council.decision,
        decisionReason: live.council.decisionReason,
        overallAverage: live.council.overallAverage,
        positivesCount: live.council.positivesCount,
        negativesCount: live.council.negativesCount,
        evaluatedCount: live.council.evaluatedCount,
        totalSubjects: live.council.totalSubjects,
        hasExamAndRecourse: live.hasExam,
        passingThreshold: live.passingThreshold,
        subjects: live.snapshots,
        enrollmentFeePaid: student.enrollmentFeePaid,
        enrollmentReceiptNumber: student.enrollmentReceiptNumber,
        attendanceSummary: buildAttendanceSummary(currentNormYear, student.classId),
        financialSummary: buildFinancialSummary(currentNormYear, true)
      });
    }

    return items.sort((a, b) => compareAcademicYearsAsc(b.academicYear, a.academicYear));
  }, [
    student,
    classes,
    grades,
    invoices,
    attendanceRecords,
    customSubjects,
    classYearMap,
    currentInstitution.pedagogicalConfig
  ]);

  const toggleExpand = (key: string) => {
    setExpandedYears((prev) => ({
      ...prev,
      [key]: prev[key] === undefined ? false : !prev[key]
    }));
  };

  const getDecisionBadgeClass = (decision: string) => {
    if (decision === 'Transita' || decision === 'Aprovado' || decision === 'Concluído') {
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    }
    if (decision === 'Recurso' || decision === 'Admitido a Exame') {
      return 'bg-amber-100 text-amber-800 border-amber-200';
    }
    if (isRetentionDecision(decision)) {
      return 'bg-red-100 text-red-800 border-red-200';
    }
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-[#dce7df] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="bg-gradient-to-r from-[#015a29] via-[#067836] to-[#149a45] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <History className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                Histórico Escolar Multi-Ano
              </h2>
              <p className="text-xs text-emerald-100 truncate">
                {student.fullName} · Proc. {student.processNumber} · {timeline.length} ano(s) lectivo(s) registado(s)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <DocumentExportBar
              targetRef={printRef}
              filename={`Historico_Escolar_${student.processNumber}_${student.fullName.replace(/\s+/g, '_')}`}
              documentTitle={`Histórico Escolar - ${student.fullName}`}
              defaultFormat="A4"
              defaultOrientation="portrait"
              compact
            />
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/25 text-white transition cursor-pointer"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#f7faf8]">
          <div ref={printRef} className="bg-white rounded-2xl border border-[#dce7df] p-5 sm:p-7 space-y-6">
            <OfficialDocumentHeader institution={currentInstitution} />

            <div className="text-center border-y border-slate-200 py-2.5">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 uppercase tracking-wide">
                Registo Individual de Percurso e Histórico Escolar
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Emitido em {formatAngolaDate(new Date().toISOString().split('T')[0])} · Arquivo Permanente Multi-Ano
              </p>
            </div>

            {/* Identificação do Aluno */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#f3f7f4] border border-[#dce7df] rounded-xl p-4 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Nome Completo</span>
                <span className="font-bold text-slate-900">{student.fullName}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Nº Processo</span>
                <span className="font-bold text-[#067836] tabular-nums">{student.processNumber}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Data Nasc. / Género</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {student.birthDate ? formatAngolaDate(student.birthDate) : '—'} ·{' '}
                  {student.gender === 'F' ? 'Feminino' : 'Masculino'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Situação Actual</span>
                <span className="font-bold text-slate-900">
                  {student.gradeLevel} ({student.academicYear}) · {STATUS_LABELS[student.academicStatus]}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Encarregado</span>
                <span className="font-semibold text-slate-800">{student.guardianName || '—'}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Contacto</span>
                <span className="font-semibold text-slate-800 tabular-nums">{student.guardianPhone || '—'}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">BI / Cédula</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {student.identityCardNumber || student.birthCertificateNumber || '—'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Naturalidade</span>
                <span className="font-semibold text-slate-800">
                  {student.birthMunicipality}, {student.birthProvince}
                </span>
              </div>
            </div>

            {/* Resumo Rápido de Anos */}
            <div className="space-y-4">
              {timeline.map((item, idx) => {
                const isExpanded = expandedYears[item.key] !== undefined ? expandedYears[item.key] : true;
                return (
                  <div
                    key={item.key}
                    className={`rounded-2xl border overflow-hidden ${
                      item.isCurrentEnrollment
                        ? 'border-[#067836]/40 bg-white shadow-xs'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    {/* Cabeçalho do Ano Lectivo */}
                    <div
                      className={`px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                        item.isCurrentEnrollment
                          ? 'bg-[#eaf6ee] border-b border-[#cde6d5]'
                          : 'bg-slate-50 border-b border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            item.isCurrentEnrollment
                              ? 'bg-[#067836] text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                              Ano Lectivo {item.academicYear}
                            </span>
                            {item.isCurrentEnrollment ? (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-[#067836] text-white">
                                Matrícula Actual
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                                Histórico #{timeline.length - idx}
                              </span>
                            )}
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${getDecisionBadgeClass(
                                item.councilDecision
                              )}`}
                            >
                              {item.councilDecision}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">
                            <strong>{item.gradeLevel}</strong> · Turma <strong>{item.className}</strong> ·{' '}
                            {item.subsystemName}
                            {item.courseName ? ` · ${item.courseName}` : ''} · Turno{' '}
                            {SHIFT_LABELS[item.shift] || item.shift}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 print:hidden">
                        {onSelectAcademicYear && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectAcademicYear(item.academicYear);
                              onClose();
                            }}
                            className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg border border-[#cde6d5] bg-white hover:bg-[#eaf6ee] text-[#067836] transition cursor-pointer"
                          >
                            Abrir ano no painel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleExpand(item.key)}
                          className="p-1.5 rounded-lg hover:bg-black/5 text-slate-600 transition cursor-pointer"
                          title={isExpanded ? 'Recolher detalhes' : 'Expandir detalhes'}
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-4 space-y-4">
                        {/* Mini-KPIs do Ano */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                              <Award className="w-3.5 h-3.5 text-[#067836]" />
                              Média Global
                            </div>
                            <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
                              {item.overallAverage !== undefined
                                ? `${item.overallAverage.toFixed(1)} val.`
                                : '—'}
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                              Disciplinas
                            </div>
                            <div className="text-xs font-bold text-slate-800 tabular-nums mt-1">
                              <span className="text-emerald-700">{item.positivesCount} pos.</span> ·{' '}
                              <span className={item.negativesCount > 0 ? 'text-red-600' : 'text-slate-500'}>
                                {item.negativesCount} neg.
                              </span>{' '}
                              <span className="text-slate-400">({item.evaluatedCount}/{item.totalSubjects})</span>
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                              <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                              Assiduidade
                            </div>
                            <div className="text-xs font-bold text-slate-800 tabular-nums mt-1">
                              {item.attendanceSummary.total > 0 ? (
                                <>
                                  {item.attendanceSummary.present} pres. ·{' '}
                                  <span className="text-red-600">
                                    {item.attendanceSummary.unjustified} f. inj.
                                  </span>
                                </>
                              ) : (
                                <span className="text-slate-400 font-medium">Sem registos</span>
                              )}
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                              <DollarSign className="w-3.5 h-3.5 text-amber-600" />
                              Tesouraria
                            </div>
                            <div className="text-xs font-bold text-slate-800 tabular-nums mt-1">
                              {item.financialSummary.invoicesCount > 0 ? (
                                <>
                                  <span className="text-emerald-700">
                                    {formatKwanza(item.financialSummary.totalPaid)}
                                  </span>
                                  {item.financialSummary.balance > 0 && (
                                    <span className="text-red-600 block text-[10px]">
                                      Saldo: {formatKwanza(item.financialSummary.balance)}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-400 font-medium">
                                  {item.enrollmentFeePaid ? 'Matrícula paga' : 'Sem facturas'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Informação de Transição (quando histórico) */}
                        {(item.promotedToAcademicYear || item.decisionReason || item.notes) && (
                          <div className="rounded-xl bg-[#f3f7f4] border border-[#dce7df] px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                            {item.promotedToAcademicYear && (
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#055827]">
                                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Transitou para <strong>{item.promotedToAcademicYear}</strong>
                                  {item.promotedToGradeLevel ? ` · ${item.promotedToGradeLevel}` : ''}
                                  {item.promotedToClassName ? ` (Turma ${item.promotedToClassName})` : ''}
                                </span>
                                {item.transitionedAt && (
                                  <span className="text-[11px] font-normal text-slate-500">
                                    · em {formatAngolaDate(item.transitionedAt.slice(0, 10))}
                                    {item.transitionedBy ? ` por ${item.transitionedBy}` : ''}
                                  </span>
                                )}
                              </div>
                            )}
                            {item.decisionReason && (
                              <p className="text-[11px] text-slate-600">
                                <strong>Deliberação:</strong> {item.decisionReason}
                              </p>
                            )}
                            {item.notes && (
                              <p className="text-[11px] text-slate-600">
                                <strong>Observação:</strong> {item.notes}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Tabela de Classificações por Disciplina */}
                        {item.subjects.length > 0 && (
                          <div className="overflow-x-auto border border-slate-200 rounded-xl">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                                  <th className="text-left px-3 py-2 font-bold">Disciplina</th>
                                  <th className="text-center px-2 py-2 font-bold">MT1</th>
                                  <th className="text-center px-2 py-2 font-bold">MT2</th>
                                  <th className="text-center px-2 py-2 font-bold">MT3</th>
                                  {item.hasExamAndRecourse && (
                                    <>
                                      <th className="text-center px-2 py-2 font-bold">EN</th>
                                      <th className="text-center px-2 py-2 font-bold">REC</th>
                                    </>
                                  )}
                                  <th className="text-center px-2 py-2 font-bold">MFD</th>
                                  <th className="text-center px-3 py-2 font-bold">Estado</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {item.subjects.map((sub) => {
                                  const isNeg =
                                    sub.mfd !== undefined && sub.mfd < item.passingThreshold;
                                  return (
                                    <tr key={sub.subjectId} className="hover:bg-slate-50/70">
                                      <td className="px-3 py-1.5 font-medium text-slate-800">
                                        {sub.subjectName}
                                      </td>
                                      <td className="px-2 py-1.5 text-center tabular-nums text-slate-700">
                                        {formatRoundedGrade(sub.mt1)}
                                      </td>
                                      <td className="px-2 py-1.5 text-center tabular-nums text-slate-700">
                                        {formatRoundedGrade(sub.mt2)}
                                      </td>
                                      <td className="px-2 py-1.5 text-center tabular-nums text-slate-700">
                                        {formatRoundedGrade(sub.mt3)}
                                      </td>
                                      {item.hasExamAndRecourse && (
                                        <>
                                          <td className="px-2 py-1.5 text-center tabular-nums text-slate-700">
                                            {sub.en !== undefined ? sub.en : '--'}
                                          </td>
                                          <td className="px-2 py-1.5 text-center tabular-nums text-slate-700">
                                            {sub.rec !== undefined ? sub.rec : '--'}
                                          </td>
                                        </>
                                      )}
                                      <td
                                        className={`px-2 py-1.5 text-center font-extrabold tabular-nums ${
                                          sub.mfd === undefined
                                            ? 'text-slate-400'
                                            : isNeg
                                            ? 'text-red-600'
                                            : 'text-emerald-700'
                                        }`}
                                      >
                                        {formatRoundedGrade(sub.mfd)}
                                      </td>
                                      <td className="px-3 py-1.5 text-center">
                                        {sub.statusLabel && sub.statusLabel !== 'Pendente' ? (
                                          <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${getDecisionBadgeClass(
                                              sub.statusLabel
                                            )}`}
                                          >
                                            {sub.statusLabel === 'Transita' ||
                                            sub.statusLabel === 'Aprovado' ? (
                                              <CheckCircle2 className="w-3 h-3" />
                                            ) : sub.statusLabel === 'Recurso' ? (
                                              <Clock className="w-3 h-3" />
                                            ) : (
                                              <AlertTriangle className="w-3 h-3" />
                                            )}
                                            {sub.statusLabel}
                                          </span>
                                        ) : (
                                          <span className="text-[10px] text-slate-400">Pendente</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {timeline.length === 0 && (
                <div className="text-center py-10 text-slate-500 text-sm">
                  <GraduationCap className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  Nenhum registo histórico encontrado para este aluno.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
