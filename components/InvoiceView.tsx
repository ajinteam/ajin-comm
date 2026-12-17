
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { InvoiceSubCategory, InvoiceItem, InvoiceRow, InvoiceEditChange, InvoiceEditHistoryEntry, UserAccount, ViewState, MainCategory } from '../types';
import { saveSingleDoc, deleteSingleDoc } from '../supabase';
import { printHtmlContent } from '../utils/printHelper';

interface InvoiceViewProps {
  sub: InvoiceSubCategory;
  currentUser: UserAccount;
  setView: (v: ViewState) => void;
  dataVersion: number;
}

const formatCompletionDate = (isoString: string, isVietnam: boolean) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (isNaN(date.getTime()) || isNaN(date.getFullYear())) return isoString; 
  
  const offset = isVietnam ? 7 : 9;
  const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
  const targetDate = new Date(utc + (3600000 * offset));

  const y = targetDate.getFullYear();
  const m = targetDate.getMonth() + 1;
  const d = targetDate.getDate();
  let hh = targetDate.getHours();
  const mm = String(targetDate.getMinutes()).padStart(2, '0');
  const ss = String(targetDate.getSeconds()).padStart(2, '0');
  const ampm = hh >= 12 ? 'pm' : 'am';
  hh = hh % 12;
  hh = hh ? hh : 12; 
  return `${y}. ${m}. ${d}. ${ampm} ${hh}:${mm}:${ss}`;
};

const getCurrentAmPmTime = () => {
  return new Date().toISOString();
};

const getCellBorderStyle = (r: number, c: number, borderData: any) => {
  const b = borderData?.[`${r}-${c}`];
  if (!b) return {};
  const styles: any = {};
  const getS = (s?: string) => s === 'none' ? 'none' : (s === 'dotted' ? 'dotted' : 'solid');
  const getW = (s?: string) => s === 'none' ? '0px' : '1px';
  if (b.t) { styles.borderTopStyle = getS(b.t); styles.borderTopWidth = getW(b.t); }
  if (b.b) { styles.borderBottomStyle = getS(b.b); styles.borderBottomWidth = getW(b.b); }
  if (b.l) { styles.borderLeftStyle = getS(b.l); styles.borderLeftWidth = getW(b.l); }
  if (b.r) { styles.borderRightStyle = getS(b.r); styles.borderRightWidth = getW(b.r); }
  return styles;
};

const AutoExpandingTextarea = React.memo(({ 
  value, onChange, disabled, className, placeholder, onKeyDown, onPaste, onFocus, dataRow, dataCol, style
}: any) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.style.height = 'auto';
      ref.current.style.height = ref.current.scrollHeight + 'px';
    }
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value || ''}
      onChange={onChange}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onFocus={onFocus}
      disabled={disabled}
      placeholder={placeholder}
      data-row={dataRow}
      data-col={dataCol}
      style={style}
      className={`w-full bg-transparent resize-none overflow-hidden outline-none p-1 block whitespace-pre-wrap ${className}`}
      rows={1}
    />
  );
});

const formatNumberWithCommas = (str: any): string => {
  if (str === undefined || str === null) return '';
  const s = String(str);
  const parts = s.split('.');
  parts[0] = parts[0].replace(/,/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
};

const InvoiceView: React.FC<InvoiceViewProps> = ({ sub, currentUser, setView, dataVersion }) => {
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [activeInvoice, setActiveInvoice] = useState<InvoiceItem | null>(null);
  const [isEditingCompleted, setIsEditingCompleted] = useState(false);
  const [editOriginalInvoice, setEditOriginalInvoice] = useState<InvoiceItem | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'ICON' | 'DETAIL'>('ICON');
  
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [selection, setSelection] = useState<{ sR: number, sC: number, eR: number, eC: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [merges, setMerges] = useState<Record<string, { rS: number, cS: number }>>({});
  const [aligns, setAligns] = useState<Record<string, 'left' | 'center' | 'right'>>({});
  const [borders, setBorders] = useState<Record<string, { t?: string, b?: string, l?: string, r?: string }>>({});
  const [activeBorderStyle, setActiveBorderStyle] = useState<string>('solid');

  // Cell Tools Draggable State
  const [toolPos, setToolPos] = useState({ x: 0, y: 0 });
  const [isDraggingTool, setIsDraggingTool] = useState(false);
  const dragStartPos = useRef({ x: 0, y: 0 });

  const isVietnam = activeInvoice?.recipient === 'VIETNAM';
  
  const handleToolMouseDown = (e: React.MouseEvent) => {
    setIsDraggingTool(true);
    dragStartPos.current = { x: e.clientX - toolPos.x, y: e.clientY - toolPos.y };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingTool) {
        setToolPos({
          x: e.clientX - dragStartPos.current.x,
          y: e.clientY - dragStartPos.current.y
        });
      }
    };
    const handleMouseUp = () => setIsDraggingTool(false);

    if (isDraggingTool) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingTool]);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const isEn = !!currentUser.englishMode;
  const isMaster = currentUser.loginId === 'AJ5200';

  const getInvoiceSubLabel = (s: string) => {
    if (!isEn) return s;
    switch (s) {
      case InvoiceSubCategory.CREATE: return 'Create Delivery Invoice';
      case InvoiceSubCategory.TEMPORARY: return 'Temp Drafts';
      case InvoiceSubCategory.COMPLETED: return 'Invoice Completed';
      case InvoiceSubCategory.SEOUL: return 'Seoul (Invoice)';
      case InvoiceSubCategory.DAECHEON: return 'Daecheon (Invoice)';
      case InvoiceSubCategory.VIETNAM: return 'Vietnam (Invoice)';
      default: return s;
    }
  };
  const getLocationLabel = (loc: string) => {
    if (isEn) return loc === 'SEOUL' ? 'Seoul' : loc === 'DAECHEON' ? 'Daecheon' : 'Vietnam';
    return loc === 'SEOUL' ? '서울' : loc === 'DAECHEON' ? '대천' : '베트남';
  };

  const [modal, setModal] = useState<{
    type: 'DELETE' | 'ADD_ROW_CONFIRM' | 'DELETE_SAVED' | 'ALERT' | 'DELETE_FILE';
    id?: string;
    index?: number;
    message?: string;
    onConfirm?: () => void;
  } | null>(null);

  const [formDate, setFormDate] = useState(new Date().toLocaleDateString('ko-KR'));
  const [formRecipient, setFormRecipient] = useState<'SEOUL' | 'DAECHEON' | 'VIETNAM'>('SEOUL');
  const [formCargo, setFormCargo] = useState('');
  const [formWeight, setFormWeight] = useState('');
  const [formBoxQty, setFormBoxQty] = useState('');
  
  const cargoOptions = ['대신화물', '경동화물', '우리해운항공'];

  const createInitialRows = (count: number): InvoiceRow[] => 
    Array(count).fill(null).map(() => ({
      id: Math.random().toString(36).substr(2, 9),
      model: '', drawingNo: '', itemName: '', qty: '', qtyExtra: '', completionExtra: '', completionStatus: '', remarks: ''
    }));
    
  const [formRows, setFormRows] = useState<InvoiceRow[]>(createInitialRows(10));

  useEffect(() => {
    if (activeInvoice) {
      localStorage.setItem('ajin_editing_invoice_id', activeInvoice.id);
    } else {
      localStorage.removeItem('ajin_editing_invoice_id');
    }
    return () => {
      localStorage.removeItem('ajin_editing_invoice_id');
    };
  }, [activeInvoice]);

  useEffect(() => {
    const saved = localStorage.getItem('ajin_invoices');
    if (saved) {
      const parsedInvoices = JSON.parse(saved);
      setInvoices(parsedInvoices);
      if (activeInvoice && !isEditingCompleted) {
        const updatedActive = parsedInvoices.find((i: InvoiceItem) => i.id === activeInvoice.id);
        if (updatedActive) {
          setActiveInvoice(updatedActive);
          setMerges(updatedActive.merges || {});
          setAligns(updatedActive.aligns || {});
          setBorders(updatedActive.borders || {});
        }
      }
    }
  }, [dataVersion]);
  
  useEffect(() => {
    setCurrentPage(1);
    setIsEditingCompleted(false);
    setEditOriginalInvoice(null);
  }, [sub, searchTerm]);

  const takeSnapshot = useCallback(() => {
    const data = JSON.stringify({
      rows: activeInvoice ? activeInvoice.rows : formRows,
      merges: merges,
      aligns: aligns,
      borders: borders,
      formCargo,
      formWeight,
      formBoxQty,
      formDate,
      formRecipient
    });
    setUndoStack(prev => {
      if (prev.length > 0 && prev[0] === data) return prev;
      return [data, ...prev].slice(0, 100);
    });
  }, [activeInvoice, formRows, merges, aligns, borders, formCargo, formWeight, formBoxQty, formDate, formRecipient]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const [last, ...rest] = undoStack;
    try {
      const data = JSON.parse(last);
      if (activeInvoice) {
        if (isEditingCompleted) {
          setActiveInvoice(prev => prev ? { ...prev, rows: data.rows, merges: data.merges, aligns: data.aligns, borders: data.borders } : prev);
          setFormCargo(data.formCargo || '');
          setFormWeight(data.formWeight || '');
          setFormBoxQty(data.formBoxQty || '');
          setFormDate(data.formDate || '');
          setFormRecipient(data.formRecipient || 'SEOUL');
        } else {
          const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
          let nextActive: InvoiceItem | undefined;
          const updated = currentFullList.map((inv: InvoiceItem) => {
            if (inv.id === activeInvoice.id) {
              nextActive = { ...inv, rows: data.rows, merges: data.merges, aligns: data.aligns, borders: data.borders };
              return nextActive;
            }
            return inv;
          });
          saveInvoices(updated, nextActive);
          if (nextActive) setActiveInvoice(nextActive);
        }
      } else {
        setFormRows(data.rows);
        setFormCargo(data.formCargo || '');
        setFormWeight(data.formWeight || '');
        setFormBoxQty(data.formBoxQty || '');
        setFormDate(data.formDate || '');
        setFormRecipient(data.formRecipient || 'SEOUL');
      }
      setMerges(data.merges || {});
      setAligns(data.aligns || {});
      setBorders(data.borders || {});
      setUndoStack(rest);
    } catch (e) { console.error('Undo failed', e); }
  }, [undoStack, activeInvoice, isEditingCompleted]);

  const saveInvoices = (items: InvoiceItem[], updatedDoc?: InvoiceItem) => {
    setInvoices(items);
    localStorage.setItem('ajin_invoices', JSON.stringify(items));
    
    // 개별 문서 저장 (트래픽 절감)
    if (updatedDoc) {
      saveSingleDoc('invoices', updatedDoc);
    }
    
    
  };

  const updateRowField = useCallback((rowId: string, field: keyof InvoiceRow, value: any) => {
    let processedValue = value;
    if (field === 'qty' || field === 'qtyExtra') {
      processedValue = formatNumberWithCommas(value);
    }
    if (!activeInvoice) {
      setFormRows(prev => prev.map(row => row.id === rowId ? { ...row, [field]: processedValue } : row));
    } else if (isEditingCompleted) {
      setActiveInvoice(prev => {
        if (!prev) return prev;
        const updatedRows = prev.rows.map(row =>
          row.id === rowId ? { ...row, [field]: processedValue } as InvoiceRow : row
        );
        return { ...prev, rows: updatedRows };
      });
    } else {
      const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
      const updatedList = currentFullList.map((inv: InvoiceItem) => {
        if (inv.id === activeInvoice.id) {
          const updatedRows = inv.rows.map(row => {
            if (row.id === rowId) {
              return { 
                ...row, 
                [field]: processedValue, 
                modLog: { userId: currentUser.initials, timestamp: getCurrentAmPmTime(), type: 'EDIT' as const } 
              } as InvoiceRow;
            }
            return row;
          });
          return { ...inv, rows: updatedRows } as InvoiceItem;
        }
        return inv;
      });
      localStorage.setItem('ajin_invoices', JSON.stringify(updatedList));
      setInvoices(updatedList);
      const currentActive = updatedList.find((i: InvoiceItem) => i.id === activeInvoice.id);
      if (currentActive) setActiveInvoice(currentActive);
      
    }
  }, [currentUser, activeInvoice, isEditingCompleted]);

  const handleBorderApply = useCallback((target: 'outer' | 'inner', style: string) => {
    if (!selection) return;
    takeSnapshot();
    const { sR, sC, eR, eC } = selection;
    const minR = Math.min(sR, eR), maxR = Math.max(sR, eR);
    const minC = Math.min(sC, eC), maxC = Math.max(sC, eC);
    const newBorders = { ...borders };

    const setBorder = (r: number, c: number, side: 't' | 'b' | 'l' | 'r', s: string) => {
      const key = `${r}-${c}`;
      if (!newBorders[key]) newBorders[key] = {};
      newBorders[key] = { ...newBorders[key], [side]: s };
    };

    if (target === 'outer') {
      for (let c = minC; c <= maxC; c++) { setBorder(minR, c, 't', style); setBorder(maxR, c, 'b', style); }
      for (let r = minR; r <= maxR; r++) { setBorder(r, minC, 'l', style); setBorder(r, maxC, 'r', style); }
    } else {
      for (let r = minR; r < maxR; r++) {
        for (let c = minC; c <= maxC; c++) { setBorder(r, c, 'b', style); setBorder(r + 1, c, 't', style); }
      }
      for (let c = minC; c < maxC; c++) {
        for (let r = minR; r <= maxR; r++) { setBorder(r, c, 'r', style); setBorder(r, c + 1, 'l', style); }
      }
    }
    setBorders(newBorders);
    if (activeInvoice) {
      if (isEditingCompleted) {
        setActiveInvoice(prev => prev ? { ...prev, borders: newBorders } : prev);
      } else {
        const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
        let updatedDoc: InvoiceItem | undefined;
        const updated = currentFullList.map((inv: InvoiceItem) => {
          if (inv.id === activeInvoice.id) {
            updatedDoc = { ...inv, borders: newBorders };
            return updatedDoc;
          }
          return inv;
        });
        saveInvoices(updated, updatedDoc);
        if (updatedDoc) setActiveInvoice(updatedDoc);
      }
    }
  }, [selection, borders, takeSnapshot, activeInvoice, isEditingCompleted]);

  const handlePaste = (e: React.ClipboardEvent, startRowIdx: number, startColIdx: number) => {
    const pasteData = e.clipboardData.getData('text');
    if (!pasteData.includes('\t') && !pasteData.includes('\n')) return;
    e.preventDefault();
    takeSnapshot();
    const lines = pasteData.split(/\r?\n/).filter(line => line.length > 0);
    const grid = lines.map(row => row.split('\t'));
    const fields: (keyof InvoiceRow)[] = ['model', 'drawingNo', 'itemName', 'qty', 'qtyExtra', 'completionExtra', 'completionStatus', 'remarks'];

    if (activeInvoice && isEditingCompleted) {
      setActiveInvoice(prev => {
        if (!prev) return prev;
        let newRows = [...prev.rows];
        grid.forEach((pRow, rOffset) => {
          const rIdx = startRowIdx + rOffset;
          if (!newRows[rIdx]) newRows[rIdx] = { id: Math.random().toString(36).substr(2, 9), model: '', drawingNo: '', itemName: '', qty: '', qtyExtra: '', completionExtra: '', completionStatus: '', remarks: '' };
          pRow.forEach((pCell, cOffset) => {
            const cIdx = startColIdx + cOffset;
            if (cIdx < fields.length) {
              const field = fields[cIdx];
              let val = pCell;
              if (field === 'qty' || field === 'qtyExtra') {
                val = formatNumberWithCommas(pCell);
              }
              newRows[rIdx] = { ...newRows[rIdx], [field]: val } as InvoiceRow;
            }
          });
        });
        return { ...prev, rows: newRows };
      });
    } else if (activeInvoice) {
      const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
      const updatedList = currentFullList.map((inv: InvoiceItem) => {
        if (inv.id === activeInvoice.id) {
          let newRows = [...inv.rows];
          grid.forEach((pRow, rOffset) => {
            const rIdx = startRowIdx + rOffset;
            if (!newRows[rIdx]) newRows[rIdx] = { id: Math.random().toString(36).substr(2, 9), model: '', drawingNo: '', itemName: '', qty: '', qtyExtra: '', completionExtra: '', completionStatus: '', remarks: '' };
            pRow.forEach((pCell, cOffset) => {
              const cIdx = startColIdx + cOffset;
              if (cIdx < fields.length) {
                const field = fields[cIdx];
                let val = pCell;
                if (field === 'qty' || field === 'qtyExtra') {
                  val = formatNumberWithCommas(pCell);
                }
                newRows[rIdx] = { ...newRows[rIdx], [field]: val, modLog: { userId: currentUser.initials, timestamp: getCurrentAmPmTime(), type: 'EDIT' as const } } as InvoiceRow;
              }
            });
          });
          return { ...inv, rows: newRows } as InvoiceItem;
        }
        return inv;
      });
      localStorage.setItem('ajin_invoices', JSON.stringify(updatedList));
      setInvoices(updatedList);
      const current = updatedList.find((i: InvoiceItem) => i.id === activeInvoice.id);
      if (current) setActiveInvoice(current);
      
    } else {
      setFormRows(prev => {
        let newRows = [...prev];
        grid.forEach((pRow, rOffset) => {
          const rIdx = startRowIdx + rOffset;
          if (!newRows[rIdx]) newRows[rIdx] = { id: Math.random().toString(36).substr(2, 9), model: '', drawingNo: '', itemName: '', qty: '', qtyExtra: '', completionExtra: '', completionStatus: '', remarks: '' };
          pRow.forEach((pCell, cOffset) => {
            const cIdx = startColIdx + cOffset;
            if (cIdx < fields.length) {
              const field = fields[cIdx];
              let val = pCell;
              if (field === 'qty' || field === 'qtyExtra') {
                val = formatNumberWithCommas(pCell);
              }
              newRows[rIdx] = { ...newRows[rIdx], [field]: val } as InvoiceRow;
            }
          });
        });
        return newRows;
      });
    }
  };

  const handleRowKeyDown = (e: React.KeyboardEvent, rowIdx: number, colIdx: number) => {
    const validCols = [0, 1, 2, 3, 4, 5, 6, 7];
    const currentIndex = validCols.indexOf(colIdx);
    
    const targetEl = e.currentTarget as HTMLTextAreaElement | HTMLInputElement;
    const hasText = targetEl && targetEl.value && targetEl.value.length > 0;
    
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (currentIndex < validCols.length - 1) {
        const nextCol = validCols[currentIndex + 1];
        (document.querySelector(`[data-row="${rowIdx}"][data-col="${nextCol}"]`) as HTMLTextAreaElement)?.focus();
      } else {
        const nextRowIdx = rowIdx + 1;
        const targetRows = activeInvoice ? activeInvoice.rows : formRows;
        if (nextRowIdx >= targetRows.length) {
          const newRow = { id: Math.random().toString(36).substr(2, 9), model: '', drawingNo: '', itemName: '', qty: '', qtyExtra: '', completionExtra: '', completionStatus: '', remarks: '' };
          if (!activeInvoice) {
            takeSnapshot();
            setFormRows(prev => [...prev, newRow]);
          } else if (isEditingCompleted) {
            takeSnapshot();
            setActiveInvoice(prev => prev ? { ...prev, rows: [...prev.rows, newRow] } : prev);
          } else {
            takeSnapshot();
            const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
            const updated = currentFullList.map((inv: InvoiceItem) => inv.id === activeInvoice.id ? { ...inv, rows: [...inv.rows, newRow] } : inv);
            localStorage.setItem('ajin_invoices', JSON.stringify(updated));
            setInvoices(updated);
            const current = updated.find((i: InvoiceItem) => i.id === activeInvoice.id);
            if (current) setActiveInvoice(current);
            
          }
          setTimeout(() => (document.querySelector(`[data-row="${nextRowIdx}"][data-col="0"]`) as HTMLTextAreaElement)?.focus(), 50);
        } else {
          (document.querySelector(`[data-row="${nextRowIdx}"][data-col="0"]`) as HTMLTextAreaElement)?.focus();
        }
      }
    } else if (['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) {
      if (hasText && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        return;
      }
      
      e.preventDefault();
      let nR = rowIdx, nC = colIdx;
      if (e.key === 'ArrowDown') nR++;
      else if (e.key === 'ArrowUp') nR--;
      else if (e.key === 'ArrowRight') nC = currentIndex < validCols.length - 1 ? validCols[currentIndex + 1] : colIdx;
      else if (e.key === 'ArrowLeft') nC = currentIndex > 0 ? validCols[currentIndex - 1] : colIdx;
      
      const target = document.querySelector(`[data-row="${nR}"][data-col="${nC}"]`) as HTMLTextAreaElement;
      if (target) {
        target.focus();
        setSelection({ sR: nR, sC: nC, eR: nR, eC: nC });
      }
    }
  };

  const handleMerge = useCallback(() => {
    if (!selection) return;
    const { sR, sC, eR, eC } = selection;
    const minR = Math.min(sR, eR), maxR = Math.max(sR, eR);
    const minC = Math.min(sC, eC), maxC = Math.max(sC, eC);
    if (minR === maxR && minC === maxC) return;
    takeSnapshot();
    const newMerges = { ...merges };
    const rowSpan = maxR - minR + 1;
    const colSpan = maxC - minC + 1;
    for (let r = minR; r <= maxR; r++) { for (let c = minC; c <= maxC; c++) { delete newMerges[`${r}-${c}`]; } }
    newMerges[`${minR}-${minC}`] = { rS: rowSpan, cS: colSpan };
    setMerges(newMerges);
    if (activeInvoice) {
      if (isEditingCompleted) {
        setActiveInvoice(prev => prev ? { ...prev, merges: newMerges } : prev);
      } else {
        const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
        let updatedDoc: InvoiceItem | undefined;
        const updated = currentFullList.map((inv: InvoiceItem) => {
          if (inv.id === activeInvoice.id) {
            updatedDoc = { ...inv, merges: newMerges };
            return updatedDoc;
          }
          return inv;
        });
        saveInvoices(updated, updatedDoc);
        if (updatedDoc) setActiveInvoice(updatedDoc);
      }
    }
    setSelection(null);
  }, [selection, merges, takeSnapshot, activeInvoice, isEditingCompleted]);

  const handleUnmerge = useCallback(() => {
    if (!selection) return;
    const { sR, sC, eR, eC } = selection;
    const minR = Math.min(sR, eR), maxR = Math.max(sR, eR);
    const minC = Math.min(sC, eC), maxC = Math.max(sC, eC);
    takeSnapshot();
    const newMerges = { ...merges };
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        delete newMerges[`${r}-${c}`];
      }
    }
    setMerges(newMerges);
    if (activeInvoice) {
      if (isEditingCompleted) {
        setActiveInvoice(prev => prev ? { ...prev, merges: newMerges } : prev);
      } else {
        const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
        let updatedDoc: InvoiceItem | undefined;
        const updated = currentFullList.map((inv: InvoiceItem) => {
          if (inv.id === activeInvoice.id) {
            updatedDoc = { ...inv, merges: newMerges };
            return updatedDoc;
          }
          return inv;
        });
        saveInvoices(updated, updatedDoc);
        if (updatedDoc) setActiveInvoice(updatedDoc);
      }
    }
    setSelection(null);
  }, [selection, merges, takeSnapshot, activeInvoice, isEditingCompleted]);

  const handleAlign = useCallback((align: 'left' | 'center' | 'right') => {
    if (!selection) return;
    const { sR, sC, eR, eC } = selection;
    const minR = Math.min(sR, eR), maxR = Math.max(sR, eR);
    const minC = Math.min(sC, eC), maxC = Math.max(sC, eC);
    takeSnapshot();
    const newAligns = { ...aligns };
    for (let r = minR; r <= maxR; r++) { for (let c = minC; c <= maxC; c++) { newAligns[`${r}-${c}`] = align; } }
    setAligns(newAligns);
    if (activeInvoice) {
      if (isEditingCompleted) {
        setActiveInvoice(prev => prev ? { ...prev, aligns: newAligns } : prev);
      } else {
        const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
        let updatedDoc: InvoiceItem | undefined;
        const updated = currentFullList.map((inv: InvoiceItem) => {
          if (inv.id === activeInvoice.id) {
            updatedDoc = { ...inv, aligns: newAligns };
            return updatedDoc;
          }
          return inv;
        });
        saveInvoices(updated, updatedDoc);
        if (updatedDoc) setActiveInvoice(updatedDoc);
      }
    }
  }, [selection, aligns, takeSnapshot, activeInvoice, isEditingCompleted]);

  const handleClearSelectionText = useCallback(() => {
    if (!selection) return;
    const { sR, sC, eR, eC } = selection;
    const minR = Math.min(sR, eR), maxR = Math.max(sR, eR);
    const minC = Math.min(sC, eC), maxC = Math.max(sC, eC);
    const fields: (keyof InvoiceRow)[] = ['model', 'drawingNo', 'itemName', 'qty', 'qtyExtra', 'completionExtra', 'completionStatus', 'remarks'];
    
    takeSnapshot();
    if (!activeInvoice) {
      setFormRows(prev => {
        const next = [...prev];
        for (let r = minR; r <= maxR; r++) {
          if (!next[r]) continue;
          for (let c = minC; c <= maxC; c++) {
            if (c < fields.length) next[r] = { ...next[r], [fields[c]]: '' };
          }
        }
        return next;
      });
    } else if (isEditingCompleted) {
      setActiveInvoice(prev => {
        if (!prev) return prev;
        const nextRows = [...prev.rows];
        for (let r = minR; r <= maxR; r++) {
          if (!nextRows[r]) continue;
          for (let c = minC; c <= maxC; c++) {
            if (c < fields.length) nextRows[r] = { ...nextRows[r], [fields[c]]: '' };
          }
        }
        return { ...prev, rows: nextRows };
      });
    } else {
      const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
      const updatedList = currentFullList.map((inv: InvoiceItem) => {
        if (inv.id === activeInvoice.id) {
          const nextRows = [...inv.rows];
          for (let r = minR; r <= maxR; r++) {
            if (!nextRows[r]) continue;
            for (let c = minC; c <= maxC; c++) {
              if (c < fields.length) nextRows[r] = { ...nextRows[r], [fields[c]]: '', modLog: { userId: currentUser.initials, timestamp: getCurrentAmPmTime(), type: 'EDIT' as const } };
            }
          }
          return { ...inv, rows: nextRows };
        }
        return inv;
      });
      localStorage.setItem('ajin_invoices', JSON.stringify(updatedList));
      setInvoices(updatedList);
      const nextActive = updatedList.find((i: InvoiceItem) => i.id === activeInvoice.id);
      if (nextActive) setActiveInvoice(nextActive);
      
    }
    setSelection(null);
  }, [selection, activeInvoice, takeSnapshot, currentUser.initials, isEditingCompleted]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      const isInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      const isMultiCell = !!selection && (selection.sR !== selection.eR || selection.sC !== selection.eC);

      if (e.key === 'F4' && (sub === InvoiceSubCategory.CREATE || activeInvoice)) { e.preventDefault(); handleMerge(); }
      if (e.key === 'Delete' && (sub === InvoiceSubCategory.CREATE || activeInvoice) && selection && (!isInputFocused || isMultiCell)) { e.preventDefault(); handleClearSelectionText(); }

      if (!isInputFocused && selection) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          let { sR, sC } = selection;
          const validCols = [0, 1, 2, 3, 4, 5, 6, 7];
          const currentIndex = validCols.indexOf(sC);
          const targetRows = activeInvoice ? activeInvoice.rows : formRows;

          if (targetRows && targetRows.length > 0) {
            if (e.key === 'ArrowDown') {
              sR = Math.min(targetRows.length - 1, sR + 1);
            } else if (e.key === 'ArrowUp') {
              sR = Math.max(0, sR - 1);
            } else if (e.key === 'ArrowRight') {
              if (currentIndex < validCols.length - 1) {
                sC = validCols[currentIndex + 1];
              }
            } else if (e.key === 'ArrowLeft') {
              if (currentIndex > 0) {
                sC = validCols[currentIndex - 1];
              }
            }
            setSelection({ sR, sC, eR: sR, eC: sC });
          }
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleMerge, handleClearSelectionText, sub, activeInvoice, selection, formRows]);

  const isCellSelected = (r: number, c: number) => {
    if (!selection) return false;
    const { sR, sC, eR, eC } = selection;
    const minR = Math.min(sR, eR), maxR = Math.max(sR, eR), minC = Math.min(sC, eC), maxC = Math.max(sC, eC);
    return r >= minR && r <= maxR && c >= minC && c <= maxC;
  };

  const handleCellMouseDown = (r: number, c: number) => { setSelection({ sR: r, sC: c, eR: r, eC: c }); setIsDragging(true); };
  const handleCellMouseEnter = (r: number, c: number) => {
    if (isDragging && selection) {
      if (r !== selection.sR || c !== selection.sC) {
        window.getSelection()?.removeAllRanges();
      }
      setSelection({ ...selection, eR: r, eC: c });
    }
  };
  const handleMouseUp = () => setIsDragging(false);

  useEffect(() => {
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  const handleInsertRow = (idx: number) => {
    takeSnapshot();
    const newRow = { id: Math.random().toString(36).substr(2, 9), model: '', drawingNo: '', itemName: '', qty: '', qtyExtra: '', completionExtra: '', completionStatus: '', remarks: '' };
    if (!activeInvoice) {
      const updated = [...formRows];
      updated.splice(idx + 1, 0, newRow);
      setFormRows(updated);
    } else if (isEditingCompleted) {
      setActiveInvoice(prev => {
        if (!prev) return prev;
        const updatedRows = [...prev.rows];
        updatedRows.splice(idx + 1, 0, newRow);
        return { ...prev, rows: updatedRows };
      });
    } else {
      const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
      const updated = currentFullList.map((inv: InvoiceItem) => {
        if (inv.id === activeInvoice.id) {
          const updatedRows = [...inv.rows];
          updatedRows.splice(idx + 1, 0, newRow);
          return { ...inv, rows: updatedRows };
        }
        return inv;
      });
      localStorage.setItem('ajin_invoices', JSON.stringify(updated));
      setInvoices(updated);
      const current = updated.find((i: InvoiceItem) => i.id === activeInvoice.id);
      if (current) setActiveInvoice(current);
      
    }
  };

  const handleDeleteTableRow = (idx: number) => {
    const targetRows = activeInvoice ? activeInvoice.rows : formRows;
    if (targetRows.length <= 1) return;
    takeSnapshot();
    if (!activeInvoice) {
      setFormRows(prev => prev.filter((_, i) => i !== idx));
    } else if (isEditingCompleted) {
      setActiveInvoice(prev => prev ? { ...prev, rows: prev.rows.filter((_, i) => i !== idx) } : prev);
    } else {
      const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
      const updated = currentFullList.map((inv: InvoiceItem) => {
        if (inv.id === activeInvoice.id) {
          return { ...inv, rows: inv.rows.filter((_, i) => i !== idx) };
        }
        return inv;
      });
      localStorage.setItem('ajin_invoices', JSON.stringify(updated));
      setInvoices(updated);
      const current = updated.find((i: InvoiceItem) => i.id === activeInvoice.id);
      if (current) setActiveInvoice(current);
      
    }
  };

  const handleAllQtyConfirm = () => {
    if (!activeInvoice || sub === InvoiceSubCategory.CREATE || activeInvoice.isTemporary) return;
    const activeRows = activeInvoice.rows.filter(r => !r.isDeleted && (r.model?.trim() || r.itemName?.trim()));
    if (activeRows.length === 0) return;

    setModal({
      type: 'ADD_ROW_CONFIRM', message: isEn ? 'Have you verified the quantities of all items?' : '모든 품목의 수량을 확인하셨습니까?',
      onConfirm: () => {
        const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
        let allConfirmed = false;
        let updatedDocForCloud: InvoiceItem | null = null;
        let finalUpdated = currentFullList.map((inv: InvoiceItem) => {
          if (inv.id === activeInvoice.id) {
            const updatedRows = inv.rows.map(row => 
              (!row.isDeleted && (row.model?.trim() || row.itemName?.trim()) && !row.qtyConfirm)
                ? { ...row, qtyConfirm: { userId: currentUser.initials, timestamp: getCurrentAmPmTime() } }
                : row
            ) as InvoiceRow[];
            const currentActiveRows = updatedRows.filter(r => !r.isDeleted && (r.model?.trim() || r.itemName?.trim()));
            allConfirmed = currentActiveRows.length > 0 && currentActiveRows.every(r => !!r.qtyConfirm);
            
            const updatedDoc = { 
              ...inv, 
              rows: updatedRows, 
              status: allConfirmed ? '결재완료' : (inv.status || '결재대기'),
              stamps: allConfirmed ? { ...inv.stamps, final: { userId: currentUser.initials, timestamp: getCurrentAmPmTime() } } : inv.stamps 
            } as InvoiceItem;
            
            if (allConfirmed) {
              updatedDocForCloud = updatedDoc;
            }
            return updatedDoc;
          }
          return inv;
        });
        localStorage.setItem('ajin_invoices', JSON.stringify(finalUpdated));
        setInvoices(finalUpdated);
        
        if (updatedDocForCloud) {
          saveSingleDoc('invoices', updatedDocForCloud);
        }

        if (allConfirmed) {
          setModal({ type: 'ALERT', message: isEn ? 'All items confirmed and archived to the destination folder.' : '모든 확인이 완료되어 해당 수신처 폴더로 저장(분류)되었습니다.', onConfirm: () => { setModal(null); setActiveInvoice(null); } });
        } else {
          const currentActive = finalUpdated.find((i: InvoiceItem) => i.id === activeInvoice.id);
          if (currentActive) setActiveInvoice(currentActive);
          setModal(null);
        }
       
      }
    });
  };

  const handleStartEditCompleted = () => {
    if (!activeInvoice || activeInvoice.isTemporary) return;
    const snapshot: InvoiceItem = JSON.parse(JSON.stringify(activeInvoice));
    setEditOriginalInvoice(snapshot);
    setFormDate(activeInvoice.date || '');
    setFormRecipient(activeInvoice.recipient || 'SEOUL');
    setFormCargo(activeInvoice.cargoInfo || '');
    setFormWeight(activeInvoice.weight || '');
    setFormBoxQty(activeInvoice.boxQty || '');
    setMerges(activeInvoice.merges || {});
    setAligns(activeInvoice.aligns || {});
    setBorders(activeInvoice.borders || {});
    setUndoStack([]);
    setSelection(null);
    setIsEditingCompleted(true);
  };

  const handleCancelEditCompleted = () => {
    if (editOriginalInvoice) {
      setActiveInvoice(editOriginalInvoice);
      setFormDate(editOriginalInvoice.date || '');
      setFormRecipient(editOriginalInvoice.recipient || 'SEOUL');
      setFormCargo(editOriginalInvoice.cargoInfo || '');
      setFormWeight(editOriginalInvoice.weight || '');
      setFormBoxQty(editOriginalInvoice.boxQty || '');
      setMerges(editOriginalInvoice.merges || {});
      setAligns(editOriginalInvoice.aligns || {});
      setBorders(editOriginalInvoice.borders || {});
    }
    setIsEditingCompleted(false);
    setEditOriginalInvoice(null);
    setUndoStack([]);
    setSelection(null);
  };

  const handleSaveEditCompleted = () => {
    if (!activeInvoice || !editOriginalInvoice) return;
    const validRows = activeInvoice.rows.filter(r => !r.isDeleted && (r.model?.trim() || r.itemName?.trim()));
    if (validRows.length === 0) {
      setModal({ type: 'ALERT', message: isEn ? 'No item entries found.' : '입력된 내용이 없습니다.' });
      return;
    }

    const nowIso = getCurrentAmPmTime();
    const changes: InvoiceEditChange[] = [];

    // 1. Compare header fields
    const headerDefs: { key: 'date' | 'cargoInfo' | 'recipient' | 'weight' | 'boxQty'; val: string; orig: string; ko: string; en: string }[] = [
      { key: 'date', val: formDate, orig: editOriginalInvoice.date || '', ko: '날짜', en: 'Date' },
      { key: 'cargoInfo', val: formCargo, orig: editOriginalInvoice.cargoInfo || '', ko: '화물발송', en: 'Cargo' },
      { key: 'recipient', val: formRecipient, orig: editOriginalInvoice.recipient || '', ko: '수신처', en: 'Recipient' },
      { key: 'weight', val: formWeight, orig: editOriginalInvoice.weight || '', ko: '무게(KG)', en: 'Weight (KG)' },
      { key: 'boxQty', val: formBoxQty, orig: editOriginalInvoice.boxQty || '', ko: '수량(BOX)', en: 'Box Qty' },
    ];
    const nextChangedHeaderFields = new Set<string>(editOriginalInvoice.changedHeaderFields || []);
    const nextPrevHeaderValues: Record<string, string> = { ...(editOriginalInvoice.prevHeaderValues || {}) };
    const formatHeaderVal = (k: string, v: string) => (k === 'recipient' ? getLocationLabel(v) : v);

    headerDefs.forEach(h => {
      if (String(h.val || '').trim() !== String(h.orig || '').trim()) {
        nextChangedHeaderFields.add(h.key);
        nextPrevHeaderValues[h.key] = formatHeaderVal(h.key, String(h.orig || ''));
        changes.push({
          target: isEn ? 'Header' : '기본정보',
          field: isEn ? h.en : h.ko,
          before: formatHeaderVal(h.key, String(h.orig || '')),
          after: formatHeaderVal(h.key, String(h.val || '')),
        });
      }
    });

    // 2. Compare table rows
    const rowFieldDefs: { key: keyof InvoiceRow; ko: string; en: string }[] = [
      { key: 'model', ko: '기종', en: 'Model' },
      { key: 'drawingNo', ko: '도번', en: 'Drawing No.' },
      { key: 'itemName', ko: '품목', en: 'Item Name' },
      { key: 'qty', ko: '수량', en: 'Qty' },
      { key: 'qtyExtra', ko: '수량(비고)', en: 'Qty Extra' },
      { key: 'completionExtra', ko: '완료(보조)', en: 'Comp Extra' },
      { key: 'completionStatus', ko: '완료', en: 'Completion' },
      { key: 'remarks', ko: '비고', en: 'Remarks' },
    ];

    const updatedRows: InvoiceRow[] = activeInvoice.rows.map((row, idx) => {
      const origRow = editOriginalInvoice.rows.find(r => r.id === row.id);
      const nextChanged = new Set<string>(row.changedFields || []);
      const nextPrev: Record<string, string> = { ...(row.prevValues || {}) };
      let rowEditedNow = false;
      const rowTargetLabel = `${row.model || origRow?.model || ''} ${row.itemName || origRow?.itemName || ''}`.trim() || (isEn ? `Row ${idx + 1}` : `${idx + 1}행`);

      if (!origRow) {
        const addedSummaryParts: string[] = [];
        rowFieldDefs.forEach(f => {
          const curStr = String((row as any)[f.key] || '').trim();
          if (curStr !== '') {
            nextChanged.add(f.key as string);
            nextPrev[f.key as string] = '';
            rowEditedNow = true;
            addedSummaryParts.push(`${isEn ? f.en : f.ko}: ${curStr}`);
          }
        });
        if (rowEditedNow) {
          changes.push({
            target: rowTargetLabel,
            field: isEn ? 'Added Row' : '행 추가',
            before: '',
            after: addedSummaryParts.join(', '),
          });
        }
      } else {
        rowFieldDefs.forEach(f => {
          const curVal = String((row as any)[f.key] || '');
          const origVal = String((origRow as any)[f.key] || '');
          if (curVal.trim() !== origVal.trim()) {
            nextChanged.add(f.key as string);
            nextPrev[f.key as string] = origVal;
            rowEditedNow = true;
            changes.push({
              target: rowTargetLabel,
              field: isEn ? f.en : f.ko,
              before: origVal,
              after: curVal,
            });
          }
        });
      }

      if (!rowEditedNow) return row;
      return {
        ...row,
        changedFields: Array.from(nextChanged),
        prevValues: nextPrev,
        modLog: { userId: currentUser.initials, timestamp: nowIso, type: 'EDIT' as const },
      };
    });

    // 3. Detect deleted rows
    editOriginalInvoice.rows.forEach((origRow, idx) => {
      const stillExists = activeInvoice.rows.some(r => r.id === origRow.id);
      if (!stillExists) {
        const hadContent = rowFieldDefs.some(f => String((origRow as any)[f.key] || '').trim() !== '');
        if (hadContent) {
          const delSummary = rowFieldDefs
            .map(f => {
              const v = String((origRow as any)[f.key] || '').trim();
              return v ? `${isEn ? f.en : f.ko}: ${v}` : '';
            })
            .filter(Boolean)
            .join(', ');
          changes.push({
            target: `${origRow.model || ''} ${origRow.itemName || ''}`.trim() || (isEn ? `Row ${idx + 1}` : `${idx + 1}행`),
            field: isEn ? 'Deleted Row' : '행 삭제',
            before: delSummary,
            after: isEn ? '(Deleted)' : '(삭제됨)',
          });
        }
      }
    });

    const layoutChanged =
      JSON.stringify(merges) !== JSON.stringify(editOriginalInvoice.merges || {}) ||
      JSON.stringify(aligns) !== JSON.stringify(editOriginalInvoice.aligns || {}) ||
      JSON.stringify(borders) !== JSON.stringify(editOriginalInvoice.borders || {});

    if (changes.length === 0 && !layoutChanged) {
      setIsEditingCompleted(false);
      setEditOriginalInvoice(null);
      setUndoStack([]);
      setSelection(null);
      return;
    }

    const firstRow = validRows[0];
    const newTitle = `${firstRow.model} ${firstRow.itemName}`.trim() || activeInvoice.title || '무제 송장';
    const nextHistory: InvoiceEditHistoryEntry[] = [
      ...(editOriginalInvoice.editHistory || []),
      ...(changes.length > 0 ? [{ userId: currentUser.initials, timestamp: nowIso, changes }] : []),
    ];

    const updatedDoc: InvoiceItem = {
      ...activeInvoice,
      title: newTitle,
      date: formDate,
      recipient: formRecipient,
      cargoInfo: formCargo,
      weight: formWeight,
      boxQty: formBoxQty,
      rows: updatedRows,
      merges,
      aligns,
      borders,
      changedHeaderFields: Array.from(nextChangedHeaderFields),
      prevHeaderValues: nextPrevHeaderValues,
      lastModifiedBy: currentUser.initials,
      lastModifiedAt: nowIso,
      editHistory: nextHistory,
    };

    const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
    const updatedList = currentFullList.map((inv: InvoiceItem) => inv.id === updatedDoc.id ? updatedDoc : inv);
    saveInvoices(updatedList, updatedDoc);
    setActiveInvoice(updatedDoc);
    setIsEditingCompleted(false);
    setEditOriginalInvoice(null);
    setUndoStack([]);
    setSelection(null);
    setModal({ type: 'ALERT', message: isEn ? 'Invoice modifications have been saved.' : '송장 수정이 완료되었습니다.' });
  };

  const handleCreateSubmit = (isTemp: boolean = false) => {
    const validRows = (activeInvoice ? activeInvoice.rows : formRows).filter(r => !r.isDeleted && (r.model.trim() || r.itemName.trim()));
    if (validRows.length === 0) { setModal({ type: 'ALERT', message: isEn ? 'No item entries found.' : '입력된 내용이 없습니다.' }); return; }
    const firstRow = validRows[0];
    const newTitle = `${firstRow.model} ${firstRow.itemName}`.trim() || '무제 송장';
    
    if (activeInvoice) {
      const currentFullList = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
      let updatedDoc: InvoiceItem | undefined;
      const updated = currentFullList.map((inv: InvoiceItem) => {
        if (inv.id === activeInvoice.id) {
          updatedDoc = {
            ...inv, title: newTitle, date: formDate, recipient: formRecipient, cargoInfo: formCargo, 
            rows: isTemp ? activeInvoice.rows : validRows, 
            weight: formWeight, boxQty: formBoxQty, isTemporary: isTemp,
            status: isTemp ? '임시저장' : '결재대기',
            merges: merges, aligns: aligns, borders: borders,
            stamps: { ...inv.stamps, writer: { userId: currentUser.initials, timestamp: getCurrentAmPmTime() } }
          };
          return updatedDoc;
        }
        return inv;
      });
      saveInvoices(updated, updatedDoc);
    } else {
      const newInvoice: InvoiceItem = {
        id: `INV-${Date.now()}`, title: newTitle, date: formDate, recipient: formRecipient, cargoInfo: formCargo, 
        rows: isTemp ? formRows : validRows, 
        weight: formWeight, boxQty: formBoxQty, authorId: currentUser.initials, createdAt: new Date().toISOString(), merges: merges, aligns: aligns, borders: borders, isTemporary: isTemp,
        status: isTemp ? '임시저장' : '결재대기',
        stamps: { writer: { userId: currentUser.initials, timestamp: getCurrentAmPmTime() } }
      };
      saveInvoices([newInvoice, ...invoices], newInvoice);
    }

    setFormRows(createInitialRows(10)); setFormCargo(''); setFormWeight(''); setFormBoxQty(''); setFormDate(new Date().toLocaleDateString('ko-KR')); setMerges({}); setAligns({}); setBorders({}); setUndoStack([]); setSelection(null); setModal(null);
    alert(isTemp ? (isEn ? 'Saved as temporary draft.' : '임시 저장이 완료되었습니다.') : (isEn ? 'Invoice submitted successfully.' : '송장 작성이 완료되었습니다.'));
    setView({ type: 'INVOICE', sub: isTemp ? InvoiceSubCategory.TEMPORARY : InvoiceSubCategory.COMPLETED }); 
  };

  const handleFileDelete = async (invoiceId: string) => {
    const itemToDelete = invoices.find(inv => inv.id === invoiceId);
    const isAuthor = itemToDelete && itemToDelete.isTemporary && (itemToDelete.authorId || '').toUpperCase() === (currentUser?.initials || '').toUpperCase();
    if (!isMaster && !isAuthor) return;
    
    if (!confirm(isEn ? 'Are you sure you want to delete? Deleted items move to Trash.' : '정말로 삭제하시겠습니까? 삭제된 문서는 휴지통으로 이동합니다.')) return;

    try {
      await deleteSingleDoc('invoices', invoiceId, itemToDelete);
      const filtered = invoices.filter(inv => inv.id !== invoiceId);
      saveInvoices(filtered); 
      setModal(null); setActiveInvoice(null);
      alert(isEn ? 'Moved to Trash.' : '삭제되어 휴지통으로 이동했습니다.');
    } catch (e) {
      console.error('[Delete Failed]', e);
    }
  };

  // Add helper function to get color for specific locations
  const getLocationColor = (location: 'SEOUL' | 'DAECHEON' | 'VIETNAM') => {
    switch(location) {
      case 'SEOUL': return { bg: 'bg-blue-50', text: 'text-blue-500', groupHover: 'group-hover:bg-blue-100' };
      case 'DAECHEON': return { bg: 'bg-emerald-50', text: 'text-emerald-500', groupHover: 'group-hover:bg-emerald-100' };
      case 'VIETNAM': return { bg: 'bg-amber-50', text: 'text-amber-500', groupHover: 'group-hover:bg-amber-100' };
      default: return { bg: 'bg-slate-50', text: 'text-slate-500', groupHover: 'group-hover:bg-slate-100' };
    }
  };

  // Add function to handle document printing for invoices
  const handlePrint = () => {
    const printContent = document.querySelector('.document-print-content')?.innerHTML;
    if (!printContent) return;
    const recipientName = activeInvoice?.recipient || formRecipient || '송장';
    const docDate = activeInvoice?.date || formDate || '';
    const filename = `${recipientName}${docDate ? `_${docDate}` : ''}`.replace(/[/\\?%*:|"<>]/g, '-');
    const html = `
      <!DOCTYPE html>
      <html><head><title>${filename}</title><script src="https://cdn.tailwindcss.com"></script><style>body { font-family: 'Gulim', sans-serif; padding: 20px; background: white; } .no-print { display: none !important; } .bg-red-50 { background-color: #fef2f2 !important; } .text-red-600 { color: #dc2626 !important; } .line-through { text-decoration: line-through !important; } table { border-collapse: collapse; width: 100%; border: 1px solid black !important; } th, td { border: 1px solid black !important; padding: 6px; vertical-align: top; } @page { size: A4 portrait; margin: 10mm; } .document-print-content { width: 100% !important; box-shadow: none !important; border: none !important; }</style></head><body><div>${printContent}</div></body></html>
    `;
    printHtmlContent(html, filename);
  };

  const renderInvoiceForm = (isReadOnly: boolean = false, data?: InvoiceItem) => {
    const rows = isReadOnly ? (data?.rows || []) : formRows;
    const isTempDoc = data?.isTemporary;
    const isEditable = !isReadOnly || !!isTempDoc || isEditingCompleted;
    const recipient = isEditable ? formRecipient : data?.recipient;
    const date = isEditable ? formDate : data?.date;
    const cargo = isEditable ? formCargo : data?.cargoInfo;
    const weight = isEditable ? formWeight : data?.weight;
    const boxQty = isEditable ? formBoxQty : data?.boxQty;
    const currentMerges = isReadOnly ? (data?.merges || {}) : merges;
    const currentAligns = isReadOnly ? (data?.aligns || {}) : aligns;
    const currentBorders = isReadOnly ? (data?.borders || {}) : borders;
    const stamps = data?.stamps;
    const canUseCellTools = !isReadOnly || !!isTempDoc || isEditingCompleted || !stamps?.final;

    const getHeaderChangeInfo = (hKey: 'date' | 'cargoInfo' | 'recipient' | 'weight' | 'boxQty', currentRawVal: any) => {
      let isChanged = !!data?.changedHeaderFields?.includes(hKey);
      let prevVal: string | undefined = data?.prevHeaderValues?.[hKey];
      if (isEditingCompleted && editOriginalInvoice) {
        const origRawVal = (editOriginalInvoice as any)[hKey] || '';
        if (String(currentRawVal || '').trim() !== String(origRawVal || '').trim()) {
          isChanged = true;
          prevVal = hKey === 'recipient' ? getLocationLabel(String(origRawVal || '')) : String(origRawVal || '');
        }
      }
      return { isChanged, prevVal };
    };

    const dateChange = getHeaderChangeInfo('date', formDate);
    const cargoChange = getHeaderChangeInfo('cargoInfo', formCargo);
    const recipientChange = getHeaderChangeInfo('recipient', formRecipient);
    const weightChange = getHeaderChangeInfo('weight', formWeight);
    const boxQtyChange = getHeaderChangeInfo('boxQty', formBoxQty);

    const renderHeaderTooltip = (info: { isChanged: boolean; prevVal?: string }) => {
      if (!info.isChanged || info.prevVal === undefined) return null;
      return (
        <div className="absolute left-0 bottom-full mb-1 hidden group-hover/hcell:flex flex-col gap-0.5 bg-slate-900 text-white text-[10px] py-1 px-2.5 rounded-lg shadow-xl z-40 pointer-events-none whitespace-nowrap text-left border border-slate-700 no-print">
          <div className="text-[9px] text-slate-200">
            {isEn ? 'Before:' : '수정 전:'}{' '}
            <span className="text-rose-300 line-through">
              {info.prevVal !== '' ? info.prevVal : (isEn ? '(empty)' : '(공란)')}
            </span>
          </div>
        </div>
      );
    };

    const getRowCellChangeInfo = (row: InvoiceRow, field: keyof InvoiceRow) => {
      const fStr = field as string;
      let isChanged = !!row.changedFields?.includes(fStr);
      let prevVal: string | undefined = row.prevValues?.[fStr];
      if (isEditingCompleted && editOriginalInvoice) {
        const origRow = editOriginalInvoice.rows.find(r => r.id === row.id);
        const curStr = String((row as any)[field] || '').trim();
        if (origRow) {
          const origStr = String((origRow as any)[field] || '').trim();
          if (curStr !== origStr) {
            isChanged = true;
            prevVal = String((origRow as any)[field] || '');
          }
        } else if (curStr !== '') {
          isChanged = true;
          prevVal = '';
        }
      }
      return { isChanged, prevVal, modLog: row.modLog };
    };

    const renderCellHoverTooltip = (info: { isChanged: boolean; prevVal?: string; modLog?: InvoiceRow['modLog'] }, isRowDeleted?: boolean) => {
      if (!info.isChanged || isRowDeleted || info.prevVal === undefined) return null;
      return (
        <div className="absolute left-1/2 bottom-full -translate-x-1/2 mb-1 hidden group-hover/cell:flex flex-col gap-0.5 bg-slate-900 text-white text-[10px] py-1.5 px-2.5 rounded-lg shadow-xl z-40 pointer-events-none whitespace-nowrap text-left border border-slate-700 no-print">
          {info.modLog && (
            <div className="flex items-center justify-between gap-2 border-b border-slate-700 pb-0.5 font-bold text-amber-300 text-[9px]">
              <span>{isEn ? `Modified: ${info.modLog.userId}` : `수정: ${info.modLog.userId}`}</span>
              <span className="text-slate-400 font-normal">{formatCompletionDate(info.modLog.timestamp, isVietnam)}</span>
            </div>
          )}
          <div className="text-[9px] text-slate-200">
            {isEn ? 'Before:' : '수정 전:'}{' '}
            <span className="text-rose-300 line-through">
              {info.prevVal !== '' ? info.prevVal : (isEn ? '(empty)' : '(공란)')}
            </span>
          </div>
        </div>
      );
    };

    return (
      <div className={`bg-white border-[1px] border-slate-300 shadow-2xl mx-auto p-4 md:p-12 min-h-[297mm] w-full max-w-[1400px] text-slate-800 font-gulim relative document-print-content text-left overflow-x-auto`}>
        <div className="min-w-[768px] lg:min-w-0">
          <div className="flex justify-between items-start mb-8">
            <div className="text-3xl md:text-5xl font-bold uppercase tracking-widest">송 장</div>
            <div className="text-right">
              <div className="font-bold text-lg md:text-xl mb-1">AJIN PRECISION MFG., INC.</div>
              <div className="text-[9px] md:text-[10px] text-slate-500">#806 Star Valley 99, Digital-ro 9-gil, Geumcheon-Ku, Seoul, Korea</div>
              <div className="text-[9px] md:text-[10px] text-slate-500">TEL : 070-4121-2611</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-8 md:gap-x-12 gap-y-2 mb-6 text-xs md:text-sm">
            <div className="flex border-b border-slate-900 pb-1 items-center relative group/hcell">
              <span className="w-16 font-bold">날짜</span>
              {!isEditable ? <span className={dateChange.isChanged ? 'text-red-600 font-bold' : ''}>{date}</span> : <input type="text" value={date} onChange={(e) => { takeSnapshot(); setFormDate(e.target.value); }} className={`flex-1 bg-transparent outline-none ${dateChange.isChanged ? 'text-red-600 font-bold' : ''}`}/>}
              {renderHeaderTooltip(dateChange)}
            </div>
            <div className="flex flex-col border-b border-slate-900 pb-1 relative group/hcell">
              <div className="flex items-center gap-2">
                <span className="w-16 font-bold whitespace-nowrap">화물발송</span>
                {!isEditable ? <span className={cargoChange.isChanged ? 'text-red-600 font-bold' : ''}>{cargo}</span> : (
                  <div className="flex flex-1 items-center gap-2">
                    <select className="bg-slate-50 border rounded px-1 py-0.5 text-[10px] md:text-xs outline-none w-16 md:w-auto" onChange={(e) => { takeSnapshot(); setFormCargo(e.target.value); }} value={cargoOptions.includes(formCargo) ? formCargo : ''}><option value="">직접</option>{cargoOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}</select>
                    <input type="text" value={formCargo} onChange={(e) => { takeSnapshot(); setFormCargo(e.target.value); }} onFocus={takeSnapshot} placeholder="정보 입력" className={`flex-1 bg-transparent outline-none border-l border-slate-200 pl-2 min-w-0 ${cargoChange.isChanged ? 'text-red-600 font-bold' : ''}`}/>
                  </div>
                )}
              </div>
              {renderHeaderTooltip(cargoChange)}
              {isReadOnly && !isTempDoc && !isEditingCompleted && !stamps?.final && (
                <div className="mt-2 no-print">
                  <button 
                    onClick={handleAllQtyConfirm}
                    className="bg-blue-600 text-white px-4 py-1 rounded-lg text-[10px] font-bold hover:bg-blue-700 transition-all shadow-sm flex items-center gap-1 w-fit"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                    {isEn ? 'Confirm All Quantities' : '수량 확인 완료'}
                  </button>
                </div>
              )}
            </div>
            <div className="flex border-b border-slate-900 pb-1 items-center relative group/hcell">
              <span className="w-16 font-bold">수신처</span>
              {!isEditable ? <span className={`font-bold ${recipientChange.isChanged ? 'text-red-600' : 'text-blue-700'}`}>{recipient === 'SEOUL' ? '서울' : recipient === 'DAECHEON' ? '대천' : '베트남'}</span> : (
                <div className={`flex gap-2 md:gap-4 overflow-x-auto ${recipientChange.isChanged ? 'text-red-600 font-bold' : ''}`}>{['SEOUL', 'DAECHEON', 'VIETNAM'].map(loc => (<label key={loc} className="flex items-center gap-1 cursor-pointer text-[10px] md:text-xs whitespace-nowrap"><input type="radio" checked={formRecipient === loc} onChange={() => { takeSnapshot(); setFormRecipient(loc as any); }}/>{loc === 'SEOUL' ? '서울' : loc === 'DAECHEON' ? '대천' : '베트남'}</label>))}</div>
              )}
              {renderHeaderTooltip(recipientChange)}
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-900 text-[10px] md:text-[11px] select-none">
            <thead className="bg-slate-50">
              <tr>
                <th className="border border-slate-900 p-1 md:p-2 w-[11%] text-center">기종</th>
                <th className="border border-slate-900 p-1 md:p-2 w-[10%] text-center">도 번</th>
                <th className="border border-slate-900 p-1 md:p-2 flex-1 min-w-[120px] text-center">품 목</th>
                <th className="border border-slate-900 p-1 md:p-2 w-[13%] text-center">수 량</th>
                <th className="border border-slate-900 p-1 md:p-2 w-[10%] text-center leading-tight">완료</th>
                <th className="border border-slate-900 p-1 md:p-2 w-[18%] text-center">비고</th>
                <th className="border border-slate-900 p-1 md:p-2 w-14 text-center no-print">관리</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const rowCells = [
                  { f: 'model', c: 0 }, { f: 'drawingNo', c: 1 }, { f: 'itemName', c: 2 },
                  { f: 'qty_group', c: 3 }, { f: 'completion_group', c: 5 },
                  { f: 'remarks', c: 7 }
                ];

                const modelInfo = getRowCellChangeInfo(row, 'model');
                const drawingNoInfo = getRowCellChangeInfo(row, 'drawingNo');
                const itemNameInfo = getRowCellChangeInfo(row, 'itemName');
                const qtyInfo = getRowCellChangeInfo(row, 'qty');
                const qtyExtraInfo = getRowCellChangeInfo(row, 'qtyExtra');
                const compExtraInfo = getRowCellChangeInfo(row, 'completionExtra');
                const compStatusInfo = getRowCellChangeInfo(row, 'completionStatus');
                const remarksInfo = getRowCellChangeInfo(row, 'remarks');
                
                return (
                  <tr key={row.id} className={row.isDeleted ? 'bg-red-50' : ''}>
                    {rowCells.map(cell => {
                      const merge = currentMerges[`${idx}-${cell.c}`];
                      const isSkipped = Object.entries(currentMerges).some(([key, m]: [string, any]) => {
                        const [mr, mc] = key.split('-').map(Number);
                        return idx >= mr && idx < mr + m.rS && cell.c >= mc && cell.c < mc + m.cS && !(idx === mr && cell.c === mc);
                      });
                      if (isSkipped) return null;

                      const isSelected = isCellSelected(idx, cell.c);
                      const isRowEditableInLockedDoc = row.id && typeof row.id === 'string' && row.id.startsWith('NEW-');
                      const finalDisabled = row.isDeleted || (!isEditable && (!!row.qtyConfirm || (isReadOnly && !isRowEditableInLockedDoc)));
                      const textAlign = currentAligns[`${idx}-${cell.c}`] || 'left';
                      const borderStyles = getCellBorderStyle(idx, cell.c, currentBorders);

                      const singleTooltip =
                        cell.f === 'model' ? renderCellHoverTooltip(modelInfo, row.isDeleted)
                        : cell.f === 'drawingNo' ? renderCellHoverTooltip(drawingNoInfo, row.isDeleted)
                        : cell.f === 'itemName' ? renderCellHoverTooltip(itemNameInfo, row.isDeleted)
                        : cell.f === 'remarks' ? renderCellHoverTooltip(remarksInfo, row.isDeleted)
                        : null;

                      return (
                        <td 
                          key={cell.c} 
                          rowSpan={merge?.rS || 1} 
                          colSpan={merge?.cS || 1}
                          onMouseDown={() => canUseCellTools && handleCellMouseDown(idx, cell.c)}
                          onMouseEnter={() => canUseCellTools && handleCellMouseEnter(idx, cell.c)}
                          style={{ ...borderStyles }}
                          className={`border border-slate-900 p-0 relative group/cell transition-all ${isSelected && canUseCellTools ? 'bg-blue-100 ring-1 ring-blue-400 z-10' : ''}`}
                        >
                          {singleTooltip}
                          {cell.f === 'model' && <AutoExpandingTextarea value={row.model} dataRow={idx} dataCol={0} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 0, eR: idx, eC: 0 }); }} onChange={(e: any) => updateRowField(row.id, 'model', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 0)} onPaste={(e: any) => handlePaste(e, idx, 0)} style={{ textAlign }} className={`${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && modelInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>}
                          {cell.f === 'drawingNo' && <AutoExpandingTextarea value={row.drawingNo} dataRow={idx} dataCol={1} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 1, eR: idx, eC: 1 }); }} onChange={(e: any) => updateRowField(row.id, 'drawingNo', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 1)} onPaste={(e: any) => handlePaste(e, idx, 1)} style={{ textAlign: 'center' }} className={`text-center ${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && drawingNoInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>}
                          {cell.f === 'itemName' && <AutoExpandingTextarea value={row.itemName} dataRow={idx} dataCol={2} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 2, eR: idx, eC: 2 }); }} onChange={(e: any) => updateRowField(row.id, 'itemName', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 2)} onPaste={(e: any) => handlePaste(e, idx, 2)} style={{ textAlign }} className={`${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && itemNameInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>}
                          {cell.f === 'qty_group' && (
                            <div className="grid grid-cols-7 h-full min-h-[30px] items-center">
                              <div className="col-span-5 h-full flex items-center border-r border-slate-300 relative group/cell">
                                {renderCellHoverTooltip(qtyInfo, row.isDeleted)}
                                <AutoExpandingTextarea value={row.qty} dataRow={idx} dataCol={3} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 3, eR: idx, eC: 3 }); }} onChange={(e: any) => updateRowField(row.id, 'qty', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 3)} onPaste={(e: any) => handlePaste(e, idx, 3)} className={`text-center ${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && qtyInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>
                              </div>
                              <div className="col-span-2 h-full flex items-center relative group/cell">
                                {renderCellHoverTooltip(qtyExtraInfo, row.isDeleted)}
                                <AutoExpandingTextarea value={row.qtyExtra} dataRow={idx} dataCol={4} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 4, eR: idx, eC: 4 }); }} onChange={(e: any) => updateRowField(row.id, 'qtyExtra', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 4)} onPaste={(e: any) => handlePaste(e, idx, 4)} className={`text-center ${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && qtyExtraInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>
                              </div>
                            </div>
                          )}
                          {cell.f === 'completion_group' && (
                            <div className="grid grid-cols-7 h-full min-h-[30px] items-center">
                              <div className="col-span-2 h-full flex items-center border-r border-slate-300 relative group/cell">
                                {renderCellHoverTooltip(compExtraInfo, row.isDeleted)}
                                <AutoExpandingTextarea value={row.completionExtra} dataRow={idx} dataCol={5} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 5, eR: idx, eC: 5 }); }} onChange={(e: any) => updateRowField(row.id, 'completionExtra', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 5)} onPaste={(e: any) => handlePaste(e, idx, 5)} className={`text-center ${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && compExtraInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>
                              </div>
                              <div className="col-span-5 h-full flex items-center relative group/cell">
                                {renderCellHoverTooltip(compStatusInfo, row.isDeleted)}
                                <AutoExpandingTextarea value={row.completionStatus} dataRow={idx} dataCol={6} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 6, eR: idx, eC: 6 }); }} onChange={(e: any) => updateRowField(row.id, 'completionStatus', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 6)} onPaste={(e: any) => handlePaste(e, idx, 6)} className={`text-center ${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && compStatusInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>
                              </div>
                            </div>
                          )}
                          {cell.f === 'remarks' && <AutoExpandingTextarea value={row.remarks} dataRow={idx} dataCol={7} disabled={finalDisabled} onFocus={() => { takeSnapshot(); setSelection({ sR: idx, sC: 7, eR: idx, eC: 7 }); }} onChange={(e: any) => updateRowField(row.id, 'remarks', e.target.value)} onKeyDown={(e: any) => handleRowKeyDown(e, idx, 7)} onPaste={(e: any) => handlePaste(e, idx, 7)} style={{ textAlign }} className={`${row.isDeleted ? 'text-red-600 line-through' : ''} ${!row.isDeleted && remarksInfo.isChanged ? 'text-red-600 font-bold' : ''}`}/>}
                        </td>
                      );
                    })}
                    <td className="border border-slate-900 p-1 text-center no-print align-middle whitespace-nowrap">
                      {!isEditable ? (
                        <div className="flex flex-col items-center gap-1">
                          {row.modLog ? (
                            <div className="text-[7px] md:text-[8px] text-slate-500 leading-tight font-sans">
                              <span className={`font-bold ${row.modLog.type === 'EDIT' ? 'text-red-600' : ''}`}>{row.modLog.type === 'DELETE' ? 'DEL' : 'MOD'}:</span> {row.modLog.userId}<br/>{formatCompletionDate(row.modLog.timestamp, isVietnam)}
                            </div>
                          ) : (
                            <span className="text-[9px] text-slate-300">-</span>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1">
                          <button onClick={() => handleInsertRow(idx)} className="w-5 h-5 flex items-center justify-center bg-blue-50 text-blue-600 rounded-full hover:bg-blue-600 hover:text-white transition-all text-xs font-bold" title={isEn ? 'Insert Row' : '행 삽입'}>+</button>
                          <button onClick={() => handleDeleteTableRow(idx)} className="w-5 h-5 flex items-center justify-center bg-red-50 text-red-600 rounded-full hover:bg-red-600 hover:text-white transition-all text-xs font-bold" title={isEn ? 'Delete Row' : '행 삭제'}>-</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex justify-end mt-4">
            <table className="border-collapse border border-slate-900 text-[10px] md:text-[11px] w-40 md:w-48">
              <tbody>
                <tr><td className="border border-slate-900 p-1 bg-slate-50 font-bold w-16 md:w-20 text-center whitespace-nowrap">무게(KG)</td><td className="border border-slate-900 p-0 relative group/hcell">{renderHeaderTooltip(weightChange)}{!isEditable ? <span className={`px-2 block text-center ${weightChange.isChanged ? 'text-red-600 font-bold' : ''}`}>{weight}</span> : <input type="text" value={weight} onChange={(e) => { takeSnapshot(); setFormWeight(e.target.value); }} onFocus={takeSnapshot} className={`w-full bg-transparent outline-none p-1 text-center ${weightChange.isChanged ? 'text-red-600 font-bold' : ''}`}/>}</td></tr>
                <tr><td className="border border-slate-900 p-1 bg-slate-50 font-bold w-16 md:w-20 text-center whitespace-nowrap">수량(BOX)</td><td className="border border-slate-900 p-0 relative group/hcell">{renderHeaderTooltip(boxQtyChange)}{!isEditable ? <span className={`px-2 block text-center ${boxQtyChange.isChanged ? 'text-red-600 font-bold' : ''}`}>{boxQty}</span> : <input type="text" value={boxQty} onChange={(e) => { takeSnapshot(); setFormBoxQty(formatNumberWithCommas(e.target.value)); }} onFocus={takeSnapshot} className={`w-full bg-transparent outline-none p-1 text-center ${boxQtyChange.isChanged ? 'text-red-600 font-bold' : ''}`}/>}</td></tr>
              </tbody>
            </table>
          </div>

          {(stamps || data?.lastModifiedBy) && (
            <div className="mt-8 flex flex-wrap justify-end items-center gap-4 md:gap-6 text-[9px] md:text-[10px] no-print">
              {stamps?.writer && <div className="flex items-center gap-2"><span className="text-slate-400 font-bold uppercase">{isEn ? 'Writer:' : '작성:'}</span><span className="text-blue-600 font-black">{stamps.writer.userId}</span><span className="text-slate-400 whitespace-nowrap">{formatCompletionDate(stamps.writer.timestamp, isVietnam)}</span></div>}
              {stamps?.final && <div className="flex items-center gap-2 border-l border-slate-200 pl-4"><span className="text-slate-400 font-bold uppercase">{isEn ? 'Confirmed:' : '확인:'}</span><span className="text-emerald-600 font-black">{stamps.final.userId}</span><span className="text-slate-400 whitespace-nowrap">{formatCompletionDate(stamps.final.timestamp, isVietnam)}</span></div>}
              {data?.lastModifiedBy && <div className="flex items-center gap-2 border-l border-slate-200 pl-4"><span className="text-slate-400 font-bold uppercase">{isEn ? 'Modified:' : '수정:'}</span><span className="text-red-600 font-black">{data.lastModifiedBy}</span><span className="text-slate-400 whitespace-nowrap">{formatCompletionDate(data.lastModifiedAt || '', isVietnam)}</span></div>}
            </div>
          )}

          {data?.editHistory && data.editHistory.length > 0 && (
            <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-4 text-left no-print">
              <div className="text-xs font-black text-slate-700 mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                {isEn ? 'Revision History (Before → After)' : '수정 이력 (수정 전 → 수정 후)'}
              </div>
              <div className="space-y-2.5">
                {[...data.editHistory].reverse().map((entry, eIdx) => {
                  const revNo = data.editHistory!.length - eIdx;
                  return (
                    <div key={eIdx} className="bg-white border border-slate-200 rounded-lg p-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2 mb-2 pb-1.5 border-b border-slate-100">
                        <span className="px-2 py-0.5 bg-red-50 text-red-600 rounded font-black text-[10px]">
                          {isEn ? `Rev #${revNo}` : `${revNo}차 수정`}
                        </span>
                        <span className="font-black text-slate-800">{entry.userId}</span>
                        <span className="text-[11px] text-slate-400">{formatCompletionDate(entry.timestamp, isVietnam)}</span>
                      </div>
                      <ul className="space-y-1">
                        {entry.changes.map((c, cIdx) => (
                          <li key={cIdx} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px]">
                            <span className="font-bold text-slate-700">[{c.target}]</span>
                            <span className="text-slate-500 font-semibold">{c.field}:</span>
                            <span className="text-slate-400 line-through">{c.before !== '' ? c.before : (isEn ? '(empty)' : '(없음)')}</span>
                            <span className="text-slate-400">→</span>
                            <span className="text-red-600 font-bold">{c.after !== '' ? c.after : (isEn ? '(empty)' : '(없음)')}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-8 flex justify-end px-2 text-[9px] md:text-[10px] font-bold text-slate-400 tracking-widest uppercase italic pb-8">AJIN PRE / AJIN VINA</div>

          {(!isReadOnly || isTempDoc) && (
            <div className="mt-8 md:mt-12 flex justify-center gap-4 no-print pb-8">
              <button onClick={() => handleCreateSubmit(true)} className="px-10 md:px-16 py-3 md:py-4 bg-slate-400 text-white rounded-xl font-black text-lg md:text-xl hover:bg-slate-500 shadow-xl transition-all active:scale-95">{isEn ? 'Save Draft' : '임 시 저 장'}</button>
              <button onClick={() => handleCreateSubmit(false)} className="px-10 md:px-16 py-3 md:py-4 bg-slate-900 text-white rounded-xl font-black text-lg md:text-xl hover:bg-blue-600 shadow-2xl transition-all active:scale-95">{isEn ? 'Submit Invoice' : '작 성 완 료'}</button>
            </div>
          )}
        </div>

        {modal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 no-print">
            <div className="bg-white rounded-2xl shadow-2xl p-6 md:p-8 max-w-sm w-full border border-slate-200 animate-in fade-in zoom-in duration-200">
              <h3 className={`text-lg md:text-xl font-black mb-4 ${modal.type === 'DELETE' || modal.type === 'DELETE_SAVED' || modal.type === 'DELETE_FILE' ? 'text-red-600' : 'text-slate-900'} text-center`}>{modal.type === 'ALERT' ? (isEn ? 'Notice' : '알림') : (isEn ? 'Confirm' : '확인')}</h3>
              <p className="text-slate-600 mb-8 font-medium leading-relaxed text-sm md:text-base text-center">{modal.message}</p>
              <div className="flex gap-3">
                {modal.type === 'ALERT' ? <button onClick={() => { if (modal.onConfirm) modal.onConfirm(); else setModal(null); }} className="flex-1 py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-all">{isEn ? 'OK' : '확인'}</button> : <><button onClick={() => setModal(null)} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200 transition-all">{isEn ? 'Cancel' : '취소'}</button><button onClick={() => modal.onConfirm && modal.onConfirm()} className={`flex-1 py-3 text-white rounded-xl font-bold transition-all shadow-lg ${(modal.type || '').includes('DELETE') || modal.type === 'DELETE_SAVED' || modal.type === 'DELETE_FILE' ? 'bg-red-600 hover:bg-red-700 shadow-red-100' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-100'}`}>{isEn ? 'Confirm' : '확인'}</button></>}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (sub === InvoiceSubCategory.CREATE) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center max-w-[210mm] mx-auto no-print px-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setView({ type: 'INVOICE', sub: InvoiceSubCategory.COMPLETED })}
              className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-300 rounded-2xl font-bold text-sm shadow-sm hover:bg-slate-50 transition-all active:scale-95"
            >
              
              {isEn ? '← Close' : '← 닫기'}
            </button>
            <button onClick={handleUndo} disabled={undoStack.length === 0} className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl font-black text-sm shadow-xl transition-all active:scale-95 ${undoStack.length > 0 ? 'bg-slate-700 text-white hover:bg-slate-900' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" /></svg>{isEn ? `Undo (${undoStack.length})` : `되돌리기 (${undoStack.length})`}</button>
          </div>
        </div>
        {selection && (
          <div 
            style={{ transform: `translate(calc(-50% + ${toolPos.x}px), ${toolPos.y}px)` }}
            className="fixed bottom-10 left-1/2 z-[100] no-print bg-white/90 backdrop-blur shadow-2xl border border-slate-200 p-3 rounded-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5"
          >
            <span 
              onMouseDown={handleToolMouseDown}
              className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2 border-r border-slate-100 cursor-move select-none active:text-blue-600 transition-colors"
              title={isEn ? 'Drag to move' : '드래그하여 이동'}
            >
              Cell Tools (F4: Merge, Del: Clear)
            </span>
            <button onClick={handleMerge} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 shadow-sm transition-all whitespace-nowrap">{isEn ? 'Merge Cells' : '셀 병합'}</button>
            <button onClick={handleUnmerge} className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-200 shadow-sm transition-all whitespace-nowrap">{isEn ? 'Unmerge' : '병합 해제'}</button>
            <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>
            <div className="flex bg-slate-100 p-1 rounded-lg">
              <button onClick={() => handleAlign('left')} className="p-1.5 hover:bg-white rounded transition-all"><svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg></button>
              <button onClick={() => handleAlign('center')} className="p-1.5 hover:bg-white rounded transition-all"><svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3 5a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm-3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg></button>
              <button onClick={() => handleAlign('right')} className="p-1.5 hover:bg-white rounded transition-all"><svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm6 5a1 1 0 011-1h6a1 1 0 110 2h-6a1 1 0 01-1-1zm-6 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg></button>
            </div>
            <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>
            <div className="flex bg-slate-100 p-1 rounded-lg gap-1">
              <select value={activeBorderStyle} onChange={(e) => setActiveBorderStyle(e.target.value)} className="text-[10px] font-bold bg-white border border-slate-200 rounded px-1 outline-none">
                <option value="solid">{isEn ? 'Solid' : '실선'}</option>
                <option value="dotted">{isEn ? 'Dotted' : '점선'}</option>
                <option value="none">{isEn ? 'None' : '선없음'}</option>
              </select>
              <button onClick={() => handleBorderApply('outer', activeBorderStyle)} className="px-2 py-1 bg-white hover:bg-blue-50 text-[10px] font-bold border border-slate-200 rounded transition-all shadow-sm">{isEn ? 'Outer' : '외측'}</button>
              <button onClick={() => handleBorderApply('inner', activeBorderStyle)} className="px-2 py-1 bg-white hover:bg-blue-50 text-[10px] font-bold border border-slate-200 rounded transition-all shadow-sm">{isEn ? 'Inner' : '내측'}</button>
            </div>
            <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>
            <button onClick={handleClearSelectionText} className="px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-bold hover:bg-red-600 hover:text-white transition-all whitespace-nowrap">{isEn ? 'Clear Text (Del)' : '글자 삭제 (Del)'}</button>
            <button onClick={() => setSelection(null)} className="p-1 text-slate-400 hover:text-slate-900 ml-2"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12"/></svg></button>
          </div>
        )}
        <div className="py-4 md:py-8 bg-slate-200 min-h-screen overflow-x-auto">{renderInvoiceForm(false)}</div>
      </div>
    );
  }

  const locationFilter = sub === InvoiceSubCategory.SEOUL ? 'SEOUL' : sub === InvoiceSubCategory.DAECHEON ? 'DAECHEON' : 'VIETNAM';
  const filtered = useMemo(() => {
    if (sub === InvoiceSubCategory.TEMPORARY) return invoices.filter(inv => !!inv.isTemporary);
    const nonTempInvoices = invoices.filter(inv => !inv.isTemporary);
    if (sub === InvoiceSubCategory.COMPLETED) {
      return nonTempInvoices.filter(inv => { 
        const activeRows = inv.rows.filter(r => !r.isDeleted && (r.model?.trim() || r.itemName?.trim())); 
        if (activeRows.length === 0) return true; 
        return !activeRows.every(r => !!r.qtyConfirm); 
      });
    }
    return nonTempInvoices.filter(inv => { 
      if (inv.recipient !== locationFilter) return false; 
      const activeRows = inv.rows.filter(r => !r.isDeleted && (r.model?.trim() || r.itemName?.trim())); 
      if (activeRows.length === 0) return false; 
      return activeRows.every(r => !!r.qtyConfirm); 
    });
  }, [invoices, sub, locationFilter]);

  const sortedAll = [...filtered].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const searchFiltered = sortedAll.filter(inv => { 
    if (!searchTerm.trim()) return true; 
    const lower = searchTerm.toLowerCase(); 
    const hasItem = inv.rows.some(r => (r.itemName || '').toLowerCase().includes(lower) || (r.model || '').toLowerCase().includes(lower)); 
    return (inv.title && inv.title.toLowerCase().includes(lower)) || hasItem; 
  });
  const totalItems = searchFiltered.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const paginatedItems = searchFiltered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  if (activeInvoice) {
    const isDocCompleted = !!activeInvoice.stamps?.final;
    const isTempDoc = !!activeInvoice.isTemporary;
    return (
      <div className="py-4 md:py-8 bg-slate-200 min-h-screen">
        <div className="max-w-[1400px] mx-auto mb-4 md:mb-6 flex flex-col md:flex-row justify-between items-center px-4 no-print gap-4">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => { if (isEditingCompleted) handleCancelEditCompleted(); setActiveInvoice(null); }} className="bg-white px-4 md:px-6 py-2.5 md:py-3 rounded-xl font-bold shadow-lg hover:bg-slate-50 border border-slate-300 transition-all flex items-center gap-2 text-sm">{isEn ? '← Close' : '← 닫기'}</button>
            {!isEditingCompleted && (isMaster || (isTempDoc && (activeInvoice.authorId || '').toUpperCase() === (currentUser?.initials || '').toUpperCase())) && (
              <button onClick={() => setModal({ type: 'DELETE_FILE', message: isEn ? 'Permanently delete this invoice file? (Cannot be undone)' : '해당 송장 파일을 영구 삭제하시겠습니까? (복구 불가)', onConfirm: () => handleFileDelete(activeInvoice.id) })} className="bg-red-50 text-red-600 px-4 md:px-6 py-2.5 md:py-3 rounded-xl font-bold shadow-lg hover:bg-red-600 hover:text-white transition-all flex items-center gap-2 text-sm">{isEn ? 'Delete' : '삭제'}</button>
            )}
            {(isTempDoc || isEditingCompleted) && (
              <button onClick={handleUndo} disabled={undoStack.length === 0} className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs shadow-xl transition-all ${undoStack.length > 0 ? 'bg-slate-700 text-white hover:bg-slate-900' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}>Undo ({undoStack.length})</button>
            )}
          </div>
          {selection && (isTempDoc || isEditingCompleted || !isDocCompleted) && (
            <div 
              style={{ transform: `translate(calc(-50% + ${toolPos.x}px), ${toolPos.y}px)` }}
              className="fixed bottom-10 left-1/2 z-[100] no-print bg-white/90 backdrop-blur shadow-2xl border border-slate-200 p-3 rounded-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5"
            >
              <span 
                onMouseDown={handleToolMouseDown}
                className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2 border-r border-slate-100 cursor-move select-none active:text-blue-600 transition-colors"
                title={isEn ? 'Drag to move' : '드래그하여 이동'}
              >
                Cell Tools (F4: Merge, Del: Clear)
              </span>
              <button onClick={handleMerge} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 shadow-sm transition-all whitespace-nowrap">{isEn ? 'Merge Cells' : '셀 병합'}</button>
              <button onClick={handleUnmerge} className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-200 shadow-sm transition-all whitespace-nowrap">{isEn ? 'Unmerge' : '병합 해제'}</button>
              <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>
              <div className="flex bg-slate-100 p-1 rounded-lg">
                <button onClick={() => handleAlign('left')} className="p-1.5 hover:bg-white rounded transition-all"><svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg></button>
                <button onClick={() => handleAlign('center')} className="p-1.5 hover:bg-white rounded transition-all"><svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3 5a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm-3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg></button>
                <button onClick={() => handleAlign('right')} className="p-1.5 hover:bg-white rounded transition-all"><svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm6 5a1 1 0 011-1h6a1 1 0 110 2h-6a1 1 0 01-1-1zm-6 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg></button>
              </div>
              <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>
              <div className="flex bg-slate-100 p-1 rounded-lg gap-1">
                <select value={activeBorderStyle} onChange={(e) => setActiveBorderStyle(e.target.value)} className="text-[10px] font-bold bg-white border border-slate-200 rounded px-1 outline-none">
                  <option value="solid">{isEn ? 'Solid' : '실선'}</option>
                  <option value="dotted">{isEn ? 'Dotted' : '점선'}</option>
                  <option value="none">{isEn ? 'None' : '선없음'}</option>
                </select>
                <button onClick={() => handleBorderApply('outer', activeBorderStyle)} className="px-2 py-1 bg-white hover:bg-blue-50 text-[10px] font-bold border border-slate-200 rounded transition-all shadow-sm">{isEn ? 'Outer' : '외측'}</button>
                <button onClick={() => handleBorderApply('inner', activeBorderStyle)} className="px-2 py-1 bg-white hover:bg-blue-50 text-[10px] font-bold border border-slate-200 rounded transition-all shadow-sm">{isEn ? 'Inner' : '내측'}</button>
              </div>
              <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>
              <button onClick={handleClearSelectionText} className="px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-bold hover:bg-red-600 hover:text-white transition-all whitespace-nowrap">{isEn ? 'Clear Text (Del)' : '글자 삭제 (Del)'}</button>
              <button onClick={() => setSelection(null)} className="p-1 text-slate-400 hover:text-slate-900 ml-2"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12"/></svg></button>
            </div>
          )}
          <div className="flex flex-wrap gap-2 md:gap-3 w-full md:w-auto justify-end">
            {!isTempDoc && !isEditingCompleted && (
              <button onClick={handleStartEditCompleted} className="bg-amber-500 text-white px-4 md:px-6 py-2.5 md:py-3 rounded-xl font-black shadow-lg hover:bg-amber-600 flex items-center justify-center gap-2 transition-all text-sm">{isEn ? 'Edit' : '수정'}</button>
            )}
            {!isTempDoc && isEditingCompleted && (
              <>
                <button onClick={handleCancelEditCompleted} className="bg-white text-slate-700 border border-slate-300 px-4 md:px-6 py-2.5 md:py-3 rounded-xl font-bold shadow-lg hover:bg-slate-50 flex items-center justify-center gap-2 transition-all text-sm">{isEn ? 'Cancel' : '취소'}</button>
                <button onClick={handleSaveEditCompleted} className="bg-emerald-600 text-white px-4 md:px-8 py-2.5 md:py-3 rounded-xl font-black shadow-lg hover:bg-emerald-700 flex items-center justify-center gap-2 transition-all text-sm">{isEn ? 'Save Changes' : '수정완료'}</button>
              </>
            )}
            <button onClick={handlePrint} className="flex-1 md:flex-none bg-blue-600 text-white px-4 md:px-8 py-2.5 md:py-3 rounded-xl font-black shadow-lg hover:bg-blue-700 flex items-center justify-center gap-2 transition-all text-sm">{isEn ? 'Save PDF / Print' : 'PDF 저장 / 인쇄'}</button>
          </div>
        </div>
        <div className="print-area">{renderInvoiceForm(true, activeInvoice)}</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-left pb-12">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">{getInvoiceSubLabel(sub)}</h2>
          <div className="flex items-center gap-4 mt-2">
            <p className="text-slate-500 text-sm font-bold">{isEn ? `Total ${totalItems}` : `총 ${totalItems}건`}</p>
            <div className="h-4 w-[1px] bg-slate-300"></div>
            <div className="flex bg-slate-200 p-1 rounded-lg no-print">
              <button onClick={() => setViewMode('ICON')} className={`px-4 py-1.5 rounded-md text-[11px] font-bold transition-all ${viewMode === 'ICON' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{isEn ? 'Grid' : '아이콘'}</button>
              <button onClick={() => setViewMode('DETAIL')} className={`px-4 py-1.5 rounded-md text-[11px] font-bold transition-all ${viewMode === 'DETAIL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{isEn ? 'List' : '리스트'}</button>
            </div>
          </div>
        </div>
        <div className="relative w-full md:max-w-md">
          <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder={isEn ? 'Search title or item name...' : '제목 또는 품명 검색...'} className="w-full px-6 py-3 rounded-full border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-medium bg-white shadow-sm pr-12"/>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 absolute right-5 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
        </div>
      </div>
      {viewMode === 'ICON' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
          {paginatedItems.length === 0 ? (<div className="col-span-full py-24 text-center text-slate-400 bg-white rounded-3xl border-4 border-dashed border-slate-100 text-lg font-medium italic">{isEn ? 'No data available.' : '데이터가 없습니다.'}</div>) : (paginatedItems.map(inv => {
            const colors = getLocationColor(inv.recipient);
            return (
              <div key={inv.id} className="relative group">
                <button onClick={() => { 
                  setActiveInvoice(inv); 
                  setSelection({ sR: 0, sC: 0, eR: 0, eC: 0 }); 
                  setFormDate(inv.date);
                  setFormRecipient(inv.recipient);
                  setFormCargo(inv.cargoInfo);
                  setFormWeight(inv.weight);
                  setFormBoxQty(inv.boxQty);
                  setMerges(inv.merges || {});
                  setAligns(inv.aligns || {});
                  setBorders(inv.borders || {});
                }} className="w-full bg-white p-6 rounded-3xl border-2 border-slate-100 hover:border-blue-500 hover:shadow-xl transition-all flex flex-col items-center text-center group relative overflow-hidden h-full">
                  <div className={`absolute top-0 left-0 w-full h-1 transition-opacity ${inv.isTemporary ? 'bg-amber-500' : 'bg-blue-500'}`}></div>
                  <div className={`w-16 h-20 ${colors.bg} ${colors.groupHover} rounded-xl flex items-center justify-center mb-4 group-hover:scale-105 transition-transform border border-transparent`}>
                    <svg xmlns="http://www.w3.org/2000/svg" className={`h-8 w-8 ${colors.text} opacity-60`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={inv.isTemporary ? "M12 6v6m0 0v6m0-6h6m-6 0H6" : "M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"} />
                    </svg>
                  </div>
                  <div className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${colors.bg} ${colors.text}`}>
                    {getLocationLabel(inv.recipient)}
                  </div>
                  <h3 className="font-black text-sm truncate w-full mb-1">{inv.title || (isEn ? 'Untitled Invoice' : '무제 송장')}</h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">{inv.date}</p>
                  
                  <div className="flex gap-2 mt-4">
                    <div className={`w-4 h-4 rounded-full ${inv.stamps?.writer ? 'bg-blue-500' : 'bg-slate-200'}`} title={isEn ? 'Created' : '작성'}></div>
                    <div className={`w-4 h-4 rounded-full ${inv.stamps?.final ? 'bg-emerald-500' : 'bg-slate-200'}`} title={isEn ? 'Confirmed' : '확인'}></div>
                  </div>

                  {inv.isTemporary && (
                    <div className="mt-4 px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-[9px] font-black uppercase tracking-widest">
                      {isEn ? 'Draft Saved' : '임시 저장 중'}
                    </div>
                  )}
                </button>
                {(isMaster || (inv.isTemporary && (inv.authorId || '').toUpperCase() === (currentUser?.initials || '').toUpperCase())) && <button onClick={(e) => { e.stopPropagation(); setModal({ type: 'DELETE_FILE', message: isEn ? 'Permanently delete this invoice file? (Cannot be undone)' : '해당 송장 파일을 영구 삭제하시겠습니까? (복구 불가)', onConfirm: () => handleFileDelete(inv.id) }); }} className="absolute -top-2 -right-2 bg-red-600 text-white w-7 h-7 md:w-8 md:h-8 rounded-full shadow-lg hover:bg-red-700 flex items-center justify-center z-10"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" /></svg></button>}
              </div>
            );
          }))}
        </div>
      ) : (
        <div className="bg-white rounded-xl md:rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-left min-w-[700px]">
            <thead><tr className="bg-slate-50 border-b border-slate-200"><th className="px-4 md:px-6 py-3 md:py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{isEn ? 'Date' : '날짜'}</th><th className="px-4 md:px-6 py-3 md:py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{isEn ? 'Invoice Title' : '송장 제목'}</th><th className="px-4 md:px-6 py-3 md:py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">{isEn ? 'Recipient' : '수신처'}</th><th className="px-4 md:px-6 py-3 md:py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">{isEn ? 'Author' : '작성자'}</th><th className="px-4 md:px-6 py-3 md:py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">{isEn ? 'Cargo Info' : '화물정보'}</th><th className="px-4 md:px-6 py-3 md:py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">{isEn ? 'Actions' : '관리'}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{paginatedItems.length === 0 ? (<tr><td colSpan={6} className="px-6 py-12 text-center text-slate-400 font-medium italic">{isEn ? 'No invoices found.' : '송장이 없습니다.'}</td></tr>) : (paginatedItems.map(inv => { const colors = getLocationColor(inv.recipient); return (<tr key={inv.id} className="hover:bg-slate-50 transition-colors cursor-pointer group" onClick={() => {
                  setActiveInvoice(inv); 
                  setSelection({ sR: 0, sC: 0, eR: 0, eC: 0 }); // Reset selection highlight
                  setFormDate(inv.date);
                  setFormRecipient(inv.recipient);
                  setFormCargo(inv.cargoInfo);
                  setFormWeight(inv.weight);
                  setFormBoxQty(inv.boxQty);
                  setMerges(inv.merges || {});
                  setAligns(inv.aligns || {});
                  setBorders(inv.borders || {});
                }}><td className="px-4 md:px-6 py-3 md:py-4 text-xs font-mono text-slate-500 whitespace-nowrap">{inv.date}</td><td className="px-4 md:px-6 py-3 md:py-4 text-xs md:text-sm font-black text-slate-800">{inv.isTemporary && <span className="mr-2 text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded text-[9px] uppercase border border-amber-200">{isEn ? 'Draft' : '임시'}</span>}{inv.title || (isEn ? 'Untitled Invoice' : '무제 송장')}</td><td className="px-4 md:px-6 py-3 md:py-4 text-center"><span className={`inline-block px-2 md:px-3 py-0.5 md:py-1 rounded-full text-[9px] md:text-[10px] font-bold border ${colors.bg} ${colors.text} border-transparent whitespace-nowrap`}>{getLocationLabel(inv.recipient)}</span></td><td className="px-4 md:px-6 py-3 md:py-4 text-center text-[10px] md:text-xs font-bold text-slate-600 uppercase tracking-tighter">{inv.authorId}</td><td className="px-4 md:px-6 py-3 md:py-4 text-center text-[10px] md:text-xs font-bold text-slate-600 uppercase tracking-tighter">{inv.cargoInfo || '-'}</td><td className="px-4 md:px-6 py-3 md:py-4 text-right"><div className="flex justify-end items-center gap-3"><span className="text-[10px] font-bold text-blue-600 hidden md:inline opacity-0 group-hover:opacity-100 transition-opacity">{inv.isTemporary ? (isEn ? 'Edit →' : '수정 →') : (isEn ? 'View →' : '보기 →')}</span>{(isMaster || (inv.isTemporary && (inv.authorId || '').toUpperCase() === (currentUser?.initials || '').toUpperCase())) && <button onClick={(e) => { e.stopPropagation(); setModal({ type: 'DELETE_FILE', message: isEn ? 'Permanently delete this invoice file? (Cannot be undone)' : '해당 송장 파일을 영구 삭제하시겠습니까? (복구 불가)', onConfirm: () => handleFileDelete(inv.id) }); }} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>}</div></td></tr>); }))}</tbody>
          </table>
        </div>
      )}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-3 mt-8 no-print pb-10">
          <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl disabled:opacity-30 hover:bg-slate-50 transition-all shadow-sm">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7"/></svg>
          </button>
          <div className="flex gap-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => (
              <button key={pageNum} onClick={() => setCurrentPage(pageNum)} className={`w-10 h-10 rounded-xl font-black text-sm transition-all ${currentPage === pageNum ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'bg-white border border-slate-200 text-slate-400 hover:bg-slate-50'}`}>{pageNum}</button>
            ))}
          </div>
          <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl disabled:opacity-30 hover:bg-slate-50 transition-all shadow-sm">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7"/></svg>
          </button>
        </div>
      )}

      {modal && (modal.type === 'DELETE' || modal.type === 'DELETE_SAVED' || modal.type === 'DELETE_FILE' || modal.type === 'ADD_ROW_CONFIRM' || modal.type === 'ALERT') && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 no-print">
          <div className="bg-white rounded-2xl shadow-2xl p-6 md:p-8 max-w-sm w-full border border-slate-200 animate-in fade-in zoom-in duration-200 text-center">
            <h3 className={`text-xl font-black mb-4 ${(modal.type || '').includes('DELETE') ? 'text-red-600' : 'text-slate-900'}`}>{modal.type === 'ALERT' ? (isEn ? 'Notice' : '알림') : (isEn ? 'Confirm' : '확인')}</h3>
            <p className="text-slate-600 mb-8 font-medium leading-relaxed text-sm md:text-base">{modal.message}</p>
            <div className="flex gap-3">
              {modal.type === 'ALERT' ? <button onClick={() => { if (modal.onConfirm) modal.onConfirm(); else setModal(null); }} className="flex-1 py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-all">{isEn ? 'OK' : '확인'}</button> : <><button onClick={() => setModal(null)} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200 transition-all">{isEn ? 'Cancel' : '취소'}</button><button onClick={() => modal.onConfirm && modal.onConfirm()} className={`flex-1 py-3 text-white rounded-xl font-bold transition-all shadow-lg ${(modal.type || '').includes('DELETE') || modal.type === 'DELETE_SAVED' || modal.type === 'DELETE_FILE' ? 'bg-red-600 hover:bg-red-700 shadow-red-100' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-100'}`}>{isEn ? 'Confirm' : '확인'}</button></>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoiceView;
