/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Folha A4 Dividida em 2 Recibos A5 (1.ª Via Aluno + 2.ª Via Escola)
 */

import React from 'react';
import { Scissors } from 'lucide-react';
import { Institution } from '../../types';
import { formatKwanza } from '../../utils/currency';
import { OfficialDocumentHeader } from './OfficialDocumentHeader';
import { QrCodeView } from './QrCodeView';

export interface DualA5ReceiptSheetProps {
  kind: 'pagamento' | 'matricula';
  institution?: Institution | null;
  receiptNumber: string;
  studentName: string;
  studentProcessNumber: string;
  gradeLevel?: string;
  className?: string;
  courseName?: string;
  shift?: string;
  guardianName?: string;
  guardianPhone?: string;
  academicYear?: string;
  amountAoa: number;
  description: string;
  periodOrMonth?: string;
  paymentStatusLabel?: string;
  isPaid?: boolean;
  paymentMethod?: string;
  transactionRef?: string;
  dateText: string;
  issuedByName?: string;
  qrValue: string;
  verificationCode?: string;
}

export const DualA5ReceiptSheet: React.FC<DualA5ReceiptSheetProps> = ({
  kind,
  institution,
  receiptNumber,
  studentName,
  studentProcessNumber,
  gradeLevel,
  className,
  courseName,
  shift,
  guardianName,
  guardianPhone,
  academicYear,
  amountAoa,
  description,
  periodOrMonth,
  paymentStatusLabel,
  isPaid = true,
  paymentMethod,
  transactionRef,
  dateText,
  issuedByName,
  qrValue,
  verificationCode
}) => {
  const isEnrollment = kind === 'matricula';
  const documentHeading = isEnrollment
    ? 'RECIBO E COMPROVATIVO DE MATRÍCULA'
    : 'RECIBO OFICIAL DE PAGAMENTO';

  const locationLabel = [institution?.municipality, institution?.province]
    .filter(Boolean)
    .join(', ') || 'Angola';

  const renderHalf = (viaIndex: 1 | 2) => {
    const isStudentCopy = viaIndex === 1;
    const viaBadge = isStudentCopy
      ? '1.ª VIA — ALUNO / ENCARREGADO'
      : '2.ª VIA — ARQUIVO DA ESCOLA / TESOURARIA';

    return (
      <section className="dual-a5-half border border-slate-900 rounded-md p-3.5 bg-white text-black flex flex-col justify-between gap-2">
        {/* Topo: Identificação da Via (A5) + Número do Recibo */}
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-300 dual-a5-small">
          <span className="inline-block border border-slate-900 px-2 py-0.5 font-extrabold uppercase tracking-wide text-[9.5px] text-black">
            {viaBadge}
          </span>
          <span className="font-mono font-bold text-[10px] text-black">
            Formato A5 (1/2 A4) · Recibo N.º {receiptNumber}
          </span>
        </div>

        {/* Cabeçalho Institucional Compacto */}
        <div className="pb-1.5 border-b border-slate-900 dual-a5-meta">
          <OfficialDocumentHeader
            institution={institution}
            editable={isStudentCopy}
            insigniaClassName="h-9 w-auto mx-auto object-contain"
          />
        </div>

        {/* Título do Recibo */}
        <div className="text-center py-0.5">
          <h3 className="dual-a5-title font-black uppercase tracking-wide text-black underline underline-offset-4">
            {documentHeading}
            {academicYear ? ` · ${academicYear}` : ''}
          </h3>
        </div>

        {/* Grelha de Dados do Recibo (Compacta para caber 2× A5 na folha A4) */}
        <div className="border border-slate-700 rounded p-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] dual-a5-meta">
          <div>
            <span className="text-slate-700">Aluno(a):</span>{' '}
            <strong className="text-black uppercase">{studentName}</strong>
          </div>
          <div>
            <span className="text-slate-700">N.º de Processo:</span>{' '}
            <strong className="font-mono text-black">{studentProcessNumber}</strong>
          </div>

          {(gradeLevel || className) && (
            <div>
              <span className="text-slate-700">Classe / Turma:</span>{' '}
              <strong className="text-black">
                {[gradeLevel, className].filter(Boolean).join(' · ')}
                {shift ? ` (${shift})` : ''}
              </strong>
            </div>
          )}

          {courseName && (
            <div>
              <span className="text-slate-700">Curso / Área:</span>{' '}
              <strong className="text-black">{courseName}</strong>
            </div>
          )}

          {guardianName && (
            <div>
              <span className="text-slate-700">Encarregado(a):</span>{' '}
              <strong className="text-black">{guardianName}</strong>
            </div>
          )}

          {guardianPhone && (
            <div>
              <span className="text-slate-700">Telefone:</span>{' '}
              <strong className="font-mono text-black">{guardianPhone}</strong>
            </div>
          )}

          <div>
            <span className="text-slate-700">
              {isEnrollment ? 'Taxa / Descrição:' : 'Referente a:'}
            </span>{' '}
            <strong className="text-black">
              {description}
              {periodOrMonth ? ` (${periodOrMonth})` : ''}
            </strong>
          </div>

          <div>
            <span className="text-slate-700">Quantia:</span>{' '}
            <strong className="dual-a5-amount font-black text-black tabular-nums">
              {formatKwanza(amountAoa)}
            </strong>
          </div>

          <div>
            <span className="text-slate-700">Estado:</span>{' '}
            <strong
              className={
                isPaid ? 'font-extrabold text-black' : 'font-extrabold text-amber-800'
              }
            >
              {paymentStatusLabel || (isPaid ? 'LIQUIDADO' : 'PENDENTE NA TESOURARIA')}
            </strong>
          </div>

          <div>
            <span className="text-slate-700">Método / Ref.ª:</span>{' '}
            <strong className="text-black capitalize">
              {(paymentMethod || 'Multicaixa Express').replace(/_/g, ' ')}
              {transactionRef ? ` · ${transactionRef}` : ''}
            </strong>
          </div>

          <div className="col-span-2 pt-0.5 border-t border-slate-200">
            <span className="text-slate-700">Local e Data:</span>{' '}
            <strong className="text-black">
              {locationLabel} · {dateText}
            </strong>
          </div>
        </div>

        {/* Rodapé do Recibo: QR Code de Autenticação + Assinaturas */}
        <div className="pt-1.5 border-t border-slate-300 flex items-end justify-between gap-3 dual-a5-small">
          <div className="flex items-center gap-2">
            <QrCodeView value={qrValue} size={46} />
            <div className="leading-tight">
              <div className="font-mono font-bold text-black">
                {verificationCode || `AUT-${receiptNumber}`}
              </div>
              <div className="text-slate-600">Autenticação Digital</div>
            </div>
          </div>

          <div className="text-center min-w-[135px]">
            <div className="w-36 border-b border-slate-700 mx-auto mb-0.5" />
            <div className="font-semibold text-black">
              {isEnrollment ? 'A Secretaria / Tesouraria' : 'O Aluno / Encarregado'}
            </div>
          </div>

          <div className="text-center min-w-[145px]">
            <div className="w-40 border-b border-slate-700 mx-auto mb-0.5" />
            <div className="font-semibold text-black">
              {issuedByName || (isEnrollment ? 'O Director / Tesoureiro' : 'O Tesoureiro')}
            </div>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="official-document-sheet dual-a5-sheet bg-white text-black w-full max-w-[794px] mx-auto p-2 sm:p-3">
      {/* 1.ª VIA (A5 SUPERIOR) — FICA COM O ALUNO */}
      {renderHalf(1)}

      {/* LINHA TRACEJADA DE RECORTE AO MEIO DA FOLHA A4 */}
      <div className="my-2.5 flex items-center gap-2 text-slate-600 dual-a5-small select-none">
        <Scissors className="w-3.5 h-3.5 shrink-0 text-slate-700" />
        <div className="flex-1 border-t-2 border-dashed border-slate-500" />
        <span className="font-mono font-bold uppercase tracking-wider text-[9px] text-slate-700 whitespace-nowrap">
          Linha de Recorte (A4 → 2× A5 · Via Aluno / Via Escola)
        </span>
        <div className="flex-1 border-t-2 border-dashed border-slate-500" />
      </div>

      {/* 2.ª VIA (A5 INFERIOR) — FICA COM A ESCOLA */}
      {renderHalf(2)}
    </div>
  );
};
