/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Mapa Oficial de Aproveitamento Escolar (Trimestral, Anual, por Turma e por Classe)
 * Indicadores: Total_Matriculados, Avaliados, Aprovados, Reprovados, Desistentes, Transferidos,
 * Taxa_Aprovacao, Taxa_Reprovacao e Taxa_Abandono.
 */

import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Users,
  CheckCircle2,
  XCircle,
  UserMinus,
  ArrowRightLeft,
  ClipboardCheck,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  School,
  Layers,
  BarChart3,
  FileSpreadsheet,
  Download,
  Search,
  Eye,
  X,
  Info,
  RotateCcw,
  Calendar
} from 'lucide-react';
import {
  ClassRoom,
  GradeRecord,
  Institution,
  SchoolSubject,
  Student
} from '../../types';
import {
  AcademicPerformanceMetrics,
  AcademicPerformancePeriod,
  ClassPerformanceRow,
  GradeLevelPerformanceRow,
  PERFORMANCE_PERIOD_LABELS,
  StudentPerformanceCategory,
  StudentPerformanceEvaluation,
  buildPerformanceByClassRoom,
  buildPerformanceByGradeLevel,
  buildPeriodComparison,
  compareGradeLevels,
  computePerformanceMetrics,
  evaluateStudentsPerformance,
  formatPercentPT,
  getSubsystemDisplayName
} from '../../utils/academicPerformance';
import { formatAngolaDate } from '../../utils/currency';
import { DocumentExportBar } from '../common/DocumentExportBar';
import {
  OfficialDocumentHeader,
  loadDocumentHeaderConfig
} from '../common/OfficialDocumentHeader';

export type PerformanceViewMode = 'by_class' | 'by_grade' | 'comparison';

interface AcademicPerformancePanelProps {
  currentInstitution: Institution | null;
  students: Student[];
  classes: ClassRoom[];
  grades: GradeRecord[];
  academicYear?: string;
  customSubjects?: SchoolSubject[];
}

interface DrilldownState {
  title: string;
  subtitle: string;
  metrics: AcademicPerformanceMetrics;
  evaluations: StudentPerformanceEvaluation[];
}

const PERIOD_ORDER: AcademicPerformancePeriod[] = [
  '1_trimestre',
  '2_trimestre',
  '3_trimestre',
  'anual'
];

export const AcademicPerformancePanel: React.FC<AcademicPerformancePanelProps> = ({
  currentInstitution,
  students,
  classes,
  grades,
  academicYear,
  customSubjects
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState<AcademicPerformancePeriod>('anual');
  const [viewMode, setViewMode] = useState<PerformanceViewMode>('by_class');
  const [subsystemFilter, setSubsystemFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [shiftFilter, setShiftFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showGenderSplit, setShowGenderSplit] = useState<boolean>(false);
  const [includeRecourseAsFailed, setIncludeRecourseAsFailed] = useState<boolean>(true);
  const [comparisonGrouping, setComparisonGrouping] = useState<'by_class' | 'by_grade'>('by_grade');
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);
  const [drilldownFilter, setDrilldownFilter] = useState<'all' | StudentPerformanceCategory>('all');
  const [drilldownSearch, setDrilldownSearch] = useState<string>('');

  const printableRef = useRef<HTMLDivElement>(null);

  const effectiveAcademicYear =
    academicYear ||
    currentInstitution?.activeAcademicYear ||
    classes[0]?.academicYear ||
    students[0]?.academicYear ||
    '2026/2027';

  // Nos trimestres (1.º, 2.º, 3.º) não existe época de recurso; no anual respeita o selector
  const effectiveIncludeRecourseAsFailed =
    selectedPeriod === 'anual' ? includeRecourseAsFailed : true;

  // Opções de filtros em cascata
  const availableSubsystems = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => {
      if (c.subsystemCode) set.add(c.subsystemCode);
    });
    students.forEach((s) => {
      if (s.subsystemCode) set.add(s.subsystemCode);
    });
    return Array.from(set)
      .map((code) => ({ code, label: getSubsystemDisplayName(code) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt'));
  }, [classes, students]);

  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => {
      if (subsystemFilter !== 'all' && c.subsystemCode !== subsystemFilter) return;
      if (c.gradeLevel) set.add(c.gradeLevel);
    });
    students.forEach((s) => {
      if (subsystemFilter !== 'all' && s.subsystemCode !== subsystemFilter) return;
      if (s.gradeLevel) set.add(s.gradeLevel);
    });
    return Array.from(set).sort(compareGradeLevels);
  }, [classes, students, subsystemFilter]);

  const availableClasses = useMemo(() => {
    return classes
      .filter((c) => {
        if (subsystemFilter !== 'all' && c.subsystemCode !== subsystemFilter) return false;
        if (gradeFilter !== 'all' && c.gradeLevel !== gradeFilter) return false;
        if (shiftFilter !== 'all' && c.shift !== shiftFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const gCmp = compareGradeLevels(a.gradeLevel, b.gradeLevel);
        if (gCmp !== 0) return gCmp;
        return a.name.localeCompare(b.name, 'pt', { numeric: true, sensitivity: 'base' });
      });
  }, [classes, subsystemFilter, gradeFilter, shiftFilter]);

  const availableShifts = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => c.shift && set.add(c.shift));
    students.forEach((s) => s.shift && set.add(s.shift));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [classes, students]);

  // Subconjunto filtrado de turmas e alunos
  const classMap = useMemo(() => {
    const map = new Map<string, ClassRoom>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return classes.filter((c) => {
      if (subsystemFilter !== 'all' && c.subsystemCode !== subsystemFilter) return false;
      if (gradeFilter !== 'all' && c.gradeLevel !== gradeFilter) return false;
      if (classFilter !== 'all' && c.id !== classFilter) return false;
      if (shiftFilter !== 'all' && c.shift !== shiftFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.code} ${c.gradeLevel} ${c.courseName || ''} ${c.shift} ${getSubsystemDisplayName(c.subsystemCode)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classes, subsystemFilter, gradeFilter, classFilter, shiftFilter, searchTerm]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      const cls = classMap.get(s.classId);
      const subCode = cls?.subsystemCode || s.subsystemCode;
      const gLevel = cls?.gradeLevel || s.gradeLevel;
      const shift = cls?.shift || s.shift;
      const cName = cls?.name || s.className || '';
      const cCode = cls?.code || '';
      const course = cls?.courseName || s.courseName || '';

      if (subsystemFilter !== 'all' && subCode !== subsystemFilter) return false;
      if (gradeFilter !== 'all' && gLevel !== gradeFilter) return false;
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (shiftFilter !== 'all' && shift !== shiftFilter) return false;
      if (q) {
        const hay = `${cName} ${cCode} ${gLevel} ${course} ${shift} ${getSubsystemDisplayName(subCode)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, classMap, subsystemFilter, gradeFilter, classFilter, shiftFilter, searchTerm]);

  const hasActiveFilters =
    subsystemFilter !== 'all' ||
    gradeFilter !== 'all' ||
    classFilter !== 'all' ||
    shiftFilter !== 'all' ||
    searchTerm.trim().length > 0;

  const resetFilters = () => {
    setSubsystemFilter('all');
    setGradeFilter('all');
    setClassFilter('all');
    setShiftFilter('all');
    setSearchTerm('');
  };

  // Avaliações individuais do período seleccionado
  const currentEvaluations = useMemo(
    () =>
      evaluateStudentsPerformance({
        students: filteredStudents,
        classes: filteredClasses,
        grades,
        period: selectedPeriod,
        academicYear: effectiveAcademicYear,
        customSubjects,
        pedagogicalConfig: currentInstitution?.pedagogicalConfig
      }),
    [
      filteredStudents,
      filteredClasses,
      grades,
      selectedPeriod,
      effectiveAcademicYear,
      customSubjects,
      currentInstitution?.pedagogicalConfig
    ]
  );

  // Totais gerais do período seleccionado
  const overallMetrics = useMemo(
    () => computePerformanceMetrics(currentEvaluations, effectiveIncludeRecourseAsFailed),
    [currentEvaluations, effectiveIncludeRecourseAsFailed]
  );

  // Linhas por Turma
  const classRows = useMemo<ClassPerformanceRow[]>(
    () =>
      buildPerformanceByClassRoom(
        currentEvaluations,
        filteredClasses,
        effectiveIncludeRecourseAsFailed,
        true
      ),
    [currentEvaluations, filteredClasses, effectiveIncludeRecourseAsFailed]
  );

  // Linhas por Classe
  const gradeRows = useMemo<GradeLevelPerformanceRow[]>(
    () =>
      buildPerformanceByGradeLevel(
        currentEvaluations,
        filteredClasses,
        effectiveIncludeRecourseAsFailed,
        true
      ),
    [currentEvaluations, filteredClasses, effectiveIncludeRecourseAsFailed]
  );

  // Comparativo dos 4 períodos (1.º, 2.º, 3.º Trimestre e Anual)
  const periodComparison = useMemo(
    () =>
      buildPeriodComparison({
        students: filteredStudents,
        classes: filteredClasses,
        grades,
        academicYear: effectiveAcademicYear,
        customSubjects,
        pedagogicalConfig: currentInstitution?.pedagogicalConfig,
        includeRecourseAsFailed
      }),
    [
      filteredStudents,
      filteredClasses,
      grades,
      effectiveAcademicYear,
      customSubjects,
      currentInstitution?.pedagogicalConfig,
      includeRecourseAsFailed
    ]
  );

  // Matriz comparativa detalhada (por Turma ou por Classe × 4 Períodos)
  const comparativeMatrix = useMemo(() => {
    if (viewMode !== 'comparison') return [];

    const evalsByPeriod: Record<AcademicPerformancePeriod, StudentPerformanceEvaluation[]> = {
      '1_trimestre': evaluateStudentsPerformance({
        students: filteredStudents,
        classes: filteredClasses,
        grades,
        period: '1_trimestre',
        academicYear: effectiveAcademicYear,
        customSubjects,
        pedagogicalConfig: currentInstitution?.pedagogicalConfig
      }),
      '2_trimestre': evaluateStudentsPerformance({
        students: filteredStudents,
        classes: filteredClasses,
        grades,
        period: '2_trimestre',
        academicYear: effectiveAcademicYear,
        customSubjects,
        pedagogicalConfig: currentInstitution?.pedagogicalConfig
      }),
      '3_trimestre': evaluateStudentsPerformance({
        students: filteredStudents,
        classes: filteredClasses,
        grades,
        period: '3_trimestre',
        academicYear: effectiveAcademicYear,
        customSubjects,
        pedagogicalConfig: currentInstitution?.pedagogicalConfig
      }),
      anual: evaluateStudentsPerformance({
        students: filteredStudents,
        classes: filteredClasses,
        grades,
        period: 'anual',
        academicYear: effectiveAcademicYear,
        customSubjects,
        pedagogicalConfig: currentInstitution?.pedagogicalConfig
      })
    };

    if (comparisonGrouping === 'by_class') {
      const r1 = buildPerformanceByClassRoom(evalsByPeriod['1_trimestre'], filteredClasses, true, true);
      const r2 = buildPerformanceByClassRoom(evalsByPeriod['2_trimestre'], filteredClasses, true, true);
      const r3 = buildPerformanceByClassRoom(evalsByPeriod['3_trimestre'], filteredClasses, true, true);
      const ra = buildPerformanceByClassRoom(
        evalsByPeriod.anual,
        filteredClasses,
        includeRecourseAsFailed,
        true
      );
      const m1 = new Map(r1.map((r) => [r.key, r.metrics]));
      const m2 = new Map(r2.map((r) => [r.key, r.metrics]));
      const m3 = new Map(r3.map((r) => [r.key, r.metrics]));
      return ra.map((row) => ({
        key: row.key,
        title: row.className,
        subtitle: `${row.gradeLevel} · ${row.shift}`,
        totalMatriculados: row.metrics.Total_Matriculados,
        desistentes: row.metrics.Desistentes,
        transferidos: row.metrics.Transferidos,
        taxaAbandono: row.metrics.Taxa_Abandono,
        periods: {
          '1_trimestre': m1.get(row.key) || row.metrics,
          '2_trimestre': m2.get(row.key) || row.metrics,
          '3_trimestre': m3.get(row.key) || row.metrics,
          anual: row.metrics
        }
      }));
    }

    const g1 = buildPerformanceByGradeLevel(evalsByPeriod['1_trimestre'], filteredClasses, true, true);
    const g2 = buildPerformanceByGradeLevel(evalsByPeriod['2_trimestre'], filteredClasses, true, true);
    const g3 = buildPerformanceByGradeLevel(evalsByPeriod['3_trimestre'], filteredClasses, true, true);
    const ga = buildPerformanceByGradeLevel(
      evalsByPeriod.anual,
      filteredClasses,
      includeRecourseAsFailed,
      true
    );
    const m1 = new Map(g1.map((r) => [r.key, r.metrics]));
    const m2 = new Map(g2.map((r) => [r.key, r.metrics]));
    const m3 = new Map(g3.map((r) => [r.key, r.metrics]));
    return ga.map((row) => ({
      key: row.key,
      title: row.gradeLevel,
      subtitle: `${row.subsystemName} · ${row.classesCount} turma(s)`,
      totalMatriculados: row.metrics.Total_Matriculados,
      desistentes: row.metrics.Desistentes,
      transferidos: row.metrics.Transferidos,
      taxaAbandono: row.metrics.Taxa_Abandono,
      periods: {
        '1_trimestre': m1.get(row.key) || row.metrics,
        '2_trimestre': m2.get(row.key) || row.metrics,
        '3_trimestre': m3.get(row.key) || row.metrics,
        anual: row.metrics
      }
    }));
  }, [
    viewMode,
    comparisonGrouping,
    filteredStudents,
    filteredClasses,
    grades,
    effectiveAcademicYear,
    customSubjects,
    currentInstitution?.pedagogicalConfig,
    includeRecourseAsFailed
  ]);

  const showSeparateRecourseCol =
    selectedPeriod === 'anual' && !includeRecourseAsFailed && overallMetrics.emRecurso > 0;

  // Exportação CSV oficial com nomes exactos dos 9 indicadores
  const handleExportCsv = () => {
    const periodLabel = PERFORMANCE_PERIOD_LABELS[selectedPeriod].label;
    const headerLines: string[] = [];
    if (currentInstitution) {
      const h = loadDocumentHeaderConfig(currentInstitution);
      headerLines.push(`"${h.line1.toUpperCase()} - ${h.line2.toUpperCase()}"`);
      headerLines.push(`"${h.line5}"`);
    }
    headerLines.push(
      `"MAPA OFICIAL DE APROVEITAMENTO ESCOLAR | ANO LECTIVO: ${effectiveAcademicYear} | PERÍODO: ${periodLabel.toUpperCase()}"`
    );

    const metricCols = [
      'Total_Matriculados',
      'Avaliados',
      'Aprovados',
      'Reprovados',
      ...(showSeparateRecourseCol ? ['Recurso'] : []),
      'Desistentes',
      'Transferidos',
      'Taxa_Aprovacao',
      'Taxa_Reprovacao',
      'Taxa_Abandono'
    ];

    const formatMetricValues = (m: AcademicPerformanceMetrics) => [
      m.Total_Matriculados,
      m.Avaliados,
      m.Aprovados,
      m.Reprovados,
      ...(showSeparateRecourseCol ? [m.emRecurso] : []),
      m.Desistentes,
      m.Transferidos,
      `"${formatPercentPT(m.Taxa_Aprovacao)}"`,
      `"${formatPercentPT(m.Taxa_Reprovacao)}"`,
      `"${formatPercentPT(m.Taxa_Abandono)}"`
    ];

    let cols: string[] = [];
    let dataLines: string[] = [];

    if (viewMode === 'comparison') {
      cols = ['Periodo', 'Ano_Lectivo', ...metricCols];
      dataLines = periodComparison.map((p) =>
        [`"${p.label}"`, `"${effectiveAcademicYear}"`, ...formatMetricValues(p.metrics)].join(';')
      );
    } else if (viewMode === 'by_grade') {
      cols = ['Classe', 'Subsistema', 'Turmas', ...metricCols];
      dataLines = [
        ...gradeRows.map((r) =>
          [
            `"${r.gradeLevel}"`,
            `"${r.subsystemName}"`,
            r.classesCount,
            ...formatMetricValues(r.metrics)
          ].join(';')
        ),
        [`"TOTAL GERAL"`, `""`, filteredClasses.length, ...formatMetricValues(overallMetrics)].join(
          ';'
        )
      ];
    } else {
      cols = ['Turma', 'Codigo', 'Classe', 'Subsistema', 'Turno', ...metricCols];
      dataLines = [
        ...classRows.map((r) =>
          [
            `"${r.className}"`,
            `"${r.classCode}"`,
            `"${r.gradeLevel}"`,
            `"${r.subsystemName}"`,
            `"${r.shift}"`,
            ...formatMetricValues(r.metrics)
          ].join(';')
        ),
        [
          `"TOTAL GERAL"`,
          `""`,
          `""`,
          `""`,
          `""`,
          ...formatMetricValues(overallMetrics)
        ].join(';')
      ];
    }

    const csv = [...headerLines, cols.join(';'), ...dataLines].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeYear = effectiveAcademicYear.replace(/\//g, '-');
    a.download = `Aproveitamento_Escolar_${selectedPeriod}_${viewMode}_${safeYear}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Exportação Excel (.xlsx) multi-folha completa
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // Folha 1: Resumo por Trimestre e Anual
    const resumoData = periodComparison.map((p) => ({
      Periodo: p.label,
      Ano_Lectivo: effectiveAcademicYear,
      Total_Matriculados: p.metrics.Total_Matriculados,
      Avaliados: p.metrics.Avaliados,
      Aprovados: p.metrics.Aprovados,
      Reprovados: p.metrics.Reprovados,
      Em_Recurso: p.metrics.emRecurso,
      Sem_Notas: p.metrics.naoAvaliados,
      Desistentes: p.metrics.Desistentes,
      Transferidos: p.metrics.Transferidos,
      Taxa_Aprovacao: `${p.metrics.Taxa_Aprovacao.toFixed(1)}%`,
      Taxa_Reprovacao: `${p.metrics.Taxa_Reprovacao.toFixed(1)}%`,
      Taxa_Abandono: `${p.metrics.Taxa_Abandono.toFixed(1)}%`,
      Media_Geral: p.metrics.mediaGeral ?? ''
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumoData), 'Trimestres_e_Anual');

    // Folha 2: Por Turma (período seleccionado)
    const turmaData = [
      ...classRows.map((r) => ({
        Periodo: PERFORMANCE_PERIOD_LABELS[selectedPeriod].label,
        Turma: r.className,
        Codigo: r.classCode,
        Classe: r.gradeLevel,
        Subsistema: r.subsystemName,
        Turno: r.shift,
        Total_Matriculados: r.metrics.Total_Matriculados,
        Matriculados_M: r.metrics.masculino.Total_Matriculados,
        Matriculados_F: r.metrics.feminino.Total_Matriculados,
        Avaliados: r.metrics.Avaliados,
        Aprovados: r.metrics.Aprovados,
        Reprovados: r.metrics.Reprovados,
        Em_Recurso: r.metrics.emRecurso,
        Desistentes: r.metrics.Desistentes,
        Transferidos: r.metrics.Transferidos,
        Taxa_Aprovacao: `${r.metrics.Taxa_Aprovacao.toFixed(1)}%`,
        Taxa_Reprovacao: `${r.metrics.Taxa_Reprovacao.toFixed(1)}%`,
        Taxa_Abandono: `${r.metrics.Taxa_Abandono.toFixed(1)}%`,
        Media_Geral: r.metrics.mediaGeral ?? ''
      })),
      {
        Periodo: PERFORMANCE_PERIOD_LABELS[selectedPeriod].label,
        Turma: 'TOTAL GERAL',
        Codigo: '',
        Classe: '',
        Subsistema: '',
        Turno: '',
        Total_Matriculados: overallMetrics.Total_Matriculados,
        Matriculados_M: overallMetrics.masculino.Total_Matriculados,
        Matriculados_F: overallMetrics.feminino.Total_Matriculados,
        Avaliados: overallMetrics.Avaliados,
        Aprovados: overallMetrics.Aprovados,
        Reprovados: overallMetrics.Reprovados,
        Em_Recurso: overallMetrics.emRecurso,
        Desistentes: overallMetrics.Desistentes,
        Transferidos: overallMetrics.Transferidos,
        Taxa_Aprovacao: `${overallMetrics.Taxa_Aprovacao.toFixed(1)}%`,
        Taxa_Reprovacao: `${overallMetrics.Taxa_Reprovacao.toFixed(1)}%`,
        Taxa_Abandono: `${overallMetrics.Taxa_Abandono.toFixed(1)}%`,
        Media_Geral: overallMetrics.mediaGeral ?? ''
      }
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(turmaData), 'Por_Turma');

    // Folha 3: Por Classe (período seleccionado)
    const classeData = [
      ...gradeRows.map((r) => ({
        Periodo: PERFORMANCE_PERIOD_LABELS[selectedPeriod].label,
        Classe: r.gradeLevel,
        Subsistema: r.subsystemName,
        N_Turmas: r.classesCount,
        Total_Matriculados: r.metrics.Total_Matriculados,
        Matriculados_M: r.metrics.masculino.Total_Matriculados,
        Matriculados_F: r.metrics.feminino.Total_Matriculados,
        Avaliados: r.metrics.Avaliados,
        Aprovados: r.metrics.Aprovados,
        Reprovados: r.metrics.Reprovados,
        Em_Recurso: r.metrics.emRecurso,
        Desistentes: r.metrics.Desistentes,
        Transferidos: r.metrics.Transferidos,
        Taxa_Aprovacao: `${r.metrics.Taxa_Aprovacao.toFixed(1)}%`,
        Taxa_Reprovacao: `${r.metrics.Taxa_Reprovacao.toFixed(1)}%`,
        Taxa_Abandono: `${r.metrics.Taxa_Abandono.toFixed(1)}%`,
        Media_Geral: r.metrics.mediaGeral ?? ''
      })),
      {
        Periodo: PERFORMANCE_PERIOD_LABELS[selectedPeriod].label,
        Classe: 'TOTAL GERAL',
        Subsistema: '',
        N_Turmas: filteredClasses.length,
        Total_Matriculados: overallMetrics.Total_Matriculados,
        Matriculados_M: overallMetrics.masculino.Total_Matriculados,
        Matriculados_F: overallMetrics.feminino.Total_Matriculados,
        Avaliados: overallMetrics.Avaliados,
        Aprovados: overallMetrics.Aprovados,
        Reprovados: overallMetrics.Reprovados,
        Em_Recurso: overallMetrics.emRecurso,
        Desistentes: overallMetrics.Desistentes,
        Transferidos: overallMetrics.Transferidos,
        Taxa_Aprovacao: `${overallMetrics.Taxa_Aprovacao.toFixed(1)}%`,
        Taxa_Reprovacao: `${overallMetrics.Taxa_Reprovacao.toFixed(1)}%`,
        Taxa_Abandono: `${overallMetrics.Taxa_Abandono.toFixed(1)}%`,
        Media_Geral: overallMetrics.mediaGeral ?? ''
      }
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(classeData), 'Por_Classe');

    // Folha 4: Detalhe por Aluno
    const studentData = currentEvaluations.map((ev, idx) => ({
      N: idx + 1,
      Processo: ev.student.processNumber,
      Nome_Completo: ev.student.fullName,
      Genero: ev.student.gender,
      Classe: ev.gradeLevel,
      Turma: ev.className,
      Turno: ev.shift,
      Estado_Matricula: ev.student.academicStatus,
      Situacao_Periodo: ev.decisionLabel,
      Disciplinas_Avaliadas: `${ev.evaluatedSubjectsCount}/${ev.totalSubjectsCount}`,
      Positivas: ev.positivesCount,
      Negativas: ev.negativesCount,
      Media: ev.overallAverage ?? '',
      Motivo: ev.decisionReason || ''
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(studentData), 'Detalhe_Alunos');

    const safeYear = effectiveAcademicYear.replace(/\//g, '-');
    XLSX.writeFile(wb, `Mapa_Aproveitamento_${selectedPeriod}_${safeYear}.xlsx`);
  };

  const openDrilldown = (
    title: string,
    subtitle: string,
    metrics: AcademicPerformanceMetrics,
    evaluations: StudentPerformanceEvaluation[]
  ) => {
    setDrilldown({ title, subtitle, metrics, evaluations });
    setDrilldownFilter('all');
    setDrilldownSearch('');
  };

  const filteredDrilldownRows = useMemo(() => {
    if (!drilldown) return [];
    const q = drilldownSearch.trim().toLowerCase();
    return drilldown.evaluations.filter((ev) => {
      if (drilldownFilter !== 'all') {
        if (
          drilldownFilter === 'reprovado' &&
          effectiveIncludeRecourseAsFailed &&
          (ev.category === 'reprovado' || ev.category === 'recurso')
        ) {
          // ok
        } else if (ev.category !== drilldownFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${ev.student.fullName} ${ev.student.processNumber} ${ev.className} ${ev.decisionLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [drilldown, drilldownFilter, drilldownSearch, effectiveIncludeRecourseAsFailed]);

  const renderCountCell = (
    total: number,
    male: number,
    female: number,
    colorClass: string = 'text-slate-900',
    subNote?: string
  ) => (
    <div className="leading-tight">
      <div className={`font-bold tabular-nums ${colorClass}`}>{total}</div>
      {showGenderSplit && (
        <div className="text-[10px] text-slate-500 tabular-nums whitespace-nowrap">
          {male}M · {female}F
        </div>
      )}
      {subNote && (
        <div className="text-[9px] text-amber-700 font-semibold whitespace-nowrap">{subNote}</div>
      )}
    </div>
  );

  const renderRateCell = (
    value: number,
    tone: 'emerald' | 'red' | 'amber',
    maleVal?: number,
    femaleVal?: number
  ) => {
    const barColor =
      tone === 'emerald'
        ? 'bg-[#16a34a]'
        : tone === 'red'
        ? 'bg-red-500'
        : 'bg-amber-500';
    const textColor =
      tone === 'emerald'
        ? 'text-[#055827]'
        : tone === 'red'
        ? 'text-red-700'
        : 'text-amber-800';
    const trackColor =
      tone === 'emerald'
        ? 'bg-emerald-100'
        : tone === 'red'
        ? 'bg-red-100'
        : 'bg-amber-100';

    return (
      <div className="min-w-[78px]">
        <div className={`text-xs font-extrabold tabular-nums ${textColor}`}>
          {formatPercentPT(value)}
        </div>
        <div className={`w-full h-1.5 rounded-full overflow-hidden mt-1 print:hidden ${trackColor}`}>
          <div
            className={`h-full rounded-full ${barColor}`}
            style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
          />
        </div>
        {showGenderSplit && maleVal !== undefined && femaleVal !== undefined && (
          <div className="text-[9px] text-slate-500 tabular-nums mt-0.5 whitespace-nowrap">
            {formatPercentPT(maleVal)} M · {formatPercentPT(femaleVal)} F
          </div>
        )}
      </div>
    );
  };

  const chartItems = useMemo(() => {
    if (viewMode === 'by_grade') {
      return gradeRows.map((r) => ({
        key: r.key,
        label: r.gradeLevel,
        sub: `${r.classesCount} turma(s) · ${r.metrics.Total_Matriculados} mat.`,
        metrics: r.metrics
      }));
    }
    return classRows.slice(0, 16).map((r) => ({
      key: r.key,
      label: r.className,
      sub: `${r.gradeLevel} · ${r.metrics.Total_Matriculados} mat.`,
      metrics: r.metrics
    }));
  }, [viewMode, gradeRows, classRows]);

  const todayFormatted = formatAngolaDate(new Date());
  const currentPeriodInfo = PERFORMANCE_PERIOD_LABELS[selectedPeriod];

  return (
    <div className="space-y-5">
      {/* Barra de Controlo: Período, Visão e Exportação */}
      <div className="bg-white rounded-2xl border border-[#dce7df] p-4 sm:p-5 shadow-[0_2px_10px_rgba(2,44,22,0.04)] space-y-4 print:hidden">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Selector de Período (Trimestres & Anual) */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4b6755] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#067836]" />
              Período de Avaliação ({effectiveAcademicYear})
            </span>
            <div className="inline-flex flex-wrap gap-1.5 p-1 bg-[#f3f8f5] rounded-xl border border-[#dce7df]">
              {PERIOD_ORDER.map((period) => {
                const isActive = selectedPeriod === period && viewMode !== 'comparison';
                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => {
                      setSelectedPeriod(period);
                      if (viewMode === 'comparison') setViewMode('by_class');
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-[#067836] to-[#149a45] text-white shadow-sm'
                        : 'text-[#064e26] hover:bg-white'
                    }`}
                  >
                    {PERFORMANCE_PERIOD_LABELS[period].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selector de Agrupamento */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4b6755] block">
              Agrupamento do Mapa
            </span>
            <div className="inline-flex flex-wrap gap-1.5 p-1 bg-[#f3f8f5] rounded-xl border border-[#dce7df]">
              <button
                type="button"
                onClick={() => setViewMode('by_class')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'by_class'
                    ? 'bg-[#064e26] text-white shadow-sm'
                    : 'text-[#064e26] hover:bg-white'
                }`}
              >
                <School className="w-3.5 h-3.5" />
                <span>Por Turma</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('by_grade')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'by_grade'
                    ? 'bg-[#064e26] text-white shadow-sm'
                    : 'text-[#064e26] hover:bg-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Por Classe</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('comparison')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'comparison'
                    ? 'bg-[#064e26] text-white shadow-sm'
                    : 'text-[#064e26] hover:bg-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Comparativo T1–T3 &amp; Anual</span>
              </button>
            </div>
          </div>

          {/* Acções de Exportação */}
          <div className="flex flex-wrap items-center gap-2 xl:self-end">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#067836] to-[#149a45] hover:from-[#05652d] hover:to-[#11863b] text-white text-xs font-bold shadow-sm transition cursor-pointer"
              title="Exportar mapa completo com 4 folhas (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#eaf6ee] hover:bg-[#d7efe0] border border-[#cde6d5] text-[#055827] text-xs font-bold transition cursor-pointer"
              title="Exportar tabela actual em CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <DocumentExportBar
              targetRef={printableRef}
              filename={`Aproveitamento_${selectedPeriod}_${effectiveAcademicYear.replace(/\//g, '-')}`}
              documentTitle={`Mapa de Aproveitamento Escolar - ${currentPeriodInfo.label} (${effectiveAcademicYear})`}
              defaultFormat="A4"
              defaultOrientation="landscape"
              compact
            />
          </div>
        </div>

        {/* Filtros em Cascata */}
        <div className="pt-3 border-t border-[#e8f0eb] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#4b6755] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar turma, classe, curso..."
              className="w-full pl-8 pr-3 py-2 bg-[#f7fbf8] border border-[#cde6d5] rounded-xl text-[#064e26] font-medium placeholder:text-[#7c9a87] focus:border-[#067836] focus:outline-none"
            />
          </div>

          <select
            value={subsystemFilter}
            onChange={(e) => {
              setSubsystemFilter(e.target.value);
              setGradeFilter('all');
              setClassFilter('all');
            }}
            className="bg-[#f7fbf8] border border-[#cde6d5] rounded-xl px-3 py-2 font-semibold text-[#064e26] focus:border-[#067836] focus:outline-none"
          >
            <option value="all">Todos os Subsistemas</option>
            {availableSubsystems.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => {
              setGradeFilter(e.target.value);
              setClassFilter('all');
            }}
            className="bg-[#f7fbf8] border border-[#cde6d5] rounded-xl px-3 py-2 font-semibold text-[#064e26] focus:border-[#067836] focus:outline-none"
          >
            <option value="all">Todas as Classes</option>
            {availableGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="bg-[#f7fbf8] border border-[#cde6d5] rounded-xl px-3 py-2 font-semibold text-[#064e26] focus:border-[#067836] focus:outline-none"
          >
            <option value="all">Todas as Turmas</option>
            {availableClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.gradeLevel})
              </option>
            ))}
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="bg-[#f7fbf8] border border-[#cde6d5] rounded-xl px-3 py-2 font-semibold text-[#064e26] focus:border-[#067836] focus:outline-none"
          >
            <option value="all">Todos os Turnos</option>
            {availableShifts.map((sh) => (
              <option key={sh} value={sh}>
                Turno: {sh}
              </option>
            ))}
          </select>
        </div>

        {/* Opções de leitura */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#064e26] font-medium select-none">
              <input
                type="checkbox"
                checked={showGenderSplit}
                onChange={(e) => setShowGenderSplit(e.target.checked)}
                className="rounded border-[#9cc7aa] text-[#067836] focus:ring-[#067836]"
              />
              <span>Mostrar desdobramento por género (M / F)</span>
            </label>

            {(selectedPeriod === 'anual' || viewMode === 'comparison') && (
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#064e26] font-medium select-none">
                <input
                  type="checkbox"
                  checked={includeRecourseAsFailed}
                  onChange={(e) => setIncludeRecourseAsFailed(e.target.checked)}
                  className="rounded border-[#9cc7aa] text-[#067836] focus:ring-[#067836]"
                />
                <span>Contabilizar Recurso/Exame em Reprovados (no Anual)</span>
              </label>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[#067836] hover:text-[#044e23] font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* Área Imprimível Oficial */}
      <div
        ref={printableRef}
        className="space-y-5 bg-transparent print:bg-white print:p-2"
      >
        {/* Cabeçalho Oficial da Instituição */}
        {currentInstitution && (
          <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] print:border-slate-300 print:rounded-none print:shadow-none">
            <OfficialDocumentHeader
              institution={currentInstitution}
              editable={false}
              insigniaClassName="h-11 w-auto mx-auto object-contain"
              extraMeta={
                <div className="pt-1 space-y-0.5">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    MAPA ESTATÍSTICO DE APROVEITAMENTO ESCOLAR —{' '}
                    {viewMode === 'comparison'
                      ? 'COMPARATIVO TRIMESTRAL & ANUAL'
                      : `${currentPeriodInfo.label.toUpperCase()} (${
                          viewMode === 'by_grade' ? 'POR CLASSE' : 'POR TURMA'
                        })`}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    Ano Lectivo: {effectiveAcademicYear} · Emitido em {todayFormatted}
                    {gradeFilter !== 'all' ? ` · Classe: ${gradeFilter}` : ''}
                    {shiftFilter !== 'all' ? ` · Turno: ${shiftFilter}` : ''}
                  </p>
                </div>
              }
            />
          </div>
        )}

        {/* 9 INDICADORES OFICIAIS (Cartões de Síntese) */}
        <div className="space-y-3">
          {/* 6 Indicadores de Contagem */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
            <div className="bg-white rounded-2xl border border-[#dce7df] p-3.5 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#4b6755] truncate">
                  Total Matriculados
                </span>
                <Users className="w-4 h-4 text-[#067836] shrink-0" />
              </div>
              <div className="font-display text-2xl font-extrabold text-[#064e26] tabular-nums mt-1">
                {overallMetrics.Total_Matriculados}
              </div>
              <div className="text-[10px] text-[#5d7a68] tabular-nums mt-0.5 flex items-center justify-between">
                <span>
                  {overallMetrics.masculino.Total_Matriculados}M ·{' '}
                  {overallMetrics.feminino.Total_Matriculados}F
                </span>
                <span className="font-mono text-[9px] text-slate-400 hidden sm:inline">
                  Total_Matriculados
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#dce7df] p-3.5 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#4b6755] truncate">Avaliados</span>
                <ClipboardCheck className="w-4 h-4 text-sky-600 shrink-0" />
              </div>
              <div className="font-display text-2xl font-extrabold text-sky-800 tabular-nums mt-1">
                {overallMetrics.Avaliados}
              </div>
              <div className="text-[10px] text-[#5d7a68] tabular-nums mt-0.5 flex items-center justify-between">
                <span>
                  {overallMetrics.naoAvaliados > 0
                    ? `${overallMetrics.naoAvaliados} sem notas`
                    : `${overallMetrics.masculino.Avaliados}M · ${overallMetrics.feminino.Avaliados}F`}
                </span>
                <span className="font-mono text-[9px] text-slate-400 hidden sm:inline">
                  Avaliados
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-emerald-200 p-3.5 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-800 truncate">Aprovados</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <div className="font-display text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
                {overallMetrics.Aprovados}
              </div>
              <div className="text-[10px] text-emerald-700/80 tabular-nums mt-0.5 flex items-center justify-between">
                <span>
                  {overallMetrics.masculino.Aprovados}M · {overallMetrics.feminino.Aprovados}F
                </span>
                <span className="font-mono text-[9px] text-emerald-600/60 hidden sm:inline">
                  Aprovados
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-red-200 p-3.5 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-red-800 truncate">Reprovados</span>
                <XCircle className="w-4 h-4 text-red-600 shrink-0" />
              </div>
              <div className="font-display text-2xl font-extrabold text-red-700 tabular-nums mt-1">
                {overallMetrics.Reprovados}
              </div>
              <div className="text-[10px] text-red-700/80 tabular-nums mt-0.5 flex items-center justify-between">
                <span>
                  {overallMetrics.emRecurso > 0 && selectedPeriod === 'anual'
                    ? effectiveIncludeRecourseAsFailed
                      ? `incl. ${overallMetrics.emRecurso} rec.`
                      : `+ ${overallMetrics.emRecurso} em rec.`
                    : `${overallMetrics.masculino.Reprovados}M · ${overallMetrics.feminino.Reprovados}F`}
                </span>
                <span className="font-mono text-[9px] text-red-600/60 hidden sm:inline">
                  Reprovados
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-amber-200 p-3.5 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-amber-900 truncate">Desistentes</span>
                <UserMinus className="w-4 h-4 text-amber-600 shrink-0" />
              </div>
              <div className="font-display text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
                {overallMetrics.Desistentes}
              </div>
              <div className="text-[10px] text-amber-800/80 tabular-nums mt-0.5 flex items-center justify-between">
                <span>
                  {overallMetrics.masculino.Desistentes}M · {overallMetrics.feminino.Desistentes}F
                </span>
                <span className="font-mono text-[9px] text-amber-700/60 hidden sm:inline">
                  Desistentes
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700 truncate">Transferidos</span>
                <ArrowRightLeft className="w-4 h-4 text-slate-500 shrink-0" />
              </div>
              <div className="font-display text-2xl font-extrabold text-slate-800 tabular-nums mt-1">
                {overallMetrics.Transferidos}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums mt-0.5 flex items-center justify-between">
                <span>
                  {overallMetrics.masculino.Transferidos}M ·{' '}
                  {overallMetrics.feminino.Transferidos}F
                </span>
                <span className="font-mono text-[9px] text-slate-400 hidden sm:inline">
                  Transferidos
                </span>
              </div>
            </div>
          </div>

          {/* 3 Taxas Percentuais Oficiais */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-gradient-to-br from-[#f2fbf5] to-white rounded-2xl border border-emerald-200 p-4 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-emerald-900 block">
                    Taxa de Aprovação
                  </span>
                  <span className="font-mono text-[10px] text-emerald-700/70">
                    Taxa_Aprovacao = (Aprovados ÷ Avaliados) × 100
                  </span>
                </div>
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between mt-2">
                <span className="font-display text-3xl font-extrabold text-emerald-700 tabular-nums">
                  {formatPercentPT(overallMetrics.Taxa_Aprovacao)}
                </span>
                <span className="text-xs font-semibold text-emerald-800 tabular-nums">
                  {overallMetrics.Aprovados} / {overallMetrics.Avaliados}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-emerald-100 overflow-hidden mt-2">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${Math.min(100, overallMetrics.Taxa_Aprovacao)}%` }}
                />
              </div>
            </div>

            <div className="bg-gradient-to-br from-red-50/70 to-white rounded-2xl border border-red-200 p-4 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-red-900 block">
                    Taxa de Reprovação
                  </span>
                  <span className="font-mono text-[10px] text-red-700/70">
                    Taxa_Reprovacao = (Reprovados ÷ Avaliados) × 100
                  </span>
                </div>
                <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                  <TrendingDown className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between mt-2">
                <span className="font-display text-3xl font-extrabold text-red-700 tabular-nums">
                  {formatPercentPT(overallMetrics.Taxa_Reprovacao)}
                </span>
                <span className="text-xs font-semibold text-red-800 tabular-nums">
                  {overallMetrics.Reprovados} / {overallMetrics.Avaliados}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-red-100 overflow-hidden mt-2">
                <div
                  className="h-full bg-red-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, overallMetrics.Taxa_Reprovacao)}%` }}
                />
              </div>
            </div>

            <div className="bg-gradient-to-br from-amber-50/70 to-white rounded-2xl border border-amber-200 p-4 shadow-[0_2px_8px_rgba(2,44,22,0.04)] print:rounded-lg print:border-slate-300">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-amber-950 block">
                    Taxa de Abandono
                  </span>
                  <span className="font-mono text-[10px] text-amber-800/75">
                    Taxa_Abandono = (Desistentes ÷ Matriculados) × 100
                  </span>
                </div>
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between mt-2">
                <span className="font-display text-3xl font-extrabold text-amber-700 tabular-nums">
                  {formatPercentPT(overallMetrics.Taxa_Abandono)}
                </span>
                <span className="text-xs font-semibold text-amber-900 tabular-nums">
                  {overallMetrics.Desistentes} / {overallMetrics.Total_Matriculados}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-amber-100 overflow-hidden mt-2">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, overallMetrics.Taxa_Abandono)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* CONTEÚDO PRINCIPAL SEGUNDO A VISÃO */}
        {viewMode === 'comparison' ? (
          <div className="space-y-5">
            {/* Tabela Resumo Evolutiva: 1.º Trim, 2.º Trim, 3.º Trim e Anual */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden print:rounded-none print:border-slate-400">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between print:bg-slate-100 print:text-black print:border-b print:border-slate-400">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4" />
                  <h3 className="font-bold text-sm">
                    Evolução do Aproveitamento Escolar · Trimestres &amp; Anual ({effectiveAcademicYear})
                  </h3>
                </div>
                <span className="text-[11px] font-semibold opacity-90">
                  {filteredClasses.length} turma(s) · {filteredStudents.length} aluno(s)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f8f5] text-[#064e26] border-b border-[#cde6d5] text-[11px]">
                      <th className="text-left px-4 py-3 font-extrabold">Período</th>
                      <th className="text-center px-3 py-3 font-extrabold">
                        Total_Matriculados
                      </th>
                      <th className="text-center px-3 py-3 font-extrabold">Avaliados</th>
                      <th className="text-center px-3 py-3 font-extrabold text-emerald-800">
                        Aprovados
                      </th>
                      <th className="text-center px-3 py-3 font-extrabold text-red-700">
                        Reprovados
                      </th>
                      <th className="text-center px-3 py-3 font-extrabold text-amber-800">
                        Desistentes
                      </th>
                      <th className="text-center px-3 py-3 font-extrabold text-slate-700">
                        Transferidos
                      </th>
                      <th className="text-center px-3 py-3 font-extrabold text-emerald-800">
                        Taxa_Aprovacao
                      </th>
                      <th className="text-center px-3 py-3 font-extrabold text-red-700">
                        Taxa_Reprovacao
                      </th>
                      <th className="text-center px-3 py-3 font-extrabold text-amber-800">
                        Taxa_Abandono
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8f0eb]">
                    {periodComparison.map((row) => {
                      const isAnnual = row.period === 'anual';
                      return (
                        <tr
                          key={row.period}
                          className={
                            isAnnual
                              ? 'bg-[#eaf6ee]/75 font-semibold'
                              : 'hover:bg-[#f7fbf8]'
                          }
                        >
                          <td className="px-4 py-3 font-bold text-[#064e26] whitespace-nowrap">
                            <div>{row.label}</div>
                            {row.metrics.mediaGeral !== null && (
                              <div className="text-[10px] font-medium text-[#4b6755]">
                                Média global: {row.metrics.mediaGeral.toFixed(1)} val.
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderCountCell(
                              row.metrics.Total_Matriculados,
                              row.metrics.masculino.Total_Matriculados,
                              row.metrics.feminino.Total_Matriculados
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderCountCell(
                              row.metrics.Avaliados,
                              row.metrics.masculino.Avaliados,
                              row.metrics.feminino.Avaliados,
                              'text-sky-800'
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderCountCell(
                              row.metrics.Aprovados,
                              row.metrics.masculino.Aprovados,
                              row.metrics.feminino.Aprovados,
                              'text-emerald-700'
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderCountCell(
                              row.metrics.Reprovados,
                              row.metrics.masculino.Reprovados,
                              row.metrics.feminino.Reprovados,
                              'text-red-700',
                              isAnnual && row.metrics.emRecurso > 0
                                ? includeRecourseAsFailed
                                  ? `incl. ${row.metrics.emRecurso} rec.`
                                  : `+ ${row.metrics.emRecurso} rec.`
                                : undefined
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderCountCell(
                              row.metrics.Desistentes,
                              row.metrics.masculino.Desistentes,
                              row.metrics.feminino.Desistentes,
                              'text-amber-700'
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderCountCell(
                              row.metrics.Transferidos,
                              row.metrics.masculino.Transferidos,
                              row.metrics.feminino.Transferidos,
                              'text-slate-700'
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderRateCell(
                              row.metrics.Taxa_Aprovacao,
                              'emerald',
                              row.metrics.masculino.Taxa_Aprovacao,
                              row.metrics.feminino.Taxa_Aprovacao
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderRateCell(
                              row.metrics.Taxa_Reprovacao,
                              'red',
                              row.metrics.masculino.Taxa_Reprovacao,
                              row.metrics.feminino.Taxa_Reprovacao
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderRateCell(
                              row.metrics.Taxa_Abandono,
                              'amber',
                              row.metrics.masculino.Taxa_Abandono,
                              row.metrics.feminino.Taxa_Abandono
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Gráfico Vertical Comparativo de Taxas por Período */}
            <div className="bg-white rounded-2xl border border-[#dce7df] p-5 shadow-[0_2px_10px_rgba(2,44,22,0.04)] print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h4 className="font-extrabold text-sm text-[#064e26]">
                  Gráfico Comparativo de Taxas (%) — 1.º Trimestre ao Anual
                </h4>
                <div className="flex items-center gap-4 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-emerald-800">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                    Taxa_Aprovacao
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-red-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                    Taxa_Reprovacao
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-800">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                    Taxa_Abandono
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-end pt-4 border-t border-[#eef4f0]">
                {periodComparison.map((p) => (
                  <div key={p.period} className="flex flex-col items-center">
                    <div className="h-36 w-full flex items-end justify-center gap-2 px-2 border-b border-slate-200 pb-1">
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[34px]">
                        <span className="text-[9px] font-bold text-emerald-700 tabular-nums mb-0.5">
                          {p.metrics.Taxa_Aprovacao.toFixed(0)}%
                        </span>
                        <div
                          className="w-full bg-emerald-600 rounded-t-md transition-all"
                          style={{
                            height: `${Math.max(p.metrics.Taxa_Aprovacao > 0 ? 6 : 2, p.metrics.Taxa_Aprovacao)}%`
                          }}
                          title={`Taxa_Aprovacao: ${formatPercentPT(p.metrics.Taxa_Aprovacao)}`}
                        />
                      </div>
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[34px]">
                        <span className="text-[9px] font-bold text-red-700 tabular-nums mb-0.5">
                          {p.metrics.Taxa_Reprovacao.toFixed(0)}%
                        </span>
                        <div
                          className="w-full bg-red-500 rounded-t-md transition-all"
                          style={{
                            height: `${Math.max(p.metrics.Taxa_Reprovacao > 0 ? 6 : 2, p.metrics.Taxa_Reprovacao)}%`
                          }}
                          title={`Taxa_Reprovacao: ${formatPercentPT(p.metrics.Taxa_Reprovacao)}`}
                        />
                      </div>
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[34px]">
                        <span className="text-[9px] font-bold text-amber-700 tabular-nums mb-0.5">
                          {p.metrics.Taxa_Abandono.toFixed(0)}%
                        </span>
                        <div
                          className="w-full bg-amber-500 rounded-t-md transition-all"
                          style={{
                            height: `${Math.max(p.metrics.Taxa_Abandono > 0 ? 6 : 2, p.metrics.Taxa_Abandono)}%`
                          }}
                          title={`Taxa_Abandono: ${formatPercentPT(p.metrics.Taxa_Abandono)}`}
                        />
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-[#064e26] mt-2">
                      {p.shortLabel}
                    </span>
                    <span className="text-[10px] text-[#4b6755] tabular-nums">
                      {p.metrics.Avaliados}/{p.metrics.Total_Matriculados} aval.
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Matriz Cruzada: Classe ou Turma × 4 Períodos */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden print:rounded-none print:border-slate-400">
              <div className="px-5 py-3 bg-[#f3f8f5] border-b border-[#cde6d5] flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-sm text-[#064e26]">
                  Matriz Comparativa de Taxa de Aprovação por{' '}
                  {comparisonGrouping === 'by_grade' ? 'Classe' : 'Turma'}
                </h4>
                <div className="inline-flex gap-1 p-0.5 bg-white border border-[#cde6d5] rounded-lg print:hidden">
                  <button
                    type="button"
                    onClick={() => setComparisonGrouping('by_grade')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      comparisonGrouping === 'by_grade'
                        ? 'bg-[#067836] text-white'
                        : 'text-[#064e26]'
                    }`}
                  >
                    Por Classe
                  </button>
                  <button
                    type="button"
                    onClick={() => setComparisonGrouping('by_class')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      comparisonGrouping === 'by_class'
                        ? 'bg-[#067836] text-white'
                        : 'text-[#064e26]'
                    }`}
                  >
                    Por Turma
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-[11px]">
                      <th className="text-left px-4 py-2.5 font-extrabold">
                        {comparisonGrouping === 'by_grade' ? 'Classe' : 'Turma'}
                      </th>
                      <th className="text-center px-2.5 py-2.5 font-extrabold">Matr.</th>
                      <th className="text-center px-2.5 py-2.5 font-extrabold">1.º Trim.</th>
                      <th className="text-center px-2.5 py-2.5 font-extrabold">2.º Trim.</th>
                      <th className="text-center px-2.5 py-2.5 font-extrabold">3.º Trim.</th>
                      <th className="text-center px-2.5 py-2.5 font-extrabold bg-[#eaf6ee] text-[#055827]">
                        Anual
                      </th>
                      <th className="text-center px-2.5 py-2.5 font-extrabold text-amber-800">
                        Abandono
                      </th>
                      <th className="text-center px-2.5 py-2.5 font-extrabold text-slate-600">
                        Transf.
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {comparativeMatrix.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-slate-500">
                          Sem turmas ou alunos correspondentes aos filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      comparativeMatrix.map((row) => (
                        <tr key={row.key} className="hover:bg-[#f7fbf8]">
                          <td className="px-4 py-2.5">
                            <div className="font-bold text-[#064e26]">{row.title}</div>
                            <div className="text-[10px] text-[#4b6755]">{row.subtitle}</div>
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-bold tabular-nums text-slate-900">
                            {row.totalMatriculados}
                          </td>
                          {PERIOD_ORDER.map((per) => {
                            const pm = row.periods[per];
                            return (
                              <td
                                key={per}
                                className={`px-2.5 py-2.5 text-center tabular-nums ${
                                  per === 'anual' ? 'bg-[#f2fbf5]' : ''
                                }`}
                              >
                                {pm.Avaliados > 0 ? (
                                  <div>
                                    <span
                                      className={`font-extrabold ${
                                        pm.Taxa_Aprovacao >= 50
                                          ? 'text-emerald-700'
                                          : 'text-red-600'
                                      }`}
                                    >
                                      {formatPercentPT(pm.Taxa_Aprovacao)}
                                    </span>
                                    <div className="text-[9px] text-slate-500">
                                      {pm.Aprovados} ap · {pm.Reprovados} rp
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-2.5 py-2.5 text-center tabular-nums">
                            <span className="font-bold text-amber-700">
                              {formatPercentPT(row.taxaAbandono)}
                            </span>
                            <div className="text-[9px] text-slate-500">{row.desistentes} des.</div>
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-semibold tabular-nums text-slate-700">
                            {row.transferidos}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Tabela Oficial por Turma ou por Classe */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden print:rounded-none print:border-slate-400">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2 print:bg-slate-100 print:text-black print:border-b print:border-slate-400">
                <div className="flex items-center gap-2">
                  {viewMode === 'by_grade' ? (
                    <Layers className="w-4 h-4" />
                  ) : (
                    <School className="w-4 h-4" />
                  )}
                  <h3 className="font-bold text-sm">
                    Aproveitamento Escolar {viewMode === 'by_grade' ? 'por Classe' : 'por Turma'} ·{' '}
                    {currentPeriodInfo.label}
                  </h3>
                </div>
                <span className="text-[11px] font-semibold opacity-90">
                  {viewMode === 'by_grade'
                    ? `${gradeRows.length} classe(s)`
                    : `${classRows.length} turma(s)`}{' '}
                  · {overallMetrics.Total_Matriculados} matriculado(s)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f3f8f5] text-[#064e26] border-b border-[#cde6d5] text-[10px] uppercase tracking-tight">
                      <th className="text-left px-3.5 py-3 font-extrabold">
                        {viewMode === 'by_grade' ? 'Classe / Subsistema' : 'Turma / Classe'}
                      </th>
                      {viewMode === 'by_grade' ? (
                        <th className="text-center px-2 py-3 font-extrabold">Turmas</th>
                      ) : (
                        <th className="text-center px-2 py-3 font-extrabold">Turno</th>
                      )}
                      <th className="text-center px-2 py-3 font-extrabold" title="Total_Matriculados">
                        Total_Matriculados
                      </th>
                      <th className="text-center px-2 py-3 font-extrabold text-sky-800" title="Avaliados">
                        Avaliados
                      </th>
                      <th className="text-center px-2 py-3 font-extrabold text-emerald-800" title="Aprovados">
                        Aprovados
                      </th>
                      <th className="text-center px-2 py-3 font-extrabold text-red-700" title="Reprovados">
                        Reprovados
                      </th>
                      {showSeparateRecourseCol && (
                        <th className="text-center px-2 py-3 font-extrabold text-amber-800">
                          Recurso
                        </th>
                      )}
                      <th className="text-center px-2 py-3 font-extrabold text-amber-800" title="Desistentes">
                        Desistentes
                      </th>
                      <th className="text-center px-2 py-3 font-extrabold text-slate-700" title="Transferidos">
                        Transferidos
                      </th>
                      <th className="text-center px-2.5 py-3 font-extrabold text-emerald-800" title="Taxa_Aprovacao">
                        Taxa_Aprovacao
                      </th>
                      <th className="text-center px-2.5 py-3 font-extrabold text-red-700" title="Taxa_Reprovacao">
                        Taxa_Reprovacao
                      </th>
                      <th className="text-center px-2.5 py-3 font-extrabold text-amber-800" title="Taxa_Abandono">
                        Taxa_Abandono
                      </th>
                      <th className="text-center px-2 py-3 font-extrabold print:hidden">
                        Alunos
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8f0eb]">
                    {viewMode === 'by_class' ? (
                      classRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={showSeparateRecourseCol ? 13 : 12}
                            className="text-center py-10 text-slate-500"
                          >
                            Nenhuma turma encontrada para o ano lectivo {effectiveAcademicYear} com
                            os filtros seleccionados.
                          </td>
                        </tr>
                      ) : (
                        classRows.map((row) => (
                          <tr
                            key={row.key}
                            onClick={() =>
                              openDrilldown(
                                `Turma ${row.className} (${row.gradeLevel})`,
                                `${row.subsystemName} · Turno ${row.shift} · ${currentPeriodInfo.label} · ${effectiveAcademicYear}`,
                                row.metrics,
                                row.studentEvaluations
                              )
                            }
                            className="hover:bg-[#f5faf7] transition cursor-pointer"
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="font-extrabold text-[#064e26]">{row.className}</div>
                              <div className="text-[10px] text-[#4b6755]">
                                {row.gradeLevel} · {row.subsystemName}
                                {row.courseName ? ` · ${row.courseName}` : ''}
                              </div>
                            </td>
                            <td className="px-2 py-2.5 text-center text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                              {row.shift}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              {renderCountCell(
                                row.metrics.Total_Matriculados,
                                row.metrics.masculino.Total_Matriculados,
                                row.metrics.feminino.Total_Matriculados
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              {renderCountCell(
                                row.metrics.Avaliados,
                                row.metrics.masculino.Avaliados,
                                row.metrics.feminino.Avaliados,
                                'text-sky-800'
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              {renderCountCell(
                                row.metrics.Aprovados,
                                row.metrics.masculino.Aprovados,
                                row.metrics.feminino.Aprovados,
                                'text-emerald-700'
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              {renderCountCell(
                                row.metrics.Reprovados,
                                row.metrics.masculino.Reprovados,
                                row.metrics.feminino.Reprovados,
                                'text-red-700',
                                selectedPeriod === 'anual' &&
                                  effectiveIncludeRecourseAsFailed &&
                                  row.metrics.emRecurso > 0
                                  ? `incl. ${row.metrics.emRecurso} rec.`
                                  : undefined
                              )}
                            </td>
                            {showSeparateRecourseCol && (
                              <td className="px-2 py-2.5 text-center font-bold tabular-nums text-amber-700">
                                {row.metrics.emRecurso}
                              </td>
                            )}
                            <td className="px-2 py-2.5 text-center">
                              {renderCountCell(
                                row.metrics.Desistentes,
                                row.metrics.masculino.Desistentes,
                                row.metrics.feminino.Desistentes,
                                'text-amber-700'
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              {renderCountCell(
                                row.metrics.Transferidos,
                                row.metrics.masculino.Transferidos,
                                row.metrics.feminino.Transferidos,
                                'text-slate-700'
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 text-center">
                              {renderRateCell(
                                row.metrics.Taxa_Aprovacao,
                                'emerald',
                                row.metrics.masculino.Taxa_Aprovacao,
                                row.metrics.feminino.Taxa_Aprovacao
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 text-center">
                              {renderRateCell(
                                row.metrics.Taxa_Reprovacao,
                                'red',
                                row.metrics.masculino.Taxa_Reprovacao,
                                row.metrics.feminino.Taxa_Reprovacao
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 text-center">
                              {renderRateCell(
                                row.metrics.Taxa_Abandono,
                                'amber',
                                row.metrics.masculino.Taxa_Abandono,
                                row.metrics.feminino.Taxa_Abandono
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-center print:hidden">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDrilldown(
                                    `Turma ${row.className} (${row.gradeLevel})`,
                                    `${row.subsystemName} · Turno ${row.shift} · ${currentPeriodInfo.label} · ${effectiveAcademicYear}`,
                                    row.metrics,
                                    row.studentEvaluations
                                  );
                                }}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#eaf6ee] hover:bg-[#d5eddc] text-[#055827] transition cursor-pointer"
                                title="Ver lista detalhada dos alunos"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )
                    ) : gradeRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={showSeparateRecourseCol ? 13 : 12}
                          className="text-center py-10 text-slate-500"
                        >
                          Nenhuma classe encontrada para o ano lectivo {effectiveAcademicYear} com
                          os filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      gradeRows.map((row) => (
                        <tr
                          key={row.key}
                          onClick={() =>
                            openDrilldown(
                              `${row.gradeLevel}`,
                              `${row.subsystemName} · ${row.classesCount} turma(s) (${row.classNames.join(', ')}) · ${currentPeriodInfo.label}`,
                              row.metrics,
                              row.studentEvaluations
                            )
                          }
                          className="hover:bg-[#f5faf7] transition cursor-pointer"
                        >
                          <td className="px-3.5 py-2.5">
                            <div className="font-extrabold text-[#064e26]">{row.gradeLevel}</div>
                            <div className="text-[10px] text-[#4b6755]">{row.subsystemName}</div>
                          </td>
                          <td
                            className="px-2 py-2.5 text-center font-bold tabular-nums text-slate-700"
                            title={row.classNames.join(', ')}
                          >
                            {row.classesCount}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            {renderCountCell(
                              row.metrics.Total_Matriculados,
                              row.metrics.masculino.Total_Matriculados,
                              row.metrics.feminino.Total_Matriculados
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            {renderCountCell(
                              row.metrics.Avaliados,
                              row.metrics.masculino.Avaliados,
                              row.metrics.feminino.Avaliados,
                              'text-sky-800'
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            {renderCountCell(
                              row.metrics.Aprovados,
                              row.metrics.masculino.Aprovados,
                              row.metrics.feminino.Aprovados,
                              'text-emerald-700'
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            {renderCountCell(
                              row.metrics.Reprovados,
                              row.metrics.masculino.Reprovados,
                              row.metrics.feminino.Reprovados,
                              'text-red-700',
                              selectedPeriod === 'anual' &&
                                effectiveIncludeRecourseAsFailed &&
                                row.metrics.emRecurso > 0
                                ? `incl. ${row.metrics.emRecurso} rec.`
                                : undefined
                            )}
                          </td>
                          {showSeparateRecourseCol && (
                            <td className="px-2 py-2.5 text-center font-bold tabular-nums text-amber-700">
                              {row.metrics.emRecurso}
                            </td>
                          )}
                          <td className="px-2 py-2.5 text-center">
                            {renderCountCell(
                              row.metrics.Desistentes,
                              row.metrics.masculino.Desistentes,
                              row.metrics.feminino.Desistentes,
                              'text-amber-700'
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            {renderCountCell(
                              row.metrics.Transferidos,
                              row.metrics.masculino.Transferidos,
                              row.metrics.feminino.Transferidos,
                              'text-slate-700'
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-center">
                            {renderRateCell(
                              row.metrics.Taxa_Aprovacao,
                              'emerald',
                              row.metrics.masculino.Taxa_Aprovacao,
                              row.metrics.feminino.Taxa_Aprovacao
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-center">
                            {renderRateCell(
                              row.metrics.Taxa_Reprovacao,
                              'red',
                              row.metrics.masculino.Taxa_Reprovacao,
                              row.metrics.feminino.Taxa_Reprovacao
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-center">
                            {renderRateCell(
                              row.metrics.Taxa_Abandono,
                              'amber',
                              row.metrics.masculino.Taxa_Abandono,
                              row.metrics.feminino.Taxa_Abandono
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center print:hidden">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDrilldown(
                                  `${row.gradeLevel}`,
                                  `${row.subsystemName} · ${row.classesCount} turma(s) · ${currentPeriodInfo.label}`,
                                  row.metrics,
                                  row.studentEvaluations
                                );
                              }}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#eaf6ee] hover:bg-[#d5eddc] text-[#055827] transition cursor-pointer"
                              title="Ver lista detalhada dos alunos"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>

                  {/* Linha de TOTAL GERAL */}
                  {overallMetrics.Total_Matriculados > 0 && (
                    <tfoot>
                      <tr className="bg-[#eaf6ee] border-t-2 border-[#067836] font-extrabold text-[#064e26]">
                        <td className="px-3.5 py-3 uppercase text-xs">TOTAL GERAL</td>
                        <td className="px-2 py-3 text-center tabular-nums text-xs">
                          {viewMode === 'by_grade' ? filteredClasses.length : '—'}
                        </td>
                        <td className="px-2 py-3 text-center">
                          {renderCountCell(
                            overallMetrics.Total_Matriculados,
                            overallMetrics.masculino.Total_Matriculados,
                            overallMetrics.feminino.Total_Matriculados,
                            'text-[#064e26]'
                          )}
                        </td>
                        <td className="px-2 py-3 text-center">
                          {renderCountCell(
                            overallMetrics.Avaliados,
                            overallMetrics.masculino.Avaliados,
                            overallMetrics.feminino.Avaliados,
                            'text-sky-900'
                          )}
                        </td>
                        <td className="px-2 py-3 text-center">
                          {renderCountCell(
                            overallMetrics.Aprovados,
                            overallMetrics.masculino.Aprovados,
                            overallMetrics.feminino.Aprovados,
                            'text-emerald-800'
                          )}
                        </td>
                        <td className="px-2 py-3 text-center">
                          {renderCountCell(
                            overallMetrics.Reprovados,
                            overallMetrics.masculino.Reprovados,
                            overallMetrics.feminino.Reprovados,
                            'text-red-700'
                          )}
                        </td>
                        {showSeparateRecourseCol && (
                          <td className="px-2 py-3 text-center tabular-nums text-amber-800">
                            {overallMetrics.emRecurso}
                          </td>
                        )}
                        <td className="px-2 py-3 text-center">
                          {renderCountCell(
                            overallMetrics.Desistentes,
                            overallMetrics.masculino.Desistentes,
                            overallMetrics.feminino.Desistentes,
                            'text-amber-800'
                          )}
                        </td>
                        <td className="px-2 py-3 text-center">
                          {renderCountCell(
                            overallMetrics.Transferidos,
                            overallMetrics.masculino.Transferidos,
                            overallMetrics.feminino.Transferidos,
                            'text-slate-800'
                          )}
                        </td>
                        <td className="px-2.5 py-3 text-center text-emerald-800 tabular-nums">
                          {formatPercentPT(overallMetrics.Taxa_Aprovacao)}
                        </td>
                        <td className="px-2.5 py-3 text-center text-red-700 tabular-nums">
                          {formatPercentPT(overallMetrics.Taxa_Reprovacao)}
                        </td>
                        <td className="px-2.5 py-3 text-center text-amber-800 tabular-nums">
                          {formatPercentPT(overallMetrics.Taxa_Abandono)}
                        </td>
                        <td className="px-2 py-3 print:hidden" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Gráfico de Barras Empilhadas por Turma / Classe */}
            {chartItems.length > 0 && (
              <div className="bg-white rounded-2xl border border-[#dce7df] p-5 shadow-[0_2px_10px_rgba(2,44,22,0.04)] print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h4 className="font-extrabold text-sm text-[#064e26]">
                      Distribuição Visual do Aproveitamento ({viewMode === 'by_grade' ? 'por Classe' : 'por Turma'} · {currentPeriodInfo.shortLabel})
                    </h4>
                    <p className="text-[11px] text-[#4b6755]">
                      Proporção sobre o total de alunos matriculados (clique numa linha da tabela acima para ver os alunos).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1 text-emerald-800">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> Aprovados
                    </span>
                    {showSeparateRecourseCol && (
                      <span className="inline-flex items-center gap-1 text-amber-800">
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" /> Recurso
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-red-700">
                      <span className="w-2.5 h-2.5 rounded-xs bg-red-500" /> Reprovados
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-800">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" /> Desistentes
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-400" /> Transferidos
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-300" /> Sem notas
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {chartItems.map((item) => {
                    const tot = item.metrics.Total_Matriculados || 1;
                    const pAp = (item.metrics.Aprovados / tot) * 100;
                    const pRec = showSeparateRecourseCol
                      ? (item.metrics.emRecurso / tot) * 100
                      : 0;
                    const pRp = (item.metrics.Reprovados / tot) * 100;
                    const pDes = (item.metrics.Desistentes / tot) * 100;
                    const pTr = (item.metrics.Transferidos / tot) * 100;

                    return (
                      <div key={item.key} className="grid grid-cols-12 items-center gap-3">
                        <div className="col-span-4 sm:col-span-3 min-w-0">
                          <div className="text-xs font-bold text-[#064e26] truncate">
                            {item.label}
                          </div>
                          <div className="text-[10px] text-[#4b6755] truncate">{item.sub}</div>
                        </div>
                        <div className="col-span-6 sm:col-span-7">
                          <div className="w-full h-3.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden flex">
                            {pAp > 0 && (
                              <div
                                className="bg-emerald-600 h-full"
                                style={{ width: `${pAp}%` }}
                                title={`Aprovados: ${item.metrics.Aprovados}`}
                              />
                            )}
                            {pRec > 0 && (
                              <div
                                className="bg-amber-400 h-full"
                                style={{ width: `${pRec}%` }}
                                title={`Recurso: ${item.metrics.emRecurso}`}
                              />
                            )}
                            {pRp > 0 && (
                              <div
                                className="bg-red-500 h-full"
                                style={{ width: `${pRp}%` }}
                                title={`Reprovados: ${item.metrics.Reprovados}`}
                              />
                            )}
                            {pDes > 0 && (
                              <div
                                className="bg-amber-600 h-full"
                                style={{ width: `${pDes}%` }}
                                title={`Desistentes: ${item.metrics.Desistentes}`}
                              />
                            )}
                            {pTr > 0 && (
                              <div
                                className="bg-slate-400 h-full"
                                style={{ width: `${pTr}%` }}
                                title={`Transferidos: ${item.metrics.Transferidos}`}
                              />
                            )}
                          </div>
                        </div>
                        <div className="col-span-2 text-right text-xs font-extrabold tabular-nums text-emerald-700 whitespace-nowrap">
                          {item.metrics.Avaliados > 0
                            ? formatPercentPT(item.metrics.Taxa_Aprovacao)
                            : '—'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Nota Metodológica & Assinaturas Oficiais */}
        <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_8px_rgba(2,44,22,0.03)] print:rounded-none print:border-slate-300 space-y-4">
          <div className="flex items-start gap-2 text-[11px] text-[#4b6755]">
            <Info className="w-4 h-4 text-[#067836] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p>
                <strong className="text-[#064e26]">Fórmulas Oficiais (MED Angola):</strong>{' '}
                <span className="font-mono text-[10px]">Taxa_Aprovacao</span> = (Aprovados ÷
                Avaliados) × 100 ·{' '}
                <span className="font-mono text-[10px]">Taxa_Reprovacao</span> = (Reprovados ÷
                Avaliados) × 100 ·{' '}
                <span className="font-mono text-[10px]">Taxa_Abandono</span> = (Desistentes ÷
                Total_Matriculados) × 100.
              </p>
              <p>
                Critérios de aprovação, reprovação, retenção e recurso calculados automaticamente
                segundo as <strong>Configurações Pedagógicas</strong> activas da instituição.
                {overallMetrics.naoAvaliados > 0 && (
                  <>
                    {' '}
                    Existem actualmente <strong>{overallMetrics.naoAvaliados}</strong> aluno(s)
                    activo(s) ainda sem notas lançadas neste período.
                  </>
                )}
              </p>
            </div>
          </div>

          {currentInstitution && (
            <div className="hidden print:grid grid-cols-2 gap-12 pt-8 pb-2 text-center text-[11px] text-slate-800">
              <div>
                <p className="font-bold mb-10">O Subdirector Pedagógico</p>
                <div className="w-56 border-b border-slate-600 mx-auto mb-1" />
                <p className="text-[10px] text-slate-600">
                  {currentInstitution.subdirectorPedagogico || 'Assinatura e Carimbo'}
                </p>
              </div>
              <div>
                <p className="font-bold mb-10">O Director Geral da Escola</p>
                <div className="w-56 border-b border-slate-600 mx-auto mb-1" />
                <p className="text-[10px] text-slate-600">
                  {currentInstitution.directorName || 'Assinatura e Carimbo'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Detalhe dos Alunos (Drill-down) */}
      {drilldown && (
        <div
          className="fixed inset-0 z-50 bg-emerald-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 print:hidden"
          onClick={() => setDrilldown(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#dce7df] shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-base">{drilldown.title}</h3>
                <p className="text-xs text-emerald-100 mt-0.5">{drilldown.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
                aria-label="Fechar detalhe"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Resumo compacto no topo do modal */}
            <div className="px-5 py-3 bg-[#f3f8f5] border-b border-[#cde6d5] flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDrilldownFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  drilldownFilter === 'all'
                    ? 'bg-[#064e26] text-white border-[#064e26]'
                    : 'bg-white text-[#064e26] border-[#cde6d5]'
                }`}
              >
                Matriculados: {drilldown.metrics.Total_Matriculados}
              </button>
              <button
                type="button"
                onClick={() => setDrilldownFilter('aprovado')}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  drilldownFilter === 'aprovado'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-emerald-700 border-emerald-200'
                }`}
              >
                Aprovados: {drilldown.metrics.Aprovados} ({formatPercentPT(drilldown.metrics.Taxa_Aprovacao)})
              </button>
              <button
                type="button"
                onClick={() => setDrilldownFilter('reprovado')}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  drilldownFilter === 'reprovado'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-red-700 border-red-200'
                }`}
              >
                Reprovados: {drilldown.metrics.Reprovados} ({formatPercentPT(drilldown.metrics.Taxa_Reprovacao)})
              </button>
              {showSeparateRecourseCol && drilldown.metrics.emRecurso > 0 && (
                <button
                  type="button"
                  onClick={() => setDrilldownFilter('recurso')}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    drilldownFilter === 'recurso'
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-white text-amber-800 border-amber-200'
                  }`}
                >
                  Recurso: {drilldown.metrics.emRecurso}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrilldownFilter('desistente')}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  drilldownFilter === 'desistente'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-amber-800 border-amber-200'
                }`}
              >
                Desistentes: {drilldown.metrics.Desistentes} ({formatPercentPT(drilldown.metrics.Taxa_Abandono)})
              </button>
              <button
                type="button"
                onClick={() => setDrilldownFilter('transferido')}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  drilldownFilter === 'transferido'
                    ? 'bg-slate-700 text-white border-slate-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Transferidos: {drilldown.metrics.Transferidos}
              </button>
              {drilldown.metrics.naoAvaliados > 0 && (
                <button
                  type="button"
                  onClick={() => setDrilldownFilter('em_curso')}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    drilldownFilter === 'em_curso'
                      ? 'bg-slate-600 text-white border-slate-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Sem Notas: {drilldown.metrics.naoAvaliados}
                </button>
              )}
            </div>

            <div className="px-5 py-2.5 border-b border-slate-100">
              <div className="relative max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drilldownSearch}
                  onChange={(e) => setDrilldownSearch(e.target.value)}
                  placeholder="Filtrar aluno por nome ou nº de processo..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:border-[#067836] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100 text-slate-700 text-[11px]">
                  <tr>
                    <th className="text-center px-3 py-2 font-bold">Nº</th>
                    <th className="text-left px-3 py-2 font-bold">Aluno / Processo</th>
                    <th className="text-center px-2 py-2 font-bold">Gén.</th>
                    <th className="text-left px-3 py-2 font-bold">Turma</th>
                    <th className="text-center px-2 py-2 font-bold">Média</th>
                    <th className="text-center px-2 py-2 font-bold">Pos / Neg</th>
                    <th className="text-center px-3 py-2 font-bold">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDrilldownRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400">
                        Nenhum aluno encontrado nesta categoria.
                      </td>
                    </tr>
                  ) : (
                    filteredDrilldownRows.map((ev, idx) => {
                      const badgeCls =
                        ev.category === 'aprovado'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : ev.category === 'reprovado'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : ev.category === 'recurso'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : ev.category === 'desistente'
                          ? 'bg-amber-100/70 text-amber-900 border-amber-300'
                          : ev.category === 'transferido'
                          ? 'bg-slate-100 text-slate-700 border-slate-300'
                          : 'bg-slate-50 text-slate-500 border-slate-200';
                      return (
                        <tr key={ev.student.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 text-center text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-bold text-slate-900">{ev.student.fullName}</div>
                            <div className="text-[10px] text-slate-500">
                              Proc. {ev.student.processNumber}
                              {ev.decisionReason ? ` · ${ev.decisionReason}` : ''}
                            </div>
                          </td>
                          <td className="px-2 py-2 text-center font-semibold text-slate-600">
                            {ev.student.gender}
                          </td>
                          <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                            {ev.className}
                          </td>
                          <td className="px-2 py-2 text-center font-bold tabular-nums text-slate-900">
                            {ev.overallAverage !== undefined
                              ? ev.overallAverage.toFixed(1)
                              : '—'}
                          </td>
                          <td className="px-2 py-2 text-center tabular-nums whitespace-nowrap">
                            {ev.evaluatedSubjectsCount > 0 ? (
                              <>
                                <span className="text-emerald-700 font-bold">
                                  {ev.positivesCount}
                                </span>{' '}
                                /{' '}
                                <span
                                  className={
                                    ev.negativesCount > 0
                                      ? 'text-red-600 font-bold'
                                      : 'text-slate-400'
                                  }
                                >
                                  {ev.negativesCount}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {' '}
                                  ({ev.evaluatedSubjectsCount}/{ev.totalSubjectsCount})
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${badgeCls}`}
                            >
                              {ev.decisionLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
