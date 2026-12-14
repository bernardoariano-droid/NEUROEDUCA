/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Configurações da Escola (Acesso do Administrador da Escola)
 * Gestão de dados institucionais, direcção escolar, contactos e parâmetros
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Save,
  CheckCircle2,
  ShieldCheck,
  Layers,
  Award,
  Sliders,
  AlertTriangle,
  RotateCcw,
  Lock,
  Calculator
} from 'lucide-react';
import {
  Institution,
  DEFAULT_PEDAGOGICAL_CONFIG,
  PedagogicalEvaluationConfig,
  PedagogicalRetentionLabelMode
} from '../../types';
import { ANGOLA_EDUCATION_SUBSYSTEMS } from '../../data/angolaCurriculum';
import {
  getMunicipalitiesByProvince,
  getProvinceOptionsWithLegacy
} from '../../data/angolaDivisaoAdministrativa';
import {
  evaluateAnnualCouncilDecision,
  isRetentionDecision,
  resolvePedagogicalConfig
} from '../../utils/evaluationEngine';

interface SchoolSettingsProps {
  currentInstitution: Institution;
  onUpdateInstitution: (updated: Institution) => void;
  initialSection?: 'general' | 'pedagogical';
  currentUserName?: string;
}

export const SchoolSettings: React.FC<SchoolSettingsProps> = ({
  currentInstitution,
  onUpdateInstitution,
  initialSection = 'general',
  currentUserName
}) => {
  const [activeSection, setActiveSection] = useState<'general' | 'pedagogical'>(initialSection);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const [name, setName] = useState(currentInstitution.name);
  const [acronym, setAcronym] = useState(currentInstitution.acronym);
  const [nif, setNif] = useState(currentInstitution.nif);
  const [licenseNumber, setLicenseNumber] = useState(currentInstitution.licenseNumber);
  const [directorName, setDirectorName] = useState(currentInstitution.directorName);
  const [subdirectorPedagogico, setSubdirectorPedagogico] = useState(
    currentInstitution.subdirectorPedagogico || 'Msc. Teresa Kiala'
  );
  const [secretarioGeral, setSecretarioGeral] = useState(
    currentInstitution.secretarioGeral || 'Dr. Simão Luvualu'
  );
  const [province, setProvince] = useState(currentInstitution.province);
  const [municipality, setMunicipality] = useState(currentInstitution.municipality);
  const [address, setAddress] = useState(currentInstitution.address);
  const [phone, setPhone] = useState(currentInstitution.phone);
  const [email, setEmail] = useState(currentInstitution.email);
  const [pedagogicalMotto, setPedagogicalMotto] = useState(
    currentInstitution.pedagogicalMotto || 'Educar com Rigor, Inovação e Excelência Moral'
  );

  // Dados Bancários e Multicaixa
  const [bankName, setBankName] = useState(
    currentInstitution.bankAccount?.bankName || 'Banco BAI'
  );
  const [iban, setIban] = useState(
    currentInstitution.bankAccount?.iban || 'AO06.0040.0000.1234.5678.9012.3'
  );
  const [multicaixaEntity, setMulticaixaEntity] = useState(
    currentInstitution.bankAccount?.multicaixaEntity || '00142'
  );

  // Configurações Pedagógicas (Exclusivo Administradores Escolares)
  const [pedagogicalConfig, setPedagogicalConfig] = useState<PedagogicalEvaluationConfig>(() =>
    resolvePedagogicalConfig(currentInstitution.pedagogicalConfig)
  );

  // Simulador interactivo de regras pedagógicas
  const [simScale, setSimScale] = useState<'primario_geral' | 'secundario_geral_1'>(() =>
    currentInstitution.subsystems.some((s) => s !== 'primario_geral' && s !== 'pre_escolar' && s !== 'centro_infantil')
      ? 'secundario_geral_1'
      : 'primario_geral'
  );
  const [simNegativesCount, setSimNegativesCount] = useState<number>(2);
  const [simLowestNegative, setSimLowestNegative] = useState<number>(7.5);
  const [simPositiveAvg, setSimPositiveAvg] = useState<number>(12.5);

  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    setName(currentInstitution.name);
    setAcronym(currentInstitution.acronym);
    setNif(currentInstitution.nif);
    setLicenseNumber(currentInstitution.licenseNumber);
    setDirectorName(currentInstitution.directorName);
    setSubdirectorPedagogico(currentInstitution.subdirectorPedagogico || 'Msc. Teresa Kiala');
    setSecretarioGeral(currentInstitution.secretarioGeral || 'Dr. Simão Luvualu');
    setProvince(currentInstitution.province);
    setMunicipality(currentInstitution.municipality);
    setAddress(currentInstitution.address);
    setPhone(currentInstitution.phone);
    setEmail(currentInstitution.email);
    setPedagogicalMotto(
      currentInstitution.pedagogicalMotto || 'Educar com Rigor, Inovação e Excelência Moral'
    );
    setBankName(currentInstitution.bankAccount?.bankName || 'Banco BAI');
    setIban(currentInstitution.bankAccount?.iban || 'AO06.0040.0000.1234.5678.9012.3');
    setMulticaixaEntity(currentInstitution.bankAccount?.multicaixaEntity || '00142');
    setPedagogicalConfig(resolvePedagogicalConfig(currentInstitution.pedagogicalConfig));
  }, [currentInstitution]);

  const updatePedField = <K extends keyof PedagogicalEvaluationConfig>(
    key: K,
    value: PedagogicalEvaluationConfig[K]
  ) => {
    setPedagogicalConfig((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'maxRecourseSubjects' && typeof value === 'number') {
        const minRetention = Math.max(1, value + 1);
        if (next.retentionMinNegativesCount <= value) {
          next.retentionMinNegativesCount = minRetention;
        }
      }
      return next;
    });
  };

  const handleResetPedagogicalDefaults = () => {
    setPedagogicalConfig({
      ...DEFAULT_PEDAGOGICAL_CONFIG,
      updatedAt: new Date().toISOString().split('T')[0],
      updatedBy: currentUserName || currentInstitution.directorName
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedPedConfig: PedagogicalEvaluationConfig = {
      ...resolvePedagogicalConfig(pedagogicalConfig),
      updatedAt: new Date().toISOString().split('T')[0],
      updatedBy: currentUserName || currentInstitution.directorName
    };

    const updatedInst: Institution = {
      ...currentInstitution,
      name: name.trim(),
      acronym: acronym.trim().toUpperCase(),
      nif: nif.trim(),
      licenseNumber: licenseNumber.trim(),
      directorName: directorName.trim(),
      subdirectorPedagogico: subdirectorPedagogico.trim(),
      secretarioGeral: secretarioGeral.trim(),
      province,
      municipality: municipality.trim(),
      address: address.trim(),
      phone: phone.trim(),
      email: email.trim(),
      pedagogicalMotto: pedagogicalMotto.trim(),
      bankAccount: {
        bankName: bankName.trim(),
        iban: iban.trim(),
        multicaixaEntity: multicaixaEntity.trim()
      },
      pedagogicalConfig: normalizedPedConfig
    };

    onUpdateInstitution(updatedInst);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  // Simulação em tempo real das regras configuradas
  const simulationResult = useMemo(() => {
    const totalSubj = 8;
    const negs = Math.min(totalSubj, Math.max(0, simNegativesCount));
    const resolved = resolvePedagogicalConfig(pedagogicalConfig);
    const items = Array.from({ length: totalSubj }, (_, idx) => ({
      mf: idx < negs ? simLowestNegative : simPositiveAvg
    }));
    return evaluateAnnualCouncilDecision(items, false, simScale, resolved);
  }, [pedagogicalConfig, simScale, simNegativesCount, simLowestNegative, simPositiveAvg]);

  // Nomes dos subsistemas autorizados pelo Super Admin
  const authorizedSubsystems = ANGOLA_EDUCATION_SUBSYSTEMS.filter((sub) =>
    currentInstitution.subsystems.includes(sub.code)
  );

  const hasPrimarySubsystem = currentInstitution.subsystems.includes('primario_geral');
  const hasSecondarySubsystem = currentInstitution.subsystems.some(
    (s) => s !== 'primario_geral' && s !== 'pre_escolar' && s !== 'centro_infantil' && s !== 'superior'
  );
  const hasSuperiorSubsystem = currentInstitution.subsystems.includes('superior');

  // Funcionalidades autorizadas
  const features = currentInstitution.features || {
    financialManagement: true,
    evaluationCenter: true,
    aiAssistant: true,
    officialDocuments: true,
    massEnrollment: true,
    specializedModules: true,
    reportsAndAnalytics: true,
    psychopedagogicalSupport: false
  };

  return (
    <div className="space-y-5">
      {/* 1. TÍTULO SUPERIOR PRINCIPAL */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#dce7df]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#064e26] tracking-tight uppercase">
            {activeSection === 'pedagogical'
              ? 'CONFIGURAÇÕES PEDAGÓGICAS'
              : 'CONFIGURAÇÕES DA ESCOLA'}
          </h1>
          <p className="text-xs text-[#4b6755] mt-0.5 font-medium">
            Plataforma Multi-institucional NEUROEDUCA · {currentInstitution.name} ({currentInstitution.province})
          </p>
        </div>

        <button
          onClick={handleSubmit}
          type="button"
          className="inline-flex items-center space-x-1.5 bg-gradient-to-r from-[#067836] to-[#149a45] hover:from-[#05652d] hover:to-[#11863b] text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
        >
          <Save className="w-4 h-4" />
          <span>Gravar Alterações</span>
        </button>
      </div>

      {/* SELECTOR DE SECÇÕES (Exclusivo Administradores Escolares) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('general')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeSection === 'general'
                ? 'bg-gradient-to-r from-[#067836] to-[#149a45] text-white shadow-xs'
                : 'bg-[#f7fbf8] text-[#064e26] border border-[#cde6d5] hover:bg-[#eaf6ee]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Dados Gerais &amp; Direcção</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('pedagogical')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeSection === 'pedagogical'
                ? 'bg-gradient-to-r from-[#067836] to-[#149a45] text-white shadow-xs'
                : 'bg-[#f7fbf8] text-[#064e26] border border-[#cde6d5] hover:bg-[#eaf6ee]'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Configurações Pedagógicas</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                activeSection === 'pedagogical'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#eaf6ee] text-[#055827] border border-[#cde6d5]'
              }`}
            >
              Recurso · Aprovação · Retenção
            </span>
          </button>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#055827]">
          <Lock className="w-3.5 h-3.5 text-[#067836]" />
          <span>Exclusivo Administradores Escolares</span>
        </div>
      </div>

      {/* Alerta de Sucesso */}
      {savedSuccess && (
        <div className="p-3.5 bg-[#eaf6ee] border border-[#cde6d5] rounded-2xl text-xs text-[#055827] flex items-center space-x-2 animate-fade-in shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
          <span className="font-semibold">
            {activeSection === 'pedagogical'
              ? 'Configurações pedagógicas guardadas e aplicadas automaticamente às Pautas, Mini-Pautas e Boletins!'
              : 'Dados institucionais e regras pedagógicas actualizados com sucesso na plataforma!'}
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {activeSection === 'general' ? (
          <>
            {/* 2. CARTÕES KPI INSTITUCIONAIS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-[#16a34a] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#4b6755] block">Sigla Institucional</span>
                  <div className="text-xl font-extrabold text-[#064e26] mt-0.5 truncate">
                    {currentInstitution.acronym || 'ESCOLA'}
                  </div>
                  <span className="text-[11px] text-[#4b6755] block mt-0.5 font-mono">
                    Código: {currentInstitution.code}
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-[#1d8cf8] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Layers className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#4b6755] block">Limite Autorizado</span>
                  <div className="text-xl font-extrabold text-[#064e26] tabular-nums mt-0.5">
                    {currentInstitution.maxClasses} Turmas
                  </div>
                  <span className="text-[11px] text-[#16a34a] font-semibold block mt-0.5">
                    {currentInstitution.currentClassesCount} turmas activas
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-[#f5a623] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Award className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#4b6755] block">Subsistemas Activos</span>
                  <div className="text-xl font-extrabold text-[#064e26] tabular-nums mt-0.5">
                    {authorizedSubsystems.length}
                  </div>
                  <span className="text-[11px] text-[#4b6755] block mt-0.5">Conformidade INIDE/MED</span>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)] flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-[#7c3aed] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#4b6755] block">Estado da Licença</span>
                  <div className="text-xl font-extrabold text-[#16a34a] mt-0.5">Activo</div>
                  <span className="text-[11px] text-[#4b6755] block mt-0.5">República de Angola</span>
                </div>
              </div>
            </div>

            {/* CARTÃO 1: DADOS INSTITUCIONAIS GERAIS */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  1. DADOS DE IDENTIFICAÇÃO INSTITUCIONAL
                </span>
                <span className="text-xs text-emerald-100 font-mono">NIF: {currentInstitution.nif}</span>
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#064e26] mb-1">
                    Nome Oficial da Instituição *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Sigla ou Acrónimo *
                  </label>
                  <input
                    type="text"
                    required
                    value={acronym}
                    onChange={(e) => setAcronym(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-bold rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none uppercase"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Número de Identificação Fiscal (NIF) *
                  </label>
                  <input
                    type="text"
                    required
                    value={nif}
                    onChange={(e) => setNif(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-mono rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Decreto / Alvará / Licença do MED *
                  </label>
                  <input
                    type="text"
                    required
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Natureza Jurídica
                  </label>
                  <input
                    type="text"
                    disabled
                    value={
                      currentInstitution.institutionType === 'publica'
                        ? 'Pública'
                        : currentInstitution.institutionType === 'privada'
                        ? 'Privada'
                        : 'Comparticipada'
                    }
                    className="w-full bg-slate-100 text-slate-600 font-medium rounded-xl px-3 py-2 border border-[#dce7df] cursor-not-allowed"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-bold text-[#064e26] mb-1">
                    Lema Pedagógico / Slogan Institucional
                  </label>
                  <input
                    type="text"
                    value={pedagogicalMotto}
                    onChange={(e) => setPedagogicalMotto(e.target.value)}
                    placeholder="Ex: Educar com Rigor, Inovação e Excelência Moral"
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none italic"
                  />
                </div>
              </div>
            </div>

            {/* CARTÃO 2: DIRECÇÃO ESCOLAR */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-[#f7fbf8] px-5 py-3 border-b border-[#dce7df] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#064e26] uppercase tracking-wider">
                  2. CORPO DIRETIVO E RESPONSÁVEIS DA INSTITUIÇÃO
                </span>
                <span className="text-xs text-[#4b6755] font-medium">Assinatura em Documentos e Pautas</span>
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Director Geral / Administrador Escolar *
                  </label>
                  <input
                    type="text"
                    required
                    value={directorName}
                    onChange={(e) => setDirectorName(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-bold rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                  <span className="text-[10px] text-[#4b6755] mt-1 block">
                    Nome que figura no cabeçalho das declarações oficiais.
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Subdirector Pedagógico
                  </label>
                  <input
                    type="text"
                    value={subdirectorPedagogico}
                    onChange={(e) => setSubdirectorPedagogico(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                  <span className="text-[10px] text-[#4b6755] mt-1 block">
                    Responsável pela homologação das pautas e exames.
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Secretário Geral da Escola
                  </label>
                  <input
                    type="text"
                    value={secretarioGeral}
                    onChange={(e) => setSecretarioGeral(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                  <span className="text-[10px] text-[#4b6755] mt-1 block">
                    Validação de matrículas e arquivo escolar.
                  </span>
                </div>
              </div>
            </div>

            {/* CARTÃO 3: LOCALIZAÇÃO E CONTACTOS OFICIAIS */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-[#f7fbf8] px-5 py-3 border-b border-[#dce7df] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#064e26] uppercase tracking-wider">
                  3. LOCALIZAÇÃO GEOGRÁFICA E CANAIS DE CONTACTO (ANGOLA)
                </span>
                <span className="text-xs text-[#4b6755] font-medium">
                  Reflecte-se no cabeçalho de todos os documentos
                </span>
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Província *
                  </label>
                  <select
                    value={province}
                    onChange={(e) => {
                      const nextProv = e.target.value;
                      setProvince(nextProv);
                      const muns = getMunicipalitiesByProvince(nextProv);
                      if (muns.length > 0 && !muns.includes(municipality)) {
                        setMunicipality(muns[0]);
                      }
                    }}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  >
                    {getProvinceOptionsWithLegacy(province).map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Município *
                  </label>
                  <input
                    type="text"
                    required
                    list="school-settings-municipalities"
                    value={municipality}
                    onChange={(e) => setMunicipality(e.target.value)}
                    placeholder="Seleccionar ou escrever município..."
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                  <datalist id="school-settings-municipalities">
                    {getMunicipalitiesByProvince(province).map((mun) => (
                      <option key={mun} value={mun} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Telefone Institucional *
                  </label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    E-mail Oficial *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block font-bold text-[#064e26] mb-1">
                    Endereço Físico Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* CARTÃO 4: DADOS BANCÁRIOS E MULTICAIXA PARA PROPINAS */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-[#f7fbf8] px-5 py-3 border-b border-[#dce7df] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#064e26] uppercase tracking-wider">
                  4. DADOS BANCÁRIOS PARA COBRANÇA DE PROPINAS &amp; MULTICAIXA
                </span>
                <span className="text-xs text-[#16a34a] font-bold font-mono">EMIS / Multicaixa Express</span>
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Nome do Banco Receptor *
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Ex: Banco BAI, BFA, BIC, BMA"
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    IBAN Bancário (AO06...) *
                  </label>
                  <input
                    type="text"
                    value={iban}
                    onChange={(e) => setIban(e.target.value)}
                    placeholder="AO06.0000.0000.0000.0000.0000.0"
                    className="w-full bg-[#f7fbf8] text-slate-800 font-mono rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Código de Entidade Multicaixa
                  </label>
                  <input
                    type="text"
                    value={multicaixaEntity}
                    onChange={(e) => setMulticaixaEntity(e.target.value)}
                    placeholder="Ex: 00142"
                    className="w-full bg-[#f7fbf8] text-slate-800 font-mono font-bold rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* CARTÃO 5: LIMITES E REGRAS DEFINIDAS PELO SUPER ADMINISTRADOR (Somente Leitura) */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-[#f7fbf8] px-5 py-3 border-b border-[#dce7df] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#064e26] uppercase tracking-wider flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#16a34a]" />
                  <span>5. LIMITES E PARÂMETROS ATRIBUÍDOS PELO SUPER ADMINISTRADOR</span>
                </span>
                <span className="text-xs text-amber-700 font-semibold bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-200">
                  Controlado pelo Administrador Geral
                </span>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="p-3.5 bg-[#f7fbf8] rounded-xl border border-[#dce7df] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <span className="font-bold text-[#064e26] block text-sm">
                      Limite Contratado de Turmas: {currentInstitution.maxClasses} Turmas
                    </span>
                    <span className="text-[#4b6755] text-xs">
                      Turmas actualmente cadastradas: {currentInstitution.currentClassesCount} de {currentInstitution.maxClasses} ({Math.round((currentInstitution.currentClassesCount / currentInstitution.maxClasses) * 100)}% de ocupação).
                    </span>
                  </div>
                  <span className="text-xs font-bold text-[#055827] bg-[#eaf6ee] px-3 py-1.5 rounded-xl border border-[#cde6d5] shrink-0">
                    Quota: {currentInstitution.currentClassesCount} / {currentInstitution.maxClasses}
                  </span>
                </div>

                <div>
                  <span className="font-bold text-[#064e26] block mb-2 uppercase text-[11px]">
                    Subsistemas de Ensino Oficiais Autorizados nesta Escola:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {authorizedSubsystems.map((sub) => (
                      <span
                        key={sub.code}
                        className="bg-[#eaf6ee] text-[#055827] border border-[#cde6d5] px-3 py-1.5 rounded-xl font-bold text-xs flex items-center space-x-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />
                        <span>{sub.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="font-bold text-[#064e26] block mb-2 uppercase text-[11px]">
                    Módulos e Funcionalidades Habilitadas pelo Super Administrador:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <div className={`p-2.5 rounded-xl border flex items-center space-x-2 ${features.financialManagement ? 'bg-[#eaf6ee] border-[#cde6d5] text-[#055827]' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="font-medium">Gestão Financeira &amp; Propinas Multicaixa</span>
                    </div>
                    <div className={`p-2.5 rounded-xl border flex items-center space-x-2 ${features.evaluationCenter ? 'bg-[#eaf6ee] border-[#cde6d5] text-[#055827]' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="font-medium">Centro de Avaliações &amp; Mini-Pautas INIDE</span>
                    </div>
                    <div className={`p-2.5 rounded-xl border flex items-center space-x-2 ${features.officialDocuments ? 'bg-[#eaf6ee] border-[#cde6d5] text-[#055827]' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="font-medium">Emissão de Documentos com QR Code</span>
                    </div>
                    <div className={`p-2.5 rounded-xl border flex items-center space-x-2 ${features.massEnrollment ? 'bg-[#eaf6ee] border-[#cde6d5] text-[#055827]' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="font-medium">Matrícula em Massa (Importação Lote)</span>
                    </div>
                    <div className={`p-2.5 rounded-xl border flex items-center space-x-2 ${features.aiAssistant ? 'bg-[#eaf6ee] border-[#cde6d5] text-[#055827]' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="font-medium">Assistente Pedagógico IA Gemini</span>
                    </div>
                    <div className={`p-2.5 rounded-xl border flex items-center space-x-2 ${features.reportsAndAnalytics ? 'bg-[#eaf6ee] border-[#cde6d5] text-[#055827]' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="font-medium">Relatórios Estatísticos Avançados</span>
                    </div>
                    <div className={`p-2.5 rounded-xl border flex items-center space-x-2 ${features.psychopedagogicalSupport ? 'bg-[#eaf6ee] border-[#cde6d5] text-[#055827]' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="font-medium">
                        Acompanhamento Psicopedagógico &amp; NEE {!features.psychopedagogicalSupport && '(Por Activar)'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* SECÇÃO EXCLUSIVA: CONFIGURAÇÕES PEDAGÓGICAS */
          <div className="space-y-5">
            {/* Cartão Resumo das Regras Activas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
                <span className="text-xs font-semibold text-[#4b6755] block">Máx. Disciplinas em Recurso</span>
                <div className="text-2xl font-extrabold text-[#064e26] tabular-nums mt-1">
                  {pedagogicalConfig.maxRecourseSubjects === 0
                    ? 'Sem Recurso'
                    : `Até ${pedagogicalConfig.maxRecourseSubjects}`}
                </div>
                <span className="text-[11px] text-[#4b6755] block mt-0.5">
                  {pedagogicalConfig.maxRecourseSubjects === 0
                    ? 'Reprovação directa sem exame de recurso'
                    : 'Disciplinas negativas elegíveis ao recurso'}
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
                <span className="text-xs font-semibold text-[#4b6755] block">Negativa Mínima (Recurso)</span>
                <div className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
                  {hasPrimarySubsystem && !hasSecondarySubsystem && !hasSuperiorSubsystem
                    ? `${pedagogicalConfig.primaryRecourseMinGrade.toFixed(1)} val.`
                    : `${pedagogicalConfig.secondaryRecourseMinGrade.toFixed(1)} val.`}
                </div>
                <span className="text-[11px] text-[#4b6755] block mt-0.5">
                  {hasPrimarySubsystem ? `Primário: ≥ ${pedagogicalConfig.primaryRecourseMinGrade.toFixed(1)} (0–10) · ` : ''}
                  Sec./Téc.: ≥ {pedagogicalConfig.secondaryRecourseMinGrade.toFixed(1)} (0–20)
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
                <span className="text-xs font-semibold text-[#4b6755] block">Aprovação Mínima</span>
                <div className="text-2xl font-extrabold text-[#16a34a] tabular-nums mt-1">
                  {hasPrimarySubsystem && !hasSecondarySubsystem && !hasSuperiorSubsystem
                    ? `${pedagogicalConfig.primaryPassingGrade.toFixed(1)} val.`
                    : `${pedagogicalConfig.secondaryPassingGrade.toFixed(1)} val.`}
                </div>
                <span className="text-[11px] text-[#4b6755] block mt-0.5">
                  {hasPrimarySubsystem ? `Primário ≥ ${pedagogicalConfig.primaryPassingGrade.toFixed(1)} · ` : ''}
                  Sec./Téc. ≥ {pedagogicalConfig.secondaryPassingGrade.toFixed(1)}
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-[#dce7df] p-4 shadow-[0_2px_10px_rgba(2,44,22,0.04)]">
                <span className="text-xs font-semibold text-[#4b6755] block">Critério de Retenção Directa</span>
                <div className="text-2xl font-extrabold text-red-600 tabular-nums mt-1">
                  ≥ {pedagogicalConfig.retentionMinNegativesCount} Neg.
                </div>
                <span className="text-[11px] text-[#4b6755] block mt-0.5">
                  {pedagogicalConfig.immediateRetentionOnSevereNegative
                    ? 'Ou qualquer nota abaixo da negativa mínima'
                    : 'Apenas por excesso de disciplinas negativas'}
                </span>
              </div>
            </div>

            {/* BLOCO 1: RECURSO E NEGATIVA MÍNIMA */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#067836] to-[#149a45] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider">
                  1. REGRAS DE RECURSO &amp; NEGATIVA MÍNIMA
                </span>
                <button
                  type="button"
                  onClick={handleResetPedagogicalDefaults}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white px-3 py-1 rounded-lg transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Repor Padrão Oficial MED</span>
                </button>
              </div>

              <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#cde6d5] space-y-2">
                  <label className="block font-extrabold text-[#064e26]">
                    Com quantas disciplinas o aluno vai ao Recurso *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={1}
                    value={pedagogicalConfig.maxRecourseSubjects}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(10, parseInt(e.target.value || '0', 10) || 0));
                      updatePedField('maxRecourseSubjects', val);
                    }}
                    className="w-full bg-white text-slate-900 font-extrabold text-base rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none tabular-nums"
                  />
                  <p className="text-[11px] text-[#4b6755] leading-relaxed">
                    Define o limite máximo de disciplinas negativas que permitem ao aluno ir ao <strong>Recurso / Exame</strong>. Defina <strong>0</strong> se a escola não admitir recurso.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#cde6d5] space-y-2">
                  <label className="block font-extrabold text-[#064e26]">
                    Negativa Mínima — Escala 0 a 10 (Primário) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={pedagogicalConfig.primaryPassingGrade}
                    step={0.5}
                    value={pedagogicalConfig.primaryRecourseMinGrade}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      updatePedField(
                        'primaryRecourseMinGrade',
                        isNaN(val) ? 0 : Math.min(pedagogicalConfig.primaryPassingGrade, Math.max(0, val))
                      );
                    }}
                    className="w-full bg-white text-slate-900 font-extrabold text-base rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none tabular-nums"
                  />
                  <p className="text-[11px] text-[#4b6755] leading-relaxed">
                    Nota mínima exigida para ir a Recurso no Ensino Primário (padrão MED: <strong>3.5 valores</strong>). Notas abaixo desta ficam fora do recurso.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#cde6d5] space-y-2">
                  <label className="block font-extrabold text-[#064e26]">
                    Negativa Mínima — Escala 0 a 20 (Secundário / Técnico) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={pedagogicalConfig.secondaryPassingGrade}
                    step={0.5}
                    value={pedagogicalConfig.secondaryRecourseMinGrade}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      updatePedField(
                        'secondaryRecourseMinGrade',
                        isNaN(val) ? 0 : Math.min(pedagogicalConfig.secondaryPassingGrade, Math.max(0, val))
                      );
                    }}
                    className="w-full bg-white text-slate-900 font-extrabold text-base rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:ring-2 focus:ring-[#16a34a]/15 focus:outline-none tabular-nums"
                  />
                  <p className="text-[11px] text-[#4b6755] leading-relaxed">
                    Nota mínima na escala 0–20 para admissão ao Recurso (padrão MED: <strong>7.0 valores</strong>). Ex.: notas &lt; {pedagogicalConfig.secondaryRecourseMinGrade.toFixed(1)} não entram em recurso.
                  </p>
                </div>

                {hasSuperiorSubsystem && (
                  <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#cde6d5] space-y-2 md:col-span-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-extrabold text-[#064e26] mb-1">
                          Negativa Mínima — Ensino Superior (0 a 20)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={pedagogicalConfig.superiorPassingGrade ?? 10}
                          step={0.5}
                          value={pedagogicalConfig.superiorRecourseMinGrade ?? 7.0}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            updatePedField(
                              'superiorRecourseMinGrade',
                              isNaN(val) ? 0 : Math.min(pedagogicalConfig.superiorPassingGrade ?? 10, Math.max(0, val))
                            );
                          }}
                          className="w-full bg-white text-slate-900 font-extrabold text-sm rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:outline-none tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-extrabold text-[#064e26] mb-1">
                          Nota Mínima de Aprovação — Ensino Superior (0 a 20)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          step={0.5}
                          value={pedagogicalConfig.superiorPassingGrade ?? 10.0}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            updatePedField(
                              'superiorPassingGrade',
                              isNaN(val) ? 10 : Math.min(20, Math.max(1, val))
                            );
                          }}
                          className="w-full bg-white text-slate-900 font-extrabold text-sm rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:outline-none tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* BLOCO 2: CONDIÇÕES DE APROVAÇÃO */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-[#f7fbf8] px-5 py-3 border-b border-[#dce7df] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#064e26] uppercase tracking-wider">
                  2. CONDIÇÕES DE APROVAÇÃO &amp; TRANSIÇÃO
                </span>
                <span className="text-xs text-[#4b6755] font-medium">
                  Notas mínimas positivas e média global exigida
                </span>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#dce7df] space-y-2">
                    <label className="block font-bold text-[#064e26]">
                      Nota Mínima Positiva / Aprovação — Primário (0 a 10 valores) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      step={0.5}
                      value={pedagogicalConfig.primaryPassingGrade}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        updatePedField(
                          'primaryPassingGrade',
                          isNaN(val) ? 5 : Math.min(10, Math.max(1, val))
                        );
                      }}
                      className="w-full bg-white text-slate-900 font-extrabold text-sm rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:outline-none tabular-nums"
                    />
                    <span className="text-[11px] text-[#4b6755] block">
                      Padrão INIDE/MED: <strong>5.0 valores</strong>.
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#dce7df] space-y-2">
                    <label className="block font-bold text-[#064e26]">
                      Nota Mínima Positiva / Aprovação — Secundário / Técnico (0 a 20 valores) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      step={0.5}
                      value={pedagogicalConfig.secondaryPassingGrade}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        updatePedField(
                          'secondaryPassingGrade',
                          isNaN(val) ? 9.5 : Math.min(20, Math.max(1, val))
                        );
                      }}
                      className="w-full bg-white text-slate-900 font-extrabold text-sm rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:outline-none tabular-nums"
                    />
                    <span className="text-[11px] text-[#4b6755] block">
                      Padrão MED Angola: <strong>9.5 valores</strong> (arredondamento a 10 valores).
                    </span>
                  </div>
                </div>

                {/* Condições Adicionais de Aprovação */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="p-4 rounded-xl border border-[#dce7df] bg-white hover:bg-[#f7fbf8] transition flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pedagogicalConfig.enableMinOverallAverageForApproval)}
                      onChange={(e) =>
                        updatePedField('enableMinOverallAverageForApproval', e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#067836] focus:ring-[#067836]"
                    />
                    <div className="space-y-1 flex-1">
                      <span className="font-bold text-[#064e26] block">
                        Exigir Média Geral Global Mínima para Aprovação
                      </span>
                      <span className="text-[11px] text-[#4b6755] block">
                        Além de positivas por disciplina, o aluno deve atingir uma média aritmética global mínima.
                      </span>

                      {pedagogicalConfig.enableMinOverallAverageForApproval && (
                        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] font-bold text-[#064e26] block mb-1">
                              Média Mín. (0–10)
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={0.5}
                              value={pedagogicalConfig.primaryMinOverallAverage ?? 5.0}
                              onChange={(e) =>
                                updatePedField(
                                  'primaryMinOverallAverage',
                                  Math.min(10, Math.max(0, parseFloat(e.target.value) || 0))
                                )
                              }
                              className="w-full bg-[#f7fbf8] text-slate-900 font-bold rounded-lg px-2.5 py-1.5 border border-[#cde6d5] tabular-nums"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-[#064e26] block mb-1">
                              Média Mín. (0–20)
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              step={0.5}
                              value={pedagogicalConfig.secondaryMinOverallAverage ?? 10.0}
                              onChange={(e) =>
                                updatePedField(
                                  'secondaryMinOverallAverage',
                                  Math.min(20, Math.max(0, parseFloat(e.target.value) || 0))
                                )
                              }
                              className="w-full bg-[#f7fbf8] text-slate-900 font-bold rounded-lg px-2.5 py-1.5 border border-[#cde6d5] tabular-nums"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </label>

                  <label className="p-4 rounded-xl border border-[#dce7df] bg-white hover:bg-[#f7fbf8] transition flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pedagogicalConfig.allowApprovalWithSingleNegative)}
                      onChange={(e) =>
                        updatePedField('allowApprovalWithSingleNegative', e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#067836] focus:ring-[#067836]"
                    />
                    <div className="space-y-1">
                      <span className="font-bold text-[#064e26] block">
                        Permitir Aprovação por Compensação com 1 Negativa
                      </span>
                      <span className="text-[11px] text-[#4b6755] block">
                        Se activado, um aluno com apenas <strong>1 negativa</strong> (acima da negativa mínima e média global positiva) transita directamente sem ir a recurso.
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            {/* BLOCO 3: CONDIÇÕES DE REPROVAÇÃO E RETENÇÃO */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-[#f7fbf8] px-5 py-3 border-b border-[#dce7df] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#064e26] uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  <span>3. CONDIÇÕES DE REPROVAÇÃO E RETENÇÃO</span>
                </span>
                <span className="text-xs text-[#4b6755] font-medium">
                  Critérios automáticos para Retenção / Reprovação na Pauta
                </span>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-red-50/40 border border-red-200 space-y-2">
                    <label className="block font-extrabold text-red-900">
                      N.º Mínimo de Negativas para Retenção Directa *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      step={1}
                      value={pedagogicalConfig.retentionMinNegativesCount}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(15, parseInt(e.target.value || '1', 10) || 1));
                        updatePedField('retentionMinNegativesCount', val);
                      }}
                      className="w-full bg-white text-red-700 font-extrabold text-base rounded-xl px-3 py-2 border border-red-200 focus:border-red-500 focus:outline-none tabular-nums"
                    />
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      A partir desta quantidade de disciplinas negativas, o aluno fica <strong>retido/reprovado directamente</strong>, sem acesso ao Recurso.
                    </p>
                    {pedagogicalConfig.retentionMinNegativesCount <= pedagogicalConfig.maxRecourseSubjects && (
                      <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-semibold">
                        Nota: O limite de retenção ({pedagogicalConfig.retentionMinNegativesCount}) prevalece sobre o limite de recurso ({pedagogicalConfig.maxRecourseSubjects}).
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-[#f7fbf8] border border-[#dce7df] space-y-2">
                    <label className="block font-extrabold text-[#064e26]">
                      Designação Oficial da Retenção / Reprovação
                    </label>
                    <select
                      value={pedagogicalConfig.retentionLabelMode || 'nao_transita'}
                      onChange={(e) =>
                        updatePedField(
                          'retentionLabelMode',
                          e.target.value as PedagogicalRetentionLabelMode
                        )
                      }
                      className="w-full bg-white text-slate-900 font-bold rounded-xl px-3 py-2.5 border border-[#cde6d5] focus:border-[#067836] focus:outline-none"
                    >
                      <option value="nao_transita">Não Transita (Padrão MED)</option>
                      <option value="retido">Retido</option>
                      <option value="reprovado">Reprovado</option>
                    </select>
                    <p className="text-[11px] text-[#4b6755] leading-relaxed">
                      Termo exibido automaticamente nos Boletins, Mini-Pautas, Pautas Consolidadas e Declarações quando o aluno é retido.
                    </p>
                  </div>

                  <label className="p-4 rounded-xl bg-[#f7fbf8] border border-[#dce7df] flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pedagogicalConfig.immediateRetentionOnSevereNegative}
                      onChange={(e) =>
                        updatePedField('immediateRetentionOnSevereNegative', e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-600"
                    />
                    <div className="space-y-1">
                      <span className="font-extrabold text-[#064e26] block">
                        Retenção Imediata Abaixo da Negativa Mínima
                      </span>
                      <span className="text-[11px] text-[#4b6755] block leading-relaxed">
                        Se activado, qualquer disciplina com nota inferior à negativa mínima (<strong>{pedagogicalConfig.primaryRecourseMinGrade.toFixed(1)}</strong> no Primário / <strong>{pedagogicalConfig.secondaryRecourseMinGrade.toFixed(1)}</strong> no Secundário) gera retenção imediata, mesmo tendo apenas 1 negativa.
                      </span>
                    </div>
                  </label>
                </div>

                <div>
                  <label className="block font-bold text-[#064e26] mb-1">
                    Notas Regulamentares da Direcção Pedagógica (Opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={pedagogicalConfig.notes || ''}
                    onChange={(e) => updatePedField('notes', e.target.value)}
                    placeholder="Ex: Aprovado em Conselho Pedagógico n.º 04/2026 conforme regulamento interno da instituição."
                    className="w-full bg-[#f7fbf8] text-slate-800 font-medium rounded-xl px-3 py-2 border border-[#cde6d5] focus:border-[#067836] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* BLOCO 4: SIMULADOR INTERACTIVO DE DELIBERAÇÃO */}
            <div className="bg-white rounded-2xl border border-[#dce7df] shadow-[0_2px_10px_rgba(2,44,22,0.04)] overflow-hidden">
              <div className="bg-[#f7fbf8] px-5 py-3 border-b border-[#dce7df] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#064e26] uppercase tracking-wider flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-[#067836]" />
                  <span>4. SIMULADOR DE DELIBERAÇÃO EM TEMPO REAL (PRÉ-VISUALIZAÇÃO)</span>
                </span>
                <span className="text-[11px] text-[#4b6755] font-medium">
                  Teste as regras antes de gravar
                </span>
              </div>

              <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center text-xs">
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#064e26] mb-1">Escala de Teste</label>
                    <select
                      value={simScale}
                      onChange={(e) => {
                        const next = e.target.value as 'primario_geral' | 'secundario_geral_1';
                        setSimScale(next);
                        if (next === 'primario_geral') {
                          setSimLowestNegative(3.5);
                          setSimPositiveAvg(6.5);
                        } else {
                          setSimLowestNegative(7.5);
                          setSimPositiveAvg(12.5);
                        }
                      }}
                      className="w-full bg-[#f7fbf8] text-slate-900 font-bold rounded-xl px-3 py-2 border border-[#cde6d5]"
                    >
                      <option value="primario_geral">Ensino Primário (0 – 10 valores)</option>
                      <option value="secundario_geral_1">Secundário / Técnico (0 – 20 valores)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-[#064e26] mb-1">
                      Qtd. Disciplinas Negativas (de 8)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={simNegativesCount}
                      onChange={(e) =>
                        setSimNegativesCount(Math.max(0, Math.min(8, parseInt(e.target.value || '0', 10) || 0)))
                      }
                      className="w-full bg-[#f7fbf8] text-slate-900 font-bold rounded-xl px-3 py-2 border border-[#cde6d5] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#064e26] mb-1">
                      Nota nas Disciplinas Negativas
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={simScale === 'primario_geral' ? 10 : 20}
                      step={0.5}
                      value={simLowestNegative}
                      onChange={(e) => setSimLowestNegative(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#f7fbf8] text-slate-900 font-bold rounded-xl px-3 py-2 border border-[#cde6d5] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#064e26] mb-1">
                      Nota Média nas Positivas
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={simScale === 'primario_geral' ? 10 : 20}
                      step={0.5}
                      value={simPositiveAvg}
                      onChange={(e) => setSimPositiveAvg(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#f7fbf8] text-slate-900 font-bold rounded-xl px-3 py-2 border border-[#cde6d5] tabular-nums"
                    />
                  </div>
                </div>

                <div className="lg:col-span-5 p-4 rounded-2xl border border-[#cde6d5] bg-[#f7fbf8] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-[#4b6755]">
                      Resultado Calculado:
                    </span>
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-extrabold uppercase ${
                        simulationResult.decision === 'Transita'
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          : isRetentionDecision(simulationResult.decision)
                          ? 'bg-red-100 text-red-700 border border-red-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}
                    >
                      {simulationResult.decision}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700">
                    Média Global: <strong>{simulationResult.overallAverage?.toFixed(1) ?? '--'}</strong> · Positivas:{' '}
                    <strong>{simulationResult.positivesCount}</strong> · Negativas:{' '}
                    <strong className={simulationResult.negativesCount > 0 ? 'text-red-600' : ''}>
                      {simulationResult.negativesCount}
                    </strong>
                  </div>
                  <p className="text-[11px] font-medium text-[#064e26] bg-white p-2.5 rounded-xl border border-[#dce7df]">
                    {simulationResult.decisionReason}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Botão Inferior de Gravação */}
        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-[#4b6755]">
            {pedagogicalConfig.updatedAt
              ? `Última actualização pedagógica: ${pedagogicalConfig.updatedAt}${
                  pedagogicalConfig.updatedBy ? ` · por ${pedagogicalConfig.updatedBy}` : ''
                }`
              : 'Regras pedagógicas sincronizadas em nuvem para toda a instituição.'}
          </span>
          <button
            type="submit"
            className="inline-flex items-center space-x-2 bg-gradient-to-r from-[#067836] to-[#149a45] hover:from-[#05652d] hover:to-[#11863b] text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow-xs transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>
              {activeSection === 'pedagogical'
                ? 'Gravar Configurações Pedagógicas'
                : 'Gravar Todas as Configurações da Escola'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
