/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Gráficos Estatísticos Mensais de Assiduidade e Faltas Justificadas
 * Gera análise mensal real a partir dos registos diários de frequência e justificações.
 */

import React, { useMemo, useState } from 'react';
import {
  Calendar,
  UserCheck,
  FileCheck2,
  AlertTriangle,
  BarChart3,
  TrendingUp,
  FileSpreadsheet,
  Users
} from 'lucide-react';
import { AttendanceRecord, ClassRoom, Institution } from '../../types';
import { OfficialDocumentHeader, loadDocumentHeaderConfig } from '../common/OfficialDocumentHeader';

interface MonthlyAttendanceReportPanelProps {
  currentInstitution: Institution | null;
  classes: ClassRoom[];
  attendanceRecords: AttendanceRecord[];
  academicYear?: string;
  onNavigateTab?: (tab: string) => void;
  reportRef?: React.RefObject<HTMLDivElement | null>;
}

interface MonthlyAttendanceBucket {
  key: string; // YYYY-MM
  year: number;
  monthIndex: number; // 1..12
  shortLabel: string; // Jan/26 or Jan
  fullLabel: string; // Janeiro 2026
  total: number;
  presente: number;
  atraso: number;
  assiduos: number; // presente + atraso
  faltaJustificada: number;
  faltaInjustificada: number;
  justifiedValidated: number;
  justifiedPending: number;
  justifiedRejected: number;
  attendanceRatePct: number;
  justifiedRatePct: number;
  unjustifiedRatePct: number;
  justifiedShareOfAbsencesPct: number;
}

const MONTH_NAMES_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

const MONTH_NAMES_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez'
];

function extractYearMonthFromRecord(record: AttendanceRecord, fallbackYear: number): { year: number; month: number } | null {
  const dateStr = (record.date || '').trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    if (month >= 1 && month <= 12) return { year, month };
  }

  const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(dateStr);
  if (slashMatch) {
    const month = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (month >= 1 && month <= 12) return { year, month };
  }

  const monthStr = (record.month || '').trim().toLowerCase();
  if (monthStr) {
    const yearMatch = /(20\d{2})/.exec(monthStr);
    const parsedYear = yearMatch ? Number(yearMatch[1]) : fallbackYear;
    const idx = MONTH_NAMES_FULL.findIndex((m) => monthStr.includes(m.toLowerCase()));
    if (idx >= 0) {
      return { year: parsedYear, month: idx + 1 };
    }
    const mmMatch = /(?:^|\D)(0?[1-9]|1[0-2])(?:\/|\-|$)/.exec(monthStr);
    if (mmMatch) {
      return { year: parsedYear, month: Number(mmMatch[1]) };
    }
  }

  return null;
}

function formatPct(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

export const MonthlyAttendanceReportPanel: React.FC<MonthlyAttendanceReportPanelProps> = ({
  currentInstitution,
  classes,
  attendanceRecords,
  academicYear,
  onNavigateTab,
  reportRef
}) => {
  const isGlobal = !currentInstitution;

  const fallbackYear = useMemo(() => {
    const match = /(20\d{2})/.exec(academicYear || '');
    return match ? Number(match[1]) : new Date().getFullYear();
  }, [academicYear]);

  const [selectedClassId, setSelectedClassId] = useState<string>('todas');
  const [selectedGradeLevel, setSelectedGradeLevel] = useState<string>('todas');
  const [timelineMode, setTimelineMode] = useState<'full_year' | 'active_only'>('full_year');
  const [barMetricMode, setBarMetricMode] = useState<'count' | 'percent'>('count');
  const [activeMonthKey, setActiveMonthKey] = useState<string | null>(null);

  const scopedClasses = useMemo(
    () =>
      isGlobal
        ? classes
        : classes.filter((c) => c.institutionId === currentInstitution?.id),
    [isGlobal, classes, currentInstitution?.id]
  );

  const availableGradeLevels = useMemo(() => {
    const set = new Set<string>();
    scopedClasses.forEach((c) => {
      if (c.gradeLevel) set.add(c.gradeLevel);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
  }, [scopedClasses]);

  const filteredClassIds = useMemo(() => {
    return new Set(
      scopedClasses
        .filter((c) => {
          if (selectedClassId !== 'todas' && c.id !== selectedClassId) return false;
          if (selectedGradeLevel !== 'todas' && c.gradeLevel !== selectedGradeLevel) return false;
          return true;
        })
        .map((c) => c.id)
    );
  }, [scopedClasses, selectedClassId, selectedGradeLevel]);

  const institutionAttendance = useMemo(() => {
    return attendanceRecords.filter((rec) => {
      if (!isGlobal && rec.institutionId && rec.institutionId !== currentInstitution?.id) {
        return false;
      }
      if (selectedClassId !== 'todas' && rec.classId !== selectedClassId) {
        return false;
      }
      if (selectedGradeLevel !== 'todas' && !filteredClassIds.has(rec.classId)) {
        return false;
      }
      return true;
    });
  }, [
    attendanceRecords,
    isGlobal,
    currentInstitution?.id,
    selectedClassId,
    selectedGradeLevel,
    filteredClassIds
  ]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    institutionAttendance.forEach((rec) => {
      const ym = extractYearMonthFromRecord(rec, fallbackYear);
      if (ym) years.add(ym.year);
    });
    if (years.size === 0) years.add(fallbackYear);
    return Array.from(years).sort((a, b) => b - a);
  }, [institutionAttendance, fallbackYear]);

  const [selectedYear, setSelectedYear] = useState<number>(availableYears[0] || fallbackYear);

  // Sync selectedYear when availableYears changes and selectedYear is no longer present
  const effectiveYear = availableYears.includes(selectedYear)
    ? selectedYear
    : availableYears[0] || fallbackYear;

  const monthlyBuckets = useMemo<MonthlyAttendanceBucket[]>(() => {
    const map = new Map<
      string,
      {
        year: number;
        monthIndex: number;
        presente: number;
        atraso: number;
        faltaJustificada: number;
        faltaInjustificada: number;
        justifiedValidated: number;
        justifiedPending: number;
        justifiedRejected: number;
      }
    >();

    if (timelineMode === 'full_year') {
      for (let m = 1; m <= 12; m++) {
        const key = `${effectiveYear}-${String(m).padStart(2, '0')}`;
        map.set(key, {
          year: effectiveYear,
          monthIndex: m,
          presente: 0,
          atraso: 0,
          faltaJustificada: 0,
          faltaInjustificada: 0,
          justifiedValidated: 0,
          justifiedPending: 0,
          justifiedRejected: 0
        });
      }
    }

    institutionAttendance.forEach((rec) => {
      const ym = extractYearMonthFromRecord(rec, effectiveYear);
      if (!ym) return;
      if (timelineMode === 'full_year' && ym.year !== effectiveYear) return;

      const key = `${ym.year}-${String(ym.month).padStart(2, '0')}`;
      if (!map.has(key)) {
        map.set(key, {
          year: ym.year,
          monthIndex: ym.month,
          presente: 0,
          atraso: 0,
          faltaJustificada: 0,
          faltaInjustificada: 0,
          justifiedValidated: 0,
          justifiedPending: 0,
          justifiedRejected: 0
        });
      }
      const b = map.get(key)!;
      if (rec.status === 'presente') b.presente += 1;
      else if (rec.status === 'atraso') b.atraso += 1;
      else if (rec.status === 'falta_justificada') b.faltaJustificada += 1;
      else if (rec.status === 'falta_injustificada') b.faltaInjustificada += 1;

      if (rec.status === 'falta_justificada' || rec.justificationStatus !== 'nao_solicitada') {
        if (rec.justificationStatus === 'validada') b.justifiedValidated += 1;
        else if (rec.justificationStatus === 'pendente') b.justifiedPending += 1;
        else if (rec.justificationStatus === 'rejeitada') b.justifiedRejected += 1;
      }
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, b]) => {
        const total = b.presente + b.atraso + b.faltaJustificada + b.faltaInjustificada;
        const assiduos = b.presente + b.atraso;
        const totalFaltas = b.faltaJustificada + b.faltaInjustificada;
        return {
          key,
          year: b.year,
          monthIndex: b.monthIndex,
          shortLabel:
            timelineMode === 'full_year'
              ? MONTH_NAMES_SHORT[b.monthIndex - 1]
              : `${MONTH_NAMES_SHORT[b.monthIndex - 1]}/${String(b.year).slice(-2)}`,
          fullLabel: `${MONTH_NAMES_FULL[b.monthIndex - 1]} ${b.year}`,
          total,
          presente: b.presente,
          atraso: b.atraso,
          assiduos,
          faltaJustificada: b.faltaJustificada,
          faltaInjustificada: b.faltaInjustificada,
          justifiedValidated: b.justifiedValidated,
          justifiedPending: b.justifiedPending,
          justifiedRejected: b.justifiedRejected,
          attendanceRatePct: total > 0 ? (assiduos / total) * 100 : 0,
          justifiedRatePct: total > 0 ? (b.faltaJustificada / total) * 100 : 0,
          unjustifiedRatePct: total > 0 ? (b.faltaInjustificada / total) * 100 : 0,
          justifiedShareOfAbsencesPct: totalFaltas > 0 ? (b.faltaJustificada / totalFaltas) * 100 : 0
        };
      });
  }, [institutionAttendance, timelineMode, effectiveYear]);

  const totals = useMemo(() => {
    const sum = monthlyBuckets.reduce(
      (acc, b) => {
        acc.total += b.total;
        acc.presente += b.presente;
        acc.atraso += b.atraso;
        acc.assiduos += b.assiduos;
        acc.faltaJustificada += b.faltaJustificada;
        acc.faltaInjustificada += b.faltaInjustificada;
        acc.justifiedValidated += b.justifiedValidated;
        acc.justifiedPending += b.justifiedPending;
        acc.justifiedRejected += b.justifiedRejected;
        return acc;
      },
      {
        total: 0,
        presente: 0,
        atraso: 0,
        assiduos: 0,
        faltaJustificada: 0,
        faltaInjustificada: 0,
        justifiedValidated: 0,
        justifiedPending: 0,
        justifiedRejected: 0
      }
    );

    const totalFaltas = sum.faltaJustificada + sum.faltaInjustificada;
    return {
      ...sum,
      attendanceRatePct: sum.total > 0 ? (sum.assiduos / sum.total) * 100 : 0,
      justifiedRatePct: sum.total > 0 ? (sum.faltaJustificada / sum.total) * 100 : 0,
      unjustifiedRatePct: sum.total > 0 ? (sum.faltaInjustificada / sum.total) * 100 : 0,
      justifiedShareOfAbsencesPct:
        totalFaltas > 0 ? (sum.faltaJustificada / totalFaltas) * 100 : 0
    };
  }, [monthlyBuckets]);

  const activeBucket = useMemo(() => {
    if (activeMonthKey) {
      const exact = monthlyBuckets.find((b) => b.key === activeMonthKey);
      if (exact) return exact;
    }
    const withData = [...monthlyBuckets].reverse().find((b) => b.total > 0);
    return withData || monthlyBuckets[0] || null;
  }, [monthlyBuckets, activeMonthKey]);

  const hasAnyDataInBuckets = useMemo(
    () => monthlyBuckets.some((b) => b.total > 0),
    [monthlyBuckets]
  );

  // Escala do Gráfico de Barras SVG
  const barChartMaxValue = useMemo(() => {
    if (barMetricMode === 'percent') return 100;
    const rawMax = monthlyBuckets.reduce(
      (max, b) => Math.max(max, b.assiduos, b.faltaJustificada, b.faltaInjustificada),
      0
    );
    if (rawMax <= 5) return 5;
    if (rawMax <= 10) return 10;
    const step = rawMax <= 50 ? 10 : rawMax <= 200 ? 25 : 50;
    return Math.ceil(rawMax / step) * step;
  }, [monthlyBuckets, barMetricMode]);

  const handleExportMonthlyCsv = () => {
    const docHeader = currentInstitution ? loadDocumentHeaderConfig(currentInstitution) : null;
    const headers = [
      'Mês',
      'Total Registos',
      'Presenças',
      'Atrasos',
      'Assíduos (Pres.+Atraso)',
      'Faltas Justificadas',
      'Justificações Validadas',
      'Justificações Pendentes',
      'Faltas Injustificadas',
      'Taxa Assiduidade (%)',
      'Taxa Faltas Justificadas (%)',
      'Taxa Faltas Injustificadas (%)'
    ];
    const rows = monthlyBuckets.map((b) =>
      [
        `"${b.fullLabel}"`,
        b.total,
        b.presente,
        b.atraso,
        b.assiduos,
        b.faltaJustificada,
        b.justifiedValidated,
        b.justifiedPending,
        b.faltaInjustificada,
        b.attendanceRatePct.toFixed(1),
        b.justifiedRatePct.toFixed(1),
        b.unjustifiedRatePct.toFixed(1)
      ].join(';')
    );
    rows.push(
      [
        '"TOTAL CONSOLIDADO"',
        totals.total,
        totals.presente,
        totals.atraso,
        totals.assiduos,
        totals.faltaJustificada,
        totals.justifiedValidated,
        totals.justifiedPending,
        totals.faltaInjustificada,
        totals.attendanceRatePct.toFixed(1),
        totals.justifiedRatePct.toFixed(1),
        totals.unjustifiedRatePct.toFixed(1)
      ].join(';')
    );

    const metaLines = docHeader
      ? [
          `"${docHeader.line1.toUpperCase()} - ${docHeader.line2.toUpperCase()}"`,
          `"${docHeader.line3.toUpperCase()} - ${docHeader.line4.toUpperCase()}"`,
          `"RELATÓRIO MENSAL DE ASSIDUIDADE E FALTAS JUSTIFICADAS - ${docHeader.line5}"`
        ]
      : ['"RELATÓRIO MENSAL DE ASSIDUIDADE E FALTAS JUSTIFICADAS"'];

    const csvContent = [...metaLines, headers.join(';'), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Assiduidade_Mensal_${effectiveYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Coordenadas do Gráfico de Barras SVG
  const barSvgWidth = 820;
  const barSvgHeight = 270;
  const barMargin = { top: 20, right: 20, bottom: 38, left: 46 };
  const barPlotW = barSvgWidth - barMargin.left - barMargin.right;
  const barPlotH = barSvgHeight - barMargin.top - barMargin.bottom;

  // Coordenadas do Gráfico de Linhas SVG
  const lineSvgWidth = 820;
  const lineSvgHeight = 250;
  const lineMargin = { top: 22, right: 26, bottom: 36, left: 46 };
  const linePlotW = lineSvgWidth - lineMargin.left - lineMargin.right;
  const linePlotH = lineSvgHeight - lineMargin.top - lineMargin.bottom;

  const activeDataBuckets = useMemo(
    () => monthlyBuckets.filter((b) => b.total > 0),
    [monthlyBuckets]
  );

  const buildPolylinePoints = (accessor: (b: MonthlyAttendanceBucket) => number) => {
    if (monthlyBuckets.length === 0) return '';
    return monthlyBuckets
      .map((b, idx) => {
        const x =
          monthlyBuckets.length === 1
            ? lineMargin.left + linePlotW / 2
            : lineMargin.left + (idx / (monthlyBuckets.length - 1)) * linePlotW;
        const val = Math.max(0, Math.min(100, accessor(b)));
        const y = lineMargin.top + linePlotH - (val / 100) * linePlotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const buildAreaPath = (accessor: (b: MonthlyAttendanceBucket) => number) => {
    if (monthlyBuckets.length === 0) return '';
    const coords = monthlyBuckets.map((b, idx) => {
      const x =
        monthlyBuckets.length === 1
          ? lineMargin.left + linePlotW / 2
          : lineMargin.left + (idx / (monthlyBuckets.length - 1)) * linePlotW;
      const val = Math.max(0, Math.min(100, accessor(b)));
      const y = lineMargin.top + linePlotH - (val / 100) * linePlotH;
      return { x, y };
    });
    const baseY = lineMargin.top + linePlotH;
    const first = coords[0];
    const last = coords[coords.length - 1];
    const lineSegs = coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    return `M ${first.x.toFixed(1)} ${baseY.toFixed(1)} ${lineSegs} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} Z`;
  };

  return (
    <div className="space-y-5">
      {/* Barra de Filtros */}
      <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-sm font-extrabold text-[#064e26] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#067836]" />
            <span>Estatística Mensal de Assiduidade &amp; Faltas Justificadas</span>
          </h2>
          <p className="text-[11px] text-[#4b6755] mt-0.5">
            Consolidação mensal das presenças, atrasos, faltas justificadas (validadas/pendentes) e faltas injustificadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {availableYears.length > 0 && timelineMode === 'full_year' && (
            <select
              value={effectiveYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-[#f7fbf8] border border-[#cde6d5] rounded-xl px-3 py-2 font-bold text-[#064e26] focus:border-[#067836] focus:outline-none tabular-nums"
              aria-label="Seleccionar ano civil"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Ano {yr}
                </option>
              ))}
            </select>
          )}

          {availableGradeLevels.length > 0 && (
            <select
              value={selectedGradeLevel}
              onChange={(e) => {
                setSelectedGradeLevel(e.target.value);
                setSelectedClassId('todas');
              }}
              className="bg-[#f7fbf8] border border-[#cde6d5] rounded-xl px-3 py-2 font-semibold text-[#064e26] focus:border-[#067836] focus:outline-none"
              aria-label="Filtrar por classe"
            >
              <option value="todas">Todas as Classes</option>
              {availableGradeLevels.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="bg-[#f7fbf8] border border-[#cde6d5] rounded-xl px-3 py-2 font-semibold text-[#064e26] focus:border-[#067836] focus:outline-none max-w-[220px]"
            aria-label="Filtrar por turma"
          >
            <option value="todas">Todas as Turmas</option>
            {scopedClasses
              .filter((c) => selectedGradeLevel === 'todas' || c.gradeLevel === selectedGradeLevel)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.gradeLevel})
                </option>
              ))}
          </select>

          <div className="inline-flex items-center p-0.5 bg-[#f2f7f4] border border-[#cde6d5] rounded-xl">
            <button
              type="button"
              onClick={() => setTimelineMode('full_year')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                timelineMode === 'full_year'
                  ? 'bg-white text-[#064e26] shadow-xs'
                  : 'text-[#4b6755] hover:text-[#064e26]'
              }`}
            >
              12 Meses
            </button>
            <button
              type="button"
              onClick={() => setTimelineMode('active_only')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                timelineMode === 'active_only'
                  ? 'bg-white text-[#064e26] shadow-xs'
                  : 'text-[#4b6755] hover:text-[#064e26]'
              }`}
            >
              Com Registos
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportMonthlyCsv}
            disabled={!hasAnyDataInBuckets}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#067836] to-[#149a45] hover:from-[#05652d] hover:to-[#11863b] disabled:opacity-50 text-white font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Área Imprimível / Exportável */}
      <div ref={reportRef} className="space-y-5">
        {!isGlobal && currentInstitution && (
          <div className="hidden print:block bg-white rounded-2xl border border-[#dce7df] p-4">
            <OfficialDocumentHeader
              institution={currentInstitution}
              editable={false}
              insigniaClassName="h-12 w-auto mx-auto object-contain"
              extraMeta={
                <p className="text-xs font-extrabold uppercase tracking-wide pt-1">
                  MAPA ESTATÍSTICO MENSAL DE ASSIDUIDADE E FALTAS JUSTIFICADAS
                  {academicYear ? ` · ANO LECTIVO ${academicYear}` : ''}
                </p>
              }
            />
          </div>
        )}

        {/* 4 Cartões KPI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-medium text-[#4b6755] block">Registos de Frequência</span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#064e26] tabular-nums mt-1">
                {totals.total}
              </div>
              <span className="text-[11px] text-[#4b6755] block mt-1 tabular-nums">
                {totals.presente} presenças · {totals.atraso} atrasos
              </span>
            </div>
            <div className="w-11 h-11 rounded-full bg-[#16a34a] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-medium text-[#4b6755] block">Taxa Média de Assiduidade</span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#055827] tabular-nums mt-1">
                {formatPct(totals.attendanceRatePct)}
              </div>
              <span className="text-[11px] text-[#4b6755] block mt-1 tabular-nums">
                {totals.assiduos} assíduos no período
              </span>
            </div>
            <div className="w-11 h-11 rounded-full bg-[#067836] text-white flex items-center justify-center shrink-0 shadow-xs">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-medium text-[#4b6755] block">Faltas Justificadas</span>
              <div className="text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums mt-1">
                {totals.faltaJustificada}
                <span className="text-sm font-bold text-amber-600 ml-1.5">
                  ({formatPct(totals.justifiedRatePct)})
                </span>
              </div>
              <span className="text-[11px] text-[#4b6755] block mt-1 tabular-nums">
                {totals.justifiedValidated} validadas · {totals.justifiedPending} pendentes
              </span>
            </div>
            <div className="w-11 h-11 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <FileCheck2 className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-medium text-[#4b6755] block">Faltas Injustificadas</span>
              <div className="text-2xl sm:text-3xl font-extrabold text-red-700 tabular-nums mt-1">
                {totals.faltaInjustificada}
                <span className="text-sm font-bold text-red-600 ml-1.5">
                  ({formatPct(totals.unjustifiedRatePct)})
                </span>
              </div>
              <span className="text-[11px] text-[#4b6755] block mt-1 tabular-nums">
                {formatPct(totals.justifiedShareOfAbsencesPct)} das faltas justificadas
              </span>
            </div>
            <div className="w-11 h-11 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
        </div>

        {!hasAnyDataInBuckets ? (
          <div className="bg-white rounded-2xl border border-[#dce7df] p-10 text-center space-y-3 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
            <div className="w-12 h-12 rounded-2xl bg-[#eaf6ee] text-[#067836] flex items-center justify-center mx-auto">
              <Calendar className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-extrabold text-[#064e26]">
              Sem registos de frequência encontrados para este filtro
            </h3>
            <p className="text-xs text-[#4b6755] max-w-md mx-auto leading-relaxed">
              Os gráficos mensais de assiduidade e faltas justificadas serão apresentados automaticamente assim que os docentes efectuarem chamadas diárias ou validarem justificações nesta turma/ano.
            </p>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('attendance')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#067836] to-[#149a45] text-white text-xs font-bold shadow-xs hover:from-[#05652d] hover:to-[#11863b] transition cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <span>Abrir Módulo de Frequência &amp; Faltas</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* GRÁFICO 1: BARRAS MENSAIS (ASSIDUIDADE VS FALTAS JUSTIFICADAS VS INJUSTIFICADAS) */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#dce7df] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#f7fbf8]">
                <div>
                  <h3 className="text-sm font-extrabold text-[#064e26] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#067836]" />
                    <span>Assiduidade vs. Faltas Justificadas e Injustificadas por Mês</span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-4 mt-1.5 text-[11px] font-semibold text-[#4b6755]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#16a34a] inline-block" />
                      <span>Assiduidade (Presenças + Atrasos)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#f59e0b] inline-block" />
                      <span>Faltas Justificadas</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#dc2626] inline-block" />
                      <span>Faltas Injustificadas</span>
                    </span>
                  </div>
                </div>

                <div className="inline-flex items-center p-0.5 bg-white border border-[#cde6d5] rounded-xl self-start sm:self-center print:hidden">
                  <button
                    type="button"
                    onClick={() => setBarMetricMode('count')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      barMetricMode === 'count'
                        ? 'bg-[#067836] text-white'
                        : 'text-[#4b6755] hover:text-[#064e26]'
                    }`}
                  >
                    N.º de Registos
                  </button>
                  <button
                    type="button"
                    onClick={() => setBarMetricMode('percent')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      barMetricMode === 'percent'
                        ? 'bg-[#067836] text-white'
                        : 'text-[#4b6755] hover:text-[#064e26]'
                    }`}
                  >
                    Percentagem (%)
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${barSvgWidth} ${barSvgHeight}`}
                    className="w-full min-w-[600px] h-auto select-none"
                    role="img"
                    aria-label="Gráfico mensal de barras de assiduidade e faltas justificadas"
                  >
                    {/* Grelha Horizontal */}
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                      const val = Math.round(barChartMaxValue * ratio);
                      const y = barMargin.top + barPlotH - ratio * barPlotH;
                      return (
                        <g key={ratio}>
                          <line
                            x1={barMargin.left}
                            x2={barSvgWidth - barMargin.right}
                            y1={y}
                            y2={y}
                            stroke={ratio === 0 ? '#94a3b8' : '#e2ece5'}
                            strokeDasharray={ratio === 0 ? undefined : '4 4'}
                            strokeWidth={1}
                          />
                          <text
                            x={barMargin.left - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-[#4b6755] text-[10px] font-semibold"
                          >
                            {barMetricMode === 'percent' ? `${val}%` : val}
                          </text>
                        </g>
                      );
                    })}

                    {/* Grupos de Barras por Mês */}
                    {monthlyBuckets.map((b, idx) => {
                      const groupW = barPlotW / Math.max(monthlyBuckets.length, 1);
                      const groupX = barMargin.left + idx * groupW;
                      const isHovered = activeBucket?.key === b.key;

                      const innerPad = Math.max(4, groupW * 0.14);
                      const availW = Math.max(12, groupW - innerPad * 2);
                      const gap = 2;
                      const singleBarW = Math.max(4, Math.min(16, (availW - gap * 2) / 3));
                      const clusterW = singleBarW * 3 + gap * 2;
                      const startX = groupX + (groupW - clusterW) / 2;

                      const vAssiduo =
                        barMetricMode === 'percent' ? b.attendanceRatePct : b.assiduos;
                      const vJust =
                        barMetricMode === 'percent' ? b.justifiedRatePct : b.faltaJustificada;
                      const vInjust =
                        barMetricMode === 'percent' ? b.unjustifiedRatePct : b.faltaInjustificada;

                      const hAssiduo = (vAssiduo / barChartMaxValue) * barPlotH;
                      const hJust = (vJust / barChartMaxValue) * barPlotH;
                      const hInjust = (vInjust / barChartMaxValue) * barPlotH;

                      const baseY = barMargin.top + barPlotH;

                      return (
                        <g
                          key={b.key}
                          className="cursor-pointer"
                          onMouseEnter={() => setActiveMonthKey(b.key)}
                          onClick={() => setActiveMonthKey(b.key)}
                        >
                          <rect
                            x={groupX + 2}
                            y={barMargin.top}
                            width={Math.max(groupW - 4, 8)}
                            height={barPlotH}
                            rx={6}
                            fill={isHovered ? '#eaf6ee' : 'transparent'}
                            opacity={isHovered ? 0.75 : 0}
                          />

                          {/* Barra 1: Assiduidade */}
                          <rect
                            x={startX}
                            y={baseY - hAssiduo}
                            width={singleBarW}
                            height={Math.max(hAssiduo, b.assiduos > 0 ? 2 : 0)}
                            rx={3}
                            fill="#16a34a"
                          />
                          {b.assiduos > 0 && (isHovered || monthlyBuckets.length <= 12) && (
                            <text
                              x={startX + singleBarW / 2}
                              y={baseY - hAssiduo - 4}
                              textAnchor="middle"
                              className="fill-[#055827] text-[9px] font-bold"
                            >
                              {barMetricMode === 'percent'
                                ? `${Math.round(vAssiduo)}%`
                                : b.assiduos}
                            </text>
                          )}

                          {/* Barra 2: Faltas Justificadas */}
                          <rect
                            x={startX + singleBarW + gap}
                            y={baseY - hJust}
                            width={singleBarW}
                            height={Math.max(hJust, b.faltaJustificada > 0 ? 2 : 0)}
                            rx={3}
                            fill="#f59e0b"
                          />
                          {b.faltaJustificada > 0 && (
                            <text
                              x={startX + singleBarW + gap + singleBarW / 2}
                              y={baseY - hJust - 4}
                              textAnchor="middle"
                              className="fill-amber-700 text-[9px] font-bold"
                            >
                              {barMetricMode === 'percent'
                                ? `${Math.round(vJust)}%`
                                : b.faltaJustificada}
                            </text>
                          )}

                          {/* Barra 3: Faltas Injustificadas */}
                          <rect
                            x={startX + (singleBarW + gap) * 2}
                            y={baseY - hInjust}
                            width={singleBarW}
                            height={Math.max(hInjust, b.faltaInjustificada > 0 ? 2 : 0)}
                            rx={3}
                            fill="#dc2626"
                          />
                          {b.faltaInjustificada > 0 && (
                            <text
                              x={startX + (singleBarW + gap) * 2 + singleBarW / 2}
                              y={baseY - hInjust - 4}
                              textAnchor="middle"
                              className="fill-red-700 text-[9px] font-bold"
                            >
                              {barMetricMode === 'percent'
                                ? `${Math.round(vInjust)}%`
                                : b.faltaInjustificada}
                            </text>
                          )}

                          {/* Rótulo do Mês */}
                          <text
                            x={groupX + groupW / 2}
                            y={baseY + 18}
                            textAnchor="middle"
                            className={`text-[10.5px] ${
                              isHovered
                                ? 'fill-[#067836] font-extrabold'
                                : b.total > 0
                                ? 'fill-[#064e26] font-semibold'
                                : 'fill-[#8aa395] font-medium'
                            }`}
                          >
                            {b.shortLabel}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Detalhe Interactivo do Mês Seleccionado */}
                {activeBucket && (
                  <div className="bg-[#f7fbf8] border border-[#dce7df] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#067836]" />
                      <span className="font-extrabold text-[#064e26]">{activeBucket.fullLabel}</span>
                      <span className="text-[#4b6755] tabular-nums">
                        · {activeBucket.total} registo(s) de chamada
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 tabular-nums">
                      <span className="font-bold text-[#055827]">
                        Assiduidade: {activeBucket.assiduos} ({formatPct(activeBucket.attendanceRatePct)})
                      </span>
                      <span className="font-bold text-amber-700">
                        Faltas Justificadas: {activeBucket.faltaJustificada} ({formatPct(activeBucket.justifiedRatePct)})
                        {activeBucket.faltaJustificada > 0 && (
                          <span className="font-medium text-[#4b6755] ml-1">
                            [{activeBucket.justifiedValidated} val. / {activeBucket.justifiedPending} pend.]
                          </span>
                        )}
                      </span>
                      <span className="font-bold text-red-700">
                        Injustificadas: {activeBucket.faltaInjustificada} ({formatPct(activeBucket.unjustifiedRatePct)})
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* GRÁFICO 2: EVOLUÇÃO MENSAL DE TAXAS (%) */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#dce7df] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#f7fbf8]">
                <div>
                  <h3 className="text-sm font-extrabold text-[#064e26] flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#067836]" />
                    <span>Evolução Mensal da Taxa de Assiduidade (%) e Faltas Justificadas (%)</span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-4 mt-1.5 text-[11px] font-semibold text-[#4b6755]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#067836] inline-block" />
                      <span>Taxa de Assiduidade (%)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#d97706] inline-block" />
                      <span>Taxa de Faltas Justificadas (%)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#dc2626] inline-block border-t border-dashed border-[#dc2626]" />
                      <span>Taxa de Faltas Injustificadas (%)</span>
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-[#4b6755] tabular-nums">
                  {activeDataBuckets.length} mês(es) com actividade lectiva registada
                </span>
              </div>

              <div className="p-4 sm:p-5">
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${lineSvgWidth} ${lineSvgHeight}`}
                    className="w-full min-w-[600px] h-auto select-none"
                    role="img"
                    aria-label="Gráfico de linha da evolução mensal de assiduidade e faltas justificadas"
                  >
                    <defs>
                      <linearGradient id="neAssiduidadeFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#16a34a" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#16a34a" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {[0, 25, 50, 75, 100].map((pct) => {
                      const y = lineMargin.top + linePlotH - (pct / 100) * linePlotH;
                      return (
                        <g key={pct}>
                          <line
                            x1={lineMargin.left}
                            x2={lineSvgWidth - lineMargin.right}
                            y1={y}
                            y2={y}
                            stroke={pct === 0 ? '#94a3b8' : '#e2ece5'}
                            strokeDasharray={pct === 0 ? undefined : '4 4'}
                            strokeWidth={1}
                          />
                          <text
                            x={lineMargin.left - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-[#4b6755] text-[10px] font-semibold"
                          >
                            {pct}%
                          </text>
                        </g>
                      );
                    })}

                    {/* Área e Linha de Assiduidade */}
                    <path
                      d={buildAreaPath((b) => b.attendanceRatePct)}
                      fill="url(#neAssiduidadeFill)"
                    />
                    <polyline
                      fill="none"
                      stroke="#067836"
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={buildPolylinePoints((b) => b.attendanceRatePct)}
                    />

                    {/* Linha de Faltas Justificadas (%) */}
                    <polyline
                      fill="none"
                      stroke="#d97706"
                      strokeWidth={2.2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={buildPolylinePoints((b) => b.justifiedRatePct)}
                    />

                    {/* Linha de Faltas Injustificadas (%) */}
                    <polyline
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth={1.8}
                      strokeDasharray="5 4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={buildPolylinePoints((b) => b.unjustifiedRatePct)}
                    />

                    {/* Marcadores Mensais Interactivos */}
                    {monthlyBuckets.map((b, idx) => {
                      const x =
                        monthlyBuckets.length === 1
                          ? lineMargin.left + linePlotW / 2
                          : lineMargin.left + (idx / (monthlyBuckets.length - 1)) * linePlotW;
                      const yAssid =
                        lineMargin.top + linePlotH - (b.attendanceRatePct / 100) * linePlotH;
                      const yJust =
                        lineMargin.top + linePlotH - (b.justifiedRatePct / 100) * linePlotH;
                      const yInjust =
                        lineMargin.top + linePlotH - (b.unjustifiedRatePct / 100) * linePlotH;
                      const isHovered = activeBucket?.key === b.key;

                      return (
                        <g
                          key={b.key}
                          className="cursor-pointer"
                          onMouseEnter={() => setActiveMonthKey(b.key)}
                          onClick={() => setActiveMonthKey(b.key)}
                        >
                          {isHovered && (
                            <line
                              x1={x}
                              x2={x}
                              y1={lineMargin.top}
                              y2={lineMargin.top + linePlotH}
                              stroke="#067836"
                              strokeOpacity={0.25}
                              strokeWidth={1.5}
                              strokeDasharray="3 3"
                            />
                          )}

                          {b.total > 0 && (
                            <>
                              <circle
                                cx={x}
                                cy={yAssid}
                                r={isHovered ? 5.5 : 4}
                                fill="#067836"
                                stroke="#ffffff"
                                strokeWidth={1.5}
                              />
                              <circle
                                cx={x}
                                cy={yJust}
                                r={isHovered ? 5 : 3.5}
                                fill="#d97706"
                                stroke="#ffffff"
                                strokeWidth={1.5}
                              />
                              {b.faltaInjustificada > 0 && (
                                <circle
                                  cx={x}
                                  cy={yInjust}
                                  r={isHovered ? 4.5 : 3}
                                  fill="#dc2626"
                                  stroke="#ffffff"
                                  strokeWidth={1.5}
                                />
                              )}
                              {isHovered && (
                                <text
                                  x={x}
                                  y={Math.max(lineMargin.top + 10, yAssid - 10)}
                                  textAnchor="middle"
                                  className="fill-[#064e26] text-[10px] font-extrabold"
                                >
                                  {Math.round(b.attendanceRatePct)}% assid.
                                </text>
                              )}
                            </>
                          )}

                          <text
                            x={x}
                            y={lineMargin.top + linePlotH + 18}
                            textAnchor="middle"
                            className={`text-[10.5px] ${
                              isHovered
                                ? 'fill-[#067836] font-extrabold'
                                : b.total > 0
                                ? 'fill-[#064e26] font-semibold'
                                : 'fill-[#8aa395] font-medium'
                            }`}
                          >
                            {b.shortLabel}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </div>

            {/* TABELA ANALÍTICA MENSAL */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Detalhamento Mensal de Assiduidade e Justificações
                </span>
                <span className="text-[11px] text-white/85 tabular-nums">
                  {monthlyBuckets.length} meses
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[740px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] text-[#4b6755] uppercase font-bold border-b border-[#dce7df]">
                      <th className="py-2.5 px-4">Mês</th>
                      <th className="py-2.5 px-3 text-right">Registos</th>
                      <th className="py-2.5 px-3 text-right">Presenças</th>
                      <th className="py-2.5 px-3 text-right">Atrasos</th>
                      <th className="py-2.5 px-3 text-right">Faltas Justificadas</th>
                      <th className="py-2.5 px-3 text-center">Validadas / Pend.</th>
                      <th className="py-2.5 px-3 text-right">Injustificadas</th>
                      <th className="py-2.5 px-3 text-right">Taxa Assiduidade</th>
                      <th className="py-2.5 px-4 text-right">% Justificadas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf2ec] text-[#064e26] tabular-nums">
                    {monthlyBuckets.map((b) => {
                      const isSelected = activeBucket?.key === b.key;
                      return (
                        <tr
                          key={b.key}
                          onMouseEnter={() => setActiveMonthKey(b.key)}
                          className={`transition ${
                            isSelected
                              ? 'bg-[#eaf6ee]/70'
                              : b.total === 0
                              ? 'text-[#7c9486] bg-white'
                              : 'hover:bg-[#f7fbf8]'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-bold">{b.fullLabel}</td>
                          <td className="py-2.5 px-3 text-right font-semibold">{b.total}</td>
                          <td className="py-2.5 px-3 text-right text-[#055827] font-semibold">
                            {b.presente}
                          </td>
                          <td className="py-2.5 px-3 text-right text-sky-700 font-semibold">
                            {b.atraso}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-amber-700">
                            {b.faltaJustificada}
                          </td>
                          <td className="py-2.5 px-3 text-center text-[11px] text-[#4b6755]">
                            {b.justifiedValidated} val. / {b.justifiedPending} pend.
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-red-700">
                            {b.faltaInjustificada}
                          </td>
                          <td className="py-2.5 px-3 text-right font-extrabold text-[#067836]">
                            {b.total > 0 ? formatPct(b.attendanceRatePct) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-amber-700">
                            {b.total > 0 ? formatPct(b.justifiedRatePct) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#eaf6ee] border-t-2 border-[#cde6d5] font-extrabold text-[#064e26] tabular-nums">
                      <td className="py-3 px-4">TOTAL CONSOLIDADO</td>
                      <td className="py-3 px-3 text-right">{totals.total}</td>
                      <td className="py-3 px-3 text-right text-[#055827]">{totals.presente}</td>
                      <td className="py-3 px-3 text-right text-sky-700">{totals.atraso}</td>
                      <td className="py-3 px-3 text-right text-amber-800">
                        {totals.faltaJustificada}
                      </td>
                      <td className="py-3 px-3 text-center text-[11px] text-[#055827]">
                        {totals.justifiedValidated} val. / {totals.justifiedPending} pend.
                      </td>
                      <td className="py-3 px-3 text-right text-red-800">
                        {totals.faltaInjustificada}
                      </td>
                      <td className="py-3 px-3 text-right text-[#067836]">
                        {formatPct(totals.attendanceRatePct)}
                      </td>
                      <td className="py-3 px-4 text-right text-amber-800">
                        {formatPct(totals.justifiedRatePct)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
