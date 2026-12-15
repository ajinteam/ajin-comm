import React, { useEffect, useState, useCallback } from 'react';
import {
  UserAccount,
  ViewState,
  NationalInvoiceItem,
  NationalInvoiceSubCategory,
  ShippingReportItem,
  ShippingReportSubCategory
} from '../types';
import { parseAnyDateToMs } from '../utils/autoArchive';
import { saveSingleDoc, deleteSingleDoc, pushStateToCloud } from '../supabase';

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

interface StaleDraftEntry {
  kind: 'NATIONAL_INVOICE' | 'SHIPPING_REPORT';
  id: string;
  title: string;
  subtitle: string;
  lastAuthor: string;
  lastSavedAtMs: number;
  elapsedDays: number;
  raw: NationalInvoiceItem | ShippingReportItem;
}

interface StaleDraftModalProps {
  currentUser: UserAccount;
  dataVersion: number;
  setView: (v: ViewState) => void | Promise<void>;
  onDataUpdated: () => void;
}

const isSameUser = (docAuthor: string | undefined, user: UserAccount): boolean => {
  const a = (docAuthor || '').trim().toUpperCase();
  if (!a) return false;
  return (
    a === (user.initials || '').trim().toUpperCase() ||
    a === (user.id || '').trim().toUpperCase() ||
    a === (user.loginId || '').trim().toUpperCase()
  );
};

const isNationalTemp = (status: string | undefined): boolean => {
  return status === NationalInvoiceSubCategory.TEMPORARY || status === '인보이스임시' || status === 'invoice_draft';
};

const isShippingTemp = (status: string | undefined): boolean => {
  return status === ShippingReportSubCategory.TEMPORARY || status === '출하보고서 임시' || status === 'shipment_draft';
};

export const StaleDraftModal: React.FC<StaleDraftModalProps> = ({
  currentUser,
  dataVersion,
  setView,
  onDataUpdated
}) => {
  const [entries, setEntries] = useState<StaleDraftEntry[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  const scanStaleDrafts = useCallback(() => {
    const now = Date.now();
    const collected: StaleDraftEntry[] = [];

    try {
      const niRaw = localStorage.getItem('ajin_national_invoices');
      if (niRaw) {
        const list: NationalInvoiceItem[] = JSON.parse(niRaw) || [];
        list.forEach(item => {
          if (!item || !isNationalTemp(item.status)) return;
          const lastAuthor = item.modifiedByInitials || item.authorInitials || item.authorId;
          if (!isSameUser(lastAuthor, currentUser)) return;
          const savedMs = parseAnyDateToMs(item.modifiedAt || item.createdAt);
          if (!savedMs) return;
          const diff = now - savedMs;
          if (diff >= FIVE_DAYS_MS) {
            collected.push({
              kind: 'NATIONAL_INVOICE',
              id: item.id,
              title: item.invoiceNo ? `${item.invoiceNo}` : (item.consigneeName || '무제 인보이스'),
              subtitle: [item.consigneeName, item.invoiceDate].filter(Boolean).join(' · '),
              lastAuthor: lastAuthor || '',
              lastSavedAtMs: savedMs,
              elapsedDays: Math.floor(diff / (24 * 60 * 60 * 1000)),
              raw: item
            });
          }
        });
      }
    } catch (e) {
      console.error('[StaleDraftModal] NationalInvoice scan failed', e);
    }

    try {
      const srRaw = localStorage.getItem('ajin_shipping_reports');
      if (srRaw) {
        const list: ShippingReportItem[] = JSON.parse(srRaw) || [];
        list.forEach(item => {
          if (!item || !isShippingTemp(item.status)) return;
          const lastAuthor = item.lastModifiedBy || item.authorId;
          if (!isSameUser(lastAuthor, currentUser)) return;
          const savedMs = parseAnyDateToMs(item.lastModifiedAt || item.createdAt);
          if (!savedMs) return;
          const diff = now - savedMs;
          if (diff >= FIVE_DAYS_MS) {
            collected.push({
              kind: 'SHIPPING_REPORT',
              id: item.id,
              title: item.model || '모델명 미입력',
              subtitle: [item.dataDate, `${(item.rows || []).filter(r => r.itemName || r.itemNo).length}개 품목`].filter(Boolean).join(' · '),
              lastAuthor: lastAuthor || '',
              lastSavedAtMs: savedMs,
              elapsedDays: Math.floor(diff / (24 * 60 * 60 * 1000)),
              raw: item
            });
          }
        });
      }
    } catch (e) {
      console.error('[StaleDraftModal] ShippingReport scan failed', e);
    }

    collected.sort((a, b) => b.elapsedDays - a.elapsedDays);
    setEntries(collected);
  }, [currentUser]);

  useEffect(() => {
    scanStaleDrafts();
  }, [scanStaleDrafts, dataVersion]);

  const visibleEntries = entries.filter(e => !dismissedIds.has(`${e.kind}:${e.id}`));
  if (visibleEntries.length === 0) return null;

  const isEn = Boolean(currentUser.englishMode) || !/[가-힣]/.test(currentUser.initials || '');

  const handleOpenDoc = (entry: StaleDraftEntry) => {
    setDismissedIds(prev => new Set(prev).add(`${entry.kind}:${entry.id}`));
    if (entry.kind === 'NATIONAL_INVOICE') {
      setView({
        type: 'NATIONAL_INVOICE',
        sub: NationalInvoiceSubCategory.CREATE,
        editId: entry.id
      });
    } else {
      setView({
        type: 'SHIPPING_REPORT',
        sub: ShippingReportSubCategory.TEMPORARY,
        editId: entry.id
      });
    }
  };

  const handleCompleteDoc = async (entry: StaleDraftEntry) => {
    if (!confirm(isEn
      ? `Mark "${entry.title}" as Completed?`
      : `"${entry.title}" 문서를 작성완료 처리하시겠습니까?`)) return;

    setBusyId(entry.id);
    try {
      const nowIso = new Date().toISOString();
      if (entry.kind === 'NATIONAL_INVOICE') {
        const list: NationalInvoiceItem[] = JSON.parse(localStorage.getItem('ajin_national_invoices') || '[]');
        const orig = entry.raw as NationalInvoiceItem;
        const updatedItem: NationalInvoiceItem = {
          ...orig,
          status: NationalInvoiceSubCategory.COMPLETED,
          completedByInitials: currentUser.initials,
          completedAt: nowIso,
          originalData: orig.originalData || JSON.parse(JSON.stringify(orig))
        };
        const updatedList = list.map(i => (i.id === entry.id ? updatedItem : i));
        localStorage.setItem('ajin_national_invoices', JSON.stringify(updatedList));
        await saveSingleDoc('nationalinvoice', updatedItem);
      } else {
        const list: ShippingReportItem[] = JSON.parse(localStorage.getItem('ajin_shipping_reports') || '[]');
        const orig = entry.raw as ShippingReportItem;
        const updatedItem: ShippingReportItem = {
          ...orig,
          status: ShippingReportSubCategory.COMPLETED,
          lastModifiedBy: currentUser.initials,
          lastModifiedAt: nowIso
        };
        const updatedList = list.map(i => (i.id === entry.id ? updatedItem : i));
        localStorage.setItem('ajin_shipping_reports', JSON.stringify(updatedList));
        await saveSingleDoc('na_invoice_image', updatedItem);
        pushStateToCloud();
      }
      onDataUpdated();
    } catch (e) {
      console.error('[StaleDraftModal] Complete failed', e);
      alert(isEn ? 'Failed to complete document.' : '작성완료 처리 중 오류가 발생했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  const handleKeepTemporary = async (entry: StaleDraftEntry) => {
    setBusyId(entry.id);
    try {
      const nowIso = new Date().toISOString();
      if (entry.kind === 'NATIONAL_INVOICE') {
        const list: NationalInvoiceItem[] = JSON.parse(localStorage.getItem('ajin_national_invoices') || '[]');
        const orig = entry.raw as NationalInvoiceItem;
        const updatedItem: NationalInvoiceItem = {
          ...orig,
          status: NationalInvoiceSubCategory.TEMPORARY,
          modifiedByInitials: currentUser.initials,
          modifiedAt: nowIso
        };
        const updatedList = list.map(i => (i.id === entry.id ? updatedItem : i));
        localStorage.setItem('ajin_national_invoices', JSON.stringify(updatedList));
        await saveSingleDoc('nationalinvoice', updatedItem);
      } else {
        const list: ShippingReportItem[] = JSON.parse(localStorage.getItem('ajin_shipping_reports') || '[]');
        const orig = entry.raw as ShippingReportItem;
        const updatedItem: ShippingReportItem = {
          ...orig,
          status: ShippingReportSubCategory.TEMPORARY,
          lastModifiedBy: currentUser.initials,
          lastModifiedAt: nowIso
        };
        const updatedList = list.map(i => (i.id === entry.id ? updatedItem : i));
        localStorage.setItem('ajin_shipping_reports', JSON.stringify(updatedList));
        await saveSingleDoc('na_invoice_image', updatedItem);
        pushStateToCloud();
      }
      onDataUpdated();
    } catch (e) {
      console.error('[StaleDraftModal] Keep temporary failed', e);
      alert(isEn ? 'Failed to update draft.' : '임시저장 연장 중 오류가 발생했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDoc = async (entry: StaleDraftEntry) => {
    if (!confirm(isEn
      ? `Delete "${entry.title}"? (Moves to Trash)`
      : `"${entry.title}" 문서를 삭제하시겠습니까? (휴지통으로 이동)`)) return;

    setBusyId(entry.id);
    try {
      if (entry.kind === 'NATIONAL_INVOICE') {
        const list: NationalInvoiceItem[] = JSON.parse(localStorage.getItem('ajin_national_invoices') || '[]');
        const target = list.find(i => i.id === entry.id);
        await deleteSingleDoc('nationalinvoice', entry.id, target);
        const updated = list.filter(i => i.id !== entry.id);
        localStorage.setItem('ajin_national_invoices', JSON.stringify(updated));
      } else {
        const list: ShippingReportItem[] = JSON.parse(localStorage.getItem('ajin_shipping_reports') || '[]');
        const target = list.find(i => i.id === entry.id);
        await deleteSingleDoc('na_invoice_image', entry.id, target);
        const updated = list.filter(i => i.id !== entry.id);
        localStorage.setItem('ajin_shipping_reports', JSON.stringify(updated));
        pushStateToCloud();
      }
      onDataUpdated();
    } catch (e) {
      console.error('[StaleDraftModal] Delete failed', e);
      alert(isEn ? 'Failed to delete document.' : '삭제 중 오류가 발생했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissAll = () => {
    setDismissedIds(prev => {
      const next = new Set(prev);
      visibleEntries.forEach(e => next.add(`${e.kind}:${e.id}`));
      return next;
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[220] flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden text-left">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight">
              {isEn ? 'Pending Drafts Over 5 Days' : '5일 이상 경과한 임시저장 문서 확인'}
            </h3>
            <p className="text-xs font-medium text-slate-500 mt-1">
              {isEn
                ? `${currentUser.initials}: Please complete, extend temporary save, or delete old drafts.`
                : `${currentUser.initials}님이 마지막으로 저장한 지 5일 이상 지난 문서입니다. 작성완료·임시저장 유지·삭제 중 선택해 주세요.`}
            </p>
          </div>
          <button
            onClick={handleDismissAll}
            className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isEn ? 'Remind Later' : '나중에 처리'}
          </button>
        </div>

        <div className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
          {visibleEntries.map(entry => {
            const isBusy = busyId === entry.id;
            const kindLabel = entry.kind === 'NATIONAL_INVOICE'
              ? (isEn ? 'International Invoice' : '국제인보이스')
              : (isEn ? 'Shipment Report' : '출하보고서');
            const dateStr = new Date(entry.lastSavedAtMs).toLocaleDateString('ko-KR');

            return (
              <div key={`${entry.kind}:${entry.id}`} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
                    <span className={entry.kind === 'NATIONAL_INVOICE' ? 'text-cyan-700 font-bold' : 'text-rose-700 font-bold'}>
                      {kindLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-amber-700 font-bold">
                      {isEn ? `${entry.elapsedDays}d ago` : `${entry.elapsedDays}일 경과`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{dateStr}</span>
                  </div>
                  <button
                    onClick={() => handleOpenDoc(entry)}
                    className="mt-1 text-left text-sm font-black text-slate-900 hover:text-blue-600 transition-colors truncate block max-w-full"
                    title={isEn ? 'Open document' : '문서 열어서 확인'}
                  >
                    {entry.title}
                  </button>
                  {entry.subtitle && (
                    <p className="text-xs text-slate-500 truncate mt-0.5">{entry.subtitle}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleOpenDoc(entry)}
                    disabled={isBusy}
                    className="px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
                  >
                    {isEn ? 'Open' : '열기'}
                  </button>
                  <button
                    onClick={() => handleCompleteDoc(entry)}
                    disabled={isBusy}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
                  >
                    {isEn ? 'Complete' : '작성완료'}
                  </button>
                  <button
                    onClick={() => handleKeepTemporary(entry)}
                    disabled={isBusy}
                    className="px-2.5 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
                  >
                    {isEn ? 'Keep Draft' : '임시저장'}
                  </button>
                  <button
                    onClick={() => handleDeleteDoc(entry)}
                    disabled={isBusy}
                    className="px-2.5 py-1.5 text-xs font-bold text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
                  >
                    {isEn ? 'Delete' : '삭제'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
