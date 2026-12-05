/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Motor Estatístico de Aproveitamento Escolar (Modelo Oficial MED Angola)
 * Calcula os 9 indicadores oficiais por Trimestre (1.º, 2.º, 3.º), Anual, por Turma e por Classe:
 * Total_Matriculados, Avaliados, Aprovados, Reprovados, Desistentes, Transferidos,
 * Taxa_Aprovacao, Taxa_Reprovacao e Taxa_Abandono.
 */

import {
  ClassRoom,
  CurriculumSubject,
  EducationSubsystemCode,
  GradeRecord,
  PedagogicalEvaluationConfig,
  SchoolSubject,
  Student
} from '../types';
import { ANGOLA_EDUCATION_SUBSYSTEMS } from '../data/angolaCurriculum';
import {
  computeAnnualSubjectSummary,
  evaluateAnnualCouncilDecision,
  isExamAndRecourseEligible,
  resolveGradeTrimestralComponents,
  resolveSubjectsForClass
} from './evaluationEngine';
import { matchesGradeForYearAndClass, normalizeAcademicYear } from './academicYear';

export type AcademicPerformancePeriod = '1_trimestre' | '2_trimestre' | '3_trimestre' | 'anual';

export type StudentPerformanceCategory =
  | 'aprovado'
  | 'reprovado'
  | 'recurso'
  | 'em_curso'
  | 'desistente'
  | 'transferido';

export interface AcademicPerformanceCounts {
  Total_Matriculados: number;
  Avaliados: number;
  Aprovados: number;
  Reprovados: number;
  Desistentes: number;
  Transferidos: number;
  Taxa_Aprovacao: number;
  Taxa_Reprovacao: number;
  Taxa_Abandono: number;
}

export interface AcademicPerformanceMetrics extends AcademicPerformanceCounts {
  reprovadosDirectos: number;
  emRecurso: number;
  naoAvaliados: number;
  mediaGeral: number | null;
  masculino: AcademicPerformanceCounts;
  feminino: AcademicPerformanceCounts;
}

export interface StudentPerformanceEvaluation {
  student: Student;
  classId: string;
  className: string;
  classCode: string;
  gradeLevel: string;
  subsystemCode: EducationSubsystemCode;
  subsystemName: string;
  shift: string;
  courseName?: string;
  academicYear: string;
  category: StudentPerformanceCategory;
  decisionLabel: string;
  decisionReason?: string;
  overallAverage?: number;
  positivesCount: number;
  negativesCount: number;
  evaluatedSubjectsCount: number;
  totalSubjectsCount: number;
}

export interface ClassPerformanceRow {
  key: string;
  classId: string;
  className: string;
  classCode: string;
  gradeLevel: string;
  subsystemCode: EducationSubsystemCode;
  subsystemName: string;
  shift: string;
  courseName?: string;
  academicYear: string;
  classDirectorName?: string;
  metrics: AcademicPerformanceMetrics;
  studentEvaluations: StudentPerformanceEvaluation[];
}

export interface GradeLevelPerformanceRow {
  key: string;
  gradeLevel: string;
  subsystemCode: EducationSubsystemCode;
  subsystemName: string;
  classesCount: number;
  classNames: string[];
  metrics: AcademicPerformanceMetrics;
  studentEvaluations: StudentPerformanceEvaluation[];
}

export interface PeriodComparisonRow {
  period: AcademicPerformancePeriod;
  label: string;
  shortLabel: string;
  metrics: AcademicPerformanceMetrics;
}

export const PERFORMANCE_PERIOD_LABELS: Record<
  AcademicPerformancePeriod,
  { label: string; shortLabel: string; description: string }
> = {
  '1_trimestre': {
    label: '1.º Trimestre',
    shortLabel: '1.º Trim.',
    description: 'Aproveitamento baseado nas Médias Trimestrais (MT1)'
  },
  '2_trimestre': {
    label: '2.º Trimestre',
    shortLabel: '2.º Trim.',
    description: 'Aproveitamento baseado nas Médias Trimestrais (MT2)'
  },
  '3_trimestre': {
    label: '3.º Trimestre',
    shortLabel: '3.º Trim.',
    description: 'Aproveitamento baseado nas Médias Trimestrais (MT3)'
  },
  anual: {
    label: 'Anual (Consolidado)',
    shortLabel: 'Anual',
    description: 'Consolidação anual (MT1, MT2, MT3, EN/REC e MFD)'
  }
};

export function roundPercent(numerator: number, denominator: number): number {
  if (denominator <= 0 || !Number.isFinite(numerator) || !Number.isFinite(denominator)) {
    return 0;
  }
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function formatPercentPT(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(1).replace('.', ',')}%`;
}

export function getSubsystemDisplayName(code?: EducationSubsystemCode | string): string {
  if (!code) return 'Ensino Geral';
  const found = ANGOLA_EDUCATION_SUBSYSTEMS.find((s) => s.code === code);
  return found ? found.shortName || found.name : String(code);
}

/**
 * Ordena classes/níveis escolares de forma pedagógica natural (Creche -> Iniciação -> 1.ª .. 13.ª -> Módulos -> Etapas -> Ensino Superior).
 */
export function compareGradeLevels(a: string, b: string): number {
  const rank = (raw: string): number => {
    const s = raw.trim().toLowerCase();
    if (/ber[çc][áa]rio/.test(s)) return 0.1;
    if (/creche/.test(s)) return 0.2;
    if (/maternal/.test(s)) return 0.3;
    if (/jardim|pr[ée]-?escolar/.test(s)) return 0.4;
    if (/inicia[çc][ãa]o/.test(s)) return 0.9;

    const classeMatch = s.match(/^(\d{1,2})\s*[.º°ªa]?\s*classe\b/) || s.match(/^(\d{1,2})\s*[.º°ªa]$/);
    if (classeMatch) return parseInt(classeMatch[1], 10);

    const modMatch = s.match(/m[óo]dulo\s*(\d+|i{1,3}|iv)/);
    if (modMatch) {
      const roman: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4 };
      const n = roman[modMatch[1]] ?? parseInt(modMatch[1], 10);
      return 20 + (Number.isFinite(n) ? n : 9);
    }

    const etapaMatch = s.match(/etapa\s*(\d+|i{1,3}|iv)/);
    if (etapaMatch) {
      const roman: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4 };
      const n = roman[etapaMatch[1]] ?? parseInt(etapaMatch[1], 10);
      return 30 + (Number.isFinite(n) ? n : 9);
    }

    const anoMatch = s.match(/^(\d{1,2})\s*[.º°ªa]?\s*ano\b/);
    if (anoMatch) return 40 + parseInt(anoMatch[1], 10);

    const anyNum = s.match(/(\d{1,2})/);
    if (anyNum) return 60 + parseInt(anyNum[1], 10);

    return 100;
  };

  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  return a.localeCompare(b, 'pt', { numeric: true, sensitivity: 'base' });
}

const matchesSubjectGrade = (g: GradeRecord, sub: Pick<CurriculumSubject, 'id' | 'name'>) =>
  g.subjectId === sub.id ||
  g.subjectName.trim().toLowerCase() === sub.name.trim().toLowerCase();

function mergeClassSubjectsWithRecordedGrades(
  baseSubjects: CurriculumSubject[],
  classGrades: GradeRecord[]
): CurriculumSubject[] {
  if (classGrades.length === 0) return baseSubjects;
  const merged = [...baseSubjects];
  const existingIds = new Set(baseSubjects.map((s) => s.id));
  const existingNames = new Set(baseSubjects.map((s) => s.name.trim().toLowerCase()));

  classGrades.forEach((g) => {
    const cleanName = g.subjectName?.trim();
    if (!cleanName) return;
    const lower = cleanName.toLowerCase();
    if (!existingIds.has(g.subjectId) && !existingNames.has(lower)) {
      existingIds.add(g.subjectId);
      existingNames.add(lower);
      merged.push({
        id: g.subjectId,
        code: cleanName.slice(0, 4).toUpperCase(),
        name: cleanName,
        shortName: cleanName.slice(0, 6).toUpperCase(),
        group: 'geral',
        weeklyHours: 2,
        coefficient: 1
      });
    }
  });

  return merged;
}

function buildCounts(
  items: StudentPerformanceEvaluation[],
  includeRecourseAsFailed: boolean
): AcademicPerformanceCounts {
  const Total_Matriculados = items.length;
  const Desistentes = items.filter((e) => e.category === 'desistente').length;
  const Transferidos = items.filter((e) => e.category === 'transferido').length;
  const Aprovados = items.filter((e) => e.category === 'aprovado').length;
  const reprovadosDirectos = items.filter((e) => e.category === 'reprovado').length;
  const emRecurso = items.filter((e) => e.category === 'recurso').length;
  const Reprovados = includeRecourseAsFailed
    ? reprovadosDirectos + emRecurso
    : reprovadosDirectos;
  const Avaliados = Aprovados + reprovadosDirectos + emRecurso;

  return {
    Total_Matriculados,
    Avaliados,
    Aprovados,
    Reprovados,
    Desistentes,
    Transferidos,
    Taxa_Aprovacao: roundPercent(Aprovados, Avaliados),
    Taxa_Reprovacao: roundPercent(Reprovados, Avaliados),
    Taxa_Abandono: roundPercent(Desistentes, Total_Matriculados)
  };
}

export function computePerformanceMetrics(
  evaluations: StudentPerformanceEvaluation[],
  includeRecourseAsFailed: boolean = true
): AcademicPerformanceMetrics {
  const base = buildCounts(evaluations, includeRecourseAsFailed);
  const reprovadosDirectos = evaluations.filter((e) => e.category === 'reprovado').length;
  const emRecurso = evaluations.filter((e) => e.category === 'recurso').length;
  const naoAvaliados = evaluations.filter((e) => e.category === 'em_curso').length;

  const avgValues = evaluations
    .filter(
      (e) =>
        (e.category === 'aprovado' || e.category === 'reprovado' || e.category === 'recurso') &&
        e.overallAverage !== undefined &&
        Number.isFinite(e.overallAverage)
    )
    .map((e) => e.overallAverage as number);

  const mediaGeral =
    avgValues.length > 0
      ? Math.round((avgValues.reduce((acc, v) => acc + v, 0) / avgValues.length) * 10) / 10
      : null;

  const masculino = buildCounts(
    evaluations.filter((e) => e.student.gender === 'M'),
    includeRecourseAsFailed
  );
  const feminino = buildCounts(
    evaluations.filter((e) => e.student.gender === 'F'),
    includeRecourseAsFailed
  );

  return {
    ...base,
    reprovadosDirectos,
    emRecurso,
    naoAvaliados,
    mediaGeral,
    masculino,
    feminino
  };
}

/**
 * Avalia individualmente todos os alunos fornecidos para um período (1.º/2.º/3.º Trimestre ou Anual),
 * respeitando estritamente o ano lectivo, turma, histórico e configurações pedagógicas da escola.
 */
export function evaluateStudentsPerformance(params: {
  students: Student[];
  classes: ClassRoom[];
  grades: GradeRecord[];
  period: AcademicPerformancePeriod;
  academicYear?: string;
  customSubjects?: SchoolSubject[];
  pedagogicalConfig?: PedagogicalEvaluationConfig;
}): StudentPerformanceEvaluation[] {
  const {
    students,
    classes,
    grades,
    period,
    academicYear,
    customSubjects,
    pedagogicalConfig
  } = params;

  const classMap = new Map<string, ClassRoom>();
  const classYearMap = new Map<string, string>();
  classes.forEach((c) => {
    classMap.set(c.id, c);
    if (c.academicYear) classYearMap.set(c.id, normalizeAcademicYear(c.academicYear));
  });

  // Pré-indexa notas por aluno para evitar varreduras O(N * M) lentas em escolas grandes
  const gradesByStudent = new Map<string, GradeRecord[]>();
  grades.forEach((g) => {
    const bucket = gradesByStudent.get(g.studentId);
    if (bucket) bucket.push(g);
    else gradesByStudent.set(g.studentId, [g]);
  });

  // Cache de disciplinas resolvidas por turma
  const subjectsByClassId = new Map<string, CurriculumSubject[]>();
  const getSubjectsFor = (
    cls: ClassRoom | undefined,
    subsystemCode: EducationSubsystemCode,
    gradeLevel: string,
    courseName: string | undefined,
    extraStudentGrades: GradeRecord[]
  ): CurriculumSubject[] => {
    if (cls) {
      let cached = subjectsByClassId.get(cls.id);
      if (!cached) {
        const base = resolveSubjectsForClass(
          cls.subsystemCode,
          cls.gradeLevel,
          cls.courseName,
          customSubjects,
          cls.subjects
        );
        const classGrades = grades.filter((g) =>
          matchesGradeForYearAndClass(g, {
            classId: cls.id,
            academicYear: cls.academicYear || academicYear,
            classYearMap
          })
        );
        cached = mergeClassSubjectsWithRecordedGrades(base, classGrades);
        subjectsByClassId.set(cls.id, cached);
      }
      return cached;
    }
    const base = resolveSubjectsForClass(subsystemCode, gradeLevel, courseName, customSubjects);
    return mergeClassSubjectsWithRecordedGrades(base, extraStudentGrades);
  };

  return students.map((student) => {
    const cls = classMap.get(student.classId);
    const effectiveYear = normalizeAcademicYear(
      academicYear || cls?.academicYear || student.academicYear
    );
    const subsystemCode: EducationSubsystemCode =
      cls?.subsystemCode || student.subsystemCode || 'primario_geral';
    const subsystemName = getSubsystemDisplayName(subsystemCode);
    const gradeLevel = cls?.gradeLevel || student.gradeLevel || 'Sem Classe';
    const courseName = cls?.courseName || student.courseName;
    const shift = cls?.shift || student.shift || 'Manhã';
    const classId = cls?.id || student.classId || `sem-turma::${subsystemCode}::${gradeLevel}`;
    const className = cls?.name || student.className || 'Sem Turma';
    const classCode = cls?.code || 'S/T';

    // 1. Verificar desistência e transferência primeiro (norma oficial MED Angola)
    const historyEntry = (student.academicHistory || []).find(
      (h) => normalizeAcademicYear(h.academicYear) === effectiveYear
    );

    if (student.academicStatus === 'desistente' || historyEntry?.finalOutcome === 'desistente') {
      return {
        student,
        classId,
        className,
        classCode,
        gradeLevel,
        subsystemCode,
        subsystemName,
        shift,
        courseName,
        academicYear: effectiveYear,
        category: 'desistente',
        decisionLabel: 'Desistente',
        decisionReason: 'Aluno registado em situação de abandono / desistência no ano lectivo.',
        positivesCount: 0,
        negativesCount: 0,
        evaluatedSubjectsCount: 0,
        totalSubjectsCount: 0
      };
    }

    if (student.academicStatus === 'transferido' || historyEntry?.finalOutcome === 'transferido') {
      return {
        student,
        classId,
        className,
        classCode,
        gradeLevel,
        subsystemCode,
        subsystemName,
        shift,
        courseName,
        academicYear: effectiveYear,
        category: 'transferido',
        decisionLabel: 'Transferido',
        decisionReason: 'Processo transferido para outra instituição de ensino.',
        positivesCount: 0,
        negativesCount: 0,
        evaluatedSubjectsCount: 0,
        totalSubjectsCount: 0
      };
    }

    const rawStudentGrades = (gradesByStudent.get(student.id) || []).filter((g) =>
      matchesGradeForYearAndClass(g, {
        classId: cls?.id || student.classId,
        academicYear: effectiveYear,
        classYearMap
      })
    );
    const subjects = getSubjectsFor(cls, subsystemCode, gradeLevel, courseName, rawStudentGrades);

    // 2. Avaliação qualitativa (Pré-Escolar e Centros Infantis)
    if (subsystemCode === 'pre_escolar' || subsystemCode === 'centro_infantil') {
      return {
        student,
        classId,
        className,
        classCode,
        gradeLevel,
        subsystemCode,
        subsystemName,
        shift,
        courseName,
        academicYear: effectiveYear,
        category: 'aprovado',
        decisionLabel: 'Aprovado (Qualitativo)',
        decisionReason: 'Avaliação qualitativa de desenvolvimento integral.',
        positivesCount: subjects.length,
        negativesCount: 0,
        evaluatedSubjectsCount: subjects.length,
        totalSubjectsCount: subjects.length
      };
    }

    const hasExamAndRecourse = isExamAndRecourseEligible(subsystemCode, gradeLevel);

    // 3. Avaliação Trimestral (1.º, 2.º ou 3.º Trimestre)
    if (period !== 'anual') {
      const scores = subjects.map((sub) => {
        const rec = rawStudentGrades.find(
          (g) => g.period === period && matchesSubjectGrade(g, sub)
        );
        const mt = resolveGradeTrimestralComponents(rec).mt;
        // Fallback para snapshot histórico se o ano foi arquivado sem registos individuais
        let effectiveMt = mt;
        if (effectiveMt === undefined && historyEntry?.subjectSnapshots) {
          const snap = historyEntry.subjectSnapshots.find(
            (s) =>
              s.subjectId === sub.id ||
              s.subjectName.trim().toLowerCase() === sub.name.trim().toLowerCase()
          );
          if (snap) {
            effectiveMt =
              period === '1_trimestre'
                ? snap.mt1
                : period === '2_trimestre'
                ? snap.mt2
                : snap.mt3;
          }
        }
        return { mf: effectiveMt, isTerminalExam: sub.isTerminalExam };
      });

      const council = evaluateAnnualCouncilDecision(
        scores,
        false,
        subsystemCode,
        pedagogicalConfig
      );

      let category: StudentPerformanceCategory = 'em_curso';
      let decisionLabel = 'Sem Notas';
      if (council.evaluatedCount > 0) {
        if (council.decision === 'Transita') {
          category = 'aprovado';
          decisionLabel = 'Aprovado';
        } else if (council.decision === 'Recurso' || council.decision === 'Admitido a Exame') {
          category = 'recurso';
          decisionLabel = 'Reprovado (Abaixo do mínimo)';
        } else {
          category = 'reprovado';
          decisionLabel = council.decision;
        }
      }

      return {
        student,
        classId,
        className,
        classCode,
        gradeLevel,
        subsystemCode,
        subsystemName,
        shift,
        courseName,
        academicYear: effectiveYear,
        category,
        decisionLabel,
        decisionReason: council.decisionReason,
        overallAverage: council.overallAverage,
        positivesCount: council.positivesCount,
        negativesCount: council.negativesCount,
        evaluatedSubjectsCount: council.evaluatedCount,
        totalSubjectsCount: council.totalSubjects
      };
    }

    // 4. Avaliação Anual Consolidada
    const annualScores = subjects.map((sub) => {
      const stuSubGrades = rawStudentGrades.filter((g) => matchesSubjectGrade(g, sub));
      const summary = computeAnnualSubjectSummary(
        stuSubGrades,
        subsystemCode,
        hasExamAndRecourse,
        pedagogicalConfig
      );
      let effectiveMf = summary.mf;
      if (effectiveMf === undefined && historyEntry?.subjectSnapshots) {
        const snap = historyEntry.subjectSnapshots.find(
          (s) =>
            s.subjectId === sub.id ||
            s.subjectName.trim().toLowerCase() === sub.name.trim().toLowerCase()
        );
        if (snap && snap.mfd !== undefined) {
          effectiveMf = snap.mfd;
        }
      }
      return { mf: effectiveMf, isTerminalExam: sub.isTerminalExam };
    });

    const council = evaluateAnnualCouncilDecision(
      annualScores,
      hasExamAndRecourse,
      subsystemCode,
      pedagogicalConfig
    );

    if (council.evaluatedCount === 0 && historyEntry) {
      // Se o aluno já tem deliberação histórica arquivada sem notas detalhadas
      if (historyEntry.finalOutcome === 'transita' || historyEntry.finalOutcome === 'concluido') {
        return {
          student,
          classId,
          className,
          classCode,
          gradeLevel,
          subsystemCode,
          subsystemName,
          shift,
          courseName,
          academicYear: effectiveYear,
          category: 'aprovado',
          decisionLabel: historyEntry.councilDecision || 'Aprovado',
          decisionReason: historyEntry.decisionReason,
          overallAverage: historyEntry.overallAverage,
          positivesCount: historyEntry.positivesCount,
          negativesCount: historyEntry.negativesCount,
          evaluatedSubjectsCount: historyEntry.evaluatedCount,
          totalSubjectsCount: historyEntry.totalSubjects || subjects.length
        };
      }
      if (historyEntry.finalOutcome === 'retido') {
        return {
          student,
          classId,
          className,
          classCode,
          gradeLevel,
          subsystemCode,
          subsystemName,
          shift,
          courseName,
          academicYear: effectiveYear,
          category: 'reprovado',
          decisionLabel: historyEntry.councilDecision || 'Reprovado',
          decisionReason: historyEntry.decisionReason,
          overallAverage: historyEntry.overallAverage,
          positivesCount: historyEntry.positivesCount,
          negativesCount: historyEntry.negativesCount,
          evaluatedSubjectsCount: historyEntry.evaluatedCount,
          totalSubjectsCount: historyEntry.totalSubjects || subjects.length
        };
      }
      if (historyEntry.finalOutcome === 'recurso') {
        return {
          student,
          classId,
          className,
          classCode,
          gradeLevel,
          subsystemCode,
          subsystemName,
          shift,
          courseName,
          academicYear: effectiveYear,
          category: 'recurso',
          decisionLabel: historyEntry.councilDecision || 'Recurso',
          decisionReason: historyEntry.decisionReason,
          overallAverage: historyEntry.overallAverage,
          positivesCount: historyEntry.positivesCount,
          negativesCount: historyEntry.negativesCount,
          evaluatedSubjectsCount: historyEntry.evaluatedCount,
          totalSubjectsCount: historyEntry.totalSubjects || subjects.length
        };
      }
    }

    let category: StudentPerformanceCategory = 'em_curso';
    let decisionLabel = 'Sem Notas';
    if (council.evaluatedCount > 0) {
      if (council.decision === 'Transita') {
        category = 'aprovado';
        decisionLabel = 'Aprovado';
      } else if (council.decision === 'Recurso' || council.decision === 'Admitido a Exame') {
        category = 'recurso';
        decisionLabel = council.decision;
      } else {
        category = 'reprovado';
        decisionLabel = council.decision;
      }
    }

    return {
      student,
      classId,
      className,
      classCode,
      gradeLevel,
      subsystemCode,
      subsystemName,
      shift,
      courseName,
      academicYear: effectiveYear,
      category,
      decisionLabel,
      decisionReason: council.decisionReason,
      overallAverage: council.overallAverage,
      positivesCount: council.positivesCount,
      negativesCount: council.negativesCount,
      evaluatedSubjectsCount: council.evaluatedCount,
      totalSubjectsCount: council.totalSubjects
    };
  });
}

/**
 * Agrupa o aproveitamento escolar por Turma (inclui também turmas sem alunos matriculados).
 */
export function buildPerformanceByClassRoom(
  evaluations: StudentPerformanceEvaluation[],
  classes: ClassRoom[],
  includeRecourseAsFailed: boolean = true,
  includeEmptyClasses: boolean = true
): ClassPerformanceRow[] {
  const bucketMap = new Map<
    string,
    {
      classId: string;
      className: string;
      classCode: string;
      gradeLevel: string;
      subsystemCode: EducationSubsystemCode;
      subsystemName: string;
      shift: string;
      courseName?: string;
      academicYear: string;
      classDirectorName?: string;
      items: StudentPerformanceEvaluation[];
    }
  >();

  if (includeEmptyClasses) {
    classes.forEach((cls) => {
      bucketMap.set(cls.id, {
        classId: cls.id,
        className: cls.name,
        classCode: cls.code,
        gradeLevel: cls.gradeLevel,
        subsystemCode: cls.subsystemCode,
        subsystemName: getSubsystemDisplayName(cls.subsystemCode),
        shift: cls.shift,
        courseName: cls.courseName,
        academicYear: normalizeAcademicYear(cls.academicYear),
        classDirectorName: cls.classDirectorName,
        items: []
      });
    });
  }

  evaluations.forEach((ev) => {
    const existing = bucketMap.get(ev.classId);
    if (existing) {
      existing.items.push(ev);
    } else {
      bucketMap.set(ev.classId, {
        classId: ev.classId,
        className: ev.className,
        classCode: ev.classCode,
        gradeLevel: ev.gradeLevel,
        subsystemCode: ev.subsystemCode,
        subsystemName: ev.subsystemName,
        shift: ev.shift,
        courseName: ev.courseName,
        academicYear: ev.academicYear,
        items: [ev]
      });
    }
  });

  return Array.from(bucketMap.values())
    .map((bucket) => ({
      key: bucket.classId,
      classId: bucket.classId,
      className: bucket.className,
      classCode: bucket.classCode,
      gradeLevel: bucket.gradeLevel,
      subsystemCode: bucket.subsystemCode,
      subsystemName: bucket.subsystemName,
      shift: bucket.shift,
      courseName: bucket.courseName,
      academicYear: bucket.academicYear,
      classDirectorName: bucket.classDirectorName,
      metrics: computePerformanceMetrics(bucket.items, includeRecourseAsFailed),
      studentEvaluations: bucket.items
    }))
    .sort((a, b) => {
      const gCmp = compareGradeLevels(a.gradeLevel, b.gradeLevel);
      if (gCmp !== 0) return gCmp;
      return a.className.localeCompare(b.className, 'pt', { numeric: true, sensitivity: 'base' });
    });
}

/**
 * Agrupa o aproveitamento escolar por Classe (e Subsistema, evitando misturar classes homónimas de subsistemas distintos).
 */
export function buildPerformanceByGradeLevel(
  evaluations: StudentPerformanceEvaluation[],
  classes: ClassRoom[],
  includeRecourseAsFailed: boolean = true,
  includeEmptyGrades: boolean = true
): GradeLevelPerformanceRow[] {
  const bucketMap = new Map<
    string,
    {
      key: string;
      gradeLevel: string;
      subsystemCode: EducationSubsystemCode;
      subsystemName: string;
      classNamesSet: Set<string>;
      items: StudentPerformanceEvaluation[];
    }
  >();

  if (includeEmptyGrades) {
    classes.forEach((cls) => {
      const key = `${cls.subsystemCode}::${cls.gradeLevel.trim().toLowerCase()}`;
      const existing = bucketMap.get(key);
      if (existing) {
        existing.classNamesSet.add(cls.name);
      } else {
        bucketMap.set(key, {
          key,
          gradeLevel: cls.gradeLevel,
          subsystemCode: cls.subsystemCode,
          subsystemName: getSubsystemDisplayName(cls.subsystemCode),
          classNamesSet: new Set([cls.name]),
          items: []
        });
      }
    });
  }

  evaluations.forEach((ev) => {
    const key = `${ev.subsystemCode}::${ev.gradeLevel.trim().toLowerCase()}`;
    const existing = bucketMap.get(key);
    if (existing) {
      if (ev.className && ev.className !== 'Sem Turma') {
        existing.classNamesSet.add(ev.className);
      }
      existing.items.push(ev);
    } else {
      bucketMap.set(key, {
        key,
        gradeLevel: ev.gradeLevel,
        subsystemCode: ev.subsystemCode,
        subsystemName: ev.subsystemName,
        classNamesSet: new Set(
          ev.className && ev.className !== 'Sem Turma' ? [ev.className] : []
        ),
        items: [ev]
      });
    }
  });

  return Array.from(bucketMap.values())
    .map((bucket) => {
      const classNames = Array.from(bucket.classNamesSet).sort((a, b) =>
        a.localeCompare(b, 'pt', { numeric: true, sensitivity: 'base' })
      );
      return {
        key: bucket.key,
        gradeLevel: bucket.gradeLevel,
        subsystemCode: bucket.subsystemCode,
        subsystemName: bucket.subsystemName,
        classesCount: classNames.length,
        classNames,
        metrics: computePerformanceMetrics(bucket.items, includeRecourseAsFailed),
        studentEvaluations: bucket.items
      };
    })
    .sort((a, b) => {
      const gCmp = compareGradeLevels(a.gradeLevel, b.gradeLevel);
      if (gCmp !== 0) return gCmp;
      return a.subsystemName.localeCompare(b.subsystemName, 'pt');
    });
}

/**
 * Gera a matriz comparativa dos 3 trimestres + consolidado anual.
 */
export function buildPeriodComparison(params: {
  students: Student[];
  classes: ClassRoom[];
  grades: GradeRecord[];
  academicYear?: string;
  customSubjects?: SchoolSubject[];
  pedagogicalConfig?: PedagogicalEvaluationConfig;
  includeRecourseAsFailed?: boolean;
}): PeriodComparisonRow[] {
  const periods: AcademicPerformancePeriod[] = [
    '1_trimestre',
    '2_trimestre',
    '3_trimestre',
    'anual'
  ];

  return periods.map((period) => {
    const evals = evaluateStudentsPerformance({
      students: params.students,
      classes: params.classes,
      grades: params.grades,
      period,
      academicYear: params.academicYear,
      customSubjects: params.customSubjects,
      pedagogicalConfig: params.pedagogicalConfig
    });
    // Nos trimestres não existe exame de recurso, logo notas abaixo do critério são sempre reprovação trimestral
    const countRecourseAsFailed =
      period === 'anual' ? params.includeRecourseAsFailed ?? true : true;
    return {
      period,
      label: PERFORMANCE_PERIOD_LABELS[period].label,
      shortLabel: PERFORMANCE_PERIOD_LABELS[period].shortLabel,
      metrics: computePerformanceMetrics(evals, countRecourseAsFailed)
    };
  });
}
