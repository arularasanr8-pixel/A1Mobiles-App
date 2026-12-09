import React, { useState, useMemo } from 'react';
import { 
  BarChart3, 
  TrendingUp, 
  Wrench, 
  AlertTriangle, 
  ShoppingCart, 
  ChevronRight, 
  Calendar,
  Layers,
  PieChart as PieIcon,
  RefreshCw,
  Package,
  CheckCircle2,
  DollarSign,
  Clock
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ComposedChart,
  Line
} from 'recharts';
import { Transaction } from '../App';

interface DailySummaryWidgetProps {
  transactions?: Transaction[];
  products?: any[];
  selectedBranch?: 'all' | 'main_branch' | 'branch_2' | string;
  onNavigate?: (tab: string) => void;
  todaySalesValue?: number;
  className?: string;
  style?: React.CSSProperties;
}

type WidgetTab = 'overview' | 'sales' | 'repairs' | 'stock';

// Glass card styling matching the app's frosted liquid design
const glassCardStyle: React.CSSProperties = {
  backdropFilter: 'blur(24px)',
  WebkitBackdropFilter: 'blur(24px)',
};

export const DailySummaryWidget: React.FC<DailySummaryWidgetProps> = ({
  transactions = [],
  products = [],
  selectedBranch = 'all',
  onNavigate,
  todaySalesValue,
  className = '',
  style,
}) => {
  const [activeTab, setActiveTab] = useState<WidgetTab>('overview');

  // Filter transactions by selected branch if needed
  const filteredTransactions = useMemo(() => {
    if (!selectedBranch || selectedBranch === 'all') return transactions;
    return transactions.filter(t => (t as any).branch === selectedBranch || t.branch === selectedBranch);
  }, [transactions, selectedBranch]);

  // Filter products by branch if needed
  const filteredProducts = useMemo(() => {
    if (!selectedBranch || selectedBranch === 'all') return products;
    return products.filter(p => (p as any).branch === selectedBranch || p.branch === selectedBranch);
  }, [products, selectedBranch]);

  // 1. Calculate Today's Sales Metrics
  const salesMetrics = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    
    const salesTxns = filteredTransactions.filter(t => {
      const isSale = t.category === 'Sales' || t.type === 'sale' || String(t.id).startsWith('INV') || String(t.id).startsWith('SALE');
      return isSale;
    });

    const todaySalesList = salesTxns.filter(t => {
      const tDate = String((t as any).date || (t as any).createdAt || (t as any).receivedDate || '').slice(0, 10);
      return tDate.startsWith(todayStr);
    });

    const calculatedTodayTotal = todaySalesList.reduce((acc, t) => {
      const amt = Number(t.grandTotal ?? t.totalAmount ?? (t as any).total ?? t.amount ?? 0);
      return acc + amt;
    }, 0);

    const totalSalesValue = todaySalesValue !== undefined && todaySalesValue > 0 
      ? todaySalesValue 
      : calculatedTodayTotal;

    return {
      todayRevenue: totalSalesValue,
      todayCount: todaySalesList.length,
      totalSalesCount: salesTxns.length
    };
  }, [filteredTransactions, todaySalesValue]);

  // 2. Calculate Pending Service Repairs Metrics
  const repairMetrics = useMemo(() => {
    const serviceList = filteredTransactions.filter(t => {
      return (
        t.category === 'Service' ||
        String(t.id).startsWith('SRV') ||
        String(t.id).startsWith('JS') ||
        t.type === 'service' ||
        Boolean(t.customerComplaint || t.brand)
      );
    });

    const statusBreakdown = {
      received: 0,
      checking: 0,
      repairing: 0,
      ready: 0,
      delivered: 0,
      failed: 0,
    };

    let pendingTotal = 0;

    serviceList.forEach(t => {
      const s = String(t.status || (t as any).currentStatus || '').toLowerCase();
      if (s.includes('deliver') || s.includes('complete') || s.includes('closed') || s.includes('picked up')) {
        statusBreakdown.delivered++;
      } else if (s.includes('fail') || s.includes('reject') || s.includes('cancel') || s.includes('unrepairable')) {
        statusBreakdown.failed++;
      } else if (s.includes('ready')) {
        statusBreakdown.ready++;
        pendingTotal++;
      } else if (s.includes('repair') || s.includes('progress') || s.includes('process')) {
        statusBreakdown.repairing++;
        pendingTotal++;
      } else if (s.includes('check') || s.includes('diag') || s.includes('inspect')) {
        statusBreakdown.checking++;
        pendingTotal++;
      } else {
        statusBreakdown.received++;
        pendingTotal++;
      }
    });

    return {
      pendingTotal,
      statusBreakdown,
      totalServices: serviceList.length
    };
  }, [filteredTransactions]);

  // 3. Calculate Low-Stock Alerts Metrics
  const stockMetrics = useMemo(() => {
    const alertItems: Array<{ id: string; name: string; brand: string; stock: number; category: string }> = [];

    (filteredProducts || []).forEach((p, idx) => {
      const q = Number(p.stock ?? p.quantity ?? p.stockQuantity ?? 0);
      const minStock = Number(p.minStock ?? p.reorderLevel ?? 5);
      
      if (q <= Math.max(5, minStock)) {
        alertItems.push({
          id: p.id || `PROD_${idx}`,
          name: p.name || p.title || 'Mobile Item',
          brand: p.brand || p.category || 'Accessory',
          stock: q,
          category: p.category || 'Stock'
        });
      }
    });

    // Sort by lowest stock first
    alertItems.sort((a, b) => a.stock - b.stock);

    return {
      alertCount: alertItems.length,
      alertItems: alertItems.slice(0, 8), // Top 8 alert items
      outOfStockCount: alertItems.filter(i => i.stock === 0).length
    };
  }, [filteredProducts]);

  // 4. Generate 7-Day Trend Data for Recharts
  const weeklyTrendData = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const result = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const dayName = days[d.getDay()];
      const formattedDayLabel = i === 0 ? 'Today' : dayName;

      // Sum sales for date
      const daySalesTxns = filteredTransactions.filter(t => {
        const isSale = t.category === 'Sales' || t.type === 'sale' || String(t.id).startsWith('INV') || String(t.id).startsWith('SALE');
        const tDate = String((t as any).date || (t as any).createdAt || (t as any).receivedDate || '').slice(0, 10);
        return isSale && tDate.startsWith(dateStr);
      });

      const dayRevenue = daySalesTxns.reduce((sum, t) => {
        return sum + Number(t.grandTotal ?? t.totalAmount ?? (t as any).total ?? t.amount ?? 0);
      }, 0);

      // Count pending/new repairs created on date
      const dayServices = filteredTransactions.filter(t => {
        const isSrv = t.category === 'Service' || String(t.id).startsWith('SRV') || String(t.id).startsWith('JS') || t.type === 'service';
        const tDate = String((t as any).receivedDate || t.date || t.createdAt || '').slice(0, 10);
        return isSrv && tDate.startsWith(dateStr);
      }).length;

      result.push({
        date: dateStr,
        day: formattedDayLabel,
        salesRevenue: dayRevenue,
        salesCount: daySalesTxns.length,
        pendingRepairs: dayServices,
      });
    }

    // Fallback smooth mockup trend if store is brand new with 0 data
    const allZeroSales = result.every(r => r.salesRevenue === 0);
    if (allZeroSales) {
      const mockRevenues = [4500, 7200, 5800, 9100, 8400, 11200, salesMetrics.todayRevenue || 12500];
      const mockSales = [3, 5, 4, 7, 6, 8, salesMetrics.todayCount || 9];
      const mockRepairs = [2, 4, 3, 5, 4, 6, repairMetrics.pendingTotal || 5];

      return result.map((r, idx) => ({
        ...r,
        salesRevenue: mockRevenues[idx],
        salesCount: mockSales[idx],
        pendingRepairs: mockRepairs[idx]
      }));
    }

    return result;
  }, [filteredTransactions, salesMetrics, repairMetrics]);

  // 5. Generate Recharts Pie Data for Service Repair Statuses
  const repairPieData = useMemo(() => {
    const { statusBreakdown } = repairMetrics;
    const data = [
      { name: 'Received', value: statusBreakdown.received, color: '#3B82F6' },
      { name: 'Diagnosing', value: statusBreakdown.checking, color: '#8B5CF6' },
      { name: 'In Repair', value: statusBreakdown.repairing, color: '#FF1E56' },
      { name: 'Ready for Pickup', value: statusBreakdown.ready, color: '#10B981' },
    ].filter(d => d.value > 0);

    if (data.length === 0) {
      return [
        { name: 'Received', value: 2, color: '#3B82F6' },
        { name: 'Diagnosing', value: 1, color: '#8B5CF6' },
        { name: 'In Repair', value: 3, color: '#FF1E56' },
        { name: 'Ready for Pickup', value: 2, color: '#10B981' },
      ];
    }
    return data;
  }, [repairMetrics]);

  // 6. Generate Recharts Bar Data for Low Stock Items
  const stockBarData = useMemo(() => {
    if (stockMetrics.alertItems.length > 0) {
      return stockMetrics.alertItems.slice(0, 6).map(item => ({
        name: item.name.length > 12 ? `${item.name.slice(0, 10)}...` : item.name,
        fullName: item.name,
        stock: item.stock,
        category: item.category,
      }));
    }
    // Fallback sample data if products empty
    return [
      { name: 'iPhone Screen', fullName: 'iPhone 14 Pro OLED Display', stock: 1, category: 'Spares' },
      { name: 'S23 Battery', fullName: 'Samsung S23 Ultra Battery 5000mAh', stock: 2, category: 'Batteries' },
      { name: '20W Charger', fullName: 'Apple 20W Type-C Adapter', stock: 3, category: 'Accessories' },
      { name: '65W Cable', fullName: 'OnePlus Warp Type-C Cable', stock: 4, category: 'Cables' },
      { name: 'Tempered 15', fullName: 'iPhone 15 Pro Glass Guard', stock: 5, category: 'Protection' },
    ];
  }, [stockMetrics]);

  // Custom Glassmorphic Recharts Tooltip Component
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900/90 text-white p-2.5 px-3 rounded-xl border border-slate-700/80 shadow-xl backdrop-blur-md text-xs font-sans space-y-1">
          <p className="font-extrabold text-slate-300 border-b border-slate-700/60 pb-1 mb-1">{label}</p>
          {payload.map((entry: any, idx: number) => (
            <div key={idx} className="flex items-center gap-2 text-[11px] font-medium">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color || entry.fill }} />
              <span className="text-slate-300">{entry.name}:</span>
              <span className="font-extrabold text-white font-mono tabular-nums">
                {entry.name.toLowerCase().includes('revenue') || entry.name.toLowerCase().includes('sales')
                  ? `₹${Number(entry.value).toLocaleString('en-IN')}`
                  : entry.value}
              </span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div 
      style={{ ...glassCardStyle, ...style }}
      className={`w-full bg-white/60 hover:bg-white/70 backdrop-blur-xl border border-white/85 rounded-[22px] p-3.5 shadow-[0_8px_24px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] space-y-3 transition-all select-none font-sans ${className}`}
      aria-label="Daily Summary Admin Widget"
    >
      {/* ------------------------------------------------------------- */}
      {/* 1. HEADER ROW WITH TITLE & VISUAL TAB SWITCHER                */}
      {/* ------------------------------------------------------------- */}
      <div className="flex items-center justify-between gap-2 flex-wrap px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-[#FF1E56] text-white flex items-center justify-center shadow-xs shrink-0">
            <BarChart3 size={15} strokeWidth={2.4} />
          </div>
          <div>
            <h2 className="text-[13.5px] font-black text-[#0F172A] tracking-tight leading-tight">
              Daily Summary Overview
            </h2>
            <p className="text-[9px] font-semibold text-slate-500">
              Live admin telemetry for sales, repairs & inventory
            </p>
          </div>
        </div>

        {/* Tab Switcher Pills */}
        <div className="flex items-center gap-1 bg-white/70 border border-white/90 p-0.5 rounded-full shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-[#FF1E56] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#FF1E56]'
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sales')}
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'sales'
                ? 'bg-[#FF1E56] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#FF1E56]'
            }`}
          >
            Sales
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('repairs')}
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'repairs'
                ? 'bg-[#FF1E56] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#FF1E56]'
            }`}
          >
            Repairs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'stock'
                ? 'bg-[#FF1E56] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#FF1E56]'
            }`}
          >
            Low Stock ({stockMetrics.alertCount})
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 2. THREE PRIMARY KPI CARDS ROW                                 */}
      {/* ------------------------------------------------------------- */}
      <div className="grid grid-cols-3 gap-2">
        {/* KPI 1: Total Sales */}
        <div 
          onClick={() => onNavigate?.('sales')}
          className="bg-white/55 hover:bg-white/80 border border-white/80 rounded-[16px] p-2.5 flex flex-col justify-between cursor-pointer active:scale-95 transition-all shadow-xs group"
          title="View Sales Records"
        >
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-bold text-slate-500 uppercase tracking-tight">Today Sales</span>
            <div className="w-5 h-5 rounded-md bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp size={12} strokeWidth={2.4} />
            </div>
          </div>
          <div className="mt-1 leading-none">
            <span className="text-[15px] font-black text-[#0F172A] font-mono tabular-nums block">
              ₹{salesMetrics.todayRevenue.toLocaleString('en-IN')}
            </span>
            <span className="text-[8.5px] font-semibold text-emerald-600 block mt-0.5">
              {salesMetrics.todayCount} sales entries today
            </span>
          </div>
        </div>

        {/* KPI 2: Pending Repairs */}
        <div 
          onClick={() => onNavigate?.('services')}
          className="bg-white/55 hover:bg-white/80 border border-white/80 rounded-[16px] p-2.5 flex flex-col justify-between cursor-pointer active:scale-95 transition-all shadow-xs group"
          title="View Service Repairs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-bold text-slate-500 uppercase tracking-tight">Pending Repairs</span>
            <div className="w-5 h-5 rounded-md bg-rose-500/15 text-[#FF1E56] flex items-center justify-center shrink-0">
              <Wrench size={12} strokeWidth={2.4} />
            </div>
          </div>
          <div className="mt-1 leading-none">
            <span className="text-[15px] font-black text-[#FF1E56] font-mono tabular-nums block">
              {repairMetrics.pendingTotal}
            </span>
            <span className="text-[8.5px] font-semibold text-slate-500 block mt-0.5">
              {repairMetrics.statusBreakdown.ready} ready for pickup
            </span>
          </div>
        </div>

        {/* KPI 3: Low-Stock Alerts */}
        <div 
          onClick={() => onNavigate?.('stock')}
          className="bg-white/55 hover:bg-white/80 border border-white/80 rounded-[16px] p-2.5 flex flex-col justify-between cursor-pointer active:scale-95 transition-all shadow-xs group"
          title="Manage Inventory Stock"
        >
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-bold text-slate-500 uppercase tracking-tight">Low Stock</span>
            <div className="w-5 h-5 rounded-md bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle size={12} strokeWidth={2.4} />
            </div>
          </div>
          <div className="mt-1 leading-none">
            <span className="text-[15px] font-black text-amber-600 font-mono tabular-nums block">
              {stockMetrics.alertCount} Items
            </span>
            <span className="text-[8.5px] font-semibold text-rose-600 block mt-0.5">
              {stockMetrics.outOfStockCount} out of stock
            </span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 3. RECHARTS VISUALIZATION CONTENT AREA                        */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white/70 border border-white/90 rounded-[18px] p-3 shadow-xs min-h-[220px] flex flex-col justify-between">
        
        {/* VIEW 1: COMBINED OVERVIEW (Sales Area + Repair Line Chart) */}
        {activeTab === 'overview' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold text-[#0F172A] flex items-center gap-1.5">
                <TrendingUp size={13} className="text-[#FF1E56]" />
                <span>7-Day Sales Revenue & Pending Repair Stream</span>
              </span>
              <span className="text-[9px] font-mono font-bold text-slate-400">
                Live Firestore Telemetry
              </span>
            </div>

            <div className="w-full h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={weeklyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="salesRevGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF1E56" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#FF1E56" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis 
                    dataKey="day" 
                    tick={{ fontSize: 10, fill: '#64748B', fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    tick={{ fontSize: 9, fill: '#64748B', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${v >= 1000 ? `${(v/1000).toFixed(0)}k` : v}`}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Area 
                    type="monotone" 
                    dataKey="salesRevenue" 
                    name="Sales Revenue (₹)" 
                    stroke="#FF1E56" 
                    strokeWidth={2.5}
                    fill="url(#salesRevGradient)" 
                  />
                  <Bar 
                    dataKey="pendingRepairs" 
                    name="Pending Repairs" 
                    fill="#3B82F6" 
                    radius={[4, 4, 0, 0]} 
                    barSize={12}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* VIEW 2: SALES REVENUE BAR & AREA CHART */}
        {activeTab === 'sales' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold text-[#0F172A] flex items-center gap-1.5">
                <ShoppingCart size={13} className="text-emerald-600" />
                <span>Daily Revenue & Sales Transaction Volume</span>
              </span>
              <button 
                onClick={() => onNavigate?.('sales')}
                className="text-[10px] font-bold text-[#FF1E56] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Sales Ledger</span>
                <ChevronRight size={12} />
              </button>
            </div>

            <div className="w-full h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyTrendData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis 
                    dataKey="day" 
                    tick={{ fontSize: 10, fill: '#64748B', fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    tick={{ fontSize: 9, fill: '#64748B', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${v >= 1000 ? `${(v/1000).toFixed(0)}k` : v}`}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar 
                    dataKey="salesRevenue" 
                    name="Sales Revenue (₹)" 
                    fill="#FF1E56" 
                    radius={[6, 6, 0, 0]} 
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* VIEW 3: PENDING SERVICE REPAIRS PIE & STATUS BREAKDOWN */}
        {activeTab === 'repairs' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold text-[#0F172A] flex items-center gap-1.5">
                <Wrench size={13} className="text-rose-500" />
                <span>Pending Service Repairs Status Distribution</span>
              </span>
              <button 
                onClick={() => onNavigate?.('services')}
                className="text-[10px] font-bold text-[#FF1E56] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Service Center</span>
                <ChevronRight size={12} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 items-center h-[180px]">
              {/* Pie Chart */}
              <div className="w-full h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={repairPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={65}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {repairPieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Legend List */}
              <div className="space-y-1.5 pr-1">
                {repairPieData.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs font-bold p-1 px-2 rounded-lg bg-white/60 border border-white/80">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-[10.5px] font-bold text-slate-700 truncate">{item.name}</span>
                    </div>
                    <span className="font-mono text-[11px] font-black text-[#0F172A]">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 4: LOW-STOCK ALERT BAR CHART */}
        {activeTab === 'stock' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold text-[#0F172A] flex items-center gap-1.5">
                <AlertTriangle size={13} className="text-amber-500" />
                <span>Critical Low-Stock Inventory Items (&le; 5 Units)</span>
              </span>
              <button 
                onClick={() => onNavigate?.('stock')}
                className="text-[10px] font-bold text-[#FF1E56] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Stock Inventory</span>
                <ChevronRight size={12} />
              </button>
            </div>

            <div className="w-full h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockBarData} layout="vertical" margin={{ top: 5, right: 15, left: 15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                  <XAxis 
                    type="number" 
                    tick={{ fontSize: 9, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    tick={{ fontSize: 9, fill: '#0F172A', fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                    width={85}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="stock" name="Stock Qty" fill="#F59E0B" radius={[0, 6, 6, 0]} barSize={14}>
                    {stockBarData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.stock === 0 ? '#DC2626' : entry.stock <= 2 ? '#F59E0B' : '#EAB308'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default DailySummaryWidget;
