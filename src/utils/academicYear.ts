/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Utilitários de Gestão Multi-Ano Lectivo, Progressão de Classes e Histórico Escolar
 */

import { ANGOLA_EDUCATION_SUBSYSTEMS } from '../data/angolaCurriculum';
import {
  AcademicYearEntry,
  AttendanceRecord,
  ClassRoom,
  EducationSubsystemCode,
  GradeRecord,
  Institution,
  Invoice,
  Student,
  StudentEnrollmentHistoryEntry
} from '../types';

export const DEFAULT_ACADEMIC_YEAR = '2026/2027';

/**
 * Normaliza a etiqueta de um ano lectivo (ex: "2026 / 2027" -> "2026/2027").
 */
export function normalizeAcademicYear(year?: string | null): string {
  if (!year) return DEFAULT_ACADEMIC_YEAR;
  const trimmed = String(year).trim();
  if (!trimmed) return DEFAULT_ACADEMIC_YEAR;
  if (trimmed.includes('/')) {
    const parts = trimmed
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]}/${parts[1]}`;
    }
  }
  return trimmed;
}

/**
 * Extrai o ano numérico inicial para ordenação cronológica.
 */
export function extractStartYear(year?: string | null): number {
  if (!year) return 0;
  const match = String(year).match(/\b(19|20|21)\d{2}\b/);
  return match ? parseInt(match[0], 10) : 0;
}

/**
 * Compara dois anos lectivos em ordem crescente (passado -> futuro).
 */
export function compareAcademicYearsAsc(a: string, b: string): number {
  const numA = extractStartYear(a);
  const numB = extractStartYear(b);
  if (numA !== numB) return numA - numB;
  return normalizeAcademicYear(a).localeCompare(normalizeAcademicYear(b));
}

/**
 * Calcula automaticamente o próximo ano lectivo a partir do ano actual.
 * Ex: "2026/2027" -> "2027/2028", "2026" -> "2027".
 */
export function getNextAcademicYearLabel(currentYear: string): string {
  const normalized = normalizeAcademicYear(currentYear);
  const slashMatch = normalized.match(/^(\d{4})\/(\d{4})$/);
  if (slashMatch) {
    const y1 = parseInt(slashMatch[1], 10);
    const y2 = parseInt(slashMatch[2], 10);
    return `${y1 + 1}/${y2 + 1}`;
  }
  const shortSlashMatch = normalized.match(/^(\d{4})\/(\d{2})$/);
  if (shortSlashMatch) {
    const y1 = parseInt(shortSlashMatch[1], 10);
    const y2 = (parseInt(shortSlashMatch[2], 10) + 1) % 100;
    return `${y1 + 1}/${String(y2).padStart(2, '0')}`;
  }
  const singleMatch = normalized.match(/^(\d{4})$/);
  if (singleMatch) {
    return String(parseInt(singleMatch[1], 10) + 1);
  }
  const start = extractStartYear(normalized);
  if (start > 0) {
    return `${start + 1}/${start + 2}`;
  }
  const nowYear = new Date().getFullYear();
  return `${nowYear}/${nowYear + 1}`;
}

/**
 * Resolve o ano lectivo activo da instituição.
 */
export function resolveActiveAcademicYear(
  institution?: Institution | null,
  classes: ClassRoom[] = [],
  students: Student[] = []
): string {
  if (institution?.activeAcademicYear?.trim()) {
    return normalizeAcademicYear(institution.activeAcademicYear);
  }

  const configuredActive = institution?.academicYears?.find((e) => e.status === 'activo');
  if (configuredActive?.year) {
    return normalizeAcademicYear(configuredActive.year);
  }

  if (institution?.id) {
    const discovered = new Set<string>();
    classes
      .filter((c) => c.institutionId === institution.id && c.academicYear)
      .forEach((c) => discovered.add(normalizeAcademicYear(c.academicYear)));
    students
      .filter((s) => s.institutionId === institution.id && s.academicYear)
      .forEach((s) => discovered.add(normalizeAcademicYear(s.academicYear)));
    if (discovered.size > 0) {
      const sorted = Array.from(discovered).sort(compareAcademicYearsAsc);
      return sorted[sorted.length - 1];
    }
  }

  return DEFAULT_ACADEMIC_YEAR;
}

/**
 * Reúne todos os anos lectivos da instituição (configurados + descobertos em turmas, alunos e histórico),
 * ordenados do mais recente para o mais antigo.
 */
export function resolveInstitutionAcademicYears(
  institution?: Institution | null,
  classes: ClassRoom[] = [],
  students: Student[] = [],
  grades: GradeRecord[] = [],
  invoices: Invoice[] = [],
  allInstitutions: Institution[] = []
): AcademicYearEntry[] {
  const map = new Map<string, AcademicYearEntry>();

  let activeYear = resolveActiveAcademicYear(institution, classes, students);
  if (!institution?.id && allInstitutions.length > 0) {
    const activeCandidates = new Set<string>();
    allInstitutions.forEach((inst) => {
      if (inst.activeAcademicYear?.trim()) {
        activeCandidates.add(normalizeAcademicYear(inst.activeAcademicYear));
      }
      (inst.academicYears || [])
        .filter((e) => e.status === 'activo' && e.year?.trim())
        .forEach((e) => activeCandidates.add(normalizeAcademicYear(e.year)));
    });
    if (activeCandidates.size > 0) {
      const sortedActives = Array.from(activeCandidates).sort(compareAcademicYearsAsc);
      activeYear = sortedActives[sortedActives.length - 1];
    }
  }

  // 1. Anos explicitamente configurados na instituição (ou na rede de instituições)
  if (institution?.id) {
    (institution.academicYears || []).forEach((entry) => {
      const key = normalizeAcademicYear(entry.year);
      map.set(key, {
        ...entry,
        year: key
      });
    });
  } else {
    allInstitutions.forEach((inst) => {
      (inst.academicYears || []).forEach((entry) => {
        if (!entry.year?.trim()) return;
        const key = normalizeAcademicYear(entry.year);
        const existing = map.get(key);
        if (!existing) {
          map.set(key, { ...entry, year: key });
        } else if (entry.status === 'activo' && existing.status !== 'activo') {
          map.set(key, { ...existing, ...entry, year: key, status: 'activo' });
        }
      });
      if (inst.activeAcademicYear?.trim()) {
        const key = normalizeAcademicYear(inst.activeAcademicYear);
        const existing = map.get(key);
        if (!existing) {
          map.set(key, { year: key, status: 'activo' });
        } else if (existing.status !== 'activo') {
          map.set(key, { ...existing, status: 'activo' });
        }
      }
    });
  }

  const ensureYear = (raw?: string | null) => {
    if (!raw || !raw.trim()) return;
    const key = normalizeAcademicYear(raw);
    if (!map.has(key)) {
      const cmp = compareAcademicYearsAsc(key, activeYear);
      map.set(key, {
        year: key,
        status: key === activeYear ? 'activo' : cmp < 0 ? 'encerrado' : 'planeado'
      });
    }
  };

  ensureYear(activeYear);

  if (institution?.id) {
    classes.forEach((c) => {
      if (c.institutionId === institution.id) ensureYear(c.academicYear);
    });
    students.forEach((s) => {
      if (s.institutionId === institution.id) {
        ensureYear(s.academicYear);
        (s.academicHistory || []).forEach((h) => ensureYear(h.academicYear));
      }
    });
    grades.forEach((g) => {
      if (g.institutionId === institution.id && g.academicYear) ensureYear(g.academicYear);
    });
    invoices.forEach((inv) => {
      if (inv.institutionId === institution.id && inv.academicYear) ensureYear(inv.academicYear);
    });
  } else {
    // Super Admin / Director Municipal / Director Provincial: agrega anos de toda a rede
    classes.forEach((c) => ensureYear(c.academicYear));
    students.forEach((s) => {
      ensureYear(s.academicYear);
      (s.academicHistory || []).forEach((h) => ensureYear(h.academicYear));
    });
    grades.forEach((g) => {
      if (g.academicYear) ensureYear(g.academicYear);
    });
    invoices.forEach((inv) => {
      if (inv.academicYear) ensureYear(inv.academicYear);
    });
  }

  // Garantir que o activeYear está coerente caso nenhum esteja marcado como activo
  const list = Array.from(map.values()).map((entry) => {
    if (entry.year === activeYear && entry.status !== 'encerrado') {
      return { ...entry, status: 'activo' as const };
    }
    return entry;
  });

  return list.sort((a, b) => compareAcademicYearsAsc(b.year, a.year));
}

/**
 * Projecta um aluno para o contexto de um ano lectivo específico.
 * - Se for o ano actual do aluno, devolve o próprio objecto Student.
 * - Se o aluno tiver registo no academicHistory para esse ano, devolve um Student projectado
 *   com a turma, classe, subsistema, curso, turno e estado daquele ano lectivo (preservando todo o histórico).
 * - Caso contrário, devolve null.
 */
export function getStudentForAcademicYear(student: Student, targetYear: string): Student | null {
  const normTarget = normalizeAcademicYear(targetYear);
  const normCurrent = normalizeAcademicYear(student.academicYear);

  if (normCurrent === normTarget) {
    return student;
  }

  const histEntry = (student.academicHistory || []).find(
    (h) => normalizeAcademicYear(h.academicYear) === normTarget
  );

  if (!histEntry) {
    return null;
  }

  return {
    ...student,
    academicYear: histEntry.academicYear,
    classId: histEntry.classId,
    className: histEntry.className,
    subsystemCode: histEntry.subsystemCode,
    gradeLevel: histEntry.gradeLevel,
    courseName: histEntry.courseName,
    shift: histEntry.shift,
    processNumber: histEntry.processNumber || student.processNumber,
    academicStatus: histEntry.academicStatus,
    enrollmentFeePaid: histEntry.enrollmentFeePaid ?? student.enrollmentFeePaid,
    enrollmentReceiptNumber: histEntry.enrollmentReceiptNumber,
    enrollmentAmountAoa: histEntry.enrollmentAmountAoa
  };
}

/**
 * Verifica se o aluno já possui registo histórico de transição para um ano lectivo de origem.
 */
export function getStudentHistoryEntryForYear(
  student: Student,
  academicYear: string
): StudentEnrollmentHistoryEntry | undefined {
  const norm = normalizeAcademicYear(academicYear);
  return (student.academicHistory || []).find(
    (h) => normalizeAcademicYear(h.academicYear) === norm
  );
}

/**
 * Verifica se um registo de nota pertence a uma turma e/ou ano lectivo específico.
 * Mantém compatibilidade com registos legados sem campo `academicYear`.
 */
export function matchesGradeForYearAndClass(
  grade: GradeRecord,
  options: {
    classId?: string;
    academicYear?: string;
    classYearMap?: Map<string, string>;
  }
): boolean {
  const { classId, academicYear, classYearMap } = options;

  if (academicYear) {
    const normTarget = normalizeAcademicYear(academicYear);
    const resolvedGradeYear = grade.academicYear
      ? normalizeAcademicYear(grade.academicYear)
      : classYearMap?.get(grade.classId)
      ? normalizeAcademicYear(classYearMap.get(grade.classId))
      : undefined;

    if (resolvedGradeYear && resolvedGradeYear !== normTarget) {
      return false;
    }
  }

  if (classId && grade.classId) {
    if (grade.classId !== classId) {
      // Se a nota pertence explicitamente a outra turma do mesmo ou de outro ano, não misturar
      return false;
    }
  }

  return true;
}

/**
 * Infere o ano lectivo de uma factura (Invoice).
 */
export function resolveInvoiceAcademicYear(
  invoice: Invoice,
  fallbackYear?: string
): string | undefined {
  if (invoice.academicYear?.trim()) {
    return normalizeAcademicYear(invoice.academicYear);
  }
  const refMatch = `${invoice.monthReference || ''} ${invoice.description || ''}`.match(
    /\b((?:19|20|21)\d{2})\s*\/\s*((?:19|20|21)\d{2})\b/
  );
  if (refMatch) {
    return `${refMatch[1]}/${refMatch[2]}`;
  }
  return fallbackYear ? normalizeAcademicYear(fallbackYear) : undefined;
}

/**
 * Infere o ano lectivo de um registo de frequência (AttendanceRecord).
 */
export function resolveAttendanceAcademicYear(
  record: AttendanceRecord,
  classYearMap?: Map<string, string>,
  fallbackYear?: string
): string | undefined {
  if (record.academicYear?.trim()) {
    return normalizeAcademicYear(record.academicYear);
  }
  const fromClass = record.classId ? classYearMap?.get(record.classId) : undefined;
  if (fromClass) {
    return normalizeAcademicYear(fromClass);
  }
  return fallbackYear ? normalizeAcademicYear(fallbackYear) : undefined;
}

export interface GradeProgressionResult {
  nextSubsystemCode: EducationSubsystemCode;
  nextGradeLevel: string | null;
  isTerminal: boolean;
  isCycleTransition: boolean;
  reason: string;
}

/**
 * Calcula a progressão oficial de classe/ano no sistema educativo angolano (INIDE/MED/MESCTI).
 */
export function getNextGradeProgression(
  subsystemCode: EducationSubsystemCode,
  currentGradeLevel: string,
  institutionSubsystems: EducationSubsystemCode[] = []
): GradeProgressionResult {
  const hasSub = (code: EducationSubsystemCode) => institutionSubsystems.includes(code);

  // Casos especiais para Educação de Adultos (duas trilhas: Etapas e Módulos)
  if (subsystemCode === 'adultos') {
    const g = currentGradeLevel.trim();
    if (/^alfabetiza/i.test(g)) {
      return {
        nextSubsystemCode: 'adultos',
        nextGradeLevel: 'Etapa 1',
        isTerminal: false,
        isCycleTransition: false,
        reason: 'Progressão na Educação de Adultos (EJA).'
      };
    }
    if (/etapa\s*1\b/i.test(g)) {
      return {
        nextSubsystemCode: 'adultos',
        nextGradeLevel: 'Etapa 2',
        isTerminal: false,
        isCycleTransition: false,
        reason: 'Progressão na Educação de Adultos (EJA).'
      };
    }
    if (/etapa\s*2\b/i.test(g)) {
      return {
        nextSubsystemCode: 'adultos',
        nextGradeLevel: 'Etapa 3',
        isTerminal: false,
        isCycleTransition: false,
        reason: 'Progressão na Educação de Adultos (EJA).'
      };
    }
    if (/m[óo]dulo\s*(?:i\b|1\b)/i.test(g)) {
      return {
        nextSubsystemCode: 'adultos',
        nextGradeLevel: 'Módulo II (Equiv. 3.ª e 4.ª Classe)',
        isTerminal: false,
        isCycleTransition: false,
        reason: 'Progressão modular EJA.'
      };
    }
    if (/m[óo]dulo\s*(?:ii\b|2\b)/i.test(g)) {
      return {
        nextSubsystemCode: 'adultos',
        nextGradeLevel: 'Módulo III (Equiv. 5.ª e 6.ª Classe)',
        isTerminal: false,
        isCycleTransition: false,
        reason: 'Progressão modular EJA.'
      };
    }
    if (/etapa\s*3\b|m[óo]dulo\s*(?:iii\b|3\b)/i.test(g)) {
      return {
        nextSubsystemCode: 'adultos',
        nextGradeLevel: 'Secundário de Adultos (Ciclos I e II)',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Conclusão do Primário de Adultos — transição para Secundário de Adultos.'
      };
    }
    return {
      nextSubsystemCode: 'adultos',
      nextGradeLevel: null,
      isTerminal: true,
      isCycleTransition: false,
      reason: 'Conclusão do ciclo de Educação de Adultos.'
    };
  }

  const sub = ANGOLA_EDUCATION_SUBSYSTEMS.find((s) => s.code === subsystemCode);
  const grades = sub?.gradesOrYears || [];
  const idx = grades.findIndex(
    (gr) => gr.trim().toLowerCase() === currentGradeLevel.trim().toLowerCase()
  );

  if (idx >= 0 && idx < grades.length - 1) {
    return {
      nextSubsystemCode: subsystemCode,
      nextGradeLevel: grades[idx + 1],
      isTerminal: false,
      isCycleTransition: false,
      reason: `Progressão regular para ${grades[idx + 1]}.`
    };
  }

  // Fallback numérico caso a classe tenha formato customizado (ex: "2ª Classe" sem ponto)
  const numMatch = currentGradeLevel.match(/(\d+)/);
  if (idx === -1 && numMatch) {
    const n = parseInt(numMatch[1], 10);
    if (subsystemCode === 'primario_geral' && n >= 1 && n < 6) {
      return {
        nextSubsystemCode: 'primario_geral',
        nextGradeLevel: `${n + 1}.ª Classe`,
        isTerminal: false,
        isCycleTransition: false,
        reason: `Progressão regular para ${n + 1}.ª Classe.`
      };
    }
    if ((subsystemCode === 'secundario_geral_1' || subsystemCode === 'tecnico_1') && n >= 7 && n < 9) {
      return {
        nextSubsystemCode: subsystemCode,
        nextGradeLevel: `${n + 1}.ª Classe`,
        isTerminal: false,
        isCycleTransition: false,
        reason: `Progressão regular para ${n + 1}.ª Classe.`
      };
    }
    if (subsystemCode === 'secundario_geral_2' && n >= 10 && n < 12) {
      return {
        nextSubsystemCode: 'secundario_geral_2',
        nextGradeLevel: `${n + 1}.ª Classe`,
        isTerminal: false,
        isCycleTransition: false,
        reason: `Progressão regular para ${n + 1}.ª Classe.`
      };
    }
    if ((subsystemCode === 'tecnico_2' || subsystemCode === 'pedagogico') && n >= 10 && n < 13) {
      return {
        nextSubsystemCode: subsystemCode,
        nextGradeLevel: `${n + 1}.ª Classe`,
        isTerminal: false,
        isCycleTransition: false,
        reason: `Progressão regular para ${n + 1}.ª Classe.`
      };
    }
  }

  // Transições entre ciclos dentro de complexos escolares (se a escola oferecer o ciclo seguinte)
  if (subsystemCode === 'centro_infantil') {
    if (hasSub('pre_escolar')) {
      return {
        nextSubsystemCode: 'pre_escolar',
        nextGradeLevel: 'Classe de Iniciação (5 anos)',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Transição de ciclo: Centro Infantil → Classe de Iniciação.'
      };
    }
    if (hasSub('primario_geral')) {
      return {
        nextSubsystemCode: 'primario_geral',
        nextGradeLevel: '1.ª Classe',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Transição de ciclo: Centro Infantil → 1.ª Classe do Ensino Primário.'
      };
    }
  }

  if (subsystemCode === 'pre_escolar' && hasSub('primario_geral')) {
    return {
      nextSubsystemCode: 'primario_geral',
      nextGradeLevel: '1.ª Classe',
      isTerminal: false,
      isCycleTransition: true,
      reason: 'Transição de ciclo: Pré-Escolar → 1.ª Classe do Ensino Primário.'
    };
  }

  if (subsystemCode === 'primario_geral') {
    if (hasSub('secundario_geral_1')) {
      return {
        nextSubsystemCode: 'secundario_geral_1',
        nextGradeLevel: '7.ª Classe',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Conclusão do Primário — transição para 7.ª Classe (I Ciclo Secundário).'
      };
    }
    if (hasSub('tecnico_1')) {
      return {
        nextSubsystemCode: 'tecnico_1',
        nextGradeLevel: '7.ª Classe',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Conclusão do Primário — transição para 7.ª Classe (Técnico I Ciclo).'
      };
    }
  }

  if (subsystemCode === 'secundario_geral_1') {
    if (hasSub('secundario_geral_2')) {
      return {
        nextSubsystemCode: 'secundario_geral_2',
        nextGradeLevel: '10.ª Classe',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Conclusão do I Ciclo — transição para 10.ª Classe (II Ciclo Liceu).'
      };
    }
    if (hasSub('tecnico_2')) {
      return {
        nextSubsystemCode: 'tecnico_2',
        nextGradeLevel: '10.ª Classe',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Conclusão do I Ciclo — transição para 10.ª Classe (Técnico Médio).'
      };
    }
    if (hasSub('pedagogico')) {
      return {
        nextSubsystemCode: 'pedagogico',
        nextGradeLevel: '10.ª Classe',
        isTerminal: false,
        isCycleTransition: true,
        reason: 'Conclusão do I Ciclo — transição para 10.ª Classe (Magistério).'
      };
    }
  }

  if (subsystemCode === 'tecnico_1' && hasSub('tecnico_2')) {
    return {
      nextSubsystemCode: 'tecnico_2',
      nextGradeLevel: '10.ª Classe',
      isTerminal: false,
      isCycleTransition: true,
      reason: 'Conclusão do Técnico I Ciclo — transição para 10.ª Classe (Técnico Médio).'
    };
  }

  return {
    nextSubsystemCode: subsystemCode,
    nextGradeLevel: null,
    isTerminal: true,
    isCycleTransition: false,
    reason: `Classe terminal do subsistema (${currentGradeLevel}) — apto para conclusão/diploma.`
  };
}

/**
 * Gera um nome inteligente para a turma de destino no novo ano lectivo.
 * Ex: ("7.ª Classe - Turma A", "8.ª Classe") -> "8.ª Classe - Turma A"
 *     ("10.ª INF A", "11.ª Classe") -> "11.ª INF A"
 */
export function buildTargetClassName(
  sourceClass: ClassRoom | undefined,
  targetGradeLevel: string,
  sectionFallback = 'A'
): string {
  if (!sourceClass) {
    return `${targetGradeLevel} - Turma ${sectionFallback}`;
  }
  const srcName = sourceClass.name.trim();
  const srcGrade = sourceClass.gradeLevel.trim();

  if (srcGrade.toLowerCase() === targetGradeLevel.trim().toLowerCase()) {
    return srcName;
  }

  if (srcName.toLowerCase().includes(srcGrade.toLowerCase())) {
    const escaped = srcGrade.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return srcName.replace(new RegExp(escaped, 'i'), targetGradeLevel);
  }

  const srcNum = srcGrade.match(/(\d+)/)?.[1];
  const tgtNum = targetGradeLevel.match(/(\d+)/)?.[1];
  if (srcNum && tgtNum) {
    const numRegex = new RegExp(`\\b${srcNum}(\\s*[.º°ªa]?)`, 'i');
    if (numRegex.test(srcName)) {
      return srcName.replace(numRegex, `${tgtNum}$1`);
    }
  }

  // Extrair sufixo de letra/turma (ex: "Turma A", "B", "M1")
  const suffixMatch = srcName.match(/(?:turma\s*)?([A-Z]\d?)$/i);
  const letter = suffixMatch ? suffixMatch[1].toUpperCase() : sectionFallback;
  return `${targetGradeLevel} - Turma ${letter}`;
}

/**
 * Gera um código único legível para uma turma no novo ano lectivo.
 */
export function buildTargetClassCode(
  sourceClass: ClassRoom | undefined,
  targetGradeLevel: string,
  targetYear: string,
  existingCodes: Set<string>
): string {
  const yearSuffix = String(extractStartYear(targetYear) || new Date().getFullYear()).slice(-2);
  const tgtNum = targetGradeLevel.match(/(\d+)/)?.[1];
  const basePrefix = sourceClass
    ? sourceClass.code
        .replace(/[-_]\d{2,4}$/, '')
        .replace(/\d+/, (m) => (tgtNum && sourceClass.gradeLevel.includes(m) ? tgtNum : m))
    : `T${tgtNum || 'G'}A`;

  let candidate = `${basePrefix.toUpperCase().slice(0, 12)}-${yearSuffix}`;
  let counter = 2;
  while (existingCodes.has(candidate.toUpperCase())) {
    candidate = `${basePrefix.toUpperCase().slice(0, 10)}-${yearSuffix}-${counter}`;
    counter += 1;
  }
  return candidate;
}
