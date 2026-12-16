
import React, { useState, useEffect } from 'react';
import { 
  UserAccount, 
  OrderSubCategory, 
  InvoiceSubCategory, 
  PurchaseOrderSubCategory, 
  VietnamSubCategory,
  InjectionOrderSubCategory,
  ViewState, 
  Announcement,
  MainCategory 
} from '../types';
import { pushStateToCloud, saveRecipient, deleteRecipient } from '../supabase';

interface DashboardProps {
  user: UserAccount;
  setView: (v: ViewState) => void | Promise<void>;
  dataVersion?: number;
}

const Dashboard: React.FC<DashboardProps> = ({ user, setView, dataVersion }) => {
  const isMaster = user.loginId === 'AJ5200';
  const isEn = !!user.englishMode;
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [newNotice, setNewNotice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  // 내 결재 대기 상태 관리
  const [myApprovals, setMyApprovals] = useState<{
    injection: number;
    order: number;
    purchase: number;
    vietnam: number;
    total: number;
  }>({
    injection: 0,
    order: 0,
    purchase: 0,
    vietnam: 0,
    total: 0
  });

  // 카운트 상태 관리
  const [counts, setCounts] = useState({
    order: { pending: 0, rejected: 0, approved: 0 },
    invoice: { seoul: 0, daechon: 0, vietnam: 0 },
    purchase: { pending: 0, rejected: 0, approved: 0 },
    injection: { pending: 0, rejected: 0, approved: 0, inbox: 0 },
    vietnam: { pending: 0, rejected: 0, completed: 0 }
  });

  useEffect(() => {
    // 공지 / 요청사항 로드
    const savedNotices = localStorage.getItem('ajin_notices');
    if (savedNotices) {
      try {
        const parsed = JSON.parse(savedNotices) as Announcement[];
        const sorted = [...parsed].sort((a, b) => {
          const numA = Number(a.id);
          const numB = Number(b.id);
          if (!isNaN(numA) && !isNaN(numB)) {
            return numB - numA;
          }
          return b.id.localeCompare(a.id);
        });
        setAnnouncements(sorted);
      } catch (e) {
        setAnnouncements(JSON.parse(savedNotices));
      }
    }

    // 모든 문서 데이터 로드 및 카운트 집계
    const orders = JSON.parse(localStorage.getItem('ajin_orders') || '[]');
    const invoices = JSON.parse(localStorage.getItem('ajin_invoices') || '[]');
    const pOrders = JSON.parse(localStorage.getItem('ajin_purchase_orders') || '[]');
    const vOrders = JSON.parse(localStorage.getItem('ajin_vietnam_orders') || '[]');
    const injectionOrders = JSON.parse(localStorage.getItem('ajin_injection_orders') || '[]');

    const userInit = (user.initials || '').toUpperCase().trim();
    const isMasterUser = user.loginId === 'AJ5200' || userInit === 'MASTER';

    // 1. 사출 발주서 결재 대기 건수 계산 (로그인 사용자 맞춤)
    const pendingInjCount = injectionOrders.filter((o: any) => {
      if (o.status !== InjectionOrderSubCategory.PENDING) return false;
      if (isMasterUser) return true;
      const stamps = o.stamps || {};
      const isInj = o.id?.startsWith('inj-');
      if (userInit === '형춘') return !stamps.design;
      if (userInit === '무연') return stamps.design && !stamps.director;
      if (userInit === 'DAVID') return !isInj && stamps.director && !stamps.ceo;
      return false;
    }).length;

    // 2. 주문서 결재 대기 건수 계산 (로그인 사용자 맞춤)
    const pendingOrdCount = orders.filter((o: any) => {
      if (o.status !== OrderSubCategory.PENDING) return false;
      if (isMasterUser) return true;
      const stamps = o.stamps || {};
      const isSeoul = o.location === 'SEOUL';
      const headDone = !!stamps.head || (isSeoul && !!o.skipHead);
      const managerDone = !!stamps.manager || (isSeoul && !!o.skipManager);
      if (userInit === '의순') return !(isSeoul && o.skipHead) && !stamps.head;
      if (userInit === '재성') return isSeoul ? (!o.skipManager && headDone && !stamps.manager) : !stamps.manager;
      if (userInit === '무연') return isSeoul ? (headDone && managerDone && !stamps.director) : (stamps.head && !stamps.director);
      return false;
    }).length;

    // 3. 발주서 결재 대기 건수 계산 (로그인 사용자 맞춤)
    const pendingPurCount = pOrders.filter((o: any) => {
      if (o.code === 'INJECTION') return false;
      if (o.status !== PurchaseOrderSubCategory.PENDING) return false;
      if (isMasterUser) return true;
      const stamps = o.stamps || {};
      const designDone = !!stamps.design || !!o.skipDesign;
      const directorDone = !!stamps.director || !!o.skipDirector;
      if (userInit === '형춘') return !o.skipDesign && !stamps.design;
      if (userInit === '무연') return !o.skipDirector && designDone && !stamps.director;
      if (userInit === 'DAVID') return !o.skipCeo && designDone && directorDone && !stamps.ceo;
      return false;
    }).length;

    // 4. VN베트남 결재 대기 건수 계산 (로그인 사용자 맞춤)
    const pendingVnCount = vOrders.filter((o: any) => {
      if (o.status !== VietnamSubCategory.PENDING) return false;
      if (isMasterUser) return true;
      const stamps = o.stamps || {};
      if (userInit === '의순') return !stamps.head;
      return false;
    }).length;

    setMyApprovals({
      injection: pendingInjCount,
      order: pendingOrdCount,
      purchase: pendingPurCount,
      vietnam: pendingVnCount,
      total: pendingInjCount + pendingOrdCount + pendingPurCount + pendingVnCount
    });

    setCounts({
      order: {
        pending: orders.filter((o: any) => o.status === OrderSubCategory.PENDING).length,
        rejected: orders.filter((o: any) => o.status === OrderSubCategory.REJECTED).length,
        approved: orders.filter((o: any) => o.status === OrderSubCategory.APPROVED).length
      },
      invoice: {
        seoul: invoices.filter((inv: any) => 
          (inv.status === '결재대기' || inv.status === InvoiceSubCategory.COMPLETED) && 
          inv.recipient === 'SEOUL'
        ).length,
        daechon: invoices.filter((inv: any) => 
          (inv.status === '결재대기' || inv.status === InvoiceSubCategory.COMPLETED) && 
          inv.recipient === 'DAECHEON'
        ).length,
        vietnam: invoices.filter((inv: any) => 
          (inv.status === '결재대기' || inv.status === InvoiceSubCategory.COMPLETED) && 
          inv.recipient === 'VIETNAM'
        ).length
      },
      purchase: {
        pending: pOrders.filter((o: any) => o.code !== 'INJECTION' && o.status === PurchaseOrderSubCategory.PENDING).length,
        rejected: pOrders.filter((o: any) => o.code !== 'INJECTION' && o.status === PurchaseOrderSubCategory.REJECTED).length,
        approved: pOrders.filter((o: any) => o.code !== 'INJECTION' && o.status === PurchaseOrderSubCategory.APPROVED &&
  !o.stamps?.final).length
},
      injection: {
        pending: injectionOrders.filter((o: any) => o.status === InjectionOrderSubCategory.PENDING).length,
        rejected: injectionOrders.filter((o: any) => o.status === InjectionOrderSubCategory.REJECTED).length,
        approved: injectionOrders.filter((o: any) => o.status === InjectionOrderSubCategory.APPROVED).length,
        inbox: injectionOrders.filter((o: any) => o.status === InjectionOrderSubCategory.INBOX).length
      },
      vietnam: {
        pending: vOrders.filter((o: any) => o.status === VietnamSubCategory.PENDING).length,
        rejected: vOrders.filter((o: any) => o.status === VietnamSubCategory.REJECTED).length,
        completed: vOrders.filter((o: any) => o.status === VietnamSubCategory.COMPLETED_ROOT).length
      },
    });
  }, [dataVersion, user]);

  const isVisible = (menuName: string) => {
    if (isMaster) return true;
    if (user.allowedMenus?.includes(menuName)) return true;

    // Check if it's a sub-category and its parent is allowed
    const orderSubs = Object.values(OrderSubCategory) as string[];
    const invoiceSubs = Object.values(InvoiceSubCategory) as string[];
    const purchaseSubs = Object.values(PurchaseOrderSubCategory) as string[];
    const vietnamSubs = Object.values(VietnamSubCategory) as string[];
    const injectionSubs = Object.values(InjectionOrderSubCategory) as string[];

    if (orderSubs.includes(menuName) && user.allowedMenus?.includes(MainCategory.ORDER)) return true;
    if (invoiceSubs.includes(menuName) && user.allowedMenus?.includes(MainCategory.INVOICE)) return true;
    if (purchaseSubs.includes(menuName) && user.allowedMenus?.includes(MainCategory.PURCHASE)) return true;
    if (injectionSubs.includes(menuName) && user.allowedMenus?.includes(MainCategory.INJECTION_ORDER_MAIN)) return true;
    if (vietnamSubs.includes(menuName) && user.allowedMenus?.includes(MainCategory.VIETNAM)) return true;

    return false;
  };

  const saveNotices = (notices: Announcement[]) => {
    const sorted = [...notices].sort((a, b) => {
      const numA = Number(a.id);
      const numB = Number(b.id);
      if (!isNaN(numA) && !isNaN(numB)) {
        return numB - numA;
      }
      return b.id.localeCompare(a.id);
    });
    setAnnouncements(sorted);
    localStorage.setItem('ajin_notices', JSON.stringify(sorted));
    pushStateToCloud(); // 공지 / 요청사항은 즉시 반영
  };

  const handleAddNotice = async () => {
    if (!newNotice.trim()) return;
    if (editingId) {
      const updated = announcements.map(n => n.id === editingId ? { ...n, content: newNotice } : n);
      
      // Supabase recipients 테이블에 먼저 저장 (동기화 레이스 컨디션 방지)
      await saveRecipient({
        id: `notice-${editingId}`,
        name: user.initials,
        remark: newNotice,
        category: 'NOTICE'
      });

      saveNotices(updated);
      setEditingId(null);
    } else {
      const id = Date.now().toString();
      const notice: Announcement = {
        id,
        content: newNotice,
        date: new Date().toLocaleDateString('ko-KR').replace(/\.$/, ''),
        authorInitials: user.initials,
        isNew: true
      };

      // Supabase recipients 테이블에 먼저 저장 (동기화 레이스 컨디션 방지)
      await saveRecipient({
        id: `notice-${id}`,
        name: user.initials,
        remark: newNotice,
        category: 'NOTICE'
      });

      saveNotices([notice, ...announcements]);
    }
    setNewNotice('');
  };

  const handleDeleteNotice = async (id: string) => {
    if (!confirm(isEn ? 'Are you sure you want to delete this notice?' : '정말 삭제하시겠습니까?')) return;
    await deleteRecipient(`notice-${id}`);
    saveNotices(announcements.filter(n => n.id !== id));
  };

  const startEdit = (n: Announcement) => {
    setNewNotice(n.content);
    setEditingId(n.id);
  };

  const StatCard = ({ title, count, onClick, colorClass, statusLabel }: any) => {
    if (!isVisible(statusLabel)) return null;
    return (
      <button 
        onClick={onClick}
        className={`bg-white p-3 md:p-5 landscape:p-2.5 rounded-xl md:rounded-2xl shadow-sm border border-slate-200 hover:border-${colorClass}-500 hover:shadow-md transition-all text-left group`}
      >
        <p className="text-slate-400 text-[9px] md:text-xs landscape:text-[8px] font-bold uppercase tracking-wider mb-1">{title}</p>
        <div className="flex items-end justify-between">
          <p className={`text-lg md:text-2xl landscape:text-base font-black text-slate-900 ${count > 0 ? 'animate-blink' : ''}`}>
            {count} <span className="text-xs md:sm landscape:text-[10px] font-medium text-slate-400">{isEn ? 'docs' : '건'}</span>
          </p>
          <div className={`w-7 h-7 md:w-8 md:h-8 landscape:w-6 landscape:h-6 rounded-lg bg-${colorClass}-50 flex items-center justify-center group-hover:bg-${colorClass}-500 transition-colors`}>
            <svg xmlns="http://www.w3.org/2000/svg" className={`h-3.5 w-3.5 md:h-4 md:w-4 landscape:h-3 landscape:w-3 text-${colorClass}-600 group-hover:text-white`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </div>
      </button>
    );
  };

  const CategorySection = ({ title, mainCat, children }: any) => {
    if (!isVisible(mainCat)) return null;
    return (
      <div className="space-y-2 md:space-y-3">
        <h3 className="text-[10px] md:text-xs font-black text-slate-400 uppercase tracking-[0.2em] ml-1">{title}</h3>
        <div className="grid grid-cols-2 landscape:grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 gap-2 md:gap-4">
          {children}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 md:space-y-12 animate-in fade-in duration-700">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-4 md:mb-10">
        <div className="space-y-1 shrink-0">
          <h2 className="text-xl md:text-4xl font-black text-slate-900 tracking-tight">{isEn ? 'Dashboard' : '대시보드'}</h2>
          <p className="text-slate-500 text-[9px] md:text-sm font-medium uppercase tracking-wider">System Status & Announcements</p>
        </div>

        {/* Area A: 내 결재 대기 문서 위젯 (결재할 문서가 1건 이상 있을 때만 짠! 하고 표시) */}
        {myApprovals.total > 0 && (
          <div className="w-full xl:flex-1 xl:max-w-2xl xl:mx-4 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="p-3 md:py-2.5 md:px-5 rounded-2xl border bg-rose-50/80 border-rose-200 shadow-sm transition-all">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-2.5 w-2.5 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600"></span>
                    </span>
                    <span className="text-xs md:text-sm font-black text-slate-800">
                      {isEn ? 'My Pending Approvals :' : '내 결재 대기 문서 :'} <span className="text-sm md:text-base font-black text-rose-600">{isEn ? `${myApprovals.total} Total` : `총 ${myApprovals.total}건`}</span>
                    </span>
                  </div>
                  <p className="text-[10px] md:text-xs text-slate-500 font-bold mt-0.5 ml-4.5">
                    {isEn ? 'Documents awaiting your approval — click to review' : '승인이 필요한 문서 대기 중 - 클릭하여 이동'}
                  </p>
                </div>

                {/* 결재를 해야하는 카테고리만 표기 */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 sm:pt-0">
                  {myApprovals.injection > 0 && (
                    <button 
                      onClick={() => setView({ type: 'INJECTION_ORDER_MAIN', sub: InjectionOrderSubCategory.PENDING })}
                      className="px-2.5 py-1 bg-orange-600 hover:bg-orange-700 active:scale-95 text-white rounded-lg text-[11px] md:text-xs font-black shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                      title={isEn ? 'Go to Injection PO Pending' : '사출 발주서 결재대기로 이동'}
                    >
                      <span>{isEn ? `Injection PO (${myApprovals.injection})` : `사출 발주서 ${myApprovals.injection}건`}</span>
                      <span className="text-[9px] opacity-90">→</span>
                    </button>
                  )}
                  {myApprovals.order > 0 && (
                    <button 
                      onClick={() => setView({ type: 'ORDER', sub: OrderSubCategory.PENDING })}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-lg text-[11px] md:text-xs font-black shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                      title={isEn ? 'Go to Order Pending' : '주문서 결재대기로 이동'}
                    >
                      <span>{isEn ? `Orders (${myApprovals.order})` : `주문서 ${myApprovals.order}건`}</span>
                      <span className="text-[9px] opacity-90">→</span>
                    </button>
                  )}
                  {myApprovals.purchase > 0 && (
                    <button 
                      onClick={() => setView({ type: 'PURCHASE', sub: PurchaseOrderSubCategory.PENDING })}
                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white rounded-lg text-[11px] md:text-xs font-black shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                      title={isEn ? 'Go to PO Pending' : '발주서 결재대기로 이동'}
                    >
                      <span>{isEn ? `PO (${myApprovals.purchase})` : `발주서 ${myApprovals.purchase}건`}</span>
                      <span className="text-[9px] opacity-90">→</span>
                    </button>
                  )}
                  {myApprovals.vietnam > 0 && (
                    <button 
                      onClick={() => setView({ type: 'VIETNAM', sub: VietnamSubCategory.PENDING })}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-lg text-[11px] md:text-xs font-black shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                      title={isEn ? 'Go to VN Pending' : 'VN 베트남 결재대기로 이동'}
                    >
                      <span>{isEn ? `VN (${myApprovals.vietnam})` : `VN 베트남 ${myApprovals.vietnam}건`}</span>
                      <span className="text-[9px] opacity-90">→</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className={`shrink-0 w-full md:w-auto px-3 py-1.5 md:px-4 md:py-2 rounded-xl md:rounded-2xl border flex items-center justify-between md:justify-start gap-2 md:gap-3 ${isMaster ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-2">
            <div className={`w-1 h-1 md:w-2 md:h-2 rounded-full ${isMaster ? 'bg-amber-500 animate-ping' : 'bg-emerald-500 animate-pulse'}`}></div>
            <span className="text-[9px] md:text-xs font-black text-slate-700 uppercase tracking-tight">{user.initials} {isMaster && '(MASTER)'}</span>
          </div>
          <span className="md:hidden text-[7px] font-bold text-slate-400 uppercase tracking-widest">Active Session</span>
        </div>
      </div>

      <div className="space-y-6 md:space-y-12">
        {/* 사출발주서 섹션 */}
        <CategorySection title={isEn ? 'Injection Purchase Orders' : '사출발주서 현황'} mainCat={MainCategory.INJECTION_ORDER_MAIN}>
          <StatCard title={isEn ? 'Injection Pending' : '사출 결재대기'} count={counts.injection.pending} colorClass="orange" statusLabel={InjectionOrderSubCategory.PENDING} onClick={() => setView({ type: 'INJECTION_ORDER_MAIN', sub: InjectionOrderSubCategory.PENDING })} />
          <StatCard title={isEn ? 'Injection Rejected' : '사출 결재반송'} count={counts.injection.rejected} colorClass="rose" statusLabel={InjectionOrderSubCategory.REJECTED} onClick={() => setView({ type: 'INJECTION_ORDER_MAIN', sub: InjectionOrderSubCategory.REJECTED })} />
          <StatCard title={isEn ? 'Injection Approved' : '사출 결재완료'} count={counts.injection.approved} colorClass="amber" statusLabel={InjectionOrderSubCategory.APPROVED} onClick={() => setView({ type: 'INJECTION_ORDER_MAIN', sub: InjectionOrderSubCategory.APPROVED })} />
        </CategorySection>

        {/* 주문서 섹션 */}
        <CategorySection title={isEn ? 'Internal Orders' : '주문서 현황'} mainCat={MainCategory.ORDER}>
          <StatCard title={isEn ? 'Pending' : '결재대기'} count={counts.order.pending} colorClass="blue" statusLabel={OrderSubCategory.PENDING} onClick={() => setView({ type: 'ORDER', sub: OrderSubCategory.PENDING })} />
          <StatCard title={isEn ? 'Rejected' : '결재반송'} count={counts.order.rejected} colorClass="red" statusLabel={OrderSubCategory.REJECTED} onClick={() => setView({ type: 'ORDER', sub: OrderSubCategory.REJECTED })} />
          <StatCard title={isEn ? 'Approved' : '결재완료'} count={counts.order.approved} colorClass="indigo" statusLabel={OrderSubCategory.APPROVED} onClick={() => setView({ type: 'ORDER', sub: OrderSubCategory.APPROVED })} />
        </CategorySection>

        {/* 송장 섹션 */}
        <CategorySection title={isEn ? 'Delivery Invoices' : '송장 현황'} mainCat={MainCategory.INVOICE}>
          <StatCard title={isEn ? 'Seoul' : '서울'} count={counts.invoice.seoul} colorClass="blue" statusLabel={InvoiceSubCategory.SEOUL} onClick={() => setView({ type: 'INVOICE', sub: InvoiceSubCategory.COMPLETED })} />
          <StatCard title={isEn ? 'Daecheon' : '대천'} count={counts.invoice.daechon} colorClass="emerald" statusLabel={InvoiceSubCategory.DAECHEON} onClick={() => setView({ type: 'INVOICE', sub: InvoiceSubCategory.COMPLETED })} />
          <StatCard title={isEn ? 'Vietnam' : '베트남'} count={counts.invoice.vietnam} colorClass="amber" statusLabel={InvoiceSubCategory.VIETNAM} onClick={() => setView({ type: 'INVOICE', sub: InvoiceSubCategory.COMPLETED })} />
        </CategorySection>

        {/* 발주서 섹션 */}
        <CategorySection title={isEn ? 'External Purchase Orders' : '발주서 현황'} mainCat={MainCategory.PURCHASE}>
          <StatCard title={isEn ? 'PO Pending' : 'PO 결재대기'} count={counts.purchase.pending} colorClass="amber" statusLabel={PurchaseOrderSubCategory.PENDING} onClick={() => setView({ type: 'PURCHASE', sub: PurchaseOrderSubCategory.PENDING })} />
          <StatCard title={isEn ? 'PO Rejected' : 'PO 결재반송'} count={counts.purchase.rejected} colorClass="orange" statusLabel={PurchaseOrderSubCategory.REJECTED} onClick={() => setView({ type: 'PURCHASE', sub: PurchaseOrderSubCategory.REJECTED })} />
          <StatCard title={isEn ? 'PO Approved' : 'PO 결재완료'} count={counts.purchase.approved} colorClass="indigo" statusLabel={PurchaseOrderSubCategory.APPROVED} onClick={() => setView({ type: 'PURCHASE', sub: PurchaseOrderSubCategory.APPROVED })} />
        </CategorySection>

        {/* VN베트남 섹션 */}
        <CategorySection title={isEn ? 'VN Vietnam Status' : 'VN베트남 현황'} mainCat={MainCategory.VIETNAM}>
          <StatCard title={isEn ? 'VN Pending' : 'VN 결재대기'} count={counts.vietnam.pending} colorClass="indigo" statusLabel={VietnamSubCategory.PENDING} onClick={() => setView({ type: 'VIETNAM', sub: VietnamSubCategory.PENDING })} />
          <StatCard title={isEn ? 'VN Rejected' : 'VN 결재반송'} count={counts.vietnam.rejected} colorClass="rose" statusLabel={VietnamSubCategory.REJECTED} onClick={() => setView({ type: 'VIETNAM', sub: VietnamSubCategory.REJECTED })} />
          <StatCard title={isEn ? 'VN Completed' : 'VN 결재완료'} count={counts.vietnam.completed} colorClass="violet" statusLabel={VietnamSubCategory.COMPLETED_ROOT} onClick={() => setView({ type: 'VIETNAM', sub: VietnamSubCategory.COMPLETED_ROOT })} />
        </CategorySection>
      </div>

      <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex justify-between items-center mb-8">
          <h3 className="text-xl font-black flex items-center gap-3">
            <div className="w-2 h-6 bg-slate-900 rounded-full"></div>
            {isEn ? 'Notices & Requests' : '공지 / 요청사항'}
          </h3>
        </div>

        <div className="mb-8 p-5 bg-slate-50 rounded-2xl border border-slate-200">
          <p className="text-[10px] font-black text-slate-400 mb-3 uppercase tracking-widest">Notice & Request Administration</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <input 
              type="text" 
              value={newNotice} 
              onChange={(e) => setNewNotice(e.target.value)}
              placeholder={isEn ? 'Enter a notice or request...' : '공지 또는 요청 내용을 입력해 주세요.'}
              className="flex-1 px-5 py-3 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            />
            <div className="flex gap-2">
              <button 
                onClick={handleAddNotice}
                className="flex-1 sm:flex-none px-8 py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-blue-600 transition-all text-sm whitespace-nowrap"
              >
                {editingId ? (isEn ? 'Update' : '수정') : (isEn ? 'Post' : '요청')}
              </button>
              {editingId && (
                <button 
                  onClick={() => { setEditingId(null); setNewNotice(''); }}
                  className="flex-1 sm:flex-none px-4 py-3 bg-slate-200 text-slate-600 rounded-xl font-bold text-sm"
                >
                  {isEn ? 'Cancel' : '취소'}
                </button>
              )}
            </div>
          </div>
        </div>

        <ul className="space-y-2">
          {announcements.length === 0 ? (
            <li className="py-12 text-center text-slate-400 font-medium italic">
              {isEn ? 'No notices or requests posted.' : '등록된 공지 / 요청사항이 없습니다.'}
            </li>
          ) : (
            [...announcements]
              .sort((a, b) => {
                const numA = Number(a.id);
                const numB = Number(b.id);
                if (!isNaN(numA) && !isNaN(numB)) {
                  return numB - numA;
                }
                return b.id.localeCompare(a.id);
              })
              .map(n => (
              <li key={n.id} className="group flex flex-col sm:flex-row sm:items-center justify-between py-3.5 px-5 border border-transparent hover:border-slate-100 hover:bg-slate-50 rounded-2xl transition-all gap-3">
                <div className="flex items-center gap-3 overflow-hidden">
                  {n.isNew && <span className="shrink-0 text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-black tracking-tighter">NEW</span>}
                  <span className="text-slate-700 font-bold text-sm truncate">{n.content}</span>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-6 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 font-mono font-bold">{n.date}</span>
                    {n.authorInitials && <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-black">{n.authorInitials}</span>}
                  </div>
                  <div className="flex gap-4 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => startEdit(n)} className="text-[11px] font-black text-blue-600 hover:underline">{isEn ? 'Edit' : '수정'}</button>
                    <button onClick={() => handleDeleteNotice(n.id)} className="text-[11px] font-black text-red-500 hover:underline">{isEn ? 'Delete' : '삭제'}</button>
                  </div>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
};

export default Dashboard;
