/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Painel Próprio da Direcção Municipal da Educação
 * Supervisão consolidada das escolas do município:
 * - Escolas cadastradas (públicas, privadas, comparticipadas e em funcionamento)
 * - Contactos dos directores, docentes, funcionários e turmas por escola e município
 * - Distribuição por subsistemas de ensino e níveis escolares
 * - Indicadores de aproveitamento escolar (Trimestral & Anual · 9 indicadores MED)
 * - Estatísticas completas de matrículas e de alunos (escola, classe, género M/F, faixa etária,
 *   aprovados, reprovados, transferidos e desistentes/abandono)
 * - Centro de Comunicados Municipais
 */

import React, { useMemo, useState, useEffect } from 'react';
import {
  Building2,
  Users,
  GraduationCap,
  Award,
  School,
  BarChart3,
  Search,
  Eye,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  MapPin,
  Phone,
  Mail,
  Layers,
  X,
  ClipboardList,
  Megaphone,
  Calendar,
  CheckCircle2
} from 'lucide-react';
import {
  AcademicYearEntry,
  AcademicYearStatus,
  Announcement,
  ClassRoom,
  EducationSubsystemCode,
  GradeRecord,
  Institution,
  SchoolSubject,
  SchoolUser,
  Student,
  Teacher,
  UserProfile,
  UserRole
} from '../../types';
import { ANGOLA_EDUCATION_SUBSYSTEMS } from '../../data/angolaCurriculum';
import { resolveSubjectsForClass } from '../../utils/evaluationEngine';
import {
  AcademicPerformanceMetrics,
  AcademicPerformancePeriod,
  PERFORMANCE_PERIOD_LABELS,
  StudentPerformanceCategory,
  StudentPerformanceEvaluation,
  compareGradeLevels,
  computePerformanceMetrics,
  evaluateStudentsPerformance,
  formatPercentPT,
  getSubsystemDisplayName
} from '../../utils/academicPerformance';
import {
  getStudentForAcademicYear,
  normalizeAcademicYear,
  resolveInstitutionAcademicYears
} from '../../utils/academicYear';
import {
  buildConsolidatedPautaRows,
  ConsolidatedPautaPeriod,
  ConsolidatedPautaView
} from '../Evaluation/ConsolidatedPautaView';
import {
  AnnouncementsCenter,
  CreateAnnouncementInput
} from '../Communications/AnnouncementsCenter';
import {
  findProvinceByMunicipality,
  getMunicipalitiesByProvince
} from '../../data/angolaDivisaoAdministrativa';
import { formatAngolaDate } from '../../utils/currency';

export type MunicipalSection =
  | 'municipal_dashboard'
  | 'municipal_schools'
  | 'municipal_enrollment'
  | 'municipal_performance'
  | 'municipal_communications';

export type ProvincialSection =
  | 'provincial_dashboard'
  | 'provincial_schools'
  | 'provincial_enrollment'
  | 'provincial_performance'
  | 'provincial_communications';

interface MunicipalDirectorDashboardProps {
  currentUser: UserProfile;
  activeRole?: UserRole;
  institutions: Institution[];
  classes: ClassRoom[];
  students: Student[];
  teachers: Teacher[];
  schoolUsers?: SchoolUser[];
  grades: GradeRecord[];
  subjects: SchoolSubject[];
  activeSection: MunicipalSection | ProvincialSection;
  onSelectSection: (tab: string) => void;
  selectedAcademicYear?: string;
  onChangeAcademicYear?: (year: string) => void;
  initialSelectedSchoolId?: string;
  initialSearchTerm?: string;
  navigationKey?: number;
  announcements?: Announcement[];
  onSendAnnouncement?: (payload: CreateAnnouncementInput) => void;
  onMarkAnnouncementRead?: (announcementId: string) => void;
  onDeleteAnnouncement?: (announcementId: string) => void;
  unreadAnnouncementsCount?: number;
}

interface ClassPerformanceSummary {
  classRoom: ClassRoom;
  institution: Institution;
  matriculados: number;
  male: number;
  female: number;
  metrics: AcademicPerformanceMetrics;
  avaliados: number;
  aprovados: number;
  aprovadosM: number;
  aprovadosF: number;
  recurso: number;
  reprovados: number;
  reprovadosDirectos: number;
  desistentes: number;
  transferidos: number;
  emCurso: number;
  taxaAproveitamento: number;
  taxaReprovacao: number;
  taxaAbandono: number;
  mediaMfd: number | null;
}

interface SchoolSummary {
  institution: Institution;
  classesCount: number;
  teachersCount: number;
  staffCount: number;
  totalPersonnel: number;
  matriculados: number;
  novasMatriculas: number;
  confirmados: number;
  enrollmentPaidCount: number;
  male: number;
  female: number;
  totalCapacity: number;
  metrics: AcademicPerformanceMetrics;
  avaliados: number;
  aprovados: number;
  aprovadosM: number;
  aprovadosF: number;
  recurso: number;
  reprovados: number;
  reprovadosDirectos: number;
  desistentes: number;
  transferidos: number;
  emCurso: number;
  taxaAproveitamento: number;
  taxaReprovacao: number;
  taxaAbandono: number;
  mediaMfd: number | null;
  classBreakdown: ClassPerformanceSummary[];
}

interface MunicipalitySummary {
  municipality: string;
  schoolsCount: number;
  publicSchoolsCount: number;
  privateSchoolsCount: number;
  comparticipadaSchoolsCount: number;
  activeSchoolsCount: number;
  classesCount: number;
  teachersCount: number;
  staffCount: number;
  totalCapacity: number;
  matriculados: number;
  male: number;
  female: number;
  metrics: AcademicPerformanceMetrics;
  avaliados: number;
  aprovados: number;
  recurso: number;
  reprovados: number;
  desistentes: number;
  transferidos: number;
  mediaMfd: number | null;
}

interface AcademicYearSummary {
  year: string;
  status: AcademicYearStatus;
  schoolsCount: number;
  classesCount: number;
  totalCapacity: number;
  matriculados: number;
  male: number;
  female: number;
  metrics: AcademicPerformanceMetrics;
  avaliados: number;
  aprovados: number;
  recurso: number;
  reprovados: number;
  desistentes: number;
  transferidos: number;
  mediaMfd: number | null;
}

type AgeBracketId =
  | '0_5'
  | '6_11'
  | '12_14'
  | '15_17'
  | '18_24'
  | '25_plus'
  | 'nao_informada';

interface AgeBracketDefinition {
  id: AgeBracketId;
  label: string;
  hint: string;
  min?: number;
  max?: number;
}

const AGE_BRACKETS: AgeBracketDefinition[] = [
  { id: '0_5', label: '0 – 5 anos', hint: 'Pré-Escolar / Infância', min: 0, max: 5 },
  { id: '6_11', label: '6 – 11 anos', hint: 'Ensino Primário', min: 6, max: 11 },
  { id: '12_14', label: '12 – 14 anos', hint: 'I Ciclo Secundário', min: 12, max: 14 },
  { id: '15_17', label: '15 – 17 anos', hint: 'II Ciclo / Médio', min: 15, max: 17 },
  { id: '18_24', label: '18 – 24 anos', hint: 'Jovens / Adultos / Sup.', min: 18, max: 24 },
  { id: '25_plus', label: '25+ anos', hint: 'Ensino de Adultos', min: 25, max: 120 },
  { id: 'nao_informada', label: 'Idade não informada', hint: 'Sem data de nascimento' }
];

const STAFF_NON_TEACHER_ROLES = new Set<UserRole>([
  'director_geral',
  'admin_institucional',
  'subdirector_pedagogico',
  'secretario_geral',
  'coordenador_curso',
  'funcionario_financeiro'
]);

const INSTITUTION_TYPE_LABELS: Record<Institution['institutionType'], string> = {
  publica: 'Pública',
  privada: 'Privada',
  comparticipada: 'Comparticipada'
};

const INSTITUTION_STATUS_META: Record<
  Institution['status'],
  { label: string; badgeClass: string }
> = {
  active: {
    label: 'Em Funcionamento',
    badgeClass: 'bg-[#eaf6ee] text-[#055827] border-[#cde6d5]'
  },
  trial: {
    label: 'Em Teste',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200'
  },
  pending_validation: {
    label: 'Pendente',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  suspended: {
    label: 'Suspensa',
    badgeClass: 'bg-red-50 text-red-700 border-red-200'
  }
};

const normalizeText = (value?: string) =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

function computeAgeYears(birthDate?: string): number | null {
  if (!birthDate) return null;
  const parsed = new Date(birthDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const monthDiff = now.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  if (age < 0 || age > 110) return null;
  return age;
}

function classifyAgeBracket(birthDate?: string): AgeBracketId {
  const age = computeAgeYears(birthDate);
  if (age === null) return 'nao_informada';
  if (age <= 5) return '0_5';
  if (age <= 11) return '6_11';
  if (age <= 14) return '12_14';
  if (age <= 17) return '15_17';
  if (age <= 24) return '18_24';
  return '25_plus';
}

function resolveEducationLevelBucket(
  subsystemCode: EducationSubsystemCode,
  gradeLevel: string
): { id: string; label: string; order: number } {
  const g = normalizeText(gradeLevel);

  if (
    subsystemCode === 'pre_escolar' ||
    subsystemCode === 'centro_infantil' ||
    /creche|maternal|bercario|jardim|iniciacao|pre-?escolar/.test(g)
  ) {
    return { id: 'pre_escolar', label: 'Educação Pré-Escolar & Iniciação', order: 1 };
  }

  if (subsystemCode === 'adultos' || /modulo|etapa|alfabet/.test(g)) {
    return { id: 'adultos', label: 'Ensino de Adultos / Alfabetização', order: 5 };
  }

  if (subsystemCode === 'especial') {
    return { id: 'especial', label: 'Educação Especial', order: 6 };
  }

  if (subsystemCode === 'superior' || /ano|licenciatura|mestrado/.test(g)) {
    return { id: 'superior', label: 'Ensino Superior', order: 7 };
  }

  const classMatch = g.match(/\b(\d{1,2})\s*[.º°ªa]?\s*classe\b/) || g.match(/^(\d{1,2})/);
  if (classMatch) {
    const num = parseInt(classMatch[1], 10);
    if (num >= 1 && num <= 6) {
      return { id: 'primario', label: 'Ensino Primário (1.ª – 6.ª Classe)', order: 2 };
    }
    if (num >= 7 && num <= 9) {
      return { id: 'i_ciclo', label: 'I Ciclo do Secundário (7.ª – 9.ª Classe)', order: 3 };
    }
    if (num >= 10 && num <= 13) {
      return {
        id: 'ii_ciclo',
        label: 'II Ciclo / Técnico / Pedagógico (10.ª – 13.ª Classe)',
        order: 4
      };
    }
  }

  if (subsystemCode === 'primario_geral') {
    return { id: 'primario', label: 'Ensino Primário (1.ª – 6.ª Classe)', order: 2 };
  }
  if (
    subsystemCode === 'tecnico_1' ||
    subsystemCode === 'tecnico_2' ||
    subsystemCode === 'pedagogico' ||
    subsystemCode === 'secundario_geral_2'
  ) {
    return {
      id: 'ii_ciclo',
      label: 'II Ciclo / Técnico / Pedagógico (10.ª – 13.ª Classe)',
      order: 4
    };
  }
  if (subsystemCode === 'secundario_geral_1') {
    return { id: 'i_ciclo', label: 'I Ciclo do Secundário (7.ª – 9.ª Classe)', order: 3 };
  }

  return { id: 'outros', label: 'Outros Níveis / Formação', order: 8 };
}

export const MunicipalDirectorDashboard: React.FC<MunicipalDirectorDashboardProps> = ({
  currentUser,
  activeRole = 'director_municipal',
  institutions,
  classes,
  students,
  teachers,
  schoolUsers = [],
  grades,
  subjects,
  activeSection,
  onSelectSection,
  selectedAcademicYear,
  onChangeAcademicYear,
  initialSelectedSchoolId,
  initialSearchTerm = '',
  navigationKey,
  announcements = [],
  onSendAnnouncement,
  onMarkAnnouncementRead,
  onDeleteAnnouncement,
  unreadAnnouncementsCount = 0
}) => {
  const isProvincial =
    activeRole === 'director_provincial' ||
    currentUser.role === 'director_provincial' ||
    String(activeSection).startsWith('provincial_');
  const sectionPrefix = isProvincial ? 'provincial' : 'municipal';
  const normalizedSection: 'dashboard' | 'schools' | 'enrollment' | 'performance' | 'communications' =
    activeSection.endsWith('_schools')
      ? 'schools'
      : activeSection.endsWith('_enrollment')
      ? 'enrollment'
      : activeSection.endsWith('_performance')
      ? 'performance'
      : activeSection.endsWith('_communications')
      ? 'communications'
      : 'dashboard';

  const municipalityName = currentUser.municipality || 'Município';
  const provinceName = currentUser.province || 'Província';
  const territoryLabel = isProvincial ? provinceName : municipalityName;

  const [searchQuery, setSearchQuery] = useState(initialSearchTerm);
  const [selectedMunicipalityFilter, setSelectedMunicipalityFilter] = useState<string>('todos');
  const [selectedSchoolFilter, setSelectedSchoolFilter] = useState<string>(
    initialSelectedSchoolId || 'todas'
  );
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<string>('todas');
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>(
    selectedAcademicYear || 'todos'
  );
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<
    'todos' | Institution['institutionType']
  >('todos');
  const [selectedPeriod, setSelectedPeriod] = useState<AcademicPerformancePeriod>('anual');
  const [enrollmentGroupTab, setEnrollmentGroupTab] = useState<
    | 'consolidado'
    | 'ano_lectivo'
    | 'municipio'
    | 'faixa_etaria'
    | 'escola'
    | 'classe'
    | 'turma'
    | 'situacao_alunos'
  >('consolidado');
  const [studentStatusFilter, setStudentStatusFilter] = useState<
    'todos' | StudentPerformanceCategory
  >('todos');
  const [studentAgeFilter, setStudentAgeFilter] = useState<'todas' | AgeBracketId>('todas');
  const [studentGenderFilter, setStudentGenderFilter] = useState<'todos' | 'M' | 'F'>('todos');

  useEffect(() => {
    if (selectedAcademicYear !== undefined) {
      setSelectedYearFilter(selectedAcademicYear);
    }
  }, [selectedAcademicYear]);

  const handleYearFilterChange = (yr: string) => {
    const normalized = yr === 'todos' ? 'todos' : normalizeAcademicYear(yr);
    setSelectedYearFilter(normalized);
    onChangeAcademicYear?.(normalized);
  };

  // Drill-down modal para inspecionar uma escola ou consultar pauta de turma
  const [inspectedSchoolId, setInspectedSchoolId] = useState<string | null>(
    initialSelectedSchoolId || null
  );
  const [pautaClassId, setPautaClassId] = useState<string | null>(null);
  const [pautaPeriod, setPautaPeriod] = useState<ConsolidatedPautaPeriod>('anual');

  useEffect(() => {
    if (navigationKey !== undefined && initialSelectedSchoolId) {
      setInspectedSchoolId(initialSelectedSchoolId);
      setSelectedSchoolFilter(initialSelectedSchoolId);
    }
  }, [initialSelectedSchoolId, navigationKey]);

  // Escolas pertencentes exclusivamente ao Município (ou à Província no perfil provincial)
  const municipalityInstitutions = useMemo(() => {
    if (isProvincial) {
      const targetProv = normalizeText(provinceName);
      if (!targetProv || targetProv === 'provincia') return institutions;
      return institutions.filter((inst) => {
        const instProv = normalizeText(inst.province);
        if (instProv === targetProv) return true;
        if (instProv === 'cuando cubango' && (targetProv === 'cubango' || targetProv === 'cuando')) {
          const inferred = findProvinceByMunicipality(inst.municipality);
          if (inferred) return normalizeText(inferred) === targetProv;
        }
        if (targetProv === 'cuando cubango' && (instProv === 'cubango' || instProv === 'cuando')) {
          return true;
        }
        return false;
      });
    }
    const targetMun = normalizeText(municipalityName);
    if (!targetMun || targetMun === 'municipio') return institutions;
    return institutions.filter((inst) => normalizeText(inst.municipality) === targetMun);
  }, [institutions, isProvincial, provinceName, municipalityName]);

  const municipalityInstIds = useMemo(
    () => new Set(municipalityInstitutions.map((i) => i.id)),
    [municipalityInstitutions]
  );

  // Municípios da província (oficiais + cadastrados nas escolas)
  const provinceMunicipalitiesWithCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (isProvincial) {
      getMunicipalitiesByProvince(provinceName).forEach((mun) => {
        map.set(mun, 0);
      });
    }
    municipalityInstitutions.forEach((inst) => {
      const mun = (inst.municipality || '').trim();
      if (!mun) return;
      const existingKey = Array.from(map.keys()).find(
        (k) => normalizeText(k) === normalizeText(mun)
      );
      if (existingKey) {
        map.set(existingKey, (map.get(existingKey) || 0) + 1);
      } else {
        map.set(mun, 1);
      }
    });
    return Array.from(map.entries())
      .map(([municipality, schoolsCount]) => ({ municipality, schoolsCount }))
      .sort((a, b) => {
        if (b.schoolsCount !== a.schoolsCount) return b.schoolsCount - a.schoolsCount;
        return a.municipality.localeCompare(b.municipality, 'pt');
      });
  }, [isProvincial, provinceName, municipalityInstitutions]);

  // Todos os anos lectivos existentes no território (configurados + turmas + alunos + histórico + notas)
  const availableYearEntries = useMemo<AcademicYearEntry[]>(() => {
    return resolveInstitutionAcademicYears(
      null,
      classes.filter((c) => municipalityInstIds.has(c.institutionId)),
      students.filter((s) => municipalityInstIds.has(s.institutionId)),
      grades.filter((g) => municipalityInstIds.has(g.institutionId)),
      [],
      municipalityInstitutions
    );
  }, [municipalityInstitutions, municipalityInstIds, classes, students, grades]);

  const availableYears = useMemo(
    () => availableYearEntries.map((entry) => entry.year),
    [availableYearEntries]
  );

  const munClasses = useMemo(
    () =>
      classes.filter((c) => {
        if (!municipalityInstIds.has(c.institutionId)) return false;
        if (selectedYearFilter !== 'todos') {
          return normalizeAcademicYear(c.academicYear) === normalizeAcademicYear(selectedYearFilter);
        }
        return true;
      }),
    [classes, municipalityInstIds, selectedYearFilter]
  );

  const munStudents = useMemo(() => {
    const base = students.filter((s) => municipalityInstIds.has(s.institutionId));
    if (selectedYearFilter === 'todos') return base;
    return base
      .map((s) => getStudentForAcademicYear(s, selectedYearFilter))
      .filter((s): s is Student => s !== null);
  }, [students, municipalityInstIds, selectedYearFilter]);

  const munTeachers = useMemo(
    () => teachers.filter((t) => municipalityInstIds.has(t.institutionId)),
    [teachers, municipalityInstIds]
  );

  const munStaffByInstitution = useMemo(() => {
    const map = new Map<string, SchoolUser[]>();
    const seenByInst = new Map<string, Set<string>>();

    schoolUsers.forEach((u) => {
      if (!u.institutionId || !municipalityInstIds.has(u.institutionId)) return;
      if (!STAFF_NON_TEACHER_ROLES.has(u.role)) return;
      if (u.status === 'inactivo') return;

      const dedupKey = (u.email || u.id).trim().toLowerCase();
      const seen = seenByInst.get(u.institutionId) || new Set<string>();
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);
      seenByInst.set(u.institutionId, seen);

      const list = map.get(u.institutionId) || [];
      list.push(u);
      map.set(u.institutionId, list);
    });

    return map;
  }, [schoolUsers, municipalityInstIds]);

  // Avaliações oficiais MED de todos os alunos no município para o período seleccionado
  const evaluatedData = useMemo(() => {
    const allEvaluations: StudentPerformanceEvaluation[] = [];
    const evalsByInstitution = new Map<string, StudentPerformanceEvaluation[]>();

    municipalityInstitutions.forEach((inst) => {
      const instClasses = munClasses.filter((c) => c.institutionId === inst.id);
      const instStudents = munStudents.filter((s) => s.institutionId === inst.id);
      const instSubjects = subjects.filter((s) => s.institutionId === inst.id);
      const instGrades = grades.filter((g) => g.institutionId === inst.id);

      const instEvals = evaluateStudentsPerformance({
        students: instStudents,
        classes: instClasses,
        grades: instGrades,
        period: selectedPeriod,
        academicYear: selectedYearFilter !== 'todos' ? selectedYearFilter : undefined,
        customSubjects: instSubjects,
        pedagogicalConfig: inst.pedagogicalConfig
      });

      evalsByInstitution.set(inst.id, instEvals);
      allEvaluations.push(...instEvals);
    });

    return { allEvaluations, evalsByInstitution };
  }, [
    municipalityInstitutions,
    munClasses,
    munStudents,
    subjects,
    grades,
    selectedPeriod,
    selectedYearFilter
  ]);

  // Cálculo rigoroso por escola e por turma (usando o motor oficial MED)
  const schoolSummaries = useMemo<SchoolSummary[]>(() => {
    return municipalityInstitutions.map((inst) => {
      const instClasses = munClasses.filter((c) => c.institutionId === inst.id);
      const instStudents = munStudents.filter((s) => s.institutionId === inst.id);
      const instTeachers = munTeachers.filter((t) => t.institutionId === inst.id);
      const instStaff = munStaffByInstitution.get(inst.id) || [];
      const instSubjects = subjects.filter((s) => s.institutionId === inst.id);
      const instGrades = grades.filter((g) => g.institutionId === inst.id);
      const instEvals = evaluatedData.evalsByInstitution.get(inst.id) || [];

      const evalsByClass = new Map<string, StudentPerformanceEvaluation[]>();
      instEvals.forEach((ev) => {
        const list = evalsByClass.get(ev.classId) || [];
        list.push(ev);
        evalsByClass.set(ev.classId, list);
      });

      const classBreakdown: ClassPerformanceSummary[] = instClasses.map((cls) => {
        const clsStudents = instStudents.filter((s) => s.classId === cls.id);
        const clsEvals = evalsByClass.get(cls.id) || [];
        const clsMetrics = computePerformanceMetrics(clsEvals, true);
        const clsSubjects = resolveSubjectsForClass(
          cls.subsystemCode,
          cls.gradeLevel,
          cls.courseName,
          instSubjects,
          cls.subjects
        );

        // Fallback para média MFD da pauta se o período for anual
        const mfdValues: number[] = [];
        if (selectedPeriod === 'anual') {
          const rows = buildConsolidatedPautaRows(
            cls,
            clsStudents,
            clsSubjects,
            instGrades,
            inst.pedagogicalConfig
          );
          rows.forEach((row) => {
            row.subjectSummaries.forEach((sub) => {
              if (sub.mfd !== undefined && !isNaN(sub.mfd)) {
                mfdValues.push(sub.mfd);
              }
            });
          });
        } else {
          clsEvals.forEach((ev) => {
            if (ev.overallAverage !== undefined && Number.isFinite(ev.overallAverage)) {
              mfdValues.push(ev.overallAverage);
            }
          });
        }

        const mediaMfd =
          mfdValues.length > 0
            ? Number(
                (mfdValues.reduce((acc, v) => acc + v, 0) / mfdValues.length).toFixed(1)
              )
            : clsMetrics.mediaGeral;

        return {
          classRoom: cls,
          institution: inst,
          matriculados: clsStudents.length,
          male: clsStudents.filter((s) => s.gender === 'M').length,
          female: clsStudents.filter((s) => s.gender === 'F').length,
          metrics: clsMetrics,
          avaliados: clsMetrics.Avaliados,
          aprovados: clsMetrics.Aprovados,
          aprovadosM: clsMetrics.masculino.Aprovados,
          aprovadosF: clsMetrics.feminino.Aprovados,
          recurso: clsMetrics.emRecurso,
          reprovados: clsMetrics.Reprovados,
          reprovadosDirectos: clsMetrics.reprovadosDirectos,
          desistentes: clsMetrics.Desistentes,
          transferidos: clsMetrics.Transferidos,
          emCurso: clsMetrics.naoAvaliados,
          taxaAproveitamento: Math.round(clsMetrics.Taxa_Aprovacao),
          taxaReprovacao: Math.round(clsMetrics.Taxa_Reprovacao),
          taxaAbandono: Math.round(clsMetrics.Taxa_Abandono),
          mediaMfd
        };
      });

      const instMetrics = computePerformanceMetrics(instEvals, true);
      const male = instStudents.filter((s) => s.gender === 'M').length;
      const female = instStudents.filter((s) => s.gender === 'F').length;
      const totalCapacity = instClasses.reduce((sum, c) => sum + c.maxCapacity, 0);

      const confirmados = instStudents.filter(
        (s) =>
          s.academicStatus === 'confirmado' ||
          ((s.academicHistory?.length || 0) > 0 &&
            s.academicStatus !== 'transferido' &&
            s.academicStatus !== 'desistente')
      ).length;
      const novasMatriculas = instStudents.filter(
        (s) =>
          s.academicStatus === 'matriculado' && (s.academicHistory?.length || 0) === 0
      ).length;
      const enrollmentPaidCount = instStudents.filter((s) => s.enrollmentFeePaid).length;

      const validMedias = classBreakdown
        .map((c) => c.mediaMfd)
        .filter((v): v is number => v !== null);
      const mediaMfd =
        validMedias.length > 0
          ? Number(
              (validMedias.reduce((acc, v) => acc + v, 0) / validMedias.length).toFixed(1)
            )
          : instMetrics.mediaGeral;

      // Garantir mínimo de 1 funcionário caso a escola tenha director cadastrado mas sem registo em schoolUsers
      const staffCount = instStaff.length > 0 ? instStaff.length : inst.directorName ? 1 : 0;

      return {
        institution: inst,
        classesCount: instClasses.length,
        teachersCount: instTeachers.length,
        staffCount,
        totalPersonnel: instTeachers.length + staffCount,
        matriculados: instStudents.length,
        novasMatriculas,
        confirmados,
        enrollmentPaidCount,
        male,
        female,
        totalCapacity,
        metrics: instMetrics,
        avaliados: instMetrics.Avaliados,
        aprovados: instMetrics.Aprovados,
        aprovadosM: instMetrics.masculino.Aprovados,
        aprovadosF: instMetrics.feminino.Aprovados,
        recurso: instMetrics.emRecurso,
        reprovados: instMetrics.Reprovados,
        reprovadosDirectos: instMetrics.reprovadosDirectos,
        desistentes: instMetrics.Desistentes,
        transferidos: instMetrics.Transferidos,
        emCurso: instMetrics.naoAvaliados,
        taxaAproveitamento: Math.round(instMetrics.Taxa_Aprovacao),
        taxaReprovacao: Math.round(instMetrics.Taxa_Reprovacao),
        taxaAbandono: Math.round(instMetrics.Taxa_Abandono),
        mediaMfd,
        classBreakdown
      };
    });
  }, [
    municipalityInstitutions,
    munClasses,
    munStudents,
    munTeachers,
    munStaffByInstitution,
    subjects,
    grades,
    evaluatedData.evalsByInstitution,
    selectedPeriod
  ]);

  // Consolidado Geral do Município
  const municipalTotals = useMemo(() => {
    const schoolsCount = schoolSummaries.length;
    const publicSchoolsCount = schoolSummaries.filter(
      (s) => s.institution.institutionType === 'publica'
    ).length;
    const privateSchoolsCount = schoolSummaries.filter(
      (s) => s.institution.institutionType === 'privada'
    ).length;
    const comparticipadaSchoolsCount = schoolSummaries.filter(
      (s) => s.institution.institutionType === 'comparticipada'
    ).length;
    const activeSchoolsCount = schoolSummaries.filter(
      (s) => s.institution.status === 'active'
    ).length;
    const inactiveSchoolsCount = schoolsCount - activeSchoolsCount;

    const classesCount = schoolSummaries.reduce((sum, s) => sum + s.classesCount, 0);
    const teachersCount = schoolSummaries.reduce((sum, s) => sum + s.teachersCount, 0);
    const staffCount = schoolSummaries.reduce((sum, s) => sum + s.staffCount, 0);
    const totalPersonnel = teachersCount + staffCount;

    const matriculados = schoolSummaries.reduce((sum, s) => sum + s.matriculados, 0);
    const novasMatriculas = schoolSummaries.reduce((sum, s) => sum + s.novasMatriculas, 0);
    const confirmados = schoolSummaries.reduce((sum, s) => sum + s.confirmados, 0);
    const enrollmentPaidCount = schoolSummaries.reduce(
      (sum, s) => sum + s.enrollmentPaidCount,
      0
    );
    const male = schoolSummaries.reduce((sum, s) => sum + s.male, 0);
    const female = schoolSummaries.reduce((sum, s) => sum + s.female, 0);
    const totalCapacity = schoolSummaries.reduce((sum, s) => sum + s.totalCapacity, 0);

    const metrics = computePerformanceMetrics(evaluatedData.allEvaluations, true);
    const schoolMedias = schoolSummaries
      .map((s) => s.mediaMfd)
      .filter((v): v is number => v !== null);
    const mediaMfdGeral =
      schoolMedias.length > 0
        ? Number((schoolMedias.reduce((acc, v) => acc + v, 0) / schoolMedias.length).toFixed(1))
        : metrics.mediaGeral;

    const activeMunicipalitiesCount = new Set(
      schoolSummaries
        .map((s) => normalizeText(s.institution.municipality))
        .filter(Boolean)
    ).size;

    return {
      schoolsCount,
      publicSchoolsCount,
      privateSchoolsCount,
      comparticipadaSchoolsCount,
      activeSchoolsCount,
      inactiveSchoolsCount,
      activeMunicipalitiesCount,
      classesCount,
      teachersCount,
      staffCount,
      totalPersonnel,
      matriculados,
      novasMatriculas,
      confirmados,
      enrollmentPaidCount,
      enrollmentPaidPct:
        matriculados > 0 ? Math.round((enrollmentPaidCount / matriculados) * 100) : 0,
      male,
      female,
      malePct: matriculados > 0 ? Math.round((male / matriculados) * 100) : 0,
      femalePct: matriculados > 0 ? Math.round((female / matriculados) * 100) : 0,
      totalCapacity,
      occupancyPct:
        totalCapacity > 0 ? Math.min(100, Math.round((matriculados / totalCapacity) * 100)) : 0,
      metrics,
      mediaMfdGeral,
      avaliados: metrics.Avaliados,
      aprovados: metrics.Aprovados,
      aprovadosM: metrics.masculino.Aprovados,
      aprovadosF: metrics.feminino.Aprovados,
      recurso: metrics.emRecurso,
      reprovados: metrics.Reprovados,
      reprovadosDirectos: metrics.reprovadosDirectos,
      desistentes: metrics.Desistentes,
      transferidos: metrics.Transferidos,
      emCurso: metrics.naoAvaliados,
      taxaAproveitamento: Math.round(metrics.Taxa_Aprovacao),
      taxaReprovacao: Math.round(metrics.Taxa_Reprovacao),
      taxaAbandono: Math.round(metrics.Taxa_Abandono)
    };
  }, [schoolSummaries, evaluatedData.allEvaluations]);

  // Lista única de Classes disponíveis para filtros
  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    munClasses.forEach((c) => set.add(c.gradeLevel));
    munStudents.forEach((s) => set.add(s.gradeLevel));
    return Array.from(set).sort(compareGradeLevels);
  }, [munClasses, munStudents]);

  // Filtragem de escolas (por pesquisa, município, escola seleccionada e natureza pública/privada)
  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetMunFilter = normalizeText(selectedMunicipalityFilter);
    return schoolSummaries.filter((s) => {
      if (
        isProvincial &&
        selectedMunicipalityFilter !== 'todos' &&
        normalizeText(s.institution.municipality) !== targetMunFilter
      ) {
        return false;
      }
      if (selectedSchoolFilter !== 'todas' && s.institution.id !== selectedSchoolFilter) {
        return false;
      }
      if (selectedTypeFilter !== 'todos' && s.institution.institutionType !== selectedTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.institution.name.toLowerCase().includes(q) ||
        s.institution.acronym.toLowerCase().includes(q) ||
        s.institution.code.toLowerCase().includes(q) ||
        s.institution.directorName.toLowerCase().includes(q) ||
        (s.institution.municipality || '').toLowerCase().includes(q) ||
        (s.institution.phone || '').toLowerCase().includes(q) ||
        (s.institution.email || '').toLowerCase().includes(q) ||
        (s.institution.commune || '').toLowerCase().includes(q)
      );
    });
  }, [
    schoolSummaries,
    isProvincial,
    selectedMunicipalityFilter,
    selectedSchoolFilter,
    selectedTypeFilter,
    searchQuery
  ]);

  const filteredSchoolIds = useMemo(
    () => new Set(filteredSchools.map((s) => s.institution.id)),
    [filteredSchools]
  );

  // Consolidado por Município (com escolas, turmas, alunos M/F, aproveitamento & rendimento)
  const municipalitySummaries = useMemo<MunicipalitySummary[]>(() => {
    const groupMap = new Map<
      string,
      {
        municipality: string;
        schools: SchoolSummary[];
      }
    >();

    filteredSchools.forEach((s) => {
      const munLabel = (s.institution.municipality || 'Sem Município').trim();
      const key = normalizeText(munLabel) || 'sem_municipio';
      const existing = groupMap.get(key) || { municipality: munLabel, schools: [] };
      existing.schools.push(s);
      groupMap.set(key, existing);
    });

    return Array.from(groupMap.values())
      .map(({ municipality, schools }) => {
        const evals = schools.flatMap(
          (s) => evaluatedData.evalsByInstitution.get(s.institution.id) || []
        );
        const filteredEvals =
          selectedGradeFilter !== 'todas'
            ? evals.filter((ev) => ev.gradeLevel === selectedGradeFilter)
            : evals;
        const metrics = computePerformanceMetrics(filteredEvals, true);
        const validMedias = schools
          .map((s) => s.mediaMfd)
          .filter((v): v is number => v !== null);
        const mediaMfd =
          validMedias.length > 0
            ? Number((validMedias.reduce((acc, v) => acc + v, 0) / validMedias.length).toFixed(1))
            : metrics.mediaGeral;

        return {
          municipality,
          schoolsCount: schools.length,
          publicSchoolsCount: schools.filter((s) => s.institution.institutionType === 'publica')
            .length,
          privateSchoolsCount: schools.filter((s) => s.institution.institutionType === 'privada')
            .length,
          comparticipadaSchoolsCount: schools.filter(
            (s) => s.institution.institutionType === 'comparticipada'
          ).length,
          activeSchoolsCount: schools.filter((s) => s.institution.status === 'active').length,
          classesCount: schools.reduce((sum, s) => sum + s.classesCount, 0),
          teachersCount: schools.reduce((sum, s) => sum + s.teachersCount, 0),
          staffCount: schools.reduce((sum, s) => sum + s.staffCount, 0),
          totalCapacity: schools.reduce((sum, s) => sum + s.totalCapacity, 0),
          matriculados: metrics.Total_Matriculados,
          male: metrics.masculino.Total_Matriculados,
          female: metrics.feminino.Total_Matriculados,
          metrics,
          avaliados: metrics.Avaliados,
          aprovados: metrics.Aprovados,
          recurso: metrics.emRecurso,
          reprovados: metrics.Reprovados,
          desistentes: metrics.Desistentes,
          transferidos: metrics.Transferidos,
          mediaMfd
        };
      })
      .sort((a, b) => {
        if (b.matriculados !== a.matriculados) return b.matriculados - a.matriculados;
        return a.municipality.localeCompare(b.municipality, 'pt');
      });
  }, [filteredSchools, evaluatedData.evalsByInstitution, selectedGradeFilter]);

  // Consolidado por Ano Lectivo (Todos os Anos Lectivos do Território)
  const academicYearSummaries = useMemo<AcademicYearSummary[]>(() => {
    const targetMunFilter = normalizeText(selectedMunicipalityFilter);
    const scopedInsts = municipalityInstitutions.filter((inst) => {
      if (
        isProvincial &&
        selectedMunicipalityFilter !== 'todos' &&
        normalizeText(inst.municipality) !== targetMunFilter
      ) {
        return false;
      }
      if (selectedSchoolFilter !== 'todas' && inst.id !== selectedSchoolFilter) {
        return false;
      }
      if (selectedTypeFilter !== 'todos' && inst.institutionType !== selectedTypeFilter) {
        return false;
      }
      return true;
    });

    return availableYearEntries.map((entry) => {
      const yr = entry.year;
      const yearEvaluations: StudentPerformanceEvaluation[] = [];
      let schoolsCount = 0;
      let classesCount = 0;
      let totalCapacity = 0;

      scopedInsts.forEach((inst) => {
        const yrClasses = classes.filter(
          (c) =>
            c.institutionId === inst.id &&
            normalizeAcademicYear(c.academicYear) === yr &&
            (selectedGradeFilter === 'todas' || c.gradeLevel === selectedGradeFilter)
        );
        const yrStudents = students
          .filter((s) => s.institutionId === inst.id)
          .map((s) => getStudentForAcademicYear(s, yr))
          .filter(
            (s): s is Student =>
              s !== null &&
              (selectedGradeFilter === 'todas' || s.gradeLevel === selectedGradeFilter)
          );

        const instHasConfiguredYear =
          (inst.activeAcademicYear && normalizeAcademicYear(inst.activeAcademicYear) === yr) ||
          (inst.academicYears || []).some((y) => normalizeAcademicYear(y.year) === yr);

        if (yrClasses.length > 0 || yrStudents.length > 0 || instHasConfiguredYear) {
          schoolsCount += 1;
        }

        classesCount += yrClasses.length;
        totalCapacity += yrClasses.reduce((sum, c) => sum + c.maxCapacity, 0);

        if (yrStudents.length > 0) {
          const instSubjects = subjects.filter((s) => s.institutionId === inst.id);
          const instGrades = grades.filter((g) => g.institutionId === inst.id);
          const evals = evaluateStudentsPerformance({
            students: yrStudents,
            classes: yrClasses,
            grades: instGrades,
            period: selectedPeriod,
            academicYear: yr,
            customSubjects: instSubjects,
            pedagogicalConfig: inst.pedagogicalConfig
          });
          yearEvaluations.push(...evals);
        }
      });

      const metrics = computePerformanceMetrics(yearEvaluations, true);
      return {
        year: yr,
        status: entry.status,
        schoolsCount,
        classesCount,
        totalCapacity,
        matriculados: metrics.Total_Matriculados,
        male: metrics.masculino.Total_Matriculados,
        female: metrics.feminino.Total_Matriculados,
        metrics,
        avaliados: metrics.Avaliados,
        aprovados: metrics.Aprovados,
        recurso: metrics.emRecurso,
        reprovados: metrics.Reprovados,
        desistentes: metrics.Desistentes,
        transferidos: metrics.Transferidos,
        mediaMfd: metrics.mediaGeral
      };
    });
  }, [
    availableYearEntries,
    municipalityInstitutions,
    isProvincial,
    selectedMunicipalityFilter,
    selectedSchoolFilter,
    selectedTypeFilter,
    selectedGradeFilter,
    classes,
    students,
    subjects,
    grades,
    selectedPeriod
  ]);

  // Todas as turmas do município filtradas
  const filteredClassPerformances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schoolSummaries
      .filter((s) => filteredSchoolIds.has(s.institution.id))
      .flatMap((s) => s.classBreakdown)
      .filter((item) => {
        if (
          selectedGradeFilter !== 'todas' &&
          item.classRoom.gradeLevel !== selectedGradeFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          item.institution.name.toLowerCase().includes(q) ||
          item.classRoom.name.toLowerCase().includes(q) ||
          item.classRoom.code.toLowerCase().includes(q) ||
          item.classRoom.gradeLevel.toLowerCase().includes(q)
        );
      });
  }, [schoolSummaries, filteredSchoolIds, selectedGradeFilter, searchQuery]);

  // Avaliações de alunos filtradas pelos filtros globais (escola, classe, tipo, pesquisa)
  const filteredEvaluations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const instNameMap = new Map(municipalityInstitutions.map((i) => [i.id, i]));
    return evaluatedData.allEvaluations.filter((ev) => {
      if (!filteredSchoolIds.has(ev.student.institutionId)) return false;
      if (selectedGradeFilter !== 'todas' && ev.gradeLevel !== selectedGradeFilter) {
        return false;
      }
      if (!q) return true;
      const inst = instNameMap.get(ev.student.institutionId);
      return (
        ev.student.fullName.toLowerCase().includes(q) ||
        ev.student.processNumber.toLowerCase().includes(q) ||
        ev.className.toLowerCase().includes(q) ||
        ev.gradeLevel.toLowerCase().includes(q) ||
        (inst?.name || '').toLowerCase().includes(q) ||
        (inst?.directorName || '').toLowerCase().includes(q)
      );
    });
  }, [
    evaluatedData.allEvaluations,
    filteredSchoolIds,
    selectedGradeFilter,
    searchQuery,
    municipalityInstitutions
  ]);

  // Métricas filtradas dos alunos (considera filtros activos)
  const filteredMetrics = useMemo(
    () => computePerformanceMetrics(filteredEvaluations, true),
    [filteredEvaluations]
  );

  // Distribuição dos Alunos por Subsistemas de Ensino
  const subsystemDistribution = useMemo(() => {
    const map = new Map<
      EducationSubsystemCode,
      {
        code: EducationSubsystemCode;
        name: string;
        schools: Set<string>;
        classes: Set<string>;
        male: number;
        female: number;
        total: number;
        aprovados: number;
        reprovados: number;
        transferidos: number;
        desistentes: number;
      }
    >();

    // Incluir subsistemas declarados pelas escolas mesmo sem alunos ainda
    filteredSchools.forEach((s) => {
      (s.institution.subsystems || []).forEach((code) => {
        if (!map.has(code)) {
          map.set(code, {
            code,
            name: getSubsystemDisplayName(code),
            schools: new Set<string>(),
            classes: new Set<string>(),
            male: 0,
            female: 0,
            total: 0,
            aprovados: 0,
            reprovados: 0,
            transferidos: 0,
            desistentes: 0
          });
        }
        map.get(code)!.schools.add(s.institution.id);
      });
    });

    filteredClassPerformances.forEach((c) => {
      const code = c.classRoom.subsystemCode;
      if (!map.has(code)) {
        map.set(code, {
          code,
          name: getSubsystemDisplayName(code),
          schools: new Set<string>(),
          classes: new Set<string>(),
          male: 0,
          female: 0,
          total: 0,
          aprovados: 0,
          reprovados: 0,
          transferidos: 0,
          desistentes: 0
        });
      }
      const bucket = map.get(code)!;
      bucket.schools.add(c.institution.id);
      bucket.classes.add(c.classRoom.id);
    });

    filteredEvaluations.forEach((ev) => {
      const code = ev.subsystemCode;
      if (!map.has(code)) {
        map.set(code, {
          code,
          name: getSubsystemDisplayName(code),
          schools: new Set<string>(),
          classes: new Set<string>(),
          male: 0,
          female: 0,
          total: 0,
          aprovados: 0,
          reprovados: 0,
          transferidos: 0,
          desistentes: 0
        });
      }
      const bucket = map.get(code)!;
      bucket.schools.add(ev.student.institutionId);
      bucket.classes.add(ev.classId);
      bucket.total += 1;
      if (ev.student.gender === 'M') bucket.male += 1;
      else bucket.female += 1;
      if (ev.category === 'aprovado') bucket.aprovados += 1;
      else if (ev.category === 'reprovado' || ev.category === 'recurso') bucket.reprovados += 1;
      else if (ev.category === 'transferido') bucket.transferidos += 1;
      else if (ev.category === 'desistente') bucket.desistentes += 1;
    });

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredSchools, filteredClassPerformances, filteredEvaluations]);

  // Distribuição dos Alunos por Níveis de Ensino
  const levelDistribution = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        label: string;
        order: number;
        schools: Set<string>;
        classes: Set<string>;
        male: number;
        female: number;
        total: number;
        aprovados: number;
        reprovados: number;
        transferidos: number;
        desistentes: number;
      }
    >();

    filteredClassPerformances.forEach((c) => {
      const lvl = resolveEducationLevelBucket(c.classRoom.subsystemCode, c.classRoom.gradeLevel);
      if (!map.has(lvl.id)) {
        map.set(lvl.id, {
          ...lvl,
          schools: new Set<string>(),
          classes: new Set<string>(),
          male: 0,
          female: 0,
          total: 0,
          aprovados: 0,
          reprovados: 0,
          transferidos: 0,
          desistentes: 0
        });
      }
      const bucket = map.get(lvl.id)!;
      bucket.schools.add(c.institution.id);
      bucket.classes.add(c.classRoom.id);
    });

    filteredEvaluations.forEach((ev) => {
      const lvl = resolveEducationLevelBucket(ev.subsystemCode, ev.gradeLevel);
      if (!map.has(lvl.id)) {
        map.set(lvl.id, {
          ...lvl,
          schools: new Set<string>(),
          classes: new Set<string>(),
          male: 0,
          female: 0,
          total: 0,
          aprovados: 0,
          reprovados: 0,
          transferidos: 0,
          desistentes: 0
        });
      }
      const bucket = map.get(lvl.id)!;
      bucket.schools.add(ev.student.institutionId);
      bucket.classes.add(ev.classId);
      bucket.total += 1;
      if (ev.student.gender === 'M') bucket.male += 1;
      else bucket.female += 1;
      if (ev.category === 'aprovado') bucket.aprovados += 1;
      else if (ev.category === 'reprovado' || ev.category === 'recurso') bucket.reprovados += 1;
      else if (ev.category === 'transferido') bucket.transferidos += 1;
      else if (ev.category === 'desistente') bucket.desistentes += 1;
    });

    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  }, [filteredClassPerformances, filteredEvaluations]);

  // Distribuição dos Alunos por Faixa Etária
  const ageBracketStats = useMemo(() => {
    const counts = new Map<
      AgeBracketId,
      {
        def: AgeBracketDefinition;
        male: number;
        female: number;
        total: number;
        aprovados: number;
        reprovados: number;
        transferidos: number;
        desistentes: number;
      }
    >();

    AGE_BRACKETS.forEach((def) => {
      counts.set(def.id, {
        def,
        male: 0,
        female: 0,
        total: 0,
        aprovados: 0,
        reprovados: 0,
        transferidos: 0,
        desistentes: 0
      });
    });

    let ageSum = 0;
    let ageKnownCount = 0;

    filteredEvaluations.forEach((ev) => {
      const bracketId = classifyAgeBracket(ev.student.birthDate);
      const age = computeAgeYears(ev.student.birthDate);
      if (age !== null) {
        ageSum += age;
        ageKnownCount += 1;
      }
      const row = counts.get(bracketId)!;
      row.total += 1;
      if (ev.student.gender === 'M') row.male += 1;
      else row.female += 1;
      if (ev.category === 'aprovado') row.aprovados += 1;
      else if (ev.category === 'reprovado' || ev.category === 'recurso') row.reprovados += 1;
      else if (ev.category === 'transferido') row.transferidos += 1;
      else if (ev.category === 'desistente') row.desistentes += 1;
    });

    return {
      rows: Array.from(counts.values()),
      averageAge: ageKnownCount > 0 ? (ageSum / ageKnownCount).toFixed(1) : null,
      ageKnownCount
    };
  }, [filteredEvaluations]);

  // Estatística agrupada por Classe (no Município/Província ou Escola seleccionada)
  const gradeEnrollmentStats = useMemo(() => {
    const map = new Map<
      string,
      {
        gradeLevel: string;
        schoolsCount: Set<string>;
        classesCount: number;
        male: number;
        female: number;
        total: number;
        capacity: number;
        avaliados: number;
        aprovados: number;
        recurso: number;
        reprovados: number;
        desistentes: number;
        transferidos: number;
        mediaSum: number;
        mediaCount: number;
        mediaMfd: number | null;
      }
    >();

    filteredClassPerformances.forEach((item) => {
      const key = item.classRoom.gradeLevel;
      const existing = map.get(key) || {
        gradeLevel: key,
        schoolsCount: new Set<string>(),
        classesCount: 0,
        male: 0,
        female: 0,
        total: 0,
        capacity: 0,
        avaliados: 0,
        aprovados: 0,
        recurso: 0,
        reprovados: 0,
        desistentes: 0,
        transferidos: 0,
        mediaSum: 0,
        mediaCount: 0,
        mediaMfd: null
      };
      existing.schoolsCount.add(item.institution.id);
      existing.classesCount += 1;
      existing.male += item.male;
      existing.female += item.female;
      existing.total += item.matriculados;
      existing.capacity += item.classRoom.maxCapacity;
      existing.avaliados += item.avaliados;
      existing.aprovados += item.aprovados;
      existing.recurso += item.recurso;
      existing.reprovados += item.reprovados;
      existing.desistentes += item.desistentes;
      existing.transferidos += item.transferidos;
      if (item.mediaMfd !== null) {
        existing.mediaSum += item.mediaMfd;
        existing.mediaCount += 1;
      }
      existing.mediaMfd =
        existing.mediaCount > 0
          ? Number((existing.mediaSum / existing.mediaCount).toFixed(1))
          : null;
      map.set(key, existing);
    });

    return Array.from(map.values()).sort((a, b) =>
      compareGradeLevels(a.gradeLevel, b.gradeLevel)
    );
  }, [filteredClassPerformances]);

  // Lista individual read-only filtrada por situação académica, género e faixa etária
  const filteredStudentStatusList = useMemo(() => {
    return filteredEvaluations.filter((ev) => {
      if (studentStatusFilter !== 'todos' && ev.category !== studentStatusFilter) {
        return false;
      }
      if (studentGenderFilter !== 'todos' && ev.student.gender !== studentGenderFilter) {
        return false;
      }
      if (
        studentAgeFilter !== 'todas' &&
        classifyAgeBracket(ev.student.birthDate) !== studentAgeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [filteredEvaluations, studentStatusFilter, studentGenderFilter, studentAgeFilter]);

  // Modal de Pauta Geral de uma turma seleccionada
  const activePautaData = useMemo(() => {
    if (!pautaClassId) return null;
    const cls = munClasses.find((c) => c.id === pautaClassId);
    if (!cls) return null;
    const inst = municipalityInstitutions.find((i) => i.id === cls.institutionId);
    if (!inst) return null;
    const targetClsYear = normalizeAcademicYear(cls.academicYear);
    const clsStudents = students
      .filter((s) => s.institutionId === inst.id)
      .map((s) => getStudentForAcademicYear(s, targetClsYear))
      .filter((s): s is Student => s !== null && s.classId === cls.id);
    const instSubjects = subjects.filter((s) => s.institutionId === inst.id);
    const clsSubjects = resolveSubjectsForClass(
      cls.subsystemCode,
      cls.gradeLevel,
      cls.courseName,
      instSubjects,
      cls.subjects
    );
    const instGrades = grades.filter((g) => g.institutionId === inst.id);
    return { cls, inst, clsStudents, clsSubjects, instGrades };
  }, [pautaClassId, munClasses, municipalityInstitutions, students, subjects, grades]);

  const inspectedSchool = useMemo(
    () => schoolSummaries.find((s) => s.institution.id === inspectedSchoolId) || null,
    [schoolSummaries, inspectedSchoolId]
  );

  // Exportação CSV do Consolidado Municipal ou Provincial Completo
  const handleExportMunicipalCsv = () => {
    const headers = [
      'Município',
      'Escola',
      'Código',
      'Natureza',
      'Estado',
      'Director Geral',
      'Telefone Director',
      'Email Escola',
      'Comuna / Bairro',
      'Turmas',
      'Professores',
      'Funcionários',
      'Matriculados (M)',
      'Matriculados (F)',
      'Total Matriculados',
      'Avaliados',
      'Aprovados',
      'Em Recurso',
      'Reprovados',
      'Desistentes',
      'Transferidos',
      'Rendimento Escolar (Média)',
      'Taxa Aprovação (%)',
      'Taxa Reprovação (%)',
      'Taxa Abandono (%)'
    ];
    const rows = filteredSchools.map((s) =>
      [
        `"${s.institution.municipality}"`,
        `"${s.institution.name}"`,
        `"${s.institution.code}"`,
        `"${INSTITUTION_TYPE_LABELS[s.institution.institutionType]}"`,
        `"${INSTITUTION_STATUS_META[s.institution.status]?.label || s.institution.status}"`,
        `"${s.institution.directorName}"`,
        `"${s.institution.phone || ''}"`,
        `"${s.institution.email || ''}"`,
        `"${s.institution.commune || s.institution.neighborhood || s.institution.municipality}"`,
        s.classesCount,
        s.teachersCount,
        s.staffCount,
        s.male,
        s.female,
        s.matriculados,
        s.avaliados,
        s.aprovados,
        s.recurso,
        s.reprovados,
        s.desistentes,
        s.transferidos,
        s.mediaMfd !== null ? s.mediaMfd.toFixed(1) : '--',
        formatPercentPT(s.metrics.Taxa_Aprovacao),
        formatPercentPT(s.metrics.Taxa_Reprovacao),
        formatPercentPT(s.metrics.Taxa_Abandono)
      ].join(';')
    );

    const totalsRow = [
      `"${isProvincial ? provinceName.toUpperCase() : municipalityName.toUpperCase()}"`,
      `"CONSOLIDADO ${isProvincial ? 'PROVINCIAL' : 'DO MUNICÍPIO'} (${territoryLabel.toUpperCase()})"`,
      `"${municipalTotals.schoolsCount} escolas"`,
      `"Púb:${municipalTotals.publicSchoolsCount} Priv:${municipalTotals.privateSchoolsCount}"`,
      `"Activas:${municipalTotals.activeSchoolsCount}"`,
      `""`,
      `""`,
      `""`,
      `"${provinceName || 'Angola'}"`,
      municipalTotals.classesCount,
      municipalTotals.teachersCount,
      municipalTotals.staffCount,
      municipalTotals.male,
      municipalTotals.female,
      municipalTotals.matriculados,
      municipalTotals.avaliados,
      municipalTotals.aprovados,
      municipalTotals.recurso,
      municipalTotals.reprovados,
      municipalTotals.desistentes,
      municipalTotals.transferidos,
      municipalTotals.mediaMfdGeral !== null ? municipalTotals.mediaMfdGeral.toFixed(1) : '--',
      formatPercentPT(municipalTotals.metrics.Taxa_Aprovacao),
      formatPercentPT(municipalTotals.metrics.Taxa_Reprovacao),
      formatPercentPT(municipalTotals.metrics.Taxa_Abandono)
    ].join(';');

    const csv = [
      `"REPÚBLICA DE ANGOLA - DIRECÇÃO ${
        isProvincial ? 'PROVINCIAL' : 'MUNICIPAL'
      } DA EDUCAÇÃO DE ${territoryLabel.toUpperCase()}"`,
      `"RELATÓRIO CONSOLIDADO ${isProvincial ? 'PROVINCIAL' : 'MUNICIPAL'} · PERÍODO: ${PERFORMANCE_PERIOD_LABELS[selectedPeriod].label.toUpperCase()} · ANO: ${
        selectedYearFilter === 'todos' ? 'TODOS OS ANOS' : selectedYearFilter
      } (${formatAngolaDate(new Date())})"`,
      headers.join(';'),
      ...rows,
      totalsRow
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Consolidado_${isProvincial ? 'Provincial' : 'Municipal'}_${territoryLabel.replace(/\s+/g, '_')}_${selectedPeriod}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const schoolsDropdownOptions = useMemo(() => {
    if (!isProvincial || selectedMunicipalityFilter === 'todos') {
      return municipalityInstitutions;
    }
    const targetMun = normalizeText(selectedMunicipalityFilter);
    return municipalityInstitutions.filter(
      (i) => normalizeText(i.municipality) === targetMun
    );
  }, [isProvincial, selectedMunicipalityFilter, municipalityInstitutions]);

  // Barra de filtros partilhada nas secções analíticas
  const renderFiltersBar = () => (
    <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] p-4 flex flex-col xl:flex-row gap-3 justify-between print:hidden">
      <div className="relative flex-1 min-w-[220px]">
        <Search className="w-4 h-4 text-[#4b6755] absolute left-3 top-2.5" />
        <input
          type="text"
          placeholder={
            isProvincial
              ? 'Pesquisar município, escola, director, turma, classe ou aluno na província...'
              : 'Pesquisar escola, director, turma, classe ou aluno no município...'
          }
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-[#f7fbf8] text-[#064e26] text-xs rounded-xl pl-9 pr-4 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {isProvincial && (
          <select
            value={selectedMunicipalityFilter}
            onChange={(e) => {
              setSelectedMunicipalityFilter(e.target.value);
              setSelectedSchoolFilter('todas');
            }}
            aria-label="Filtrar por Município"
            className="bg-[#f7fbf8] text-[#064e26] text-xs rounded-xl px-3 py-2 border border-[#cde6d5] font-semibold focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
          >
            <option value="todos">
              Todos os Municípios ({provinceMunicipalitiesWithCounts.length})
            </option>
            {provinceMunicipalitiesWithCounts.map((m) => (
              <option key={m.municipality} value={m.municipality}>
                {m.municipality}
                {m.schoolsCount > 0 ? ` (${m.schoolsCount} esc.)` : ''}
              </option>
            ))}
          </select>
        )}

        <select
          value={selectedYearFilter}
          onChange={(e) => handleYearFilterChange(e.target.value)}
          aria-label="Filtrar por Ano Lectivo"
          className="bg-[#f7fbf8] text-[#064e26] text-xs rounded-xl px-3 py-2 border border-[#cde6d5] font-bold focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
        >
          <option value="todos">
            Todos os Anos Lectivos ({availableYearEntries.length})
          </option>
          {availableYearEntries.map((entry) => (
            <option key={entry.year} value={entry.year}>
              Ano {entry.year} (
              {entry.status === 'encerrado'
                ? 'Encerrado'
                : entry.status === 'activo'
                ? 'Activo'
                : 'Planeado'}
              )
            </option>
          ))}
        </select>

        <select
          value={selectedPeriod}
          onChange={(e) => setSelectedPeriod(e.target.value as AcademicPerformancePeriod)}
          aria-label="Período de Aproveitamento"
          className="bg-[#eaf6ee] text-[#055827] text-xs rounded-xl px-3 py-2 border border-[#cde6d5] font-bold focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
        >
          <option value="1_trimestre">1.º Trimestre</option>
          <option value="2_trimestre">2.º Trimestre</option>
          <option value="3_trimestre">3.º Trimestre</option>
          <option value="anual">Anual Consolidado</option>
        </select>

        <select
          value={selectedTypeFilter}
          onChange={(e) => setSelectedTypeFilter(e.target.value as any)}
          aria-label="Natureza da Escola"
          className="bg-[#f7fbf8] text-[#064e26] text-xs rounded-xl px-3 py-2 border border-[#cde6d5] font-medium focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
        >
          <option value="todos">Públicas &amp; Privadas</option>
          <option value="publica">Públicas ({municipalTotals.publicSchoolsCount})</option>
          <option value="privada">Privadas ({municipalTotals.privateSchoolsCount})</option>
          {municipalTotals.comparticipadaSchoolsCount > 0 && (
            <option value="comparticipada">
              Comparticipadas ({municipalTotals.comparticipadaSchoolsCount})
            </option>
          )}
        </select>

        <select
          value={selectedSchoolFilter}
          onChange={(e) => setSelectedSchoolFilter(e.target.value)}
          aria-label="Filtrar por Escola"
          className="bg-[#f7fbf8] text-[#064e26] text-xs rounded-xl px-3 py-2 border border-[#cde6d5] font-medium focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
        >
          <option value="todas">
            Todas as Escolas ({schoolsDropdownOptions.length})
          </option>
          {schoolsDropdownOptions.map((inst) => (
            <option key={inst.id} value={inst.id}>
              {inst.acronym} — {inst.name}
            </option>
          ))}
        </select>

        {normalizedSection !== 'schools' && (
          <select
            value={selectedGradeFilter}
            onChange={(e) => setSelectedGradeFilter(e.target.value)}
            aria-label="Filtrar por Classe"
            className="bg-[#f7fbf8] text-[#064e26] text-xs rounded-xl px-3 py-2 border border-[#cde6d5] font-medium focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
          >
            <option value="todas">Todas as Classes ({availableGrades.length})</option>
            {availableGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={handleExportMunicipalCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#eaf6ee] hover:bg-[#d7efe0] border border-[#cde6d5] text-[#055827] text-xs font-bold transition cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#067836]" />
          <span>Exportar CSV</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#067836] to-[#149a45] hover:from-[#05652d] hover:to-[#11863b] text-white text-xs font-bold shadow-xs transition cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir</span>
        </button>
      </div>
    </div>
  );

  // Barra visível de selecção de Todos os Anos Lectivos
  const renderAcademicYearsStrip = () => {
    if (academicYearSummaries.length === 0) return null;
    return (
      <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-2 text-xs font-bold text-[#064e26]">
          <Calendar className="w-4 h-4 text-[#067836] shrink-0" />
          <span>Anos Lectivos ({availableYears.length}):</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleYearFilterChange('todos')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border tabular-nums ${
              selectedYearFilter === 'todos'
                ? 'bg-[#067836] text-white border-[#067836] shadow-xs'
                : 'bg-[#f7fbf8] text-[#064e26] border-[#cde6d5] hover:bg-[#eaf6ee]'
            }`}
          >
            Todos os Anos Lectivos ({availableYears.length})
          </button>

          {academicYearSummaries.map((yrSummary) => {
            const isSelected =
              selectedYearFilter !== 'todos' &&
              normalizeAcademicYear(selectedYearFilter) === yrSummary.year;
            const statusText =
              yrSummary.status === 'encerrado'
                ? 'Encerrado'
                : yrSummary.status === 'activo'
                ? 'Activo'
                : 'Planeado';
            return (
              <button
                key={yrSummary.year}
                type="button"
                onClick={() => handleYearFilterChange(yrSummary.year)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border tabular-nums ${
                  isSelected
                    ? 'bg-[#067836] text-white border-[#067836] shadow-xs'
                    : 'bg-[#f7fbf8] text-[#064e26] border-[#cde6d5] hover:bg-[#eaf6ee]'
                }`}
              >
                <span>{yrSummary.year}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : yrSummary.status === 'encerrado'
                      ? 'bg-slate-100 text-slate-600'
                      : yrSummary.status === 'activo'
                      ? 'bg-[#eaf6ee] text-[#055827] border border-[#cde6d5]'
                      : 'bg-sky-50 text-sky-700'
                  }`}
                >
                  {statusText} · {yrSummary.matriculados} al.
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Secção de Comunicados funciona mesmo que o município/província ainda não tenha escolas cadastradas
  if (normalizedSection === 'communications') {
    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#046d31] via-[#0b843d] to-[#17a24c] text-white px-5 sm:px-7 py-5 shadow-[0_10px_28px_rgba(3,94,41,0.16)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100/90 block">
                {isProvincial
                  ? 'Direcção Provincial da Educação · República de Angola'
                  : `Direcção Municipal da Educação ${provinceName ? `· ${provinceName}` : ''}`}
              </span>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
                Comunicados &amp; Circulares — {territoryLabel}
              </h1>
              <p className="text-xs text-emerald-50/90 mt-0.5">
                {isProvincial
                  ? 'Emissão de directivas provinciais para todas as escolas e municípios da província e acompanhamento de circulares da Administração Geral'
                  : 'Emissão de directivas oficiais para as escolas do município e acompanhamento de circulares da Administração Geral'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            {[
              { id: `${sectionPrefix}_dashboard`, key: 'dashboard', label: 'Painel Geral', icon: BarChart3 },
              { id: `${sectionPrefix}_schools`, key: 'schools', label: 'Escolas', icon: School },
              { id: `${sectionPrefix}_enrollment`, key: 'enrollment', label: 'Alunos & Matrículas', icon: Users },
              { id: `${sectionPrefix}_performance`, key: 'performance', label: 'Aproveitamento', icon: Award },
              { id: `${sectionPrefix}_communications`, key: 'communications', label: 'Comunicados', icon: Megaphone }
            ].map((item) => {
              const Icon = item.icon;
              const isActive = normalizedSection === item.key;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#064e26] shadow-sm'
                      : 'bg-white/15 text-white hover:bg-white/25 border border-white/20'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {onSendAnnouncement && onMarkAnnouncementRead ? (
          <AnnouncementsCenter
            announcements={announcements}
            currentUser={currentUser}
            activeRole={activeRole}
            currentInstitution={null}
            institutions={municipalityInstitutions}
            classes={[]}
            students={[]}
            teachers={[]}
            schoolUsers={[]}
            onSendAnnouncement={onSendAnnouncement}
            onMarkRead={onMarkAnnouncementRead}
            onDeleteAnnouncement={onDeleteAnnouncement}
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#dce7df] p-8 text-center text-xs text-[#4b6755]">
            Módulo de comunicados indisponível neste contexto.
          </div>
        )}
      </div>
    );
  }

  // Estado vazio se não houver escolas atribuídas ao município/província
  if (municipalityInstitutions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-[#046d31] via-[#0b843d] to-[#17a24c] rounded-2xl p-6 text-white shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              {isProvincial
                ? `Direcção Provincial da Educação de ${provinceName}`
                : `Direcção Municipal da Educação de ${municipalityName}`}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 mt-1">
              {isProvincial
                ? 'Supervisão Provincial de Municípios, Escolas, Matrículas e Aproveitamento Escolar'
                : `${provinceName ? `Província de ${provinceName} · ` : ''}Supervisão Municipal de Escolas, Matrículas e Aproveitamento Escolar`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection(`${sectionPrefix}_communications`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            <Megaphone className="w-4 h-4" />
            <span>Comunicados ({unreadAnnouncementsCount})</span>
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-[#dce7df] p-10 text-center space-y-2 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
          <Building2 className="w-10 h-10 text-[#067836] mx-auto opacity-80" />
          <h2 className="text-base font-bold text-[#064e26]">
            {isProvincial
              ? `Nenhuma escola registada na Província de ${provinceName}`
              : `Nenhuma escola registada no Município de ${municipalityName}`}
          </h2>
          <p className="text-xs text-[#4b6755] max-w-md mx-auto">
            {isProvincial ? (
              <>
                Quando o Super Administrador cadastrar ou associar instituições à província de{' '}
                <strong>{provinceName}</strong>, os indicadores consolidados por município e escola
                surgirão aqui automaticamente.
              </>
            ) : (
              <>
                Quando o Super Administrador cadastrar ou associar instituições ao município de{' '}
                <strong>{municipalityName}</strong>, os indicadores consolidados surgirão aqui
                automaticamente.
              </>
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner Institucional Municipal / Provincial */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#046d31] via-[#0b843d] to-[#17a24c] text-white px-5 sm:px-7 py-5 shadow-[0_10px_28px_rgba(3,94,41,0.16)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100/90 block">
              {isProvincial
                ? 'Painel Exclusivo da Direcção Provincial · República de Angola'
                : `Painel Exclusivo da Direcção Municipal ${provinceName ? `· ${provinceName}` : ''}`}
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
              {isProvincial
                ? `Direcção Provincial de ${provinceName}`
                : `Direcção Municipal de ${municipalityName}`}
            </h1>
            <p className="text-xs text-emerald-50/90 mt-0.5">
              Supervisão de{' '}
              {isProvincial && (
                <>
                  <strong className="tabular-nums">
                    {municipalTotals.activeMunicipalitiesCount}
                  </strong>{' '}
                  município(s),{' '}
                </>
              )}
              <strong className="tabular-nums">{municipalTotals.schoolsCount}</strong> escola(s),{' '}
              <strong className="tabular-nums">{municipalTotals.classesCount}</strong> turma(s),{' '}
              <strong className="tabular-nums">{municipalTotals.teachersCount}</strong>{' '}
              professor(es),{' '}
              <strong className="tabular-nums">{municipalTotals.staffCount}</strong> funcionário(s) e{' '}
              <strong className="tabular-nums">
                {municipalTotals.matriculados.toLocaleString('pt-AO')}
              </strong>{' '}
              aluno(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          {[
            { id: `${sectionPrefix}_dashboard`, key: 'dashboard', label: 'Painel Geral', icon: BarChart3 },
            { id: `${sectionPrefix}_schools`, key: 'schools', label: 'Escolas & Directores', icon: School },
            { id: `${sectionPrefix}_enrollment`, key: 'enrollment', label: 'Alunos & Matrículas', icon: Users },
            { id: `${sectionPrefix}_performance`, key: 'performance', label: 'Aproveitamento', icon: Award },
            {
              id: `${sectionPrefix}_communications`,
              key: 'communications',
              label:
                unreadAnnouncementsCount > 0
                  ? `Comunicados (${unreadAnnouncementsCount})`
                  : 'Comunicados',
              icon: Megaphone
            }
          ].map((item) => {
            const Icon = item.icon;
            const isActive = normalizedSection === item.key;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#064e26] shadow-sm'
                    : 'bg-white/15 text-white hover:bg-white/25 border border-white/20'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6 KPIs Executivos da Rede Escolar */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4b6755]">Escolas Cadastradas</p>
            <div className="text-2xl font-extrabold text-[#064e26] tabular-nums mt-1">
              {municipalTotals.schoolsCount}
            </div>
            <p className="text-[11px] text-[#055827] font-semibold mt-1 tabular-nums leading-snug">
              Púb.: {municipalTotals.publicSchoolsCount} · Priv.:{' '}
              {municipalTotals.privateSchoolsCount}
              {municipalTotals.comparticipadaSchoolsCount > 0
                ? ` · Comp.: ${municipalTotals.comparticipadaSchoolsCount}`
                : ''}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#eaf6ee] text-[#067836] flex items-center justify-center shrink-0">
            <School className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4b6755]">Em Funcionamento</p>
            <div className="text-2xl font-extrabold text-[#067836] tabular-nums mt-1">
              {municipalTotals.activeSchoolsCount}
            </div>
            <p className="text-[11px] text-[#4b6755] font-semibold mt-1 tabular-nums leading-snug">
              {isProvincial
                ? `${municipalTotals.activeMunicipalitiesCount}/${provinceMunicipalitiesWithCounts.length} mun. c/ escolas`
                : municipalTotals.inactiveSchoolsCount > 0
                ? `${municipalTotals.inactiveSchoolsCount} suspensa(s)/pendente(s)`
                : '100% da rede activa'}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#16a34a] text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4b6755]">Total de Alunos</p>
            <div className="text-2xl font-extrabold text-[#064e26] tabular-nums mt-1">
              {municipalTotals.matriculados.toLocaleString('pt-AO')}
            </div>
            <p className="text-[11px] text-[#055827] font-semibold mt-1 tabular-nums leading-snug">
              M: {municipalTotals.male} ({municipalTotals.malePct}%) · F: {municipalTotals.female} (
              {municipalTotals.femalePct}%)
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#1d8cf8] text-white flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4b6755]">Professores</p>
            <div className="text-2xl font-extrabold text-[#064e26] tabular-nums mt-1">
              {municipalTotals.teachersCount}
            </div>
            <p className="text-[11px] text-[#4b6755] font-semibold mt-1 tabular-nums leading-snug">
              Funcionários: {municipalTotals.staffCount} · Total:{' '}
              {municipalTotals.totalPersonnel}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#7c3aed] text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4b6755]">
              {isProvincial ? 'Turmas na Província' : 'Turmas no Município'}
            </p>
            <div className="text-2xl font-extrabold text-[#064e26] tabular-nums mt-1">
              {municipalTotals.classesCount}
            </div>
            <p className="text-[11px] text-[#4b6755] font-semibold mt-1 tabular-nums leading-snug">
              Ocupação: {municipalTotals.occupancyPct}% ({municipalTotals.totalCapacity} vagas)
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#0ea5e9] text-white flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4b6755]">
              Aproveitamento ({PERFORMANCE_PERIOD_LABELS[selectedPeriod].shortLabel})
            </p>
            <div className="text-2xl font-extrabold text-[#067836] tabular-nums mt-1">
              {formatPercentPT(municipalTotals.metrics.Taxa_Aprovacao)}
            </div>
            <p className="text-[11px] text-[#4b6755] font-semibold mt-1 tabular-nums leading-snug">
              Média:{' '}
              {municipalTotals.mediaMfdGeral !== null
                ? `${municipalTotals.mediaMfdGeral.toFixed(1)} val.`
                : '--'}{' '}
              · Aprov.: {municipalTotals.aprovados} · Repr.: {municipalTotals.reprovados}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#f5a623] text-white flex items-center justify-center shrink-0">
            <Award className="w-4 h-4" />
          </div>
        </div>
      </section>

      {renderFiltersBar()}
      {(isProvincial || academicYearSummaries.length > 1) && renderAcademicYearsStrip()}

      {/* =====================================================================
          SECÇÃO 1: PAINEL GERAL CONSOLIDADO
         ===================================================================== */}
      {normalizedSection === 'dashboard' && (
        <div className="space-y-6">
          {/* Estatísticas de Matrículas & Recursos Humanos */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Cartão: Estatísticas de Matrículas & Género (M/F) */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Estatísticas de Matrículas &amp; Género (M / F)
                </span>
                <button
                  type="button"
                  onClick={() => onSelectSection(`${sectionPrefix}_enrollment`)}
                  className="text-[11px] font-bold text-white hover:underline cursor-pointer"
                >
                  Ver Alunos →
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div className="relative w-32 h-32 shrink-0">
                    <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                      <circle
                        cx="60"
                        cy="60"
                        r="46"
                        fill="none"
                        stroke="#eaf2ec"
                        strokeWidth="16"
                      />
                      {municipalTotals.matriculados > 0 && (
                        <>
                          <circle
                            cx="60"
                            cy="60"
                            r="46"
                            fill="none"
                            stroke="#1d8cf8"
                            strokeWidth="16"
                            strokeDasharray={`${
                              (municipalTotals.male / municipalTotals.matriculados) * 289.03
                            } 289.03`}
                          />
                          <circle
                            cx="60"
                            cy="60"
                            r="46"
                            fill="none"
                            stroke="#16a34a"
                            strokeWidth="16"
                            strokeDasharray={`${
                              (municipalTotals.female / municipalTotals.matriculados) * 289.03
                            } 289.03`}
                            strokeDashoffset={
                              -(municipalTotals.male / municipalTotals.matriculados) * 289.03
                            }
                          />
                        </>
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-lg font-extrabold text-[#064e26] tabular-nums">
                        {municipalTotals.matriculados}
                      </span>
                      <span className="text-[10px] font-semibold text-[#4b6755]">
                        Matriculados
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-2 text-xs tabular-nums">
                    <div className="p-2.5 rounded-xl bg-[#f7fbf8] border border-[#dce7df] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1d8cf8] shrink-0" />
                        <span className="font-bold text-[#064e26]">Masculino (M)</span>
                      </div>
                      <span className="font-extrabold text-[#064e26]">
                        {municipalTotals.male} ({municipalTotals.malePct}%)
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#f7fbf8] border border-[#dce7df] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#16a34a] shrink-0" />
                        <span className="font-bold text-[#064e26]">Feminino (F)</span>
                      </div>
                      <span className="font-extrabold text-[#064e26]">
                        {municipalTotals.female} ({municipalTotals.femalePct}%)
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#eaf6ee] border border-[#cde6d5] flex items-center justify-between">
                      <span className="font-semibold text-[#055827]">
                        Novas / Confirmações
                      </span>
                      <span className="font-bold text-[#055827]">
                        {municipalTotals.novasMatriculas} / {municipalTotals.confirmados}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-[#eaf2ec] tabular-nums">
                  <div className="p-2.5 rounded-xl bg-[#f7fbf8] border border-[#dce7df]">
                    <span className="text-[10px] font-semibold text-[#4b6755] block">
                      Matrícula Paga
                    </span>
                    <strong className="text-sm font-extrabold text-[#067836]">
                      {municipalTotals.enrollmentPaidPct}%
                    </strong>
                    <span className="text-[10px] text-[#4b6755] block">
                      {municipalTotals.enrollmentPaidCount} alunos
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200">
                    <span className="text-[10px] font-semibold text-amber-800 block">
                      Transferidos
                    </span>
                    <strong className="text-sm font-extrabold text-amber-800">
                      {municipalTotals.transferidos}
                    </strong>
                    <span className="text-[10px] text-amber-700 block">Mov. saída</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-red-50/60 border border-red-200">
                    <span className="text-[10px] font-semibold text-red-700 block">
                      Desistentes
                    </span>
                    <strong className="text-sm font-extrabold text-red-700">
                      {municipalTotals.desistentes}
                    </strong>
                    <span className="text-[10px] text-red-600 block">
                      {formatPercentPT(municipalTotals.metrics.Taxa_Abandono)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Cartão: Aproveitamento Escolar por Escola */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Aproveitamento Escolar por Escola (
                  {PERFORMANCE_PERIOD_LABELS[selectedPeriod].label})
                </span>
                <button
                  type="button"
                  onClick={() => onSelectSection(`${sectionPrefix}_performance`)}
                  className="text-[11px] font-bold text-white hover:underline cursor-pointer"
                >
                  Ver Detalhe Completo →
                </button>
              </div>

              <div className="p-5 space-y-3 max-h-[380px] overflow-y-auto">
                {filteredSchools.map((s) => (
                  <div
                    key={s.institution.id}
                    className="p-3 rounded-xl bg-[#f7fbf8] border border-[#dce7df] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-[#064e26] truncate">
                          {s.institution.name}
                        </span>
                        {isProvincial && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#eaf6ee] border border-[#cde6d5] text-[#055827] shrink-0">
                            {s.institution.municipality}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-[#dce7df] text-[#4b6755] shrink-0">
                          {INSTITUTION_TYPE_LABELS[s.institution.institutionType]}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] tabular-nums">
                        <span className="text-[#4b6755]">
                          Alunos: <strong className="text-[#064e26]">{s.matriculados}</strong> ·
                          Turmas: <strong className="text-[#064e26]">{s.classesCount}</strong>
                          {s.mediaMfd !== null ? (
                            <>
                              {' '}
                              · Média: <strong className="text-[#064e26]">{s.mediaMfd.toFixed(1)}</strong>
                            </>
                          ) : null}
                        </span>
                        <span className="font-extrabold text-[#067836]">
                          {formatPercentPT(s.metrics.Taxa_Aprovacao)} aprov.
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-2 bg-[#eaf2ec] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          s.metrics.Taxa_Aprovacao >= 70
                            ? 'bg-[#16a34a]'
                            : s.metrics.Taxa_Aprovacao >= 50
                            ? 'bg-[#f5a623]'
                            : 'bg-[#ef4444]'
                        }`}
                        style={{
                          width: `${s.avaliados > 0 ? Math.min(100, s.metrics.Taxa_Aprovacao) : 0}%`
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4b6755] tabular-nums">
                      <span>
                        Avaliados: <strong>{s.avaliados}</strong> · Aprov.:{' '}
                        <strong className="text-[#055827]">{s.aprovados}</strong> · Repr.:{' '}
                        <strong className="text-red-600">{s.reprovados}</strong> · Desist.:{' '}
                        <strong className="text-red-700">{s.desistentes}</strong> · Transf.:{' '}
                        <strong className="text-amber-700">{s.transferidos}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setInspectedSchoolId(s.institution.id)}
                        className="text-[#067836] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspecionar</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Distribuição por Subsistemas e Níveis de Ensino */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Subsistemas de Ensino */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Distribuição dos Alunos por Subsistema de Ensino
                </span>
                <span className="text-[11px] text-white/85 tabular-nums">
                  {subsystemDistribution.length} subsistema(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-2.5 px-4">Subsistema</th>
                      <th className="py-2.5 px-3 text-center">Escolas</th>
                      <th className="py-2.5 px-3 text-center">Turmas</th>
                      <th className="py-2.5 px-3 text-center">M / F</th>
                      <th className="py-2.5 px-4 text-right">Alunos (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {subsystemDistribution.map((sub) => {
                      const pct =
                        filteredMetrics.Total_Matriculados > 0
                          ? (sub.total / filteredMetrics.Total_Matriculados) * 100
                          : 0;
                      return (
                        <tr key={sub.code} className="hover:bg-[#f7fbf8]">
                          <td className="py-2.5 px-4 font-bold">{sub.name}</td>
                          <td className="py-2.5 px-3 text-center">{sub.schools.size}</td>
                          <td className="py-2.5 px-3 text-center">{sub.classes.size}</td>
                          <td className="py-2.5 px-3 text-center text-[#4b6755]">
                            {sub.male} / {sub.female}
                          </td>
                          <td className="py-2.5 px-4 text-right font-extrabold text-[#067836]">
                            {sub.total} ({formatPercentPT(pct)})
                          </td>
                        </tr>
                      );
                    })}
                    {subsystemDistribution.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#4b6755]">
                          Sem distribuição de subsistemas para os filtros aplicados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Níveis de Ensino */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Distribuição dos Alunos por Nível de Ensino
                </span>
                <span className="text-[11px] text-white/85 tabular-nums">
                  {levelDistribution.length} nível(eis)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-2.5 px-4">Nível / Ciclo Escolar</th>
                      <th className="py-2.5 px-3 text-center">Escolas</th>
                      <th className="py-2.5 px-3 text-center">Turmas</th>
                      <th className="py-2.5 px-3 text-center">M / F</th>
                      <th className="py-2.5 px-4 text-right">Alunos (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {levelDistribution.map((lvl) => {
                      const pct =
                        filteredMetrics.Total_Matriculados > 0
                          ? (lvl.total / filteredMetrics.Total_Matriculados) * 100
                          : 0;
                      return (
                        <tr key={lvl.id} className="hover:bg-[#f7fbf8]">
                          <td className="py-2.5 px-4 font-bold">{lvl.label}</td>
                          <td className="py-2.5 px-3 text-center">{lvl.schools.size}</td>
                          <td className="py-2.5 px-3 text-center">{lvl.classes.size}</td>
                          <td className="py-2.5 px-3 text-center text-[#4b6755]">
                            {lvl.male} / {lvl.female}
                          </td>
                          <td className="py-2.5 px-4 text-right font-extrabold text-[#067836]">
                            {lvl.total} ({formatPercentPT(pct)})
                          </td>
                        </tr>
                      );
                    })}
                    {levelDistribution.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#4b6755]">
                          Sem dados de níveis para os filtros aplicados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Consolidado por Ano Lectivo (Todos os Anos Lectivos) */}
          {(isProvincial || academicYearSummaries.length > 1) && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <span>
                    Consolidado por Ano Lectivo — Todos os Anos Lectivos ({academicYearSummaries.length})
                  </span>
                </span>
                <div className="flex items-center gap-2 text-[11px] text-white/90 tabular-nums">
                  <span>{PERFORMANCE_PERIOD_LABELS[selectedPeriod].shortLabel}</span>
                  {selectedYearFilter !== 'todos' && (
                    <button
                      type="button"
                      onClick={() => handleYearFilterChange('todos')}
                      className="px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-white font-bold cursor-pointer"
                    >
                      Ver Todos
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[960px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Ano Lectivo</th>
                      <th className="py-3 px-3 text-center">Estado</th>
                      <th className="py-3 px-2.5 text-center">Escolas</th>
                      <th className="py-3 px-2.5 text-center">Turmas</th>
                      <th className="py-3 px-2.5 text-center">Matric. (M / F)</th>
                      <th className="py-3 px-2.5 text-center">Aval.</th>
                      <th className="py-3 px-2.5 text-center">Aprov.</th>
                      <th className="py-3 px-2.5 text-center">Repr.</th>
                      <th className="py-3 px-2.5 text-center">Desist. / Transf.</th>
                      <th className="py-3 px-2.5 text-center">Rendimento</th>
                      <th className="py-3 px-2.5 text-center">Tx. Aprov.</th>
                      <th className="py-3 px-4 text-right">Acção</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {academicYearSummaries.map((yr) => {
                      const isSelected =
                        selectedYearFilter !== 'todos' &&
                        normalizeAcademicYear(selectedYearFilter) === yr.year;
                      return (
                        <tr
                          key={yr.year}
                          className={isSelected ? 'bg-[#eaf6ee]/70' : 'hover:bg-[#f7fbf8]'}
                        >
                          <td className="py-3 px-4 font-extrabold">{yr.year}</td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                yr.status === 'encerrado'
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : yr.status === 'activo'
                                  ? 'bg-[#eaf6ee] text-[#055827] border-[#cde6d5]'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              {yr.status === 'encerrado'
                                ? 'Encerrado'
                                : yr.status === 'activo'
                                ? 'Activo'
                                : 'Planeado'}
                            </span>
                          </td>
                          <td className="py-3 px-2.5 text-center font-semibold">{yr.schoolsCount}</td>
                          <td className="py-3 px-2.5 text-center font-bold">{yr.classesCount}</td>
                          <td className="py-3 px-2.5 text-center">
                            <span className="font-extrabold">{yr.matriculados}</span>{' '}
                            <span className="text-[11px] text-[#4b6755]">
                              ({yr.male}/{yr.female})
                            </span>
                          </td>
                          <td className="py-3 px-2.5 text-center">{yr.avaliados}</td>
                          <td className="py-3 px-2.5 text-center font-bold text-[#055827]">
                            {yr.aprovados}
                          </td>
                          <td className="py-3 px-2.5 text-center font-bold text-red-600">
                            {yr.reprovados}
                          </td>
                          <td className="py-3 px-2.5 text-center text-[#4b6755]">
                            {yr.desistentes} / {yr.transferidos}
                          </td>
                          <td className="py-3 px-2.5 text-center font-bold">
                            {yr.mediaMfd !== null ? `${yr.mediaMfd.toFixed(1)} val.` : '--'}
                          </td>
                          <td className="py-3 px-2.5 text-center font-extrabold text-[#067836]">
                            {formatPercentPT(yr.metrics.Taxa_Aprovacao)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                handleYearFilterChange(isSelected ? 'todos' : yr.year)
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                                isSelected
                                  ? 'bg-[#067836] text-white'
                                  : 'bg-[#eaf6ee] hover:bg-[#d7efe0] text-[#055827]'
                              }`}
                            >
                              <span>{isSelected ? 'Em Consulta' : 'Filtrar'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Consolidado por Município (Vista Provincial) */}
          {isProvincial && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Consolidado por Município — Província de {provinceName} (
                  {municipalitySummaries.length})
                </span>
                <span className="text-[11px] text-white/85 tabular-nums">
                  {provinceMunicipalitiesWithCounts.length} municípios oficiais na província ·{' '}
                  {PERFORMANCE_PERIOD_LABELS[selectedPeriod].shortLabel}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[920px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Município</th>
                      <th className="py-3 px-3 text-center">Escolas (Púb/Priv/Act.)</th>
                      <th className="py-3 px-3 text-center">Turmas</th>
                      <th className="py-3 px-3 text-center">Prof. / Func.</th>
                      <th className="py-3 px-3 text-center">Alunos (M / F)</th>
                      <th className="py-3 px-3 text-center">Tx. Aprov.</th>
                      <th className="py-3 px-3 text-center">Rendimento (Média)</th>
                      <th className="py-3 px-4 text-right">Filtro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {municipalitySummaries.map((m) => (
                      <tr key={m.municipality} className="hover:bg-[#f7fbf8]">
                        <td className="py-3 px-4 font-bold">{m.municipality}</td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-extrabold">{m.schoolsCount}</span>{' '}
                          <span className="text-[11px] text-[#4b6755]">
                            ({m.publicSchoolsCount}/{m.privateSchoolsCount}/{m.activeSchoolsCount})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold">{m.classesCount}</td>
                        <td className="py-3 px-3 text-center">
                          {m.teachersCount} / {m.staffCount}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-extrabold">{m.matriculados}</span>{' '}
                          <span className="text-[11px] text-[#4b6755]">
                            ({m.male}/{m.female})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-extrabold text-[#067836]">
                          {formatPercentPT(m.metrics.Taxa_Aprovacao)}
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          {m.mediaMfd !== null ? `${m.mediaMfd.toFixed(1)} val.` : '--'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMunicipalityFilter(m.municipality);
                              setSelectedSchoolFilter('todas');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eaf6ee] hover:bg-[#d7efe0] text-[#055827] font-bold cursor-pointer"
                          >
                            <span>Filtrar</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#eaf6ee] font-extrabold text-[#055827] border-t-2 border-[#cde6d5]">
                      <td className="py-3 px-4">CONSOLIDADO PROVINCIAL ({provinceName})</td>
                      <td className="py-3 px-3 text-center">
                        {municipalTotals.schoolsCount} ({municipalTotals.publicSchoolsCount}/
                        {municipalTotals.privateSchoolsCount}/{municipalTotals.activeSchoolsCount})
                      </td>
                      <td className="py-3 px-3 text-center">{municipalTotals.classesCount}</td>
                      <td className="py-3 px-3 text-center">
                        {municipalTotals.teachersCount} / {municipalTotals.staffCount}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {municipalTotals.matriculados} ({municipalTotals.male}/
                        {municipalTotals.female})
                      </td>
                      <td className="py-3 px-3 text-center">
                        {formatPercentPT(municipalTotals.metrics.Taxa_Aprovacao)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {municipalTotals.mediaMfdGeral !== null
                          ? `${municipalTotals.mediaMfdGeral.toFixed(1)} val.`
                          : '--'}
                      </td>
                      <td className="py-3 px-4 text-right">--</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Directório de Escolas, Alunos, Pessoal e Contactos dos Directores */}
          <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
            <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider">
                {isProvincial
                  ? `Escolas da Província de ${provinceName}, Pessoal & Directores (${filteredSchools.length})`
                  : `Escolas do Município, Pessoal & Contactos dos Directores (${filteredSchools.length})`}
              </span>
              <span className="text-[11px] text-white/85 tabular-nums">
                Prof.: {municipalTotals.teachersCount} · Func.: {municipalTotals.staffCount}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[920px]">
                <thead>
                  <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                    <th className="py-3 px-4">Escola &amp; Localização</th>
                    <th className="py-3 px-3">Director &amp; Contactos</th>
                    <th className="py-3 px-3 text-center">Estado</th>
                    <th className="py-3 px-3 text-center">Turmas</th>
                    <th className="py-3 px-3 text-center">Professores</th>
                    <th className="py-3 px-3 text-center">Funcionários</th>
                    <th className="py-3 px-3 text-center">Alunos (M/F)</th>
                    <th className="py-3 px-4 text-right">Acção</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                  {filteredSchools.map((s) => {
                    const inst = s.institution;
                    const stMeta = INSTITUTION_STATUS_META[inst.status];
                    return (
                      <tr key={inst.id} className="hover:bg-[#f7fbf8]">
                        <td className="py-3 px-4">
                          <div className="font-bold">{inst.name}</div>
                          <div className="text-[11px] text-[#4b6755]">
                            {inst.code} · {INSTITUTION_TYPE_LABELS[inst.institutionType]} ·{' '}
                            {inst.municipality}
                            {inst.commune ? ` (${inst.commune})` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#064e26]">{inst.directorName}</div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#4b6755] mt-0.5">
                            {inst.phone && (
                              <a
                                href={`tel:${inst.phone}`}
                                className="inline-flex items-center gap-1 hover:text-[#067836]"
                              >
                                <Phone className="w-3 h-3 text-[#067836]" />
                                <span>{inst.phone}</span>
                              </a>
                            )}
                            {inst.email && (
                              <a
                                href={`mailto:${inst.email}`}
                                className="inline-flex items-center gap-1 hover:text-[#067836]"
                              >
                                <Mail className="w-3 h-3 text-[#067836]" />
                                <span>{inst.email}</span>
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${stMeta.badgeClass}`}
                          >
                            {stMeta.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold">{s.classesCount}</td>
                        <td className="py-3 px-3 text-center font-bold">{s.teachersCount}</td>
                        <td className="py-3 px-3 text-center font-bold">{s.staffCount}</td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-extrabold">{s.matriculados}</span>{' '}
                          <span className="text-[11px] text-[#4b6755]">
                            ({s.male}/{s.female})
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setInspectedSchoolId(inst.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eaf6ee] hover:bg-[#d7efe0] text-[#055827] font-bold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ver</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-[#eaf6ee] font-extrabold text-[#055827] border-t-2 border-[#cde6d5]">
                    <td className="py-3 px-4">
                      {isProvincial
                        ? `CONSOLIDADO PROVINCIAL (${provinceName})`
                        : `CONSOLIDADO MUNICIPAL (${municipalityName})`}
                    </td>
                    <td className="py-3 px-3 text-[11px] font-semibold">
                      {municipalTotals.activeSchoolsCount}/{municipalTotals.schoolsCount} em
                      funcionamento
                    </td>
                    <td className="py-3 px-3 text-center">--</td>
                    <td className="py-3 px-3 text-center">{municipalTotals.classesCount}</td>
                    <td className="py-3 px-3 text-center">{municipalTotals.teachersCount}</td>
                    <td className="py-3 px-3 text-center">{municipalTotals.staffCount}</td>
                    <td className="py-3 px-3 text-center">
                      {municipalTotals.matriculados} ({municipalTotals.male}/
                      {municipalTotals.female})
                    </td>
                    <td className="py-3 px-4 text-right">--</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SECÇÃO 2: TODAS AS ESCOLAS & CONTACTOS DOS DIRECTORES
         ===================================================================== */}
      {normalizedSection === 'schools' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSchools.map((s) => {
            const inst = s.institution;
            const stMeta = INSTITUTION_STATUS_META[inst.status];
            const subsystemLabels = inst.subsystems
              .map(
                (code) =>
                  ANGOLA_EDUCATION_SUBSYSTEMS.find((sub) => sub.code === code)?.shortName || code
              )
              .join(' · ');

            return (
              <div
                key={inst.id}
                className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono font-bold text-[#067836] bg-[#eaf6ee] border border-[#cde6d5] px-2 py-0.5 rounded-lg">
                          {inst.code}
                        </span>
                        <span className="text-[11px] font-bold text-[#4b6755] uppercase">
                          {INSTITUTION_TYPE_LABELS[inst.institutionType]}
                        </span>
                      </div>
                      <h2 className="font-display text-base font-extrabold text-[#064e26] mt-1.5">
                        {inst.name}
                      </h2>
                      <p className="text-xs text-[#4b6755] flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-[#067836] shrink-0" />
                        <span>
                          {inst.commune || inst.neighborhood
                            ? `${inst.commune || inst.neighborhood}, `
                            : ''}
                          {inst.municipality}, {inst.province}
                        </span>
                      </p>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border shrink-0 ${stMeta.badgeClass}`}
                    >
                      {stMeta.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center bg-[#f7fbf8] border border-[#dce7df] rounded-xl p-3 tabular-nums">
                    <div>
                      <span className="text-[10px] font-semibold text-[#4b6755] block">
                        Turmas
                      </span>
                      <strong className="text-sm font-extrabold text-[#064e26]">
                        {s.classesCount}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-[#4b6755] block">
                        Alunos
                      </span>
                      <strong className="text-sm font-extrabold text-[#064e26]">
                        {s.matriculados}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-[#4b6755] block">
                        Prof.
                      </span>
                      <strong className="text-sm font-extrabold text-[#064e26]">
                        {s.teachersCount}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-[#4b6755] block">
                        Func.
                      </span>
                      <strong className="text-sm font-extrabold text-[#064e26]">
                        {s.staffCount}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-[#4b6755] block">
                        Aprov.
                      </span>
                      <strong className="text-sm font-extrabold text-[#067836]">
                        {formatPercentPT(s.metrics.Taxa_Aprovacao)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-[#4b6755] block">
                        Média
                      </span>
                      <strong className="text-sm font-extrabold text-[#064e26]">
                        {s.mediaMfd !== null ? s.mediaMfd.toFixed(1) : '--'}
                      </strong>
                    </div>
                  </div>

                  <div className="text-xs text-[#4b6755] space-y-1.5 bg-[#f9fcfa] border border-[#eaf2ec] rounded-xl p-3">
                    <div>
                      <strong className="text-[#064e26]">Director Geral:</strong>{' '}
                      {inst.directorName}
                    </div>
                    {inst.subdirectorPedagogico && (
                      <div>
                        <strong className="text-[#064e26]">Subdir. Pedagógico:</strong>{' '}
                        {inst.subdirectorPedagogico}
                      </div>
                    )}
                    {inst.secretarioGeral && (
                      <div>
                        <strong className="text-[#064e26]">Secretário Geral:</strong>{' '}
                        {inst.secretarioGeral}
                      </div>
                    )}
                    <div>
                      <strong className="text-[#064e26]">Subsistemas:</strong>{' '}
                      {subsystemLabels || 'Não definido'}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                      <a
                        href={`tel:${inst.phone}`}
                        className="inline-flex items-center gap-1 text-[#055827] font-semibold hover:underline"
                      >
                        <Phone className="w-3 h-3 text-[#067836]" />
                        {inst.phone}
                      </a>
                      <a
                        href={`mailto:${inst.email}`}
                        className="inline-flex items-center gap-1 text-[#055827] font-semibold hover:underline"
                      >
                        <Mail className="w-3 h-3 text-[#067836]" />
                        {inst.email}
                      </a>
                      {inst.adminPhone && inst.adminPhone !== inst.phone && (
                        <a
                          href={`tel:${inst.adminPhone}`}
                          className="inline-flex items-center gap-1 text-[#4b6755] hover:text-[#067836]"
                        >
                          <Phone className="w-3 h-3 text-[#067836]" />
                          Admin ({inst.adminName || 'Gestor'}): {inst.adminPhone}
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 bg-[#f7fbf8] border-t border-[#dce7df] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#4b6755] tabular-nums">
                    M: {s.male} · F: {s.female} · Lotação{' '}
                    {s.totalCapacity > 0
                      ? Math.round((s.matriculados / s.totalCapacity) * 100)
                      : 0}
                    %
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectedSchoolId(inst.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#067836] to-[#149a45] hover:from-[#05652d] hover:to-[#11863b] text-white text-xs font-bold transition cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspecionar Escola</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          SECÇÃO 3: ESTATÍSTICAS DE ALUNOS & MATRÍCULAS
          (Total, Município, Escola, Classe, Turma M/F, Género, Faixa Etária, Situação)
         ===================================================================== */}
      {normalizedSection === 'enrollment' && (
        <div className="space-y-5">
          {/* Painel Resumo dos Indicadores de Alunos */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
            <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
              <span className="text-[11px] font-semibold text-[#4b6755] block">
                Total Matriculados
              </span>
              <strong className="text-xl font-extrabold text-[#064e26] mt-1 block">
                {filteredMetrics.Total_Matriculados}
              </strong>
              <span className="text-[11px] text-[#4b6755]">
                M: {filteredMetrics.masculino.Total_Matriculados} · F:{' '}
                {filteredMetrics.feminino.Total_Matriculados}
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
              <span className="text-[11px] font-semibold text-[#4b6755] block">
                Avaliados ({PERFORMANCE_PERIOD_LABELS[selectedPeriod].shortLabel})
              </span>
              <strong className="text-xl font-extrabold text-[#064e26] mt-1 block">
                {filteredMetrics.Avaliados}
              </strong>
              <span className="text-[11px] text-[#4b6755]">
                Sem notas: {filteredMetrics.naoAvaliados}
              </span>
            </div>

            <div className="bg-[#eaf6ee] rounded-2xl border border-[#cde6d5] p-4">
              <span className="text-[11px] font-semibold text-[#055827] block">
                Alunos Aprovados
              </span>
              <strong className="text-xl font-extrabold text-[#067836] mt-1 block">
                {filteredMetrics.Aprovados}
              </strong>
              <span className="text-[11px] text-[#055827]">
                {formatPercentPT(filteredMetrics.Taxa_Aprovacao)} dos avaliados
              </span>
            </div>

            <div className="bg-red-50/70 rounded-2xl border border-red-200 p-4">
              <span className="text-[11px] font-semibold text-red-700 block">
                Alunos Reprovados
              </span>
              <strong className="text-xl font-extrabold text-red-700 mt-1 block">
                {filteredMetrics.Reprovados}
              </strong>
              <span className="text-[11px] text-red-600">
                {formatPercentPT(filteredMetrics.Taxa_Reprovacao)}
                {filteredMetrics.emRecurso > 0
                  ? ` (${filteredMetrics.emRecurso} em recurso)`
                  : ''}
              </span>
            </div>

            <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4">
              <span className="text-[11px] font-semibold text-amber-800 block">
                Transferidos
              </span>
              <strong className="text-xl font-extrabold text-amber-800 mt-1 block">
                {filteredMetrics.Transferidos}
              </strong>
              <span className="text-[11px] text-amber-700">Saída por transferência</span>
            </div>

            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-semibold text-slate-600 block">
                Abandonaram (Desist.)
              </span>
              <strong className="text-xl font-extrabold text-slate-800 mt-1 block">
                {filteredMetrics.Desistentes}
              </strong>
              <span className="text-[11px] text-slate-600">
                Taxa: {formatPercentPT(filteredMetrics.Taxa_Abandono)}
              </span>
            </div>
          </div>

          {/* Sub-abas de agrupamento */}
          <div className="bg-white rounded-2xl border border-[#dce7df] p-2 flex flex-wrap gap-1.5 print:hidden">
            {[
              { id: 'consolidado', label: 'Consolidado & Género' },
              ...(isProvincial || academicYearSummaries.length > 1
                ? [{ id: 'ano_lectivo', label: 'Por Ano Lectivo' }]
                : []),
              ...(isProvincial ? [{ id: 'municipio', label: 'Por Município' }] : []),
              { id: 'faixa_etaria', label: 'Por Faixa Etária' },
              { id: 'escola', label: 'Por Escola' },
              { id: 'classe', label: 'Por Classe' },
              { id: 'turma', label: 'Por Turma (M/F)' },
              {
                id: 'situacao_alunos',
                label: 'Aprovados / Reprovados / Transferidos / Abandono'
              }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setEnrollmentGroupTab(t.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  enrollmentGroupTab === t.id
                    ? 'bg-[#067836] text-white shadow-xs'
                    : 'text-[#064e26] hover:bg-[#eaf6ee]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Consolidado & Género + Faixa Etária rápida */}
          {enrollmentGroupTab === 'consolidado' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#dce7df]">
                  <div>
                    <h2 className="text-base font-extrabold text-[#064e26]">
                      Estatística Consolidada de Alunos — {territoryLabel}
                    </h2>
                    <p className="text-xs text-[#4b6755]">
                      Total agregado por género (M / F), ocupação de vagas, matrículas e
                      situação académica
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#055827] bg-[#eaf6ee] border border-[#cde6d5] px-3 py-1 rounded-xl tabular-nums">
                    {filteredMetrics.Total_Matriculados} Matriculado(s)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
                  <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#dce7df]">
                    <span className="text-xs font-semibold text-[#4b6755]">
                      Género Masculino (M)
                    </span>
                    <div className="text-2xl font-extrabold text-[#1d8cf8] mt-1">
                      {filteredMetrics.masculino.Total_Matriculados}{' '}
                      <span className="text-xs font-bold text-[#4b6755]">
                        (
                        {filteredMetrics.Total_Matriculados > 0
                          ? Math.round(
                              (filteredMetrics.masculino.Total_Matriculados /
                                filteredMetrics.Total_Matriculados) *
                                100
                            )
                          : 0}
                        %)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#eaf2ec] rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-[#1d8cf8]"
                        style={{
                          width: `${
                            filteredMetrics.Total_Matriculados > 0
                              ? Math.round(
                                  (filteredMetrics.masculino.Total_Matriculados /
                                    filteredMetrics.Total_Matriculados) *
                                    100
                                )
                              : 0
                          }%`
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-[#4b6755] mt-2">
                      Aprov.: {filteredMetrics.masculino.Aprovados} · Repr.:{' '}
                      {filteredMetrics.masculino.Reprovados} · Des.:{' '}
                      {filteredMetrics.masculino.Desistentes}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#dce7df]">
                    <span className="text-xs font-semibold text-[#4b6755]">
                      Género Feminino (F)
                    </span>
                    <div className="text-2xl font-extrabold text-[#16a34a] mt-1">
                      {filteredMetrics.feminino.Total_Matriculados}{' '}
                      <span className="text-xs font-bold text-[#4b6755]">
                        (
                        {filteredMetrics.Total_Matriculados > 0
                          ? Math.round(
                              (filteredMetrics.feminino.Total_Matriculados /
                                filteredMetrics.Total_Matriculados) *
                                100
                            )
                          : 0}
                        %)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#eaf2ec] rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-[#16a34a]"
                        style={{
                          width: `${
                            filteredMetrics.Total_Matriculados > 0
                              ? Math.round(
                                  (filteredMetrics.feminino.Total_Matriculados /
                                    filteredMetrics.Total_Matriculados) *
                                    100
                                )
                              : 0
                          }%`
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-[#4b6755] mt-2">
                      Aprov.: {filteredMetrics.feminino.Aprovados} · Repr.:{' '}
                      {filteredMetrics.feminino.Reprovados} · Des.:{' '}
                      {filteredMetrics.feminino.Desistentes}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#eaf6ee] border border-[#cde6d5]">
                    <span className="text-xs font-semibold text-[#055827]">
                      Capacidade &amp; Lotação Global
                    </span>
                    <div className="text-2xl font-extrabold text-[#064e26] mt-1">
                      {municipalTotals.occupancyPct}%{' '}
                      <span className="text-xs font-bold text-[#055827]">
                        ({municipalTotals.matriculados}/{municipalTotals.totalCapacity} vagas)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-white rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-[#067836]"
                        style={{ width: `${municipalTotals.occupancyPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#055827] mt-2">
                      Novas: {municipalTotals.novasMatriculas} · Confirmações:{' '}
                      {municipalTotals.confirmados}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Por Faixa Etária */}
          {(enrollmentGroupTab === 'faixa_etaria' || enrollmentGroupTab === 'consolidado') && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <span>Distribuição de Alunos por Faixa Etária</span>
                </span>
                <span className="text-[11px] text-white/90 tabular-nums">
                  {ageBracketStats.averageAge
                    ? `Idade média: ${ageBracketStats.averageAge} anos (${ageBracketStats.ageKnownCount} com data)`
                    : 'Baseado nas datas de nascimento cadastradas'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Faixa Etária</th>
                      <th className="py-3 px-3 text-center">Masculino (M)</th>
                      <th className="py-3 px-3 text-center">Feminino (F)</th>
                      <th className="py-3 px-3 text-center">Total Alunos</th>
                      <th className="py-3 px-3 text-center">Aprovados</th>
                      <th className="py-3 px-3 text-center">Reprovados</th>
                      <th className="py-3 px-3 text-center">Transferidos</th>
                      <th className="py-3 px-3 text-center">Desistentes</th>
                      <th className="py-3 px-4 text-right">% do Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {ageBracketStats.rows.map((row) => {
                      const sharePct =
                        filteredMetrics.Total_Matriculados > 0
                          ? (row.total / filteredMetrics.Total_Matriculados) * 100
                          : 0;
                      return (
                        <tr key={row.def.id} className="hover:bg-[#f7fbf8]">
                          <td className="py-3 px-4">
                            <div className="font-bold">{row.def.label}</div>
                            <div className="text-[11px] text-[#4b6755]">{row.def.hint}</div>
                          </td>
                          <td className="py-3 px-3 text-center font-semibold text-[#1d8cf8]">
                            {row.male}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold text-[#16a34a]">
                            {row.female}
                          </td>
                          <td className="py-3 px-3 text-center font-extrabold">{row.total}</td>
                          <td className="py-3 px-3 text-center font-bold text-[#055827]">
                            {row.aprovados}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-red-600">
                            {row.reprovados}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-amber-700">
                            {row.transferidos}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-600">
                            {row.desistentes}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-[#067836]">
                            {formatPercentPT(sharePct)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Por Ano Lectivo */}
          {(isProvincial || academicYearSummaries.length > 1) &&
            (enrollmentGroupTab === 'ano_lectivo' || enrollmentGroupTab === 'consolidado') && (
              <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
                <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Alunos &amp; Matrículas por Ano Lectivo ({academicYearSummaries.length})
                  </span>
                  <span className="text-[11px] text-white/85">Todos os Anos Lectivos</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[920px]">
                    <thead>
                      <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                        <th className="py-3 px-4">Ano Lectivo</th>
                        <th className="py-3 px-3 text-center">Estado</th>
                        <th className="py-3 px-3 text-center">Escolas</th>
                        <th className="py-3 px-3 text-center">Turmas</th>
                        <th className="py-3 px-3 text-center">M / F</th>
                        <th className="py-3 px-3 text-center">Matriculados</th>
                        <th className="py-3 px-3 text-center">Aprovados</th>
                        <th className="py-3 px-3 text-center">Reprovados</th>
                        <th className="py-3 px-3 text-center">Transf. / Desist.</th>
                        <th className="py-3 px-3 text-center">Rendimento</th>
                        <th className="py-3 px-4 text-right">Ocupação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                      {academicYearSummaries.map((yr) => {
                        const occ =
                          yr.totalCapacity > 0
                            ? Math.min(100, Math.round((yr.matriculados / yr.totalCapacity) * 100))
                            : 0;
                        return (
                          <tr key={yr.year} className="hover:bg-[#f7fbf8]">
                            <td className="py-3 px-4 font-extrabold">{yr.year}</td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                  yr.status === 'encerrado'
                                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                                    : yr.status === 'activo'
                                    ? 'bg-[#eaf6ee] text-[#055827] border-[#cde6d5]'
                                    : 'bg-sky-50 text-sky-700 border-sky-200'
                                }`}
                              >
                                {yr.status === 'encerrado'
                                  ? 'Encerrado'
                                  : yr.status === 'activo'
                                  ? 'Activo'
                                  : 'Planeado'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center">{yr.schoolsCount}</td>
                            <td className="py-3 px-3 text-center">{yr.classesCount}</td>
                            <td className="py-3 px-3 text-center">
                              <span className="text-[#1d8cf8] font-semibold">{yr.male}</span> /{' '}
                              <span className="text-[#16a34a] font-semibold">{yr.female}</span>
                            </td>
                            <td className="py-3 px-3 text-center font-extrabold">
                              {yr.matriculados}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-[#055827]">
                              {yr.aprovados}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-red-600">
                              {yr.reprovados}
                            </td>
                            <td className="py-3 px-3 text-center text-[#4b6755]">
                              {yr.transferidos} / {yr.desistentes}
                            </td>
                            <td className="py-3 px-3 text-center font-bold">
                              {yr.mediaMfd !== null ? `${yr.mediaMfd.toFixed(1)} val.` : '--'}
                            </td>
                            <td className="py-3 px-4 text-right font-bold">{occ}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          {/* Por Município (Vista Provincial) */}
          {isProvincial &&
            (enrollmentGroupTab === 'municipio' || enrollmentGroupTab === 'consolidado') && (
              <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
                <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Alunos &amp; Matrículas por Município ({municipalitySummaries.length})
                  </span>
                  <span className="text-[11px] text-white/85">Província de {provinceName}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[920px]">
                    <thead>
                      <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                        <th className="py-3 px-4">Município</th>
                        <th className="py-3 px-3 text-center">Escolas</th>
                        <th className="py-3 px-3 text-center">Turmas</th>
                        <th className="py-3 px-3 text-center">M / F</th>
                        <th className="py-3 px-3 text-center">Matriculados</th>
                        <th className="py-3 px-3 text-center">Aprovados</th>
                        <th className="py-3 px-3 text-center">Reprovados</th>
                        <th className="py-3 px-3 text-center">Transf. / Desist.</th>
                        <th className="py-3 px-3 text-center">Rendimento</th>
                        <th className="py-3 px-4 text-right">Ocupação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                      {municipalitySummaries.map((m) => {
                        const occ =
                          m.totalCapacity > 0
                            ? Math.min(100, Math.round((m.matriculados / m.totalCapacity) * 100))
                            : 0;
                        return (
                          <tr key={m.municipality} className="hover:bg-[#f7fbf8]">
                            <td className="py-3 px-4 font-bold">{m.municipality}</td>
                            <td className="py-3 px-3 text-center">{m.schoolsCount}</td>
                            <td className="py-3 px-3 text-center">{m.classesCount}</td>
                            <td className="py-3 px-3 text-center">
                              <span className="text-[#1d8cf8] font-semibold">{m.male}</span> /{' '}
                              <span className="text-[#16a34a] font-semibold">{m.female}</span>
                            </td>
                            <td className="py-3 px-3 text-center font-extrabold">
                              {m.matriculados}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-[#055827]">
                              {m.aprovados}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-red-600">
                              {m.reprovados}
                            </td>
                            <td className="py-3 px-3 text-center text-[#4b6755]">
                              {m.transferidos} / {m.desistentes}
                            </td>
                            <td className="py-3 px-3 text-center font-bold">
                              {m.mediaMfd !== null ? `${m.mediaMfd.toFixed(1)} val.` : '--'}
                            </td>
                            <td className="py-3 px-4 text-right font-bold">{occ}%</td>
                          </tr>
                        );
                      })}
                      <tr className="bg-[#eaf6ee] font-extrabold text-[#055827] border-t-2 border-[#cde6d5]">
                        <td className="py-3 px-4">CONSOLIDADO DA PROVÍNCIA</td>
                        <td className="py-3 px-3 text-center">{municipalTotals.schoolsCount}</td>
                        <td className="py-3 px-3 text-center">{municipalTotals.classesCount}</td>
                        <td className="py-3 px-3 text-center">
                          {municipalTotals.male} / {municipalTotals.female}
                        </td>
                        <td className="py-3 px-3 text-center">{municipalTotals.matriculados}</td>
                        <td className="py-3 px-3 text-center">{municipalTotals.aprovados}</td>
                        <td className="py-3 px-3 text-center">{municipalTotals.reprovados}</td>
                        <td className="py-3 px-3 text-center">
                          {municipalTotals.transferidos} / {municipalTotals.desistentes}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {municipalTotals.mediaMfdGeral !== null
                            ? `${municipalTotals.mediaMfdGeral.toFixed(1)} val.`
                            : '--'}
                        </td>
                        <td className="py-3 px-4 text-right">{municipalTotals.occupancyPct}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          {/* Por Escola */}
          {(enrollmentGroupTab === 'escola' || enrollmentGroupTab === 'consolidado') && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Alunos &amp; Matrículas por Escola ({filteredSchools.length})
                </span>
                <span className="text-[11px] text-white/85">{territoryLabel}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[920px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Escola</th>
                      <th className="py-3 px-3 text-center">Turmas</th>
                      <th className="py-3 px-3 text-center">M / F</th>
                      <th className="py-3 px-3 text-center">Matriculados</th>
                      <th className="py-3 px-3 text-center">Aprovados</th>
                      <th className="py-3 px-3 text-center">Reprovados</th>
                      <th className="py-3 px-3 text-center">Transferidos</th>
                      <th className="py-3 px-3 text-center">Desistentes</th>
                      <th className="py-3 px-3 text-center">Rendimento</th>
                      <th className="py-3 px-4 text-right">Ocupação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {filteredSchools.map((s) => {
                      const occ =
                        s.totalCapacity > 0
                          ? Math.min(100, Math.round((s.matriculados / s.totalCapacity) * 100))
                          : 0;
                      return (
                        <tr key={s.institution.id} className="hover:bg-[#f7fbf8]">
                          <td className="py-3 px-4">
                            <div className="font-bold">{s.institution.name}</div>
                            <div className="text-[11px] text-[#4b6755]">
                              {INSTITUTION_TYPE_LABELS[s.institution.institutionType]} ·{' '}
                              {s.institution.municipality}
                              {s.institution.commune ? ` (${s.institution.commune})` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">{s.classesCount}</td>
                          <td className="py-3 px-3 text-center">
                            <span className="text-[#1d8cf8] font-semibold">{s.male}</span> /{' '}
                            <span className="text-[#16a34a] font-semibold">{s.female}</span>
                          </td>
                          <td className="py-3 px-3 text-center font-extrabold">{s.matriculados}</td>
                          <td className="py-3 px-3 text-center font-bold text-[#055827]">
                            {s.aprovados}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-red-600">
                            {s.reprovados}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-amber-700">
                            {s.transferidos}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-600">
                            {s.desistentes}
                          </td>
                          <td className="py-3 px-3 text-center font-bold">
                            {s.mediaMfd !== null ? `${s.mediaMfd.toFixed(1)} val.` : '--'}
                          </td>
                          <td className="py-3 px-4 text-right font-bold">{occ}%</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-[#eaf6ee] font-extrabold text-[#055827] border-t-2 border-[#cde6d5]">
                      <td className="py-3 px-4">
                        {isProvincial ? 'CONSOLIDADO DA PROVÍNCIA' : 'CONSOLIDADO DO MUNICÍPIO'}
                      </td>
                      <td className="py-3 px-3 text-center">{municipalTotals.classesCount}</td>
                      <td className="py-3 px-3 text-center">
                        {municipalTotals.male} / {municipalTotals.female}
                      </td>
                      <td className="py-3 px-3 text-center">{municipalTotals.matriculados}</td>
                      <td className="py-3 px-3 text-center">{municipalTotals.aprovados}</td>
                      <td className="py-3 px-3 text-center">{municipalTotals.reprovados}</td>
                      <td className="py-3 px-3 text-center">{municipalTotals.transferidos}</td>
                      <td className="py-3 px-3 text-center">{municipalTotals.desistentes}</td>
                      <td className="py-3 px-3 text-center">
                        {municipalTotals.mediaMfdGeral !== null
                          ? `${municipalTotals.mediaMfdGeral.toFixed(1)} val.`
                          : '--'}
                      </td>
                      <td className="py-3 px-4 text-right">{municipalTotals.occupancyPct}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Por Classe */}
          {enrollmentGroupTab === 'classe' && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Alunos por Classe e Género ({gradeEnrollmentStats.length})
                </span>
                <span className="text-[11px] text-white/85">Consolidado Filtrado</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[860px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Classe</th>
                      <th className="py-3 px-3 text-center">Escolas</th>
                      <th className="py-3 px-3 text-center">Turmas</th>
                      <th className="py-3 px-3 text-center">Masculino (M)</th>
                      <th className="py-3 px-3 text-center">Feminino (F)</th>
                      <th className="py-3 px-3 text-center">Total</th>
                      <th className="py-3 px-3 text-center">Aprovados</th>
                      <th className="py-3 px-3 text-center">Reprovados</th>
                      <th className="py-3 px-3 text-center">Transf. / Desist.</th>
                      <th className="py-3 px-3 text-center">Rendimento</th>
                      <th className="py-3 px-4 text-right">Ocupação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {gradeEnrollmentStats.map((g) => {
                      const occ =
                        g.capacity > 0 ? Math.min(100, Math.round((g.total / g.capacity) * 100)) : 0;
                      return (
                        <tr key={g.gradeLevel} className="hover:bg-[#f7fbf8]">
                          <td className="py-3 px-4 font-bold">{g.gradeLevel}</td>
                          <td className="py-3 px-3 text-center">{g.schoolsCount.size}</td>
                          <td className="py-3 px-3 text-center">{g.classesCount}</td>
                          <td className="py-3 px-3 text-center text-[#1d8cf8] font-semibold">
                            {g.male}
                          </td>
                          <td className="py-3 px-3 text-center text-[#16a34a] font-semibold">
                            {g.female}
                          </td>
                          <td className="py-3 px-3 text-center font-extrabold">{g.total}</td>
                          <td className="py-3 px-3 text-center font-bold text-[#055827]">
                            {g.aprovados}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-red-600">
                            {g.reprovados}
                          </td>
                          <td className="py-3 px-3 text-center text-[#4b6755]">
                            {g.transferidos} / {g.desistentes}
                          </td>
                          <td className="py-3 px-3 text-center font-bold">
                            {g.mediaMfd !== null ? `${g.mediaMfd.toFixed(1)} val.` : '--'}
                          </td>
                          <td className="py-3 px-4 text-right font-bold">{occ}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Por Turma (M/F) */}
          {enrollmentGroupTab === 'turma' && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Matriculados por Turma e Género (M / F) ({filteredClassPerformances.length})
                </span>
                <span className="text-[11px] text-white/85">Detalhe Completo</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[880px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Escola / Município</th>
                      <th className="py-3 px-4">Classe</th>
                      <th className="py-3 px-4">Turma</th>
                      <th className="py-3 px-3 text-center">Turno / Sala</th>
                      <th className="py-3 px-3 text-center">Masculino (M)</th>
                      <th className="py-3 px-3 text-center">Feminino (F)</th>
                      <th className="py-3 px-3 text-center">Total / Cap.</th>
                      <th className="py-3 px-3 text-center">Média</th>
                      <th className="py-3 px-4 text-right">Tx. Aprov.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {filteredClassPerformances.map((c) => (
                      <tr key={c.classRoom.id} className="hover:bg-[#f7fbf8]">
                        <td className="py-3 px-4">
                          <div className="font-semibold">
                            {c.institution.acronym} — {c.institution.name}
                          </div>
                          {isProvincial && (
                            <div className="text-[11px] text-[#4b6755]">
                              {c.institution.municipality}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">{c.classRoom.gradeLevel}</td>
                        <td className="py-3 px-4 font-bold">
                          {c.classRoom.name} ({c.classRoom.code})
                        </td>
                        <td className="py-3 px-3 text-center capitalize text-[#4b6755]">
                          {c.classRoom.shift} · {c.classRoom.room}
                        </td>
                        <td className="py-3 px-3 text-center text-[#1d8cf8] font-semibold">
                          {c.male}
                        </td>
                        <td className="py-3 px-3 text-center text-[#16a34a] font-semibold">
                          {c.female}
                        </td>
                        <td className="py-3 px-3 text-center font-extrabold">
                          {c.matriculados} / {c.classRoom.maxCapacity}
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          {c.mediaMfd !== null ? `${c.mediaMfd.toFixed(1)}` : '--'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#067836]">
                          {formatPercentPT(c.metrics.Taxa_Aprovacao)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Situação Académica dos Alunos (Aprovados / Reprovados / Transferidos / Abandono) */}
          {enrollmentGroupTab === 'situacao_alunos' && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Consulta Nominal de Situação dos Alunos ({filteredStudentStatusList.length})
                </span>
                <span className="text-[11px] text-white/85">
                  Período: {PERFORMANCE_PERIOD_LABELS[selectedPeriod].label} · Modo Consulta
                </span>
              </div>

              {/* Filtros específicos da lista de alunos */}
              <div className="p-3.5 bg-[#f8fbf9] border-b border-[#dce7df] flex flex-wrap items-center gap-2 print:hidden">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'todos', label: `Todos (${filteredEvaluations.length})` },
                    { id: 'aprovado', label: `Aprovados (${filteredMetrics.Aprovados})` },
                    {
                      id: 'reprovado',
                      label: `Reprovados (${filteredMetrics.reprovadosDirectos})`
                    },
                    { id: 'recurso', label: `Recurso (${filteredMetrics.emRecurso})` },
                    {
                      id: 'transferido',
                      label: `Transferidos (${filteredMetrics.Transferidos})`
                    },
                    {
                      id: 'desistente',
                      label: `Abandono (${filteredMetrics.Desistentes})`
                    }
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setStudentStatusFilter(chip.id as any)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        studentStatusFilter === chip.id
                          ? 'bg-[#067836] text-white'
                          : 'bg-white border border-[#dce7df] text-[#064e26] hover:bg-[#eaf6ee]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 ml-auto">
                  <select
                    value={studentGenderFilter}
                    onChange={(e) => setStudentGenderFilter(e.target.value as any)}
                    className="bg-white border border-[#dce7df] rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#064e26]"
                  >
                    <option value="todos">Género: Todos</option>
                    <option value="M">Masculino (M)</option>
                    <option value="F">Feminino (F)</option>
                  </select>

                  <select
                    value={studentAgeFilter}
                    onChange={(e) => setStudentAgeFilter(e.target.value as any)}
                    className="bg-white border border-[#dce7df] rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#064e26]"
                  >
                    <option value="todas">Faixa Etária: Todas</option>
                    {AGE_BRACKETS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[540px]">
                <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df] sticky top-0">
                      <th className="py-2.5 px-4">Aluno / Processo</th>
                      <th className="py-2.5 px-3">Escola</th>
                      <th className="py-2.5 px-3">Classe / Turma</th>
                      <th className="py-2.5 px-3 text-center">Género</th>
                      <th className="py-2.5 px-3 text-center">Idade</th>
                      <th className="py-2.5 px-3 text-center">Média</th>
                      <th className="py-2.5 px-4 text-right">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {filteredStudentStatusList.slice(0, 150).map((ev) => {
                      const inst = municipalityInstitutions.find(
                        (i) => i.id === ev.student.institutionId
                      );
                      const age = computeAgeYears(ev.student.birthDate);
                      const badgeCls =
                        ev.category === 'aprovado'
                          ? 'bg-[#eaf6ee] text-[#055827] border-[#cde6d5]'
                          : ev.category === 'recurso'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : ev.category === 'reprovado'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : ev.category === 'transferido'
                          ? 'bg-sky-50 text-sky-700 border-sky-200'
                          : ev.category === 'desistente'
                          ? 'bg-slate-100 text-slate-700 border-slate-300'
                          : 'bg-slate-50 text-slate-600 border-slate-200';
                      return (
                        <tr key={`${ev.student.id}-${ev.academicYear}`} className="hover:bg-[#f7fbf8]">
                          <td className="py-2.5 px-4">
                            <div className="font-bold">{ev.student.fullName}</div>
                            <div className="text-[11px] text-[#4b6755]">
                              Proc. {ev.student.processNumber}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-medium">
                            {inst?.acronym || inst?.name || '--'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold">{ev.gradeLevel}</span> · {ev.className}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold">{ev.student.gender}</td>
                          <td className="py-2.5 px-3 text-center">
                            {age !== null ? `${age} anos` : '--'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold">
                            {ev.overallAverage !== undefined ? ev.overallAverage.toFixed(1) : '--'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${badgeCls}`}
                            >
                              {ev.decisionLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredStudentStatusList.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-[#4b6755]">
                          Nenhum aluno encontrado com os filtros seleccionados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {filteredStudentStatusList.length > 150 && (
                <div className="px-4 py-2.5 bg-[#f7fbf8] border-t border-[#dce7df] text-[11px] text-[#4b6755]">
                  A apresentar os primeiros 150 de {filteredStudentStatusList.length} registos.
                  Utilize os filtros de escola, classe ou pesquisa para refinar.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          SECÇÃO 4: INDICADORES DE APROVEITAMENTO & RENDIMENTO ESCOLAR (9 INDICADORES MED)
         ===================================================================== */}
      {normalizedSection === 'performance' && (
        <div className="space-y-6">
          {/* 9 Indicadores Oficiais MED */}
          <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#064e26] uppercase tracking-wide">
                  Indicadores Oficiais de Aproveitamento &amp; Rendimento — {territoryLabel} (
                  {PERFORMANCE_PERIOD_LABELS[selectedPeriod].label})
                </h2>
                <p className="text-xs text-[#4b6755]">
                  {PERFORMANCE_PERIOD_LABELS[selectedPeriod].description}
                </p>
              </div>
              <span className="text-xs font-bold text-[#055827] bg-[#eaf6ee] border border-[#cde6d5] px-3 py-1 rounded-xl tabular-nums">
                Rendimento Geral (Média):{' '}
                {filteredMetrics.mediaGeral !== null ? filteredMetrics.mediaGeral.toFixed(1) : '--'}{' '}
                val.
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5 text-center tabular-nums">
              {[
                { label: 'Matriculados', value: filteredMetrics.Total_Matriculados, cls: 'bg-[#f7fbf8] text-[#064e26]' },
                { label: 'Avaliados', value: filteredMetrics.Avaliados, cls: 'bg-[#f7fbf8] text-[#064e26]' },
                { label: 'Aprovados', value: filteredMetrics.Aprovados, cls: 'bg-[#eaf6ee] text-[#055827]' },
                { label: 'Reprovados', value: filteredMetrics.Reprovados, cls: 'bg-red-50 text-red-700' },
                { label: 'Desistentes', value: filteredMetrics.Desistentes, cls: 'bg-slate-100 text-slate-700' },
                { label: 'Transferidos', value: filteredMetrics.Transferidos, cls: 'bg-amber-50 text-amber-800' },
                { label: 'Tx. Aprovação', value: formatPercentPT(filteredMetrics.Taxa_Aprovacao), cls: 'bg-[#eaf6ee] text-[#067836]' },
                { label: 'Tx. Reprovação', value: formatPercentPT(filteredMetrics.Taxa_Reprovacao), cls: 'bg-red-50 text-red-700' },
                { label: 'Tx. Abandono', value: formatPercentPT(filteredMetrics.Taxa_Abandono), cls: 'bg-slate-100 text-slate-700' }
              ].map((ind) => (
                <div
                  key={ind.label}
                  className={`p-2.5 rounded-xl border border-[#dce7df] ${ind.cls}`}
                >
                  <span className="text-[10px] font-semibold opacity-80 block truncate">
                    {ind.label}
                  </span>
                  <strong className="text-sm sm:text-base font-extrabold mt-0.5 block">
                    {ind.value}
                  </strong>
                </div>
              ))}
            </div>
          </div>

          {/* Aproveitamento e Rendimento Escolar por Ano Lectivo */}
          {(isProvincial || academicYearSummaries.length > 1) && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Aproveitamento e Rendimento Escolar por Ano Lectivo ({academicYearSummaries.length})
                </span>
                <span className="text-[11px] text-white/85">
                  {PERFORMANCE_PERIOD_LABELS[selectedPeriod].label}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[980px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Ano Lectivo</th>
                      <th className="py-3 px-2.5 text-center">Matric.</th>
                      <th className="py-3 px-2.5 text-center">Aval.</th>
                      <th className="py-3 px-2.5 text-center">Aprov.</th>
                      <th className="py-3 px-2.5 text-center">Repr.</th>
                      <th className="py-3 px-2.5 text-center">Desist.</th>
                      <th className="py-3 px-2.5 text-center">Transf.</th>
                      <th className="py-3 px-2.5 text-center">Média (val.)</th>
                      <th className="py-3 px-2.5 text-center">Tx. Aprov.</th>
                      <th className="py-3 px-2.5 text-center">Tx. Repr.</th>
                      <th className="py-3 px-3 text-right">Tx. Aband.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {academicYearSummaries.map((yr) => (
                      <tr key={yr.year} className="hover:bg-[#f7fbf8]">
                        <td className="py-3 px-4">
                          <div className="font-extrabold">{yr.year}</div>
                          <div className="text-[11px] text-[#4b6755]">
                            {yr.status === 'encerrado'
                              ? 'Encerrado'
                              : yr.status === 'activo'
                              ? 'Activo'
                              : 'Planeado'}{' '}
                            · {yr.schoolsCount} escola(s) · {yr.classesCount} turma(s)
                          </div>
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold">{yr.matriculados}</td>
                        <td className="py-3 px-2.5 text-center">{yr.avaliados}</td>
                        <td className="py-3 px-2.5 text-center font-bold text-[#055827]">
                          {yr.aprovados}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold text-red-600">
                          {yr.reprovados}
                          {yr.recurso > 0 && (
                            <span className="text-[10px] text-amber-700 font-semibold block">
                              ({yr.recurso} rec.)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-center font-semibold text-slate-600">
                          {yr.desistentes}
                        </td>
                        <td className="py-3 px-2.5 text-center font-semibold text-amber-700">
                          {yr.transferidos}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold">
                          {yr.mediaMfd !== null ? yr.mediaMfd.toFixed(1) : '--'}
                        </td>
                        <td className="py-3 px-2.5 text-center font-extrabold text-[#067836]">
                          {formatPercentPT(yr.metrics.Taxa_Aprovacao)}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold text-red-600">
                          {formatPercentPT(yr.metrics.Taxa_Reprovacao)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-700">
                          {formatPercentPT(yr.metrics.Taxa_Abandono)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Aproveitamento e Rendimento Escolar por Município (Vista Provincial) */}
          {isProvincial && (
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Aproveitamento e Rendimento Escolar por Município ({municipalitySummaries.length})
                </span>
                <span className="text-[11px] text-white/85">
                  {PERFORMANCE_PERIOD_LABELS[selectedPeriod].label}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[980px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-3 px-4">Município</th>
                      <th className="py-3 px-2.5 text-center">Matric.</th>
                      <th className="py-3 px-2.5 text-center">Aval.</th>
                      <th className="py-3 px-2.5 text-center">Aprov.</th>
                      <th className="py-3 px-2.5 text-center">Repr.</th>
                      <th className="py-3 px-2.5 text-center">Desist.</th>
                      <th className="py-3 px-2.5 text-center">Transf.</th>
                      <th className="py-3 px-2.5 text-center">Média (val.)</th>
                      <th className="py-3 px-2.5 text-center">Tx. Aprov.</th>
                      <th className="py-3 px-2.5 text-center">Tx. Repr.</th>
                      <th className="py-3 px-3 text-right">Tx. Aband.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {municipalitySummaries.map((m) => (
                      <tr key={m.municipality} className="hover:bg-[#f7fbf8]">
                        <td className="py-3 px-4">
                          <div className="font-bold">{m.municipality}</div>
                          <div className="text-[11px] text-[#4b6755]">
                            {m.schoolsCount} escola(s) · {m.classesCount} turma(s)
                          </div>
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold">{m.matriculados}</td>
                        <td className="py-3 px-2.5 text-center">{m.avaliados}</td>
                        <td className="py-3 px-2.5 text-center font-bold text-[#055827]">
                          {m.aprovados}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold text-red-600">
                          {m.reprovados}
                          {m.recurso > 0 && (
                            <span className="text-[10px] text-amber-700 font-semibold block">
                              ({m.recurso} rec.)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-center font-semibold text-slate-600">
                          {m.desistentes}
                        </td>
                        <td className="py-3 px-2.5 text-center font-semibold text-amber-700">
                          {m.transferidos}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold">
                          {m.mediaMfd !== null ? m.mediaMfd.toFixed(1) : '--'}
                        </td>
                        <td className="py-3 px-2.5 text-center font-extrabold text-[#067836]">
                          {formatPercentPT(m.metrics.Taxa_Aprovacao)}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold text-red-600">
                          {formatPercentPT(m.metrics.Taxa_Reprovacao)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-700">
                          {formatPercentPT(m.metrics.Taxa_Abandono)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#eaf6ee] font-extrabold text-[#055827] border-t-2 border-[#cde6d5]">
                      <td className="py-3 px-4">CONSOLIDADO DA PROVÍNCIA</td>
                      <td className="py-3 px-2.5 text-center">{municipalTotals.matriculados}</td>
                      <td className="py-3 px-2.5 text-center">{municipalTotals.avaliados}</td>
                      <td className="py-3 px-2.5 text-center">{municipalTotals.aprovados}</td>
                      <td className="py-3 px-2.5 text-center">{municipalTotals.reprovados}</td>
                      <td className="py-3 px-2.5 text-center">{municipalTotals.desistentes}</td>
                      <td className="py-3 px-2.5 text-center">{municipalTotals.transferidos}</td>
                      <td className="py-3 px-2.5 text-center">
                        {municipalTotals.mediaMfdGeral !== null
                          ? municipalTotals.mediaMfdGeral.toFixed(1)
                          : '--'}
                      </td>
                      <td className="py-3 px-2.5 text-center">
                        {formatPercentPT(municipalTotals.metrics.Taxa_Aprovacao)}
                      </td>
                      <td className="py-3 px-2.5 text-center">
                        {formatPercentPT(municipalTotals.metrics.Taxa_Reprovacao)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {formatPercentPT(municipalTotals.metrics.Taxa_Abandono)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tabela de Aproveitamento por Escola (com os 9 indicadores MED + Rendimento) */}
          <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
            <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider">
                Aproveitamento &amp; Rendimento Escolar por Escola ({filteredSchools.length})
              </span>
              <span className="text-[11px] text-white/85">
                {PERFORMANCE_PERIOD_LABELS[selectedPeriod].label}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[980px]">
                <thead>
                  <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                    <th className="py-3 px-4">Escola</th>
                    <th className="py-3 px-2.5 text-center">Matric.</th>
                    <th className="py-3 px-2.5 text-center">Aval.</th>
                    <th className="py-3 px-2.5 text-center">Aprov.</th>
                    <th className="py-3 px-2.5 text-center">Repr.</th>
                    <th className="py-3 px-2.5 text-center">Desist.</th>
                    <th className="py-3 px-2.5 text-center">Transf.</th>
                    <th className="py-3 px-2.5 text-center">Média (val.)</th>
                    <th className="py-3 px-2.5 text-center">Tx. Aprov.</th>
                    <th className="py-3 px-2.5 text-center">Tx. Repr.</th>
                    <th className="py-3 px-3 text-right">Tx. Aband.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                  {filteredSchools.map((s) => (
                    <tr key={s.institution.id} className="hover:bg-[#f7fbf8]">
                      <td className="py-3 px-4">
                        <div className="font-bold">{s.institution.name}</div>
                        <div className="text-[11px] text-[#4b6755]">
                          {isProvincial ? `${s.institution.municipality} · ` : ''}
                          {s.classesCount} turma(s) · Dir.: {s.institution.directorName}
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold">{s.matriculados}</td>
                      <td className="py-3 px-2.5 text-center">{s.avaliados}</td>
                      <td className="py-3 px-2.5 text-center font-bold text-[#055827]">
                        {s.aprovados}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-red-600">
                        {s.reprovados}
                        {s.recurso > 0 && (
                          <span className="text-[10px] text-amber-700 font-semibold block">
                            ({s.recurso} rec.)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2.5 text-center font-semibold text-slate-600">
                        {s.desistentes}
                      </td>
                      <td className="py-3 px-2.5 text-center font-semibold text-amber-700">
                        {s.transferidos}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold">
                        {s.mediaMfd !== null ? s.mediaMfd.toFixed(1) : '--'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-extrabold text-[#067836]">
                        {formatPercentPT(s.metrics.Taxa_Aprovacao)}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-red-600">
                        {formatPercentPT(s.metrics.Taxa_Reprovacao)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-700">
                        {formatPercentPT(s.metrics.Taxa_Abandono)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#eaf6ee] font-extrabold text-[#055827] border-t-2 border-[#cde6d5]">
                    <td className="py-3 px-4">
                      {isProvincial ? 'CONSOLIDADO DA PROVÍNCIA' : 'CONSOLIDADO DO MUNICÍPIO'}
                    </td>
                    <td className="py-3 px-2.5 text-center">{municipalTotals.matriculados}</td>
                    <td className="py-3 px-2.5 text-center">{municipalTotals.avaliados}</td>
                    <td className="py-3 px-2.5 text-center">{municipalTotals.aprovados}</td>
                    <td className="py-3 px-2.5 text-center">{municipalTotals.reprovados}</td>
                    <td className="py-3 px-2.5 text-center">{municipalTotals.desistentes}</td>
                    <td className="py-3 px-2.5 text-center">{municipalTotals.transferidos}</td>
                    <td className="py-3 px-2.5 text-center">
                      {municipalTotals.mediaMfdGeral !== null
                        ? municipalTotals.mediaMfdGeral.toFixed(1)
                        : '--'}
                    </td>
                    <td className="py-3 px-2.5 text-center">
                      {formatPercentPT(municipalTotals.metrics.Taxa_Aprovacao)}
                    </td>
                    <td className="py-3 px-2.5 text-center">
                      {formatPercentPT(municipalTotals.metrics.Taxa_Reprovacao)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {formatPercentPT(municipalTotals.metrics.Taxa_Abandono)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Aproveitamento e Rendimento Escolar por Classe */}
          <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
            <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider">
                Aproveitamento &amp; Rendimento Escolar por Classe ({gradeEnrollmentStats.length})
              </span>
              <span className="text-[11px] text-white/85">
                {PERFORMANCE_PERIOD_LABELS[selectedPeriod].label}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[920px]">
                <thead>
                  <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                    <th className="py-3 px-4">Classe</th>
                    <th className="py-3 px-2.5 text-center">Turmas (M/F)</th>
                    <th className="py-3 px-2.5 text-center">Matric.</th>
                    <th className="py-3 px-2.5 text-center">Aval.</th>
                    <th className="py-3 px-2.5 text-center">Aprov.</th>
                    <th className="py-3 px-2.5 text-center">Repr.</th>
                    <th className="py-3 px-2.5 text-center">Desist. / Transf.</th>
                    <th className="py-3 px-2.5 text-center">Média (val.)</th>
                    <th className="py-3 px-2.5 text-center">Tx. Aprov.</th>
                    <th className="py-3 px-3 text-right">Tx. Aband.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                  {gradeEnrollmentStats.map((g) => {
                    const txAprov = g.avaliados > 0 ? (g.aprovados / g.avaliados) * 100 : 0;
                    const txAband = g.total > 0 ? (g.desistentes / g.total) * 100 : 0;
                    return (
                      <tr key={g.gradeLevel} className="hover:bg-[#f7fbf8]">
                        <td className="py-3 px-4 font-bold">{g.gradeLevel}</td>
                        <td className="py-3 px-2.5 text-center">
                          <span className="font-bold">{g.classesCount}</span>{' '}
                          <span className="text-[11px] text-[#4b6755]">
                            ({g.male}/{g.female})
                          </span>
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold">{g.total}</td>
                        <td className="py-3 px-2.5 text-center">{g.avaliados}</td>
                        <td className="py-3 px-2.5 text-center font-bold text-[#055827]">
                          {g.aprovados}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold text-red-600">
                          {g.reprovados}
                        </td>
                        <td className="py-3 px-2.5 text-center text-[#4b6755]">
                          {g.desistentes} / {g.transferidos}
                        </td>
                        <td className="py-3 px-2.5 text-center font-bold">
                          {g.mediaMfd !== null ? g.mediaMfd.toFixed(1) : '--'}
                        </td>
                        <td className="py-3 px-2.5 text-center font-extrabold text-[#067836]">
                          {formatPercentPT(txAprov)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-700">
                          {formatPercentPT(txAband)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Aproveitamento Detalhado por Classe e Turma (com consulta de Pauta Geral) */}
          <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
            <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider">
                Aproveitamento por Turma (M / F) &amp; Consulta de Pauta Geral (
                {filteredClassPerformances.length})
              </span>
              <span className="text-[11px] text-white/85">Supervisão Pedagógica</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[940px]">
                <thead>
                  <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                    <th className="py-3 px-4">Escola</th>
                    <th className="py-3 px-4">Classe / Turma</th>
                    <th className="py-3 px-2.5 text-center">Matric. (M/F)</th>
                    <th className="py-3 px-2.5 text-center">Aval.</th>
                    <th className="py-3 px-2.5 text-center">Aprov.</th>
                    <th className="py-3 px-2.5 text-center">Repr.</th>
                    <th className="py-3 px-2.5 text-center">Desist.</th>
                    <th className="py-3 px-2.5 text-center">Transf.</th>
                    <th className="py-3 px-2.5 text-center">Média</th>
                    <th className="py-3 px-2.5 text-center">Tx. Aprov.</th>
                    <th className="py-3 px-4 text-right">Pauta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                  {filteredClassPerformances.map((item) => (
                    <tr key={item.classRoom.id} className="hover:bg-[#f7fbf8]">
                      <td className="py-3 px-4">
                        <div className="font-semibold">{item.institution.acronym}</div>
                        {isProvincial && (
                          <div className="text-[11px] text-[#4b6755]">
                            {item.institution.municipality}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold">
                          {item.classRoom.gradeLevel} — {item.classRoom.name}
                        </div>
                        <div className="text-[11px] text-[#4b6755]">{item.institution.name}</div>
                      </td>
                      <td className="py-3 px-2.5 text-center">
                        {item.matriculados} ({item.male}/{item.female})
                      </td>
                      <td className="py-3 px-2.5 text-center">{item.avaliados}</td>
                      <td className="py-3 px-2.5 text-center font-bold text-[#055827]">
                        {item.aprovados}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold text-red-600">
                        {item.reprovados}
                      </td>
                      <td className="py-3 px-2.5 text-center text-slate-600">
                        {item.desistentes}
                      </td>
                      <td className="py-3 px-2.5 text-center text-amber-700">
                        {item.transferidos}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold">
                        {item.mediaMfd !== null ? item.mediaMfd.toFixed(1) : '--'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-extrabold text-[#067836]">
                        {formatPercentPT(item.metrics.Taxa_Aprovacao)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setPautaPeriod(selectedPeriod as ConsolidatedPautaPeriod);
                            setPautaClassId(item.classRoom.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eaf6ee] hover:bg-[#d7efe0] border border-[#cde6d5] text-[#055827] font-bold transition cursor-pointer"
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                          <span>Pauta Geral</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL DRILL-DOWN: INSPECIONAR ESCOLA DO MUNICÍPIO
         ===================================================================== */}
      {inspectedSchool && (
        <div className="fixed inset-0 z-50 bg-[#022c16]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#dce7df] shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">{inspectedSchool.institution.name}</h3>
                <p className="text-[11px] text-emerald-100">
                  Município de {inspectedSchool.institution.municipality} ·{' '}
                  {INSTITUTION_TYPE_LABELS[inspectedSchool.institution.institutionType]} ·
                  Director: {inspectedSchool.institution.directorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSchoolId(null)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Contactos da Direcção Escolar */}
              <div className="flex flex-wrap items-center gap-4 px-4 py-2.5 rounded-xl bg-[#eaf6ee] border border-[#cde6d5] text-xs text-[#055827]">
                <span className="font-bold">Director: {inspectedSchool.institution.directorName}</span>
                {inspectedSchool.institution.phone && (
                  <a
                    href={`tel:${inspectedSchool.institution.phone}`}
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {inspectedSchool.institution.phone}
                  </a>
                )}
                {inspectedSchool.institution.email && (
                  <a
                    href={`mailto:${inspectedSchool.institution.email}`}
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {inspectedSchool.institution.email}
                  </a>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="p-3 rounded-xl bg-[#f7fbf8] border border-[#dce7df]">
                  <span className="text-[11px] text-[#4b6755] block">Matriculados</span>
                  <strong className="text-lg font-extrabold text-[#064e26]">
                    {inspectedSchool.matriculados}
                  </strong>
                  <span className="text-[11px] text-[#4b6755] block">
                    M: {inspectedSchool.male} · F: {inspectedSchool.female}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#f7fbf8] border border-[#dce7df]">
                  <span className="text-[11px] text-[#4b6755] block">Pessoal &amp; Turmas</span>
                  <strong className="text-lg font-extrabold text-[#064e26]">
                    {inspectedSchool.teachersCount} prof. · {inspectedSchool.staffCount} func.
                  </strong>
                  <span className="text-[11px] text-[#4b6755] block">
                    {inspectedSchool.classesCount} turmas ({inspectedSchool.totalCapacity} vagas)
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#eaf6ee] border border-[#cde6d5]">
                  <span className="text-[11px] text-[#055827] block">Aproveitamento</span>
                  <strong className="text-lg font-extrabold text-[#067836]">
                    {formatPercentPT(inspectedSchool.metrics.Taxa_Aprovacao)}
                  </strong>
                  <span className="text-[11px] text-[#055827] block">
                    {inspectedSchool.aprovados} aprovado(s)
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#f7fbf8] border border-[#dce7df]">
                  <span className="text-[11px] text-[#4b6755] block">
                    Reprov. / Desist. / Transf.
                  </span>
                  <strong className="text-lg font-extrabold text-[#064e26]">
                    {inspectedSchool.reprovados} / {inspectedSchool.desistentes} /{' '}
                    {inspectedSchool.transferidos}
                  </strong>
                  <span className="text-[11px] text-[#4b6755] block">
                    Avaliados: {inspectedSchool.avaliados}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#dce7df] rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-2.5 px-3">Classe / Turma</th>
                      <th className="py-2.5 px-3 text-center">M / F</th>
                      <th className="py-2.5 px-3 text-center">Total</th>
                      <th className="py-2.5 px-3 text-center">Aprovados</th>
                      <th className="py-2.5 px-3 text-center">Reprovados</th>
                      <th className="py-2.5 px-3 text-center">Desist. / Transf.</th>
                      <th className="py-2.5 px-3 text-right">Consulta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {inspectedSchool.classBreakdown.map((c) => (
                      <tr key={c.classRoom.id} className="hover:bg-[#f7fbf8]">
                        <td className="py-2.5 px-3 font-bold">
                          {c.classRoom.gradeLevel} — {c.classRoom.name}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {c.male} / {c.female}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">{c.matriculados}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-[#055827]">
                          {c.aprovados}
                        </td>
                        <td className="py-2.5 px-3 text-center text-red-600 font-bold">
                          {c.reprovados}
                        </td>
                        <td className="py-2.5 px-3 text-center text-[#4b6755]">
                          {c.desistentes} / {c.transferidos}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedSchoolId(null);
                              setPautaClassId(c.classRoom.id);
                            }}
                            className="inline-flex items-center gap-1 text-[#067836] font-bold hover:underline cursor-pointer"
                          >
                            <span>Abrir Pauta</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {inspectedSchool.classBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-[#4b6755]">
                          Esta escola ainda não possui turmas registadas.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL CONSULTA READ-ONLY: PAUTA GERAL DA TURMA
         ===================================================================== */}
      {activePautaData && (
        <div className="fixed inset-0 z-50 bg-[#022c16]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-[#dce7df] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4" />
                <span className="text-xs font-bold">
                  {isProvincial ? 'Consulta Provincial' : 'Consulta Municipal'} · Pauta Geral —{' '}
                  {activePautaData.inst.name} ({activePautaData.cls.name})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={pautaPeriod}
                  onChange={(e) => setPautaPeriod(e.target.value as ConsolidatedPautaPeriod)}
                  className="bg-white/15 text-white text-xs rounded-lg px-2.5 py-1 border border-white/25 font-semibold focus:outline-none"
                >
                  <option value="anual" className="text-[#064e26]">
                    Anual Consolidado
                  </option>
                  <option value="1_trimestre" className="text-[#064e26]">
                    1.º Trimestre
                  </option>
                  <option value="2_trimestre" className="text-[#064e26]">
                    2.º Trimestre
                  </option>
                  <option value="3_trimestre" className="text-[#064e26]">
                    3.º Trimestre
                  </option>
                </select>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 rounded-lg bg-white text-[#064e26] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPautaClassId(null)}
                  className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-auto">
              <ConsolidatedPautaView
                currentInstitution={activePautaData.inst}
                selectedClass={activePautaData.cls}
                students={activePautaData.clsStudents}
                subjects={activePautaData.clsSubjects}
                grades={activePautaData.instGrades}
                selectedPeriod={pautaPeriod}
                showStatsFooter={false}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const ProvincialDirectorDashboard = MunicipalDirectorDashboard;
