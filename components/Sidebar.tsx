
import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { 
  OrderSubCategory, 
  InvoiceSubCategory, 
  PurchaseOrderSubCategory,
  VietnamSubCategory,
  NationalInvoiceSubCategory,
  ShippingReportSubCategory,
  InjectionOrderSubCategory,
  ViewState,
  UserAccount,
  MainCategory
} from '../types';

interface SidebarProps {
  currentView: ViewState;
  setView: (v: ViewState) => void;
  user: UserAccount;
  isOpen: boolean;
  onClose: () => void;
}

const BACKWARD_COMPAT_MENU_MAP: Record<string, string[]> = {
  'invoice_create': ['invoice_create', '인보이스작성'],
  'invoice_draft': ['invoice_draft', '인보이스임시'],
  'invoice_complete': ['invoice_complete', '인보이스완료'],
  '인보이스작성': ['invoice_create', '인보이스작성'],
  '인보이스임시': ['invoice_draft', '인보이스임시'],
  '인보이스완료': ['invoice_complete', '인보이스완료'],
  'shipment_create': ['shipment_create', '출하보고서작성'],
  'shipment_draft': ['shipment_draft', '출하보고서 임시'],
  'shipment_complete': ['shipment_complete', '출하보고서 완료'],
  '출하보고서작성': ['shipment_create', '출하보고서작성'],
  '출하보고서 임시': ['shipment_draft', '출하보고서 임시'],
  '출하보고서 완료': ['shipment_complete', '출하보고서 완료'],
  'INJECTION SEARCH': ['INJECTION SEARCH', '사출검색'],
  '사출검색': ['INJECTION SEARCH', '사출검색']
};

const GLOBAL_SUB_LABELS: Record<string, string> = {
  'invoice_create': 'Create Invoice',
  'invoice_draft': 'Draft Invoices',
  'invoice_complete': 'Completed Invoices',
  'invoice_packing_label': 'Packing Label',
  '인보이스작성': 'Create Invoice',
  '인보이스임시': 'Draft Invoices',
  '인보이스완료': 'Completed Invoices',
  '패킹라벨': 'Packing Label',
  'shipment_create': 'Create Shipment',
  'shipment_draft': 'Draft Shipments',
  'shipment_complete': 'Completed Shipments',
  '출하보고서작성': 'Create Shipment',
  '출하보고서 임시': 'Draft Shipments',
  '출하보고서 완료': 'Completed Shipments'
};

const normalizeSub = (s: string): string => {
  if (s === '인보이스임시' || s === 'invoice_draft') return 'invoice_draft';
  if (s === '인보이스완료' || s === 'invoice_complete') return 'invoice_complete';
  if (s === '인보이스작성' || s === 'invoice_create') return 'invoice_create';
  if (s === '출하보고서작성' || s === 'shipment_create') return 'shipment_create';
  if (s === '출하보고서 임시' || s === 'shipment_draft') return 'shipment_draft';
  if (s === '출하보고서 완료' || s === 'shipment_complete') return 'shipment_complete';
  return s;
};

const EN_SUB_LABELS: Record<string, string> = {
  '사출발주서': 'Create Injection PO',
  '사출 임시': 'Injection Drafts',
  '사출 결재대기': 'Injection Pending',
  '사출 반송': 'Injection Rejected',
  '사출 결재완료': 'Injection Approved',
  'AJ사출발주': 'AJ Injection PO',
  '사출 수신함': 'Injection Inbox',
  '주문서작성': 'Create Order',
  '결재대기': 'Pending Approval',
  '결재반송': 'Rejected',
  '결재완료': 'Approved',
  '서울(완료)': 'Seoul (Completed)',
  '대천(완료)': 'Daecheon (Completed)',
  '베트남(완료)': 'Vietnam (Completed)',
  '송장작성': 'Create Invoice',
  '송장임시': 'Draft Invoices',
  '송장완료': 'Completed Invoices',
  '서울': 'Seoul',
  '대천': 'Daecheon',
  '베트남': 'Vietnam',
  'PO 발주서작성': 'Create PO',
  '사출발주서_PO': 'Injection PO',
  '인쇄발주서': 'Print PO',
  '인쇄발주서 임시저장': 'Print PO Drafts',
  '메탈발주서': 'Metal PO',
  '메탈발주서 임시저장': 'Metal PO Drafts',
  'PO 결재대기': 'PO Pending',
  '설계 결재대기': 'Design Pending',
  '이사 결재대기': 'Director Pending',
  '대표 결재대기': 'CEO Pending',
  'PO 결재반송': 'PO Rejected',
  'PO 결재완료': 'PO Approved',
  '수신처별 보관함': 'Vendor Archive',
  '파일 업로드': 'File Upload',
  'VN작성': 'Create VN Doc',
  'VN주문서': 'VN Order',
  'VN METAL발주서': 'VN Metal PO',
  'VN지불요청서': 'VN Payment Req.',
  'VN임시저장': 'VN Drafts',
  'VN결재대기': 'VN Pending',
  'VN결재반송': 'VN Rejected',
  'VN결재완료': 'VN Approved',
  'VN주문서완료': 'VN Orders Done',
  'VN METAL발주서완료': 'VN Metal PO Done',
  'VN지불요청서완료': 'VN Payment Done'
};

const Sidebar: React.FC<SidebarProps> = ({ currentView, setView, user, isOpen, onClose }) => {
  const isMaster = user.loginId === 'AJ5200';
  const isEn = !!user.englishMode;
  const [isPOWritingExpanded, setIsPOWritingExpanded] = useState(false);
  const [isVNWritingExpanded, setIsVNWritingExpanded] = useState(false);
  const [isVNCompletedExpanded, setIsVNCompletedExpanded] = useState(false);
  const [isOrderApprovedExpanded, setIsOrderApprovedExpanded] = useState(false);
  const [isInvoiceCompletedExpanded, setIsInvoiceCompletedExpanded] = useState(false);

  // 대분류 접고 펴기 상태 (Requirement 2) - 처음은 항상 접혀 있도록 false로 초기화
  const [isInjectionExpanded, setIsInjectionExpanded] = useState(false);
  const [isOrderExpanded, setIsOrderExpanded] = useState(false);
  const [isInvoiceExpanded, setIsInvoiceExpanded] = useState(false);
  const [isNationalExpanded, setIsNationalExpanded] = useState(false);
  const [isShippingExpanded, setIsShippingExpanded] = useState(false);
  const [isPurchaseExpanded, setIsPurchaseExpanded] = useState(false);
  const [isVietnamExpanded, setIsVietnamExpanded] = useState(false);

  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!supabase) return;

    const fetchUnread = async () => {
      try {
        const { data, error } = await supabase
          .from('notice_board')
          .select('read_by');

        if (error) throw error;

        if (data) {
          let count = 0;
          data.forEach(msg => {
            let readByArray: string[] = [];
            try {
              if (msg.read_by) {
                readByArray = typeof msg.read_by === 'string' ? JSON.parse(msg.read_by) : msg.read_by;
              }
            } catch (e) {
              readByArray = [];
            }
            if (!readByArray.includes(user.loginId)) {
              count++;
            }
          });
          setUnreadCount(count);
        }
      } catch (err) {
        console.error('Sidebar error fetching unread counts:', err);
      }
    };

    fetchUnread();

    const channel = supabase
      .channel('notice_board_sidebar_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notice_board' },
        () => {
          fetchUnread();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user.loginId]);

  const collapseAllCategories = () => {
    setIsInjectionExpanded(false);
    setIsOrderExpanded(false);
    setIsInvoiceExpanded(false);
    setIsNationalExpanded(false);
    setIsShippingExpanded(false);
    setIsPurchaseExpanded(false);
    setIsVietnamExpanded(false);
  };

  const isVisible = (menuName: string) => {
    if (isMaster) return true;
    if (!user.allowedMenus) return false; // 권한 정보가 없으면 기본적으로 숨김
    
    // 1. 직접적으로 메뉴명이 등록되어 있는 경우
    if (user.allowedMenus.includes(menuName)) return true;

    // 1-1. 구버전 / 신버전 권한 호환 처리
    const aliasList = BACKWARD_COMPAT_MENU_MAP[menuName];
    if (aliasList && aliasList.some(alias => user.allowedMenus?.includes(alias))) return true;

    const orderSubs = Object.values(OrderSubCategory) as string[];
    const invoiceSubs = Object.values(InvoiceSubCategory) as string[];
    const purchaseSubs = Object.values(PurchaseOrderSubCategory) as string[];
    const vietnamSubs = Object.values(VietnamSubCategory) as string[];
    const nationalSubs = Object.values(NationalInvoiceSubCategory) as string[];
    const shippingSubs = Object.values(ShippingReportSubCategory) as string[];
    const injectionSubs = Object.values(InjectionOrderSubCategory) as string[];

    // 2. 상위 카테고리 권한이 있을 때 하위 메뉴를 허용하는 로직
    if (orderSubs.includes(menuName) && user.allowedMenus.includes(MainCategory.ORDER)) return true;
    if (invoiceSubs.includes(menuName) && user.allowedMenus.includes(MainCategory.INVOICE)) return true;
    if (purchaseSubs.includes(menuName) && user.allowedMenus.includes(MainCategory.PURCHASE)) return true;
    if (vietnamSubs.includes(menuName) && user.allowedMenus.includes(MainCategory.VIETNAM)) return true;
    if (nationalSubs.includes(menuName) && user.allowedMenus.includes(MainCategory.NATIONAL_INVOICE)) return true;
    if (shippingSubs.includes(menuName) && user.allowedMenus.includes(MainCategory.SHIPPING_REPORT)) return true;
    
    // 3. 사출발주서(INJECTION) 관련 수정 (강제 true 삭제)
    if (injectionSubs.includes(menuName) && user.allowedMenus.includes(MainCategory.INJECTION_ORDER_MAIN)) return true;

    // 4. STORAGE(파일관리) 관련
    if (menuName === 'STORAGE' && user.allowedMenus.includes(MainCategory.STORAGE)) return true;
    if (menuName === PurchaseOrderSubCategory.UPLOAD && user.allowedMenus.includes(MainCategory.STORAGE)) return true;

    return false;
  };

  const renderSubMenu = (sub: string, type: 'ORDER' | 'INVOICE' | 'PURCHASE' | 'VIETNAM' | 'NATIONAL_INVOICE' | 'SHIPPING_REPORT' | 'INJECTION_ORDER_MAIN', isNested: boolean = false) => {
    if (!isVisible(sub)) return null;

    const isActive = (currentView.type === type && normalizeSub((currentView as any).sub || '') === normalizeSub(sub));
    
    let activeBg = 'bg-blue-600';
    if (type === 'INVOICE') activeBg = 'bg-emerald-600';
    if (type === 'NATIONAL_INVOICE') activeBg = 'bg-cyan-600';
    if (type === 'SHIPPING_REPORT') activeBg = 'bg-rose-600';
    if (type === 'PURCHASE') activeBg = 'bg-amber-600';
    if (type === 'INJECTION_ORDER_MAIN') activeBg = 'bg-orange-600';
    if (type === 'VIETNAM') activeBg = 'bg-indigo-600';

    const isExpandable = (
      sub === PurchaseOrderSubCategory.CREATE || 
      sub === VietnamSubCategory.CREATE_ROOT || 
      sub === VietnamSubCategory.COMPLETED_ROOT || 
      sub === OrderSubCategory.APPROVED ||
      sub === InvoiceSubCategory.COMPLETED
    );

    return (
      <button
        key={sub}
        onClick={() => {
          if (sub === PurchaseOrderSubCategory.CREATE) setIsPOWritingExpanded(!isPOWritingExpanded);
          if (sub === VietnamSubCategory.CREATE_ROOT) setIsVNWritingExpanded(!isVNWritingExpanded);
          if (sub === VietnamSubCategory.COMPLETED_ROOT) setIsVNCompletedExpanded(!isVNCompletedExpanded);
          if (sub === OrderSubCategory.APPROVED) setIsOrderApprovedExpanded(!isOrderApprovedExpanded);
          if (sub === InvoiceSubCategory.COMPLETED) setIsInvoiceCompletedExpanded(!isInvoiceCompletedExpanded);

          setView({ type, sub } as ViewState);
          if (!isNested && !isExpandable) {
            onClose();
          }
        }}
        className={`w-full text-left px-4 py-2 text-sm font-semibold rounded-xl transition-all flex items-center justify-between ${
          isActive
            ? `${activeBg} text-white shadow-lg translate-x-1`
            : 'text-slate-400 hover:bg-slate-800 hover:text-white'
        } ${isNested ? 'ml-4 w-[calc(100%-1rem)] text-xs' : ''}`}
      >
        <div className="flex items-center">
          {isNested && <span className="mr-2 opacity-30">└</span>}
          {GLOBAL_SUB_LABELS[sub] || (isEn ? (EN_SUB_LABELS[sub] || sub) : sub)}
        </div>
        {isExpandable && (
          <svg 
            xmlns="http://www.w3.org/2000/svg" 
            className={`h-3 w-3 transition-transform duration-300 ${
              (sub === PurchaseOrderSubCategory.CREATE && isPOWritingExpanded) || 
              (sub === VietnamSubCategory.CREATE_ROOT && isVNWritingExpanded) ||
              (sub === VietnamSubCategory.COMPLETED_ROOT && isVNCompletedExpanded) ||
              (sub === OrderSubCategory.APPROVED && isOrderApprovedExpanded) ||
              (sub === InvoiceSubCategory.COMPLETED && isInvoiceCompletedExpanded) ? 'rotate-180' : ''
            }`} 
            fill="none" 
            viewBox="0 0 24 24" 
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </button>
    );
  };

  return (
    <>
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden transition-opacity" 
          onClick={onClose}
        />
      )}

      <div className={`
        fixed inset-y-0 left-0 w-72 bg-slate-950 text-slate-300 flex flex-col z-50 transition-transform duration-500 md:relative md:translate-x-0 border-r border-slate-800
        ${isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}
      `}>
        <div className="p-8 flex items-center justify-between">
          <button 
            onClick={() => { 
              setView({ type: 'DASHBOARD' }); 
              collapseAllCategories();
              onClose(); 
            }}
            className="group flex items-center gap-3 focus:outline-none"
          >
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20 group-hover:scale-110 transition-transform">
              <span className="text-white font-black text-xl">A</span>
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-black text-white leading-none tracking-tight">AJIN COMM.</span>
              <span className="text-[10px] text-blue-500 font-bold tracking-widest uppercase">ERP System</span>
            </div>
          </button>
          <button onClick={onClose} className="md:hidden p-2 text-slate-500 hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="flex-1 px-4 space-y-6 mt-4 overflow-y-auto pb-8 custom-scrollbar">
          <div className="space-y-1">
            <button
              onClick={() => {
                setView({ type: 'NOTICE_BOARD' });
                onClose();
              }}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border transition-all ${
                currentView.type === 'NOTICE_BOARD'
                  ? 'bg-blue-600 border-blue-500 text-white font-black shadow-lg shadow-blue-500/20'
                  : 'bg-slate-900/50 border-slate-800 text-slate-300 hover:bg-slate-800/50 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4.5 w-4.5 ${currentView.type === 'NOTICE_BOARD' ? 'text-white' : 'text-blue-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                <span className="text-xs font-black uppercase tracking-widest">Notice Board</span>
              </div>
              {unreadCount > 0 && (
                <div className="flex items-center gap-1.5 shrink-0 select-none">
                  <span className="bg-red-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-md flex items-center justify-center animate-pulse shadow-sm shadow-red-500/50 tracking-tight">
                    NEW
                  </span>
                  <span className="bg-slate-800 text-[10px] text-slate-300 font-bold px-1.5 py-0.5 rounded-md border border-slate-700">
                    {unreadCount}
                  </span>
                </div>
              )}
            </button>
          </div>

          {/* Position B: INJECTION SEARCH */}
          {isVisible(MainCategory.INJECTION_SEARCH) && (
            <div className="mb-2">
              <button
                onClick={() => {
                  collapseAllCategories();
                  setView({ type: 'INJECTION_SEARCH' });
                  if (window.innerWidth < 768) onClose();
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition-all ${
                  currentView.type === 'INJECTION_SEARCH'
                    ? 'bg-blue-600 border-blue-500 text-white font-black shadow-lg shadow-blue-500/20'
                    : 'bg-slate-900/50 border-slate-800 text-slate-200 hover:bg-slate-800/50 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 ${currentView.type === 'INJECTION_SEARCH' ? 'text-white' : 'text-cyan-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <span className="text-xs font-black uppercase tracking-widest">INJECTION SEARCH</span>
                </div>
              </button>
            </div>
          )}

          {(isVisible(MainCategory.INJECTION_ORDER_MAIN) || isVisible(InjectionOrderSubCategory.INBOX)) && (
            <div className="space-y-1">
              <div 
                onClick={() => setIsInjectionExpanded(!isInjectionExpanded)}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2 cursor-pointer hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                  </svg>
                  <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">{isEn ? 'INJECTION PO' : '사출발주서'}</h2>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${isInjectionExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {isInjectionExpanded && (
                <div className="space-y-0.5 ml-2 border-l border-slate-800">
                  {renderSubMenu(InjectionOrderSubCategory.CREATE, 'INJECTION_ORDER_MAIN')}
                  {renderSubMenu(InjectionOrderSubCategory.TEMPORARY, 'INJECTION_ORDER_MAIN')}
                  {renderSubMenu(InjectionOrderSubCategory.PENDING, 'INJECTION_ORDER_MAIN')}
                  {renderSubMenu(InjectionOrderSubCategory.REJECTED, 'INJECTION_ORDER_MAIN')}
                  {renderSubMenu(InjectionOrderSubCategory.APPROVED, 'INJECTION_ORDER_MAIN')}
                  {renderSubMenu(InjectionOrderSubCategory.DESTINATION, 'INJECTION_ORDER_MAIN')}
                  {renderSubMenu(InjectionOrderSubCategory.INBOX, 'INJECTION_ORDER_MAIN')}
                </div>
              )}
            </div>
          )}

          {isVisible(MainCategory.ORDER) && (
            <div className="space-y-1">
              <div 
                onClick={() => setIsOrderExpanded(!isOrderExpanded)}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2 cursor-pointer hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">{isEn ? 'INTERNAL ORDER' : '주문서'}</h2>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${isOrderExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {isOrderExpanded && (
                <div className="space-y-0.5 ml-2 border-l border-slate-800">
                  {renderSubMenu(OrderSubCategory.CREATE, 'ORDER')}
                  {renderSubMenu(OrderSubCategory.PENDING, 'ORDER')}
                  <div className="transition-opacity">
                    {renderSubMenu(OrderSubCategory.REJECTED, 'ORDER')}
                    {renderSubMenu(OrderSubCategory.APPROVED, 'ORDER')}
                    {isOrderApprovedExpanded && (
                      <div className="mt-2 pl-4 border-l border-slate-800/50 space-y-0.5 overflow-hidden animate-in slide-in-from-top-2 duration-300">
                        {renderSubMenu(OrderSubCategory.APPROVED_SEOUL, 'ORDER', true)}
                        {renderSubMenu(OrderSubCategory.APPROVED_DAECHEON, 'ORDER', true)}
                        {renderSubMenu(OrderSubCategory.APPROVED_VIETNAM, 'ORDER', true)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {isVisible(MainCategory.INVOICE) && (
            <div className="space-y-1">
              <div 
                onClick={() => setIsInvoiceExpanded(!isInvoiceExpanded)}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2 cursor-pointer hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">{isEn ? 'DELIVERY INVOICE' : '송장'}</h2>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${isInvoiceExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {isInvoiceExpanded && (
                <div className="space-y-0.5 ml-2 border-l border-slate-800">
                  {renderSubMenu(InvoiceSubCategory.CREATE, 'INVOICE')}
                  {renderSubMenu(InvoiceSubCategory.TEMPORARY, 'INVOICE')}
                  <div className="transition-opacity">
                    {renderSubMenu(InvoiceSubCategory.COMPLETED, 'INVOICE')}
                    {isInvoiceCompletedExpanded && (
                      <div className="mt-2 pl-4 border-l border-slate-800/50 space-y-0.5 overflow-hidden animate-in slide-in-from-top-2 duration-300">
                        {renderSubMenu(InvoiceSubCategory.SEOUL, 'INVOICE', true)}
                        {renderSubMenu(InvoiceSubCategory.DAECHEON, 'INVOICE', true)}
                        {renderSubMenu(InvoiceSubCategory.VIETNAM, 'INVOICE', true)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {isVisible(MainCategory.NATIONAL_INVOICE) && (
            <div className="space-y-1">
              <div 
                onClick={() => setIsNationalExpanded(!isNationalExpanded)}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2 cursor-pointer hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-cyan-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">INTERNATIONAL INVOICE</h2>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${isNationalExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {isNationalExpanded && (
                <div className="space-y-0.5 ml-2 border-l border-slate-800">
                  {renderSubMenu(NationalInvoiceSubCategory.CREATE, 'NATIONAL_INVOICE')}
                  {renderSubMenu(NationalInvoiceSubCategory.TEMPORARY, 'NATIONAL_INVOICE')}
                  {renderSubMenu(NationalInvoiceSubCategory.COMPLETED, 'NATIONAL_INVOICE')}
                  {renderSubMenu(NationalInvoiceSubCategory.PACKING_LABEL, 'NATIONAL_INVOICE')}
                </div>
              )}
            </div>
          )}

          {isVisible(MainCategory.SHIPPING_REPORT) && (
            <div className="space-y-1">
              <div 
                onClick={() => setIsShippingExpanded(!isShippingExpanded)}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2 cursor-pointer hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">SHIPMENT REPORT</h2>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${isShippingExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {isShippingExpanded && (
                <div className="space-y-0.5 ml-2 border-l border-slate-800">
                  {renderSubMenu(ShippingReportSubCategory.CREATE, 'SHIPPING_REPORT')}
                  {renderSubMenu(ShippingReportSubCategory.TEMPORARY, 'SHIPPING_REPORT')}
                  {renderSubMenu(ShippingReportSubCategory.COMPLETED, 'SHIPPING_REPORT')}
                </div>
              )}
            </div>
          )}

          {isVisible(MainCategory.PURCHASE) && (
            <div className="space-y-1">
              <div 
                onClick={() => setIsPurchaseExpanded(!isPurchaseExpanded)}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2 cursor-pointer hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                  </svg>
                  <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">{isEn ? 'PURCHASE ORDER' : '발주서'}</h2>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${isPurchaseExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {isPurchaseExpanded && (
                <div className="space-y-0.5 ml-2 border-l border-slate-800">
                  {renderSubMenu(PurchaseOrderSubCategory.CREATE, 'PURCHASE')}
                  {isPOWritingExpanded && (
                    <div className="space-y-0.5 overflow-hidden animate-in slide-in-from-top-2 duration-300">
                    {/* PO1 관련 메뉴를 화면에서 숨김 */}
                      {/* {renderSubMenu(PurchaseOrderSubCategory.PO1, 'PURCHASE', true)} */}
                      {/* {renderSubMenu(PurchaseOrderSubCategory.PO1_TEMP, 'PURCHASE', true)} */}
                      
                      {renderSubMenu(PurchaseOrderSubCategory.PO2, 'PURCHASE', true)}
                      {renderSubMenu(PurchaseOrderSubCategory.PO2_TEMP, 'PURCHASE', true)}
                      {renderSubMenu(PurchaseOrderSubCategory.PO3, 'PURCHASE', true)}
                      {renderSubMenu(PurchaseOrderSubCategory.PO3_TEMP, 'PURCHASE', true)}
                    </div>
                  )}
                  {renderSubMenu(PurchaseOrderSubCategory.PENDING, 'PURCHASE')}
                  {renderSubMenu(PurchaseOrderSubCategory.REJECTED, 'PURCHASE')}
                  {renderSubMenu(PurchaseOrderSubCategory.APPROVED, 'PURCHASE')}
                  {renderSubMenu(PurchaseOrderSubCategory.ARCHIVE, 'PURCHASE')}
                </div>
              )}
            </div>
          )}

          {isVisible(MainCategory.VIETNAM) && (
            <div className="space-y-1">
              <div 
                onClick={() => setIsVietnamExpanded(!isVietnamExpanded)}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2 cursor-pointer hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">{isEn ? 'VN VIETNAM' : 'VN베트남'}</h2>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 text-slate-400 transition-transform duration-300 ${isVietnamExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
              {isVietnamExpanded && (
                <div className="space-y-0.5 ml-2 border-l border-slate-800">
                  {renderSubMenu(VietnamSubCategory.CREATE_ROOT, 'VIETNAM')}
                  {isVNWritingExpanded && (
                    <div className="space-y-0.5 overflow-hidden animate-in slide-in-from-top-2 duration-300">
                      {renderSubMenu(VietnamSubCategory.ORDER, 'VIETNAM', true)}
                      {renderSubMenu(VietnamSubCategory.METAL_ORDER, 'VIETNAM', true)}
                      {renderSubMenu(VietnamSubCategory.PAYMENT, 'VIETNAM', true)}
                      {renderSubMenu(VietnamSubCategory.TEMPORARY, 'VIETNAM', true)}
                    </div>
                  )}
                  {renderSubMenu(VietnamSubCategory.PENDING, 'VIETNAM')}
                  {renderSubMenu(VietnamSubCategory.REJECTED, 'VIETNAM')}
                  {renderSubMenu(VietnamSubCategory.COMPLETED_ROOT, 'VIETNAM')}
                  {isVNCompletedExpanded && (
                    <div className="space-y-0.5 overflow-hidden animate-in slide-in-from-top-2 duration-300">
                      {renderSubMenu(VietnamSubCategory.ORDER_COMPLETED, 'VIETNAM', true)}
                      {renderSubMenu(VietnamSubCategory.METAL_ORDER_COMPLETED, 'VIETNAM', true)}
                      {renderSubMenu(VietnamSubCategory.PAYMENT_COMPLETED, 'VIETNAM', true)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {isVisible(MainCategory.STORAGE) && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">{isEn ? 'FILE STORAGE' : '파일관리'}</h2>
              </div>
              <div className="space-y-0.5 ml-2 border-l border-slate-800">
                <button
                  onClick={() => {
                    setView({ type: 'STORAGE' });
                    onClose();
                  }}
                  className={`w-full text-left px-4 py-2 text-sm font-semibold rounded-xl transition-all flex items-center justify-between ${
                    currentView.type === 'STORAGE'
                      ? 'bg-rose-600 text-white shadow-lg translate-x-1'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {isEn ? 'File Upload' : '파일 업로드'}
                </button>
              </div>
            </div>
          )}

          {/* 휴지통 관리 */}
          <div className="space-y-1 mt-4">
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/50 rounded-xl border border-slate-800 mb-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <h2 className="text-xs font-black text-slate-200 uppercase tracking-widest">{isEn ? 'TRASH' : '휴지통'}</h2>
            </div>
            <div className="space-y-0.5 ml-2 border-l border-slate-800">
              <button
                onClick={() => {
                  setView({ type: 'TRASH' });
                  onClose();
                }}
                className={`w-full text-left px-4 py-2 text-sm font-semibold rounded-xl transition-all flex items-center justify-between ${
                  currentView.type === 'TRASH'
                    ? 'bg-emerald-600 text-white shadow-lg translate-x-1'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span>{isEn ? 'Trash Manager' : '휴지통 관리'}</span>
                <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded-full font-bold">{isEn ? '7 Days' : '7일 보관'}</span>
              </button>
            </div>
          </div>
        </nav>
        
        <div className="p-6 border-t border-slate-900 bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
              <span className="text-[10px] font-bold text-slate-400">{user.initials.slice(0, 2)}</span>
            </div>
            <div className="flex flex-col overflow-hidden">
              <span className="text-xs font-bold text-white truncate">{user.initials}</span>
              <span className="text-[9px] text-slate-500 uppercase tracking-tighter">Authorized Session</span>
            </div>
          </div>
          <p className="mt-4 text-[9px] text-slate-600 font-medium text-center tracking-tighter uppercase opacity-50">© 2024 AJIN COMMUNICATIONS</p>
        </div>
      </div>
    </>
  );
};

export default Sidebar;