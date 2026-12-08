import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpToLine, Bell, Search } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { FinanceScreen } from './screens/FinanceScreen';
import { InventoryScreen } from './screens/InventoryScreen';
import { LoginScreen } from './screens/LoginScreen';
import { OrdersScreen } from './screens/OrdersScreen';
import { PaymentScreen } from './screens/PaymentScreen';
import { ProductsScreen } from './screens/ProductsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { StoresScreen } from './screens/StoresScreen';
import { SuppliersScreen } from './screens/SuppliersScreen';
import { ProductDevScreen } from './screens/ProductDevScreen';
import { useAppStore } from './store/useAppStore';
import { useProductDevStore } from './store/useProductDevStore';
import { KnowledgeBasePanel } from './components/KnowledgeBasePanel';
import {
  canViewFinance,
  canViewInventory,
  canViewOrders,
  canViewPayment,
  canViewProducts,
  canViewReports,
  canViewStores,
  canViewSuppliers,
  canViewProductDev,
} from './utils/permissions';

type TabKey = 'products' | 'inventory' | 'orders' | 'payment' | 'finance' | 'reports' | 'profile' | 'stores' | 'suppliers' | 'productDev';

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  tab: TabKey;
  entityId: string;
  resultType: 'product' | 'inventory' | 'order';
}

function App() {
  const {
    user,
    fetchAllData,
    ensureActiveSession,
    signOut,
    isLoading,
    markAllNotificationsRead,
    markNotificationRead,
    notifications,
    products,
    orders,
    schemaError,
    schemaVersion,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<TabKey>('products');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);

  const allowedTabs = useMemo<TabKey[]>(() => {
    if (!user) {
      return ['products'];
    }

    const role = user.role;
    const tabs: TabKey[] = ['profile'];
    if (canViewProducts(role)) tabs.unshift('products');
    if (canViewInventory(role)) tabs.push('inventory');
    if (canViewOrders(role)) tabs.push('orders');
    if (canViewPayment(role)) tabs.push('payment');
    if (canViewFinance(role)) tabs.push('finance');
    if (canViewReports(role)) tabs.push('reports');
    if (canViewStores(role)) tabs.push('stores');
    if (canViewSuppliers(role)) tabs.push('suppliers');
    if (canViewProductDev(role)) tabs.push('productDev');
    return tabs;
  }, [user]);

  const switchToTab = (tab: TabKey): void => {
    if (allowedTabs.includes(tab)) {
      setActiveTab(tab);
      return;
    }
    setActiveTab(allowedTabs[0] || 'profile');
  };

  useEffect(() => {
    if (user) {
      void fetchAllData();
      if (canViewProductDev(user.role)) {
        void useProductDevStore.getState().fetchAllProjects();
      }
    }
  }, [fetchAllData, user]);

  useEffect(() => {
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0] || 'profile');
    }
  }, [activeTab, allowedTabs]);

  useEffect(() => {
    if (!user) return;

    let isValidating = false;
    let lastValidatedAt = 0;
    const minValidateIntervalMs = 4000;

    const validateSession = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastValidatedAt < minValidateIntervalMs) {
        return;
      }
      if (isValidating) {
        return;
      }

      isValidating = true;
      let sessionError: Error | null = null;
      try {
        sessionError = await ensureActiveSession();
      } finally {
        lastValidatedAt = Date.now();
        isValidating = false;
      }

      if (!sessionError) {
        return;
      }

      if (sessionError.message.includes('账号已在其他设备登录')) {
        await signOut();
      }
    };

    const onFocus = () => {
      void validateSession(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void validateSession(true);
      }
    };

    const timer = window.setInterval(() => {
      void validateSession();
    }, 15000);

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ensureActiveSession, signOut, user]);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent): void => {
      const targetNode = event.target as Node;
      if (notifRef.current && !notifRef.current.contains(targetNode)) {
        setNotifOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(targetNode)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const handleScroll = (): void => {
      setShowScrollTop(window.scrollY > 320);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const unreadNotifications = useMemo(() => notifications.filter((item) => !item.is_read), [notifications]);

  const searchResults = useMemo<SearchResultItem[]>(() => {
    const keyword = searchKeyword.trim().toLowerCase();
    if (!keyword) return [];

    const productResults: SearchResultItem[] = products
      .filter((item) => [item.name, item.city_name || '', item.barcode || ''].join(' ').toLowerCase().includes(keyword))
      .slice(0, 5)
      .map((item) => ({
        id: `product-${item.id}`,
        title: item.name,
        subtitle: `商品 · ${item.city_name || '未知城市'} · 库存 ${item.quantity || 0}`,
        tab: 'products',
        entityId: item.id,
        resultType: 'product' as const,
      }));

    const orderResults: SearchResultItem[] = orders
      .filter((item) => {
        const haystack = [
          item.id,
          item.distributor_store || '',
          item.distributor_email || '',
          item.city_name || '',
          item.status,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(keyword);
      })
      .slice(0, 5)
      .map((item) => ({
        id: `order-${item.id}`,
        title: `订单 #${item.id.slice(0, 8)}`,
        subtitle: `订单 · ${item.status} · ${item.distributor_store || item.distributor_email || '未知客户'}`,
        tab: 'orders',
        entityId: item.id,
        resultType: 'order' as const,
      }));

    const inventoryResults: SearchResultItem[] = products
      .filter((item) => item.quantity !== undefined)
      .filter((item) => [item.name, item.barcode || ''].join(' ').toLowerCase().includes(keyword))
      .slice(0, 5)
      .map((item) => ({
        id: `inventory-${item.id}`,
        title: item.name,
        subtitle: `库存 · 当前 ${item.quantity ?? 0} · 预警 ${item.min_quantity ?? 10}`,
        tab: 'inventory',
        entityId: item.id,
        resultType: 'inventory' as const,
      }));

    return [...productResults, ...orderResults, ...inventoryResults]
      .filter((item) => allowedTabs.includes(item.tab))
      .slice(0, 10);
  }, [allowedTabs, orders, products, searchKeyword]);

  if (!user) {
    return <LoginScreen />;
  }

  if (schemaError) {
    return (
      <div className="min-h-screen bg-background text-white flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white/5 border border-red-400/30 rounded-3xl p-6 space-y-4">
          <h2 className="text-2xl font-bold text-red-300">数据库版本校验失败</h2>
          <p className="text-white/80 text-sm leading-6">
            当前 Web 版本要求数据库迁移至少到 <span className="font-semibold">v3.5.0</span>。
            请在 Supabase SQL Editor 执行最新迁移后刷新页面。
          </p>
          <div className="text-xs text-white/60 space-y-1">
            <p>当前数据库版本：{schemaVersion || 'unknown'}</p>
            <p>错误信息：{schemaError}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              void signOut();
            }}
            className="px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-sm hover:bg-white/20"
          >
            退出并稍后重试
          </button>
        </div>
      </div>
    );
  }

  const renderContent = (): React.ReactNode => {
    switch (activeTab) {
      case 'products':
        return <ProductsScreen />;
      case 'inventory':
        return <InventoryScreen />;
      case 'orders':
        return <OrdersScreen />;
      case 'payment':
        return <PaymentScreen />;
      case 'finance':
        return <FinanceScreen />;
      case 'reports':
        return <ReportsScreen />;
      case 'profile':
        return <ProfileScreen />;
      case 'stores':
        return <StoresScreen />;
      case 'suppliers':
        return <SuppliersScreen />;
      case 'productDev':
        return <ProductDevScreen />;
      default:
        return <ProductsScreen />;
    }
  };

  const getTitle = (): string => {
    switch (activeTab) {
      case 'products':
        return '商品管理';
      case 'inventory':
        return '库存管理';
      case 'orders':
        return '订单中心';
      case 'payment':
        return '扫码收银台';
      case 'finance':
        return '财务收支';
      case 'reports':
        return '数据报表';
      case 'profile':
        return '个人中心';
      case 'stores':
        return '店铺管理';
      case 'suppliers':
        return '供应商管理';
      case 'productDev':
        return '产品开发';
      default:
        return '云窗文创';
    }
  };

  return (
    <div className="min-h-screen bg-background text-white flex">
      <Sidebar activeTab={activeTab} setActiveTab={(tab) => switchToTab(tab as TabKey)} />

      <main className="flex-1 ml-64 p-8">
        <header className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">{getTitle()}</h2>
            <p className="text-white/40 text-sm mt-1">
              欢迎回来, <span className="text-white/80">{user.email}</span>
            </p>
          </div>

          <div className="flex items-center space-x-6">
            <div ref={searchRef} className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-accent transition-colors" size={18} />
              <input
                type="text"
                value={searchKeyword}
                onFocus={() => setSearchOpen(true)}
                onChange={(event) => {
                  setSearchKeyword(event.target.value);
                  setSearchOpen(true);
                }}
                placeholder="搜索商品 / 订单 / 库存..."
                className="bg-white/5 border border-white/10 rounded-full pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent transition-all w-72"
              />

              {searchOpen && searchKeyword.trim().length > 0 && (
                <div className="absolute right-0 mt-2 w-[420px] bg-[#111117] border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-2 text-xs text-white/50 border-b border-white/10">搜索结果</div>
                  {searchResults.length === 0 && <p className="px-4 py-4 text-sm text-white/40">未找到匹配内容</p>}
                  {searchResults.map((result) => (
                    <button
                      type="button"
                      key={result.id}
                      onClick={() => {
                        switchToTab(result.tab);
                        window.setTimeout(() => {
                          window.dispatchEvent(new CustomEvent('app:search-jump', {
                            detail: {
                              tab: result.tab,
                              resultType: result.resultType,
                              entityId: result.entityId,
                            },
                          }));
                        }, 0);
                        setSearchKeyword('');
                        setSearchOpen(false);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-white/5 border-b border-white/5 last:border-b-0"
                    >
                      <p className="text-sm font-medium">{result.title}</p>
                      <p className="text-xs text-white/50 mt-1">{result.subtitle}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2 rounded-full hover:bg-white/5 transition-colors"
              >
                <Bell size={20} className="text-white/60" />
                {unreadNotifications.length > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[360px] bg-[#111117] border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                    <p className="text-sm font-semibold">通知</p>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs text-accent hover:underline"
                    >
                      全部已读
                    </button>
                  </div>

                  <div className="max-h-[360px] overflow-auto">
                    {notifications.length === 0 && <p className="px-4 py-5 text-sm text-white/40">暂无通知</p>}

                    {notifications.map((item) => (
                      <div key={item.id} className="px-4 py-3 border-b border-white/5 last:border-b-0">
                        <button
                          type="button"
                          onClick={() => {
                            switchToTab('orders');
                            setNotifOpen(false);
                          }}
                          className="w-full text-left"
                        >
                          <p className={`text-sm ${item.is_read ? 'text-white/60' : 'text-white'}`}>{item.message}</p>
                          <p className="text-xs text-white/40 mt-1">{new Date(item.created_at).toLocaleString()}</p>
                        </button>
                        {!item.is_read && (
                          <button
                            type="button"
                            onClick={async () => {
                              await markNotificationRead(item.id);
                            }}
                            className="text-xs text-accent mt-2 hover:underline"
                          >
                            标记已读
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="relative">
          {isLoading && (
            <div className="absolute inset-0 bg-background/50 backdrop-blur-sm z-10 flex items-center justify-center rounded-2xl">
              <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
            </div>
          )}
          {renderContent()}
        </div>
      </main>

      <KnowledgeBasePanel />

      <button
        type="button"
        onClick={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className={`fixed right-8 bottom-8 z-50 px-3 py-2 rounded-full border border-white/20 bg-black/60 backdrop-blur text-white shadow-lg hover:bg-black/75 transition-all duration-200 flex items-center gap-2 ${showScrollTop ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-3 pointer-events-none'}`}
        aria-label="一键置顶"
      >
        <ArrowUpToLine size={16} />
        <span className="text-sm">置顶</span>
      </button>
    </div>
  );
}

export default App;
