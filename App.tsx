
import React, { useState, useEffect } from 'react';
import { 
  OrderSubCategory, 
  UserAccount, 
  ViewState,
  PurchaseOrderSubCategory,
  VietnamSubCategory,
  NationalInvoiceSubCategory,
  InjectionOrderSubCategory
} from './types';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import OrderView from './components/OrderView';
import InvoiceView from './components/InvoiceView';
import NationalInvoice from './components/NationalInvoice';
import InjectionOrderMain from './components/Injection_Order';
import PurchaseOrderView from './components/PurchaseOrderView';
import ShippingReportView from './components/ShippingReportView';
import VietnamOrderView from './components/VietnamOrderView';
import SettingsView from './components/SettingsView';
import AuthView from './components/AuthView';
import Dashboard from './components/Dashboard';
import { NoticeBoardView } from './components/NoticeBoardView';
import { TrashView } from './components/TrashView';
import { InjectionSearchView } from './components/InjectionSearchView';
import { StaleDraftModal } from './components/StaleDraftModal';
import { PageGuideButton } from './components/PageGuideButton';
import { pullStateFromCloud, pushStateToCloud, supabase, subscribeToRealtime, cleanExpiredTrash } from './supabase';
import { runTenDayAutoArchive, runSevenDayRejectedToTrash } from './utils/autoArchive';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [view, setView] = useState<ViewState>({ type: 'DASHBOARD' });
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    let channel: any = null;
    const initApp = async () => {
      setIsSyncing(true);
      await pullStateFromCloud();
      
      // 10일 경과 결재완료/작성완료 문서 자동 이동/저장 실행
      await runTenDayAutoArchive().catch(err => console.error('[Auto Archive Failed]', err));

      // 7일 경과 결재반송 문서 자동 휴지통 이동 실행
      await runSevenDayRejectedToTrash().catch(err => console.error('[7-Day Rejected Trash Failed]', err));

      // 7일 경과 휴지통 아이템 자동 영구삭제 실행
      cleanExpiredTrash().catch(err => console.error('[Trash Auto Cleanup Failed]', err));
      
      const saved = localStorage.getItem('ajin_accounts');
      let accounts: UserAccount[] = saved ? JSON.parse(saved) : [];
      
      const masterId = 'AJ5200';
      if (!accounts.find(u => u.loginId === masterId)) {
        accounts.unshift({ 
          id: 'master-001', 
          loginId: masterId, 
          initials: 'MASTER',
          createdAt: new Date().toISOString(),
          allowedMenus: []
        });
      }

      setUserAccounts(accounts);
      localStorage.setItem('ajin_accounts', JSON.stringify(accounts));

      // Persistent Login Check
      const savedUser = localStorage.getItem('ajin_active_user');
      if (savedUser) {
        try {
          const user = JSON.parse(savedUser);
          // Verify user still exists in accounts
          const found = accounts.find(u => u.loginId === user.loginId);
          if (found) {
            setCurrentUser(found);
          }
        } catch (e) {
          console.error('Failed to parse saved user', e);
        }
      }

      setIsLoading(false);
      setIsSyncing(false);

      // 실시간 구독 설정
      channel = subscribeToRealtime(async () => {
        await runTenDayAutoArchive().catch(err => console.error('[Auto Archive Failed]', err));
        await runSevenDayRejectedToTrash().catch(err => console.error('[7-Day Rejected Trash Failed]', err));
        setDataVersion(v => v + 1);
        // 계정 정보가 바뀌었을 수 있으므로 다시 로드
        const updatedAccounts: UserAccount[] = JSON.parse(localStorage.getItem('ajin_accounts') || '[]');
        setUserAccounts(updatedAccounts);
        setCurrentUser(prev => {
          if (!prev) return prev;
          const fresh = updatedAccounts.find(a => a.loginId === prev.loginId);
          if (fresh) {
            localStorage.setItem('ajin_active_user', JSON.stringify(fresh));
            return fresh;
          }
          return prev;
        });
      });
    };

    initApp();

    return () => {
      if (channel) supabase?.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    const handleSync = async () => {
      if (!currentUser) return;
      setIsSyncing(true);
      const updated = await pullStateFromCloud();
      const autoRes = await runTenDayAutoArchive().catch(() => ({ updated: false, count: 0 }));
      const rejectedRes = await runSevenDayRejectedToTrash().catch(() => ({ updated: false, count: 0 }));
      cleanExpiredTrash().catch(err => console.error('[Trash Auto Cleanup Failed]', err));
      if (updated || autoRes?.updated || rejectedRes?.updated) {
        setDataVersion(v => v + 1);
      }
      try {
        const updatedAccounts: UserAccount[] = JSON.parse(localStorage.getItem('ajin_accounts') || '[]');
        if (updatedAccounts.length > 0) {
          setUserAccounts(updatedAccounts);
          setCurrentUser(prev => {
            if (!prev) return prev;
            const fresh = updatedAccounts.find(a => a.loginId === prev.loginId);
            if (fresh && JSON.stringify(fresh) !== JSON.stringify(prev)) {
              localStorage.setItem('ajin_active_user', JSON.stringify(fresh));
              return fresh;
            }
            return prev;
          });
        }
      } catch (e) {
        console.error('[Account Focus Sync Error]', e);
      }
      setIsSyncing(false);
    };

    window.addEventListener('focus', handleSync);
    
    return () => {
      window.removeEventListener('focus', handleSync);
    };
  }, [currentUser]);

  // Synchronize browser back/forward buttons (History API) to prevent exit on back gesture
  useEffect(() => {
    if (!currentUser) return;

    try {
      if (window && window.history && !window.history.state) {
        window.history.replaceState({ type: 'DASHBOARD' }, '', '');
      }
    } catch (e) {
      console.warn('History API not supported or restricted in this environment:', e);
    }

    const handlePopState = (event: PopStateEvent) => {
      try {
        if (event.state && event.state.type) {
          setView(event.state as ViewState);
        } else {
          setView({ type: 'DASHBOARD' });
        }
      } catch (e) {
        console.error('popstate event handling error:', e);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [currentUser]);

  const handleSetView = async (v: ViewState) => {
    setIsSyncing(true);
    setIsSyncing(false);
    
    try {
      const currentStr = JSON.stringify(view);
      const targetStr = JSON.stringify(v);
      if (currentStr !== targetStr) {
        window.history.pushState(v, '', '');
      }
    } catch (e) {
      console.error('History API error:', e);
    }

    setView(v);
    setIsSidebarOpen(false);
  };

  const handleLogin = (loginId: string) => {
    const normalizedId = loginId.trim().toUpperCase();
    const found = userAccounts.find(u => u.loginId === normalizedId);
    if (found) {
      setCurrentUser(found);
      localStorage.setItem('ajin_active_user', JSON.stringify(found));
      setView({ type: 'DASHBOARD' });
    } else alert('등록되지 않은 번호입니다.');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('ajin_active_user');
    setView({ type: 'DASHBOARD' });
    setIsSidebarOpen(false);
  };

  const updateAccounts = async (newAccounts: UserAccount[]) => {
    const masterId = 'AJ5200';
    let finalAccounts = [...newAccounts];
    if (!newAccounts.some(u => u.loginId === masterId)) {
      const masterAcc = userAccounts.find(u => u.loginId === masterId);
      if (masterAcc) finalAccounts.unshift(masterAcc);
    }
    setUserAccounts(finalAccounts);
    localStorage.setItem('ajin_accounts', JSON.stringify(finalAccounts));
    setIsSyncing(true);
  
    setIsSyncing(false);
  };

  if (isLoading) return <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white"><div className="w-16 h-16 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin mb-4"></div><p>AJIN COMM. ERP Loading...</p></div>;
  if (!currentUser) return <AuthView onLogin={handleLogin} />;
  const isMaster = currentUser.loginId === 'AJ5200';

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden relative">
      <Sidebar currentView={view} setView={handleSetView} user={currentUser} isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header userName={currentUser.initials} isMaster={isMaster} isEnglish={!!currentUser.englishMode} onLogout={handleLogout} onSettings={() => isMaster && handleSetView({ type: 'SETTINGS' })} onHome={() => handleSetView({ type: 'DASHBOARD' })} onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} isSyncing={isSyncing} />
        <main className="flex-1 overflow-y-auto p-2 md:p-10 landscape:p-4 landscape:md:p-6 custom-scrollbar">
          <div className="max-w-7xl mx-auto w-full">
            <div className="no-print mb-2 flex items-center justify-start">
              <PageGuideButton currentView={view} userInitials={currentUser.initials} englishMode={!!currentUser.englishMode} />
            </div>
            {view.type === 'DASHBOARD' && <Dashboard user={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'ORDER' && <OrderView key={`order-${view.sub}`} sub={view.sub} currentUser={currentUser} userAccounts={userAccounts} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'INVOICE' && <InvoiceView key={`invoice-${view.sub}`} sub={view.sub} currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'PURCHASE' && view.sub !== PurchaseOrderSubCategory.INJECTION_ORDER && <PurchaseOrderView key={`purchase-${view.sub}`} sub={view.sub} currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'INJECTION_ORDER_MAIN' && <InjectionOrderMain key={`injection-main-${view.sub}`} sub={view.sub} currentUser={currentUser} userAccounts={userAccounts} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'INJECTION_SEARCH' && <InjectionSearchView currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'VIETNAM' && <VietnamOrderView key={`vietnam-${view.sub}`} sub={view.sub} currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'NATIONAL_INVOICE' && <NationalInvoice key="national-invoice" sub={view.sub as NationalInvoiceSubCategory} editId={view.editId} currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'SHIPPING_REPORT' && <ShippingReportView key={`shipping-${view.sub}-${view.editId || ''}`} sub={view.sub as any} editId={view.editId} currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'STORAGE' && <PurchaseOrderView key="storage-view" sub={PurchaseOrderSubCategory.UPLOAD} currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'NOTICE_BOARD' && <NoticeBoardView key="notice-board-view" currentUser={currentUser} dataVersion={dataVersion} />}
            {view.type === 'TRASH' && <TrashView currentUser={currentUser} setView={handleSetView} dataVersion={dataVersion} />}
            {view.type === 'SETTINGS' && isMaster && <SettingsView accounts={userAccounts} onUpdate={updateAccounts} setView={handleSetView} />}
          </div>
        </main>
      </div>
      <StaleDraftModal
        currentUser={currentUser}
        dataVersion={dataVersion}
        setView={handleSetView}
        onDataUpdated={() => setDataVersion(v => v + 1)}
      />
    </div>
  );
};

export default App;
