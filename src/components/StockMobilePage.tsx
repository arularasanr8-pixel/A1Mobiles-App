import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronLeft, 
  Menu,
  Plus, 
  Search, 
  Filter, 
  ChevronRight, 
  X, 
  Check, 
  Package, 
  AlertTriangle, 
  Boxes,
  SlidersHorizontal,
  ArrowUpDown,
  Smartphone,
  Headphones,
  Zap,
  BatteryCharging,
  Layers,
  Sparkles,
  Wrench,
  ChevronDown,
  Cpu,
  HardDrive,
  Volume2,
  Shield
} from 'lucide-react';
import { AdminBranchSelector } from './AdminBranchSelector';
import { useRealtimeData, normalizeCanonicalBranch } from '../context/RealtimeDataContext';
import { DefectiveStockBinView } from './DefectiveStockBinView';
import {
  STOCK_CATEGORY_TREE,
  MAIN_STOCK_CATEGORIES,
  MainStockCategory,
  StockCategoryBucket,
  classifyStockProduct,
  getSubCategoriesForMain,
} from '../utils/stockCategories';

export interface StockProduct {
  id: string;
  name: string;
  sku?: string;
  category: string;
  subCategory?: string;
  brand?: string;
  price: number;
  purchasePrice?: number;
  stock: number;
  minStock?: number;
  supplier?: string;
  barcode?: string;
  notes?: string;
  imageUrl?: string;
  image?: string;
  createdAt?: string;
  branch?: string;
}

interface EnrichedStockProduct extends StockProduct {
  _mainCategory: StockCategoryBucket;
  _subCategory: string;
}

interface StockMobilePageProps {
  products: StockProduct[];
  onBack: () => void;
  onAddStock: () => void;
  onSelectProduct?: (product: StockProduct) => void;
  onDeleteProduct?: (productId: string, productName: string) => void;
  onUpdateStockQuantity?: (productId: string, newQty: number) => void;
  onOpenMenu?: () => void;
  currentUser?: any;
  selectedBranch?: 'all' | 'main_branch' | 'branch_2' | string;
  setSelectedBranch?: (branch: 'all' | 'main_branch' | 'branch_2') => void;
}

export const StockMobilePage: React.FC<StockMobilePageProps> = ({
  products: initialProducts = [],
  onBack,
  onAddStock,
  onSelectProduct,
  onOpenMenu,
  currentUser,
  selectedBranch = 'all',
  setSelectedBranch,
}) => {
  // Combine incoming products scoped by selected branch and enriched with category classification
  const allProducts: EnrichedStockProduct[] = useMemo(() => {
    if (initialProducts && initialProducts.length > 0) {
      const targetBranch =
        selectedBranch && selectedBranch !== 'all'
          ? normalizeCanonicalBranch(selectedBranch)
          : 'all';

      return initialProducts
        .filter((p) => {
          if (targetBranch === 'all') return true;
          const pb = p.branch ? normalizeCanonicalBranch(p.branch) : 'main_branch';
          return pb === 'all' || pb === targetBranch;
        })
        .map((p) => {
          const classified = classifyStockProduct(p);
          return {
            ...p,
            sku: p.sku || p.barcode || `SKU-${p.id.slice(0, 6).toUpperCase()}`,
            minStock: p.minStock ?? 5,
            _mainCategory: classified.mainCategory,
            _subCategory: classified.subCategory,
          };
        });
    }
    return [];
  }, [initialProducts, selectedBranch]);

  const { defectiveStockList } = useRealtimeData();
  const [stockViewTab, setStockViewTab] = useState<'sellable' | 'defective'>('sellable');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMainCategory, setSelectedMainCategory] = useState<'All' | StockCategoryBucket>('All');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('All');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [sortOption, setSortOption] = useState<'name_asc' | 'name_desc' | 'stock_high' | 'stock_low'>('name_asc');
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const handleSelectMainCategory = (cat: 'All' | StockCategoryBucket) => {
    setSelectedMainCategory(cat);
    setSelectedSubCategory('All');
  };

  const toggleSectionCollapse = (sectionKey: string) => {
    setCollapsedSections((prev) => ({ ...prev, [sectionKey]: !prev[sectionKey] }));
  };

  const activeDefectiveUnitsCount = useMemo(() => {
    const targetBranch =
      selectedBranch && selectedBranch !== 'all'
        ? normalizeCanonicalBranch(selectedBranch)
        : 'all';
    return (defectiveStockList || [])
      .filter((it) => {
        if (it.status !== 'Pending Supplier Return' && it.status !== 'Sent to Supplier') {
          return false;
        }
        if (targetBranch === 'all') return true;
        return normalizeCanonicalBranch(it.branch) === targetBranch;
      })
      .reduce((sum, it) => sum + Math.max(1, Number(it.quantity) || 1), 0);
  }, [defectiveStockList, selectedBranch]);

  // Derived metrics matching real inventory
  const totalCount = allProducts.length;
  const inStockCount = allProducts.filter(p => p.stock > (p.minStock ?? 5)).length;
  const inStockPct = totalCount > 0 ? `${Math.round((inStockCount / totalCount) * 100)}%` : '0%';
  const lowStockCount = allProducts.filter(p => p.stock > 0 && p.stock <= (p.minStock ?? 5)).length;
  const lowStockPct = totalCount > 0 ? `${Math.round((lowStockCount / totalCount) * 100)}%` : '0%';
  const outOfStockCount = allProducts.filter(p => p.stock === 0).length;
  const outOfStockPct = totalCount > 0 ? `${Math.round((outOfStockCount / totalCount) * 100)}%` : '0%';

  // Live item counts per Main Category and Sub-Category (before category filter, respecting search/status)
  const baseMatchingProducts = useMemo(() => {
    let list = [...allProducts];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.subCategory && p.subCategory.toLowerCase().includes(q)) ||
        p._mainCategory.toLowerCase().includes(q) ||
        p._subCategory.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q))
      );
    }

    if (selectedStatusFilter === 'in_stock') {
      list = list.filter(p => p.stock > (p.minStock ?? 5));
    } else if (selectedStatusFilter === 'low_stock') {
      list = list.filter(p => p.stock > 0 && p.stock <= (p.minStock ?? 5));
    } else if (selectedStatusFilter === 'out_of_stock') {
      list = list.filter(p => p.stock === 0);
    }

    list.sort((a, b) => {
      if (sortOption === 'name_asc') return a.name.localeCompare(b.name);
      if (sortOption === 'name_desc') return b.name.localeCompare(a.name);
      if (sortOption === 'stock_high') return b.stock - a.stock;
      if (sortOption === 'stock_low') return a.stock - b.stock;
      return 0;
    });

    return list;
  }, [allProducts, searchQuery, selectedStatusFilter, sortOption]);

  const mainCategoryCounts = useMemo(() => {
    const counts: Record<'All' | StockCategoryBucket, number> = {
      All: baseMatchingProducts.length,
      Mobiles: 0,
      Accessories: 0,
      Parts: 0,
      Other: 0,
    };
    baseMatchingProducts.forEach((p) => {
      counts[p._mainCategory] = (counts[p._mainCategory] || 0) + 1;
    });
    return counts;
  }, [baseMatchingProducts]);

  const subCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    baseMatchingProducts.forEach((p) => {
      const key = `${p._mainCategory}::${p._subCategory}`;
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [baseMatchingProducts]);

  // Active sub-categories for the currently selected main category
  const activeSubCategoryList = useMemo(() => {
    if (selectedMainCategory === 'All' || selectedMainCategory === 'Other') return [];
    const defined = getSubCategoriesForMain(selectedMainCategory).map((s) => s.id);
    // Include any extra dynamic sub-categories found on legacy items in this main category
    const extra: string[] = [];
    baseMatchingProducts.forEach((p) => {
      if (p._mainCategory === selectedMainCategory && !defined.includes(p._subCategory) && !extra.includes(p._subCategory)) {
        extra.push(p._subCategory);
      }
    });
    return [...defined, ...extra];
  }, [selectedMainCategory, baseMatchingProducts]);

  // Filtered items matching active Main Category + Sub-Category
  const filteredProducts = useMemo(() => {
    let list = baseMatchingProducts;
    if (selectedMainCategory !== 'All') {
      list = list.filter((p) => p._mainCategory === selectedMainCategory);
    }
    if (selectedSubCategory !== 'All') {
      list = list.filter((p) => p._subCategory.toLowerCase() === selectedSubCategory.toLowerCase());
    }
    return list;
  }, [baseMatchingProducts, selectedMainCategory, selectedSubCategory]);

  // Grouped structure for Category-Wise display
  const groupedSections = useMemo(() => {
    const hasActiveSearchOrStatus = searchQuery.trim().length > 0 || selectedStatusFilter !== 'all';

    // Case 1: Main Category = 'All' -> Group by Main Categories (Mobiles, Accessories, Parts, + Other if non-empty)
    if (selectedMainCategory === 'All') {
      const buckets: StockCategoryBucket[] =
        mainCategoryCounts.Other > 0
          ? ['Mobiles', 'Accessories', 'Parts', 'Other']
          : ['Mobiles', 'Accessories', 'Parts'];

      return buckets
        .map((bucket) => {
          const items = filteredProducts.filter((p) => p._mainCategory === bucket);
          const totalUnits = items.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
          const def = STOCK_CATEGORY_TREE.find((c) => c.id === bucket);
          return {
            key: `main-${bucket}`,
            title: bucket,
            subtitle: def ? def.description : 'Uncategorized stock items',
            bucket,
            subCategories: def ? def.subCategories.map((s) => s.id) : [],
            items,
            totalUnits,
            isMainGroup: true,
          };
        })
        .filter((sec) => !hasActiveSearchOrStatus || sec.items.length > 0);
    }

    // Case 2: Specific Main Category selected & Sub-Category = 'All' -> Group by Sub-Categories
    if (selectedSubCategory === 'All' && selectedMainCategory !== 'Other') {
      const subOrder = activeSubCategoryList;
      return subOrder
        .map((subName) => {
          const items = filteredProducts.filter(
            (p) => p._subCategory.toLowerCase() === subName.toLowerCase()
          );
          const totalUnits = items.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
          return {
            key: `sub-${selectedMainCategory}-${subName}`,
            title: subName,
            subtitle: selectedMainCategory,
            bucket: selectedMainCategory as StockCategoryBucket,
            subCategories: [] as string[],
            items,
            totalUnits,
            isMainGroup: false,
          };
        })
        .filter((sec) => sec.items.length > 0);
    }

    // Case 3: Specific Sub-Category (or Other) selected -> Single flat section
    const totalUnits = filteredProducts.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);
    return filteredProducts.length > 0
      ? [
          {
            key: `flat-${selectedMainCategory}-${selectedSubCategory}`,
            title: selectedSubCategory !== 'All' ? selectedSubCategory : selectedMainCategory,
            subtitle: selectedMainCategory,
            bucket: selectedMainCategory as StockCategoryBucket,
            subCategories: [] as string[],
            items: filteredProducts,
            totalUnits,
            isMainGroup: false,
          },
        ]
      : [];
  }, [
    selectedMainCategory,
    selectedSubCategory,
    filteredProducts,
    mainCategoryCounts.Other,
    activeSubCategoryList,
    searchQuery,
    selectedStatusFilter,
  ]);

  // Helper for stock status determination
  const getStockStatus = (stock: number, minStock: number = 5) => {
    if (stock === 0) {
      return {
        label: 'Out of Stock',
        badgeBg: 'bg-[#FFEBF0]',
        badgeText: 'text-[#FF2D55]',
        dotColor: 'bg-[#FF2D55]',
        numberColor: 'text-[#FF2D55]',
      };
    }
    if (stock <= minStock) {
      return {
        label: 'Low Stock',
        badgeBg: 'bg-[#FFF4E6]',
        badgeText: 'text-[#FF8A00]',
        dotColor: 'bg-[#FF8A00]',
        numberColor: 'text-[#FF8A00]',
      };
    }
    return {
      label: 'In Stock',
      badgeBg: 'bg-[#E8F8EE]',
      badgeText: 'text-[#10B981]',
      dotColor: 'bg-[#10B981]',
      numberColor: 'text-[#10B981]',
    };
  };

  // Dedicated Product SVG Artwork Renderers to match exact reference items
  const renderProductIllustration = (item: StockProduct) => {
    if (item.imageUrl || item.image) {
      return (
        <img 
          src={item.imageUrl || item.image} 
          alt={item.name} 
          className="w-full h-full object-cover rounded-[14px]"
        />
      );
    }

    const nameLower = item.name.toLowerCase();
    const skuLower = (item.sku || '').toLowerCase();

    // 1. iPhone 15 128GB (Black / Titanium front screen with glowing wallpaper)
    if (nameLower.includes('iphone 15') || skuLower.includes('ip15')) {
      return (
        <div className="w-full h-full bg-[#1A1C23] rounded-[13px] flex items-center justify-center p-1 relative overflow-hidden shadow-inner">
          {/* Dynamic screen wallpaper */}
          <div className="w-full h-full rounded-[10px] bg-gradient-to-b from-[#2B3A4A] via-[#5F7D95] to-[#1E293B] relative flex flex-col items-center justify-between p-1 border border-slate-700/60">
            {/* Dynamic Island pill */}
            <div className="w-3.5 h-1 bg-black rounded-full shadow-xs" />
            {/* Blue-gray silk swirl */}
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-cyan-300/40 via-blue-400/30 to-indigo-500/20 blur-[2px]" />
            {/* Home bar indicator */}
            <div className="w-3 h-0.5 bg-white/70 rounded-full" />
          </div>
        </div>
      );
    }

    // 2. iPhone 14 128GB (Light Pink / Silver dual camera back)
    if (nameLower.includes('iphone 14') || skuLower.includes('ip14')) {
      return (
        <div className="w-full h-full bg-[#FAF5F7] rounded-[13px] border border-pink-100 flex items-center justify-center p-1 relative overflow-hidden shadow-inner">
          <div className="w-full h-full rounded-[10px] bg-gradient-to-b from-[#FFF5F8] via-[#FFE4EC] to-[#FCE7F0] relative p-1">
            {/* Camera plateau top left */}
            <div className="w-4 h-4 rounded-[6px] bg-white/90 border border-pink-200/80 shadow-2xs relative flex flex-col justify-between p-0.5">
              <div className="w-1.5 h-1.5 rounded-full bg-[#2C2D35] border-[0.5px] border-slate-400" />
              <div className="w-1.5 h-1.5 rounded-full bg-[#2C2D35] border-[0.5px] border-slate-400 self-end" />
            </div>
            {/* Subtle Apple logo outline */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-2.5 h-3 rounded-full border border-pink-300/50" />
            </div>
          </div>
        </div>
      );
    }

    // 3. AirPods Pro (2nd Gen) (White wireless earbuds with charging case)
    if (nameLower.includes('airpod') || skuLower.includes('app2')) {
      return (
        <div className="w-full h-full bg-[#F8FAFC] rounded-[13px] border border-slate-100 flex items-center justify-center p-1 relative shadow-inner">
          <div className="flex flex-col items-center justify-center">
            {/* Open buds */}
            <div className="flex items-center gap-1 -mb-1 z-10">
              <div className="w-2 h-3 bg-white rounded-t-full border border-slate-200 shadow-2xs rotate-[-12deg]" />
              <div className="w-2 h-3 bg-white rounded-t-full border border-slate-200 shadow-2xs rotate-[12deg]" />
            </div>
            {/* Case */}
            <div className="w-7 h-5 bg-gradient-to-b from-white to-[#F1F5F9] rounded-[7px] border border-slate-200/90 shadow-xs flex items-center justify-center">
              <div className="w-1 h-1 rounded-full bg-emerald-400 shadow-[0_0_2px_#10B981]" />
            </div>
          </div>
        </div>
      );
    }

    // 4. Silicone Case (Black iPhone protective case)
    if (nameLower.includes('case') || skuLower.includes('sc-')) {
      return (
        <div className="w-full h-full bg-[#23272F] rounded-[13px] border border-slate-700 flex items-center justify-center p-1.5 relative shadow-inner">
          <div className="w-full h-full rounded-[9px] bg-[#181A20] relative p-1 flex flex-col justify-between items-center">
            {/* Camera cutout */}
            <div className="w-3.5 h-3.5 rounded-[4px] bg-[#0E1015] border border-slate-700 self-start" />
            {/* Apple embossed logo */}
            <div className="w-2 h-2.5 rounded-full bg-slate-700/60" />
            <div className="h-1" />
          </div>
        </div>
      );
    }

    // 5. Charger 20W (White dual-pin USB-C wall adapter with 20W text)
    if (nameLower.includes('charger') || skuLower.includes('chr')) {
      return (
        <div className="w-full h-full bg-[#F8FAFC] rounded-[13px] border border-slate-100 flex items-center justify-center p-1 relative shadow-inner">
          <div className="flex flex-col items-center">
            {/* Wall Pins */}
            <div className="flex gap-2 -mb-0.5">
              <div className="w-1 h-2 bg-slate-300 rounded-t-sm" />
              <div className="w-1 h-2 bg-slate-300 rounded-t-sm" />
            </div>
            {/* Adapter Body */}
            <div className="w-7 h-6 rounded-[7px] bg-gradient-to-b from-white to-[#EDF2F7] border border-slate-200 shadow-xs flex flex-col items-center justify-center">
              <span className="text-[6.5px] font-black text-slate-400 leading-none">20W</span>
            </div>
          </div>
        </div>
      );
    }

    // 6. Battery (Black rectangular Li-ion battery with ribbon)
    if (nameLower.includes('battery') || skuLower.includes('bat')) {
      return (
        <div className="w-full h-full bg-[#20242D] rounded-[13px] border border-slate-700 flex items-center justify-center p-1.5 relative shadow-inner">
          <div className="w-full h-full rounded-[6px] bg-[#12151B] border border-slate-800 p-1 flex flex-col justify-between">
            {/* Flex cable connector */}
            <div className="w-2.5 h-1 bg-amber-600 rounded-sm self-start -mt-0.5" />
            <div className="space-y-0.5">
              <div className="w-5 h-0.5 bg-slate-700 rounded-full" />
              <div className="w-3.5 h-0.5 bg-slate-700 rounded-full" />
            </div>
            {/* Tech rating */}
            <span className="text-[5.5px] font-mono text-slate-500 font-bold leading-none">Li-ion</span>
          </div>
        </div>
      );
    }

    // Category & Sub-Category Fallback Icons
    const enriched = item as Partial<EnrichedStockProduct>;
    const mainCat = enriched._mainCategory;
    const subCat = (enriched._subCategory || '').toLowerCase();

    if (mainCat === 'Mobiles') {
      return (
        <div className="w-full h-full bg-indigo-50 rounded-[13px] border border-indigo-100 flex items-center justify-center text-indigo-600">
          <Smartphone className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'headset') {
      return (
        <div className="w-full h-full bg-pink-50 rounded-[13px] border border-pink-100 flex items-center justify-center text-[#FF2D55]">
          <Headphones className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'bt speaker') {
      return (
        <div className="w-full h-full bg-purple-50 rounded-[13px] border border-purple-100 flex items-center justify-center text-purple-600">
          <Volume2 className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'tempered' || subCat === 'pouch' || subCat === 'flipcover') {
      return (
        <div className="w-full h-full bg-sky-50 rounded-[13px] border border-sky-100 flex items-center justify-center text-sky-600">
          <Shield className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'charger') {
      return (
        <div className="w-full h-full bg-amber-50 rounded-[13px] border border-amber-100 flex items-center justify-center text-amber-600">
          <Zap className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'memory card' || subCat === 'pendrive') {
      return (
        <div className="w-full h-full bg-teal-50 rounded-[13px] border border-teal-100 flex items-center justify-center text-teal-600">
          <HardDrive className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'battery') {
      return (
        <div className="w-full h-full bg-emerald-50 rounded-[13px] border border-emerald-100 flex items-center justify-center text-emerald-600">
          <BatteryCharging className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'cc board' || subCat === 'button') {
      return (
        <div className="w-full h-full bg-orange-50 rounded-[13px] border border-orange-100 flex items-center justify-center text-orange-600">
          <Cpu className="w-6 h-6 stroke-[2]" />
        </div>
      );
    }

    if (subCat === 'combo' || mainCat === 'Parts') {
      return (
        <div className="w-full h-full bg-rose-50 rounded-[13px] border border-rose-100 flex items-center justify-center text-rose-600">
          <Wrench className="w-5 h-5 stroke-[2]" />
        </div>
      );
    }

    return (
      <div className="w-full h-full bg-slate-100 rounded-[13px] flex items-center justify-center text-slate-500">
        <Package className="w-6 h-6 stroke-[1.8]" />
      </div>
    );
  };

  const renderMainCategoryIcon = (cat: 'All' | StockCategoryBucket, className = 'w-3.5 h-3.5 shrink-0') => {
    if (cat === 'Mobiles') return <Smartphone className={className} />;
    if (cat === 'Accessories') return <Headphones className={className} />;
    if (cat === 'Parts') return <Wrench className={className} />;
    if (cat === 'Other') return <Package className={className} />;
    return <Layers className={className} />;
  };

  const getBucketBadgeStyle = (bucket: StockCategoryBucket) => {
    if (bucket === 'Mobiles') return 'bg-indigo-50 text-indigo-600 border-indigo-200/70';
    if (bucket === 'Accessories') return 'bg-pink-50 text-[#FF2D55] border-pink-200/70';
    if (bucket === 'Parts') return 'bg-amber-50 text-amber-700 border-amber-200/70';
    return 'bg-slate-100 text-slate-600 border-slate-200/70';
  };

  const renderProductCard = (item: EnrichedStockProduct, idx: number) => {
    const status = getStockStatus(item.stock, item.minStock ?? 5);

    return (
      <div
        key={(item as any)._docId || `${item.id || 'stock'}-${idx}`}
        id={`stock-item-${item.id}`}
        onClick={() => onSelectProduct?.(item)}
        style={{
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
        }}
        className="w-full bg-white/45 hover:bg-white/60 backdrop-blur-2xl border border-white/75 rounded-[20px] p-3 flex items-center justify-between gap-2.5 shadow-[0_6px_22px_rgba(255,175,195,0.2),inset_0_1px_2px_rgba(255,255,255,0.85)] hover:shadow-[0_10px_28px_rgba(255,175,195,0.28)] active:scale-[0.99] transition-all cursor-pointer relative group"
      >
        {/* LEFT: Rounded Image Container */}
        <div className="w-[52px] h-[52px] rounded-[14px] bg-white/55 backdrop-blur-md border border-white/80 flex items-center justify-center shrink-0 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9)] overflow-hidden p-1">
          {renderProductIllustration(item)}
        </div>

        {/* CENTER: Name, SKU, Category · Sub-Category, Stock Status */}
        <div className="flex-1 min-w-0 pr-1">
          <h3 className="text-[13.5px] font-bold text-[#0F172A] tracking-tight truncate leading-tight">
            {item.name}
          </h3>

          <p className="text-[10.5px] font-semibold text-slate-500 leading-tight mt-0.5 truncate">
            {item._mainCategory} · {item._subCategory}
          </p>

          <p className="text-[10px] font-mono font-semibold text-slate-400 leading-tight mt-0.5 truncate">
            SKU: {item.sku || 'N/A'}
          </p>

          {/* Stock status indicator */}
          <div className="mt-1 flex items-center">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9.5px] font-bold backdrop-blur-xs border border-white/70 shadow-2xs ${status.badgeBg} ${status.badgeText}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${status.dotColor}`} />
              <span>{status.label}</span>
            </span>
          </div>
        </div>

        {/* RIGHT: Stock Label, Number, Min Stock, Right Chevron */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="text-right flex flex-col items-end">
            <span className="text-[9.5px] font-semibold text-slate-400 leading-none">
              Stock
            </span>
            <span className={`text-[18px] font-black leading-tight my-0.5 ${status.numberColor} font-sans tabular-nums`}>
              {item.stock}
            </span>
            <span className="text-[9px] font-medium text-slate-400 leading-none">
              Min: {item.minStock ?? 5}
            </span>
          </div>

          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F172A] group-hover:translate-x-0.5 transition-all stroke-[2.4]" />
        </div>
      </div>
    );
  };

  return (
    <div 
      id="stock-mobile-page-container"
      className="min-h-screen w-full max-w-[400px] mx-auto pb-28 pt-3 px-2.5 sm:px-0 mt-2 select-none font-sans text-left relative"
    >
      {/* ========================================================================= */}
      {/* 1. COMPACT PAGE HEADER */}
      {/* ========================================================================= */}
      <header className="flex items-center justify-between pt-1 pb-3">
        {/* Left: Back button + Menu Button + Title / Subtitle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            id="stock-back-button"
            onClick={onBack}
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="w-10 h-10 rounded-[14px] bg-white/40 hover:bg-white/60 border border-white/75 text-[#FF2D55] flex items-center justify-center shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] backdrop-blur-2xl active:scale-95 transition-all cursor-pointer shrink-0"
            title="Go Back"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.6]" />
          </button>

          {onOpenMenu && (
            <button
              type="button"
              id="stock-menu-button"
              onClick={onOpenMenu}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="w-10 h-10 rounded-[14px] bg-white/40 hover:bg-white/60 border border-white/75 text-[#1E2238] flex items-center justify-center shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] backdrop-blur-2xl active:scale-95 transition-all cursor-pointer shrink-0"
              title="Menu"
              aria-label="Menu"
            >
              <Menu size={19} strokeWidth={2.4} />
            </button>
          )}

          <div>
            <h1 className="text-[20px] font-black text-[#0F172A] tracking-tight leading-tight">
              Stock
            </h1>
            <p className="text-[11px] font-semibold text-slate-500 leading-none mt-0.5">
              Mobiles, Accessories & Parts
            </p>
          </div>
        </div>

        {/* Right: + Add Stock Button */}
        <button
          type="button"
          id="stock-add-button"
          onClick={onAddStock}
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="h-[38px] px-3.5 rounded-[14px] bg-white/40 hover:bg-white/60 border border-white/75 text-[#FF2D55] text-[12.5px] font-black shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] backdrop-blur-2xl flex items-center gap-1 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Add Stock</span>
        </button>
      </header>

      {/* Admin-Only Branch Selection for Stock Page */}
      <AdminBranchSelector
        currentUser={currentUser}
        selectedBranch={selectedBranch}
        onSelectBranch={(b) => setSelectedBranch?.(b)}
        contextLabel="Stock Branch"
        className="mb-2"
      />

      {/* Segmented Switcher: Sellable Stock vs. Defective / Supplier Bin */}
      <div className="grid grid-cols-2 gap-1 p-1 my-2.5 rounded-[16px] bg-white/75 backdrop-blur-xl border border-white shadow-[0_4px_14px_rgba(15,23,42,0.05)]">
        <button
          type="button"
          onClick={() => setStockViewTab('sellable')}
          className={`min-h-[40px] rounded-[12px] text-[12px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
            stockViewTab === 'sellable'
              ? 'bg-gradient-to-r from-[#FF1A75] to-[#E30613] text-white shadow-[0_4px_12px_rgba(227,6,19,0.28)]'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-3.5 h-3.5 shrink-0" />
          <span>Sellable ({totalCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setStockViewTab('defective')}
          className={`min-h-[40px] rounded-[12px] text-[12px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
            stockViewTab === 'defective'
              ? 'bg-slate-900 text-white shadow-[0_4px_12px_rgba(15,23,42,0.22)]'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <AlertTriangle
            className={`w-3.5 h-3.5 shrink-0 ${
              stockViewTab === 'defective' ? 'text-amber-400' : 'text-amber-600'
            }`}
          />
          <span>Defective Bin ({activeDefectiveUnitsCount})</span>
        </button>
      </div>

      {stockViewTab === 'defective' ? (
        <DefectiveStockBinView
          products={allProducts}
          currentUser={currentUser}
          selectedBranch={selectedBranch}
        />
      ) : (
      <>
      {/* ========================================================================= */}
      {/* 2. SEARCH & FILTER SECTION */}
      {/* ========================================================================= */}
      <section className="flex items-center gap-2 my-2.5">
        {/* Search input field */}
        <div 
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="flex-1 h-[46px] bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[18px] px-3.5 flex items-center gap-2.5 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)]"
        >
          <Search className="w-4 h-4 text-slate-400 stroke-[2.4] shrink-0" />
          <input
            type="text"
            id="stock-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search item, category, SKU..."
            className="w-full bg-transparent text-[12.5px] font-bold text-[#0F172A] placeholder-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button 
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter button */}
        <button
          type="button"
          id="stock-filter-button"
          onClick={() => setIsFilterModalOpen(true)}
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className={`h-[46px] px-3.5 rounded-[18px] bg-white/40 hover:bg-white/60 border border-white/75 text-[#FF2D55] text-[12.5px] font-black shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] backdrop-blur-2xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0 ${
            selectedMainCategory !== 'All' || selectedSubCategory !== 'All' || selectedStatusFilter !== 'all' ? 'ring-2 ring-[#FF2D55]/30' : ''
          }`}
        >
          <Filter className="w-3.5 h-3.5 stroke-[2.6]" />
          <span>Filter</span>
        </button>
      </section>

      {/* ========================================================================= */}
      {/* 3. FOUR SUMMARY CARDS */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-4 gap-2 my-3">
        {/* Card 1: Total Items */}
        <div 
          onClick={() => setSelectedStatusFilter('all')}
          style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
          className={`h-[104px] rounded-[18px] bg-white/40 hover:bg-white/55 backdrop-blur-2xl border p-2 flex flex-col justify-between items-center text-center shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all cursor-pointer ${
            selectedStatusFilter === 'all' ? 'border-white/90' : 'border-white/65 opacity-85'
          }`}
        >
          <div className="w-[32px] h-[32px] rounded-[10px] bg-[#EFEBFF]/80 border border-[#7C5CFC]/20 text-[#7C5CFC] flex items-center justify-center shrink-0 shadow-2xs mt-0 backdrop-blur-sm">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z" />
              <path d="M12 12L20 7.5" />
              <path d="M12 12V21" />
              <path d="M12 12L4 7.5" />
            </svg>
          </div>

          <div className="mt-0">
            <p className="text-[9.5px] font-bold text-slate-500 leading-tight">Total Items</p>
            <p className="text-[17px] font-black text-[#0F172A] leading-tight mt-0.5 tracking-tight tabular-nums">
              {totalCount}
            </p>
            <p className="text-[9px] font-bold text-slate-400 leading-tight mt-0.5">
              All Items
            </p>
          </div>
        </div>

        {/* Card 2: In Stock */}
        <div 
          onClick={() => setSelectedStatusFilter(prev => prev === 'in_stock' ? 'all' : 'in_stock')}
          style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
          className={`h-[104px] rounded-[18px] bg-white/40 hover:bg-white/55 backdrop-blur-2xl border p-2 flex flex-col justify-between items-center text-center shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all cursor-pointer ${
            selectedStatusFilter === 'in_stock' ? 'border-emerald-400 ring-2 ring-emerald-400/25' : 'border-white/75'
          }`}
        >
          <div className="w-[32px] h-[32px] rounded-[10px] bg-[#E8F8EE]/80 border border-[#10B981]/20 text-[#10B981] flex items-center justify-center shrink-0 shadow-2xs mt-0 backdrop-blur-sm">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <polyline points="9 12 11 14 15 10" />
            </svg>
          </div>

          <div className="mt-0">
            <p className="text-[9.5px] font-bold text-slate-500 leading-tight">In Stock</p>
            <p className="text-[17px] font-black text-[#0F172A] leading-tight mt-0.5 tracking-tight tabular-nums">
              {inStockCount}
            </p>
            <p className="text-[9px] font-bold text-slate-400 leading-tight mt-0.5">
              {inStockPct}
            </p>
          </div>
        </div>

        {/* Card 3: Low Stock */}
        <div 
          onClick={() => setSelectedStatusFilter(prev => prev === 'low_stock' ? 'all' : 'low_stock')}
          style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
          className={`h-[104px] rounded-[18px] bg-white/40 hover:bg-white/55 backdrop-blur-2xl border p-2 flex flex-col justify-between items-center text-center shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all cursor-pointer ${
            selectedStatusFilter === 'low_stock' ? 'border-amber-400 ring-2 ring-amber-400/25' : 'border-white/75'
          }`}
        >
          <div className="w-[32px] h-[32px] rounded-[10px] bg-[#FFF1E5]/80 border border-[#FF8A00]/20 text-[#FF8A00] flex items-center justify-center shrink-0 shadow-2xs mt-0 backdrop-blur-sm">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>

          <div className="mt-0">
            <p className="text-[9.5px] font-bold text-slate-500 leading-tight">Low Stock</p>
            <p className="text-[17px] font-black text-[#0F172A] leading-tight mt-0.5 tracking-tight tabular-nums">
              {lowStockCount}
            </p>
            <p className="text-[9px] font-bold text-slate-400 leading-tight mt-0.5">
              {lowStockPct}
            </p>
          </div>
        </div>

        {/* Card 4: Out of Stock */}
        <div 
          onClick={() => setSelectedStatusFilter(prev => prev === 'out_of_stock' ? 'all' : 'out_of_stock')}
          style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
          className={`h-[104px] rounded-[18px] bg-white/40 hover:bg-white/55 backdrop-blur-2xl border p-2 flex flex-col justify-between items-center text-center shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all cursor-pointer ${
            selectedStatusFilter === 'out_of_stock' ? 'border-[#FF2D55] ring-2 ring-[#FF2D55]/25' : 'border-white/75'
          }`}
        >
          <div className="w-[32px] h-[32px] rounded-[10px] bg-[#FFEAEF]/80 border border-[#FF2D55]/20 text-[#FF2D55] flex items-center justify-center shrink-0 shadow-2xs mt-0 backdrop-blur-sm">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z" />
              <line x1="9" y1="10" x2="15" y2="14" stroke="#FF2D55" strokeWidth="2.2" />
              <line x1="15" y1="10" x2="9" y2="14" stroke="#FF2D55" strokeWidth="2.2" />
            </svg>
          </div>

          <div className="mt-0">
            <p className="text-[9.5px] font-bold text-slate-500 leading-tight">Out of Stock</p>
            <p className="text-[17px] font-black text-[#0F172A] leading-tight mt-0.5 tracking-tight tabular-nums">
              {outOfStockCount}
            </p>
            <p className="text-[9px] font-bold text-slate-400 leading-tight mt-0.5">
              {outOfStockPct}
            </p>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 3.5 CATEGORY & SUB-CATEGORY BROWSER */}
      {/* ========================================================================= */}
      <section className="my-3 space-y-2">
        {/* Main Category Tabs: All | Mobiles | Accessories | Parts (+ Other if present) */}
        <div
          style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
          className="p-1.5 rounded-[18px] bg-white/55 backdrop-blur-2xl border border-white/80 shadow-[0_6px_22px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.9)]"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['All', ...MAIN_STOCK_CATEGORIES, ...(mainCategoryCounts.Other > 0 ? ['Other' as const] : [])] as Array<'All' | StockCategoryBucket>).map(
              (cat) => {
                const isActive = selectedMainCategory === cat;
                const count = mainCategoryCounts[cat] || 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    id={`stock-main-cat-${cat.toLowerCase()}`}
                    onClick={() => handleSelectMainCategory(cat)}
                    className={`min-h-[40px] px-3 rounded-[13px] text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-[#FF1A75] to-[#E30613] text-white shadow-[0_4px_12px_rgba(227,6,19,0.28)]'
                        : 'bg-white/60 hover:bg-white/90 text-slate-700 border border-white/80'
                    }`}
                  >
                    {renderMainCategoryIcon(cat, 'w-3.5 h-3.5 shrink-0')}
                    <span>{cat}</span>
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded-md tabular-nums ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* Sub-Category Selector Strip (visible when Mobiles, Accessories, or Parts is selected) */}
        {selectedMainCategory !== 'All' && selectedMainCategory !== 'Other' && activeSubCategoryList.length > 0 && (
          <div
            style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}
            className="p-2 rounded-[16px] bg-white/45 backdrop-blur-xl border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.14)]"
          >
            <div className="flex items-center justify-between px-1 mb-1.5">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                {selectedMainCategory} Sub-Categories
              </span>
              {selectedSubCategory !== 'All' && (
                <button
                  type="button"
                  onClick={() => setSelectedSubCategory('All')}
                  className="text-[10px] font-extrabold text-[#FF2D55] hover:underline cursor-pointer"
                >
                  Show All {selectedMainCategory}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedSubCategory('All')}
                className={`min-h-[34px] px-2.5 rounded-[11px] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-all border ${
                  selectedSubCategory === 'All'
                    ? 'bg-[#FFEBF1] border-[#FF2D55] text-[#FF2D55] shadow-2xs'
                    : 'bg-white/70 border-white text-slate-600 hover:bg-white'
                }`}
              >
                <span>All {selectedMainCategory}</span>
                <span className="text-[10px] opacity-80 tabular-nums">
                  ({mainCategoryCounts[selectedMainCategory] || 0})
                </span>
              </button>

              {activeSubCategoryList.map((sub) => {
                const subCount = subCategoryCounts[`${selectedMainCategory}::${sub}`] || 0;
                const isSubActive = selectedSubCategory.toLowerCase() === sub.toLowerCase();
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSelectedSubCategory(isSubActive ? 'All' : sub)}
                    className={`min-h-[34px] px-2.5 rounded-[11px] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-all border ${
                      isSubActive
                        ? 'bg-[#FF2D55] border-[#FF2D55] text-white shadow-[0_3px_10px_rgba(255,45,85,0.28)]'
                        : 'bg-white/75 border-white text-slate-700 hover:bg-white'
                    }`}
                  >
                    <span>{sub}</span>
                    <span
                      className={`text-[10px] tabular-nums ${
                        isSubActive ? 'text-white/90' : subCount > 0 ? 'text-[#FF2D55] font-extrabold' : 'text-slate-400'
                      }`}
                    >
                      ({subCount})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* 4. CATEGORY-WISE STOCK ITEMS LIST */}
      {/* ========================================================================= */}
      <section className="mt-3 space-y-3">
        {/* Section Header with Sort Dropdown */}
        <div className="flex items-center justify-between px-1 relative">
          <div className="min-w-0">
            <h2 className="text-[14px] font-black text-[#0F172A] tracking-tight truncate">
              {selectedMainCategory === 'All'
                ? `Stock by Category (${filteredProducts.length})`
                : selectedSubCategory === 'All'
                ? `${selectedMainCategory} (${filteredProducts.length})`
                : `${selectedMainCategory} · ${selectedSubCategory} (${filteredProducts.length})`}
            </h2>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsSortDropdownOpen(prev => !prev)}
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="px-2.5 py-1.5 rounded-[12px] bg-white/50 hover:bg-white/75 border border-white/80 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] text-[11.5px] font-bold text-[#0F172A] flex items-center gap-1 hover:text-[#FF2D55] transition-all cursor-pointer whitespace-nowrap"
            >
              <span>Sort: {
                sortOption === 'name_asc' ? 'Name (A–Z)' :
                sortOption === 'name_desc' ? 'Name (Z–A)' :
                sortOption === 'stock_high' ? 'Stock (High)' : 'Stock (Low)'
              }</span>
              <svg className={`w-3.5 h-3.5 transition-transform ${isSortDropdownOpen ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {/* Sort Menu Popup */}
            <AnimatePresence>
              {isSortDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                  style={{
                    backdropFilter: 'blur(24px)',
                    WebkitBackdropFilter: 'blur(24px)',
                  }}
                  className="absolute right-0 top-full mt-1 w-44 bg-white/85 backdrop-blur-2xl border border-white/90 rounded-[16px] shadow-[0_16px_36px_rgba(255,175,195,0.35),inset_0_1px_2px_rgba(255,255,255,0.9)] p-1.5 z-30 flex flex-col gap-0.5"
                >
                  {[
                    { key: 'name_asc', label: 'Name (A–Z)' },
                    { key: 'name_desc', label: 'Name (Z–A)' },
                    { key: 'stock_high', label: 'Stock (High to Low)' },
                    { key: 'stock_low', label: 'Stock (Low to High)' },
                  ].map(opt => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setSortOption(opt.key as any);
                        setIsSortDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-[10px] text-[11.5px] font-bold flex items-center justify-between cursor-pointer ${
                        sortOption === opt.key ? 'bg-[#FFEBF1] text-[#FF2D55]' : 'text-slate-700 hover:bg-white/60'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {sortOption === opt.key && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Grouped Category Sections */}
        {groupedSections.length > 0 ? (
          <div className="space-y-4">
            {groupedSections.map((section) => {
              const isCollapsed = !!collapsedSections[section.key];

              return (
                <div key={section.key} className="space-y-2">
                  {/* Category Section Header Card */}
                  <div
                    style={{ backdropFilter: 'blur(22px)', WebkitBackdropFilter: 'blur(22px)' }}
                    className="rounded-[18px] bg-white/65 border border-white/90 p-3 shadow-[0_6px_18px_rgba(255,175,195,0.16)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSectionCollapse(section.key)}
                        className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div
                          className={`w-9 h-9 rounded-[12px] border flex items-center justify-center shrink-0 ${getBucketBadgeStyle(
                            section.bucket
                          )}`}
                        >
                          {renderMainCategoryIcon(section.bucket, 'w-4 h-4')}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-[13.5px] font-black text-[#0F172A] tracking-tight truncate">
                              {section.title}
                            </h3>
                            <span className="text-[10.5px] font-extrabold text-slate-500 tabular-nums shrink-0">
                              ({section.items.length})
                            </span>
                          </div>
                          <p className="text-[10.5px] font-semibold text-slate-500 truncate">
                            {section.items.length} {section.items.length === 1 ? 'item' : 'items'} · {section.totalUnits} units in stock
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {section.isMainGroup && section.bucket !== 'Other' && (
                          <button
                            type="button"
                            onClick={() => handleSelectMainCategory(section.bucket)}
                            className="h-[30px] px-2.5 rounded-[10px] bg-[#FFEBF1] hover:bg-[#FFD9E5] text-[#FF2D55] text-[10.5px] font-black whitespace-nowrap cursor-pointer transition-colors"
                          >
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleSectionCollapse(section.key)}
                          aria-label={isCollapsed ? 'Expand category' : 'Collapse category'}
                          className="w-7 h-7 rounded-[9px] bg-white/80 border border-slate-200/70 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer transition-colors"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Quick Sub-Category Jump Buttons inside Main Category Header */}
                    {section.isMainGroup && section.subCategories.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100/90 flex flex-wrap gap-1.5">
                        {section.subCategories.map((sub) => {
                          const c = subCategoryCounts[`${section.bucket}::${sub}`] || 0;
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => {
                                setSelectedMainCategory(section.bucket);
                                setSelectedSubCategory(sub);
                              }}
                              className={`px-2 py-1 rounded-[9px] text-[10px] font-bold border transition-all cursor-pointer whitespace-nowrap ${
                                c > 0
                                  ? 'bg-white border-pink-100 text-slate-700 hover:border-[#FF2D55] hover:text-[#FF2D55]'
                                  : 'bg-slate-50/70 border-slate-100 text-slate-400 hover:text-slate-600'
                              }`}
                            >
                              {sub} ({c})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Items inside this Category / Sub-Category */}
                  {!isCollapsed && (
                    section.items.length > 0 ? (
                      <div className="space-y-2 pl-0.5">
                        {section.items.map((item, idx) => renderProductCard(item, idx))}
                      </div>
                    ) : (
                      <div className="rounded-[16px] bg-white/40 border border-dashed border-slate-300/80 py-4 px-3.5 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold text-slate-500">
                          No items in {section.title} yet
                        </span>
                        <button
                          type="button"
                          onClick={onAddStock}
                          className="px-2.5 py-1.5 rounded-[10px] bg-white/85 border border-pink-200 text-[#FF2D55] text-[11px] font-black whitespace-nowrap cursor-pointer"
                        >
                          + Add Stock
                        </button>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div 
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="bg-white/45 backdrop-blur-2xl border border-white/75 rounded-[22px] py-10 px-4 text-center shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)]"
          >
            <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-[13.5px] font-black text-slate-700">
              {selectedSubCategory !== 'All'
                ? `No items in ${selectedSubCategory}`
                : selectedMainCategory !== 'All'
                ? `No items in ${selectedMainCategory}`
                : 'No stock items match your search'}
            </p>
            <p className="text-[11px] font-semibold text-slate-400 mt-1">
              Add a new item or clear active filters to view all categories
            </p>
            <div className="mt-3 flex items-center justify-center gap-2">
              {(searchQuery || selectedMainCategory !== 'All' || selectedSubCategory !== 'All' || selectedStatusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedMainCategory('All');
                    setSelectedSubCategory('All');
                    setSelectedStatusFilter('all');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FFEBF1] text-[#FF2D55] text-xs font-bold shadow-xs cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onAddStock}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1A75] to-[#E30613] text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                + Add Stock
              </button>
            </div>
          </div>
        )}
      </section>
      </>
      )}

      {/* ========================================================================= */}
      {/* 5. FILTER BOTTOM MODAL SHEET */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isFilterModalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFilterModalOpen(false)}
              className="fixed inset-0 z-50 bg-pink-950/20 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, y: '100%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              style={{
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
              }}
              className="fixed bottom-0 left-0 right-0 z-50 max-w-[400px] mx-auto bg-white/85 backdrop-blur-3xl border-t-[1.5px] border-white/90 rounded-t-[30px] p-5 max-h-[82vh] overflow-y-auto shadow-[0_-12px_40px_rgba(255,160,185,0.4),inset_0_1px_2px_rgba(255,255,255,0.95)]"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-[16px] font-black text-[#0F172A]">Filter Stock Items</h3>
                <button 
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100/80 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status Filter */}
              <div className="mt-4">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Status</label>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {[
                    { key: 'all', label: 'All Items' },
                    { key: 'in_stock', label: 'In Stock' },
                    { key: 'low_stock', label: 'Low Stock' },
                    { key: 'out_of_stock', label: 'Out of Stock' },
                  ].map(s => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setSelectedStatusFilter(s.key as any)}
                      className={`py-2 px-3 rounded-[12px] text-xs font-bold border transition-all cursor-pointer ${
                        selectedStatusFilter === s.key 
                          ? 'bg-[#FFEBF1] border-[#FF2D55] text-[#FF2D55]' 
                          : 'bg-white/60 border-white/80 text-slate-700 hover:bg-white/90'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Main Category Filter */}
              <div className="mt-4">
                <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Main Category</label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {(['All', ...MAIN_STOCK_CATEGORIES, ...(mainCategoryCounts.Other > 0 ? ['Other' as const] : [])] as Array<'All' | StockCategoryBucket>).map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelectMainCategory(cat)}
                      className={`py-1.5 px-3 rounded-[12px] text-xs font-bold border transition-all cursor-pointer ${
                        selectedMainCategory === cat 
                          ? 'bg-[#FFEBF1] border-[#FF2D55] text-[#FF2D55]' 
                          : 'bg-white/60 border-white/80 text-slate-700 hover:bg-white/90'
                      }`}
                    >
                      {cat} ({mainCategoryCounts[cat] || 0})
                    </button>
                  ))}
                </div>
              </div>

              {/* Sub-Category Filter (when a Main Category is chosen) */}
              {selectedMainCategory !== 'All' && selectedMainCategory !== 'Other' && activeSubCategoryList.length > 0 && (
                <div className="mt-4">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
                    {selectedMainCategory} Sub-Category
                  </label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedSubCategory('All')}
                      className={`py-1.5 px-3 rounded-[12px] text-xs font-bold border transition-all cursor-pointer ${
                        selectedSubCategory === 'All'
                          ? 'bg-[#FFEBF1] border-[#FF2D55] text-[#FF2D55]'
                          : 'bg-white/60 border-white/80 text-slate-700 hover:bg-white/90'
                      }`}
                    >
                      All {selectedMainCategory}
                    </button>
                    {activeSubCategoryList.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setSelectedSubCategory(sub)}
                        className={`py-1.5 px-3 rounded-[12px] text-xs font-bold border transition-all cursor-pointer ${
                          selectedSubCategory === sub
                            ? 'bg-[#FF2D55] border-[#FF2D55] text-white'
                            : 'bg-white/60 border-white/80 text-slate-700 hover:bg-white/90'
                        }`}
                      >
                        {sub} ({subCategoryCounts[`${selectedMainCategory}::${sub}`] || 0})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Apply / Reset buttons */}
              <div className="flex gap-2.5 mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMainCategory('All');
                    setSelectedSubCategory('All');
                    setSelectedStatusFilter('all');
                  }}
                  className="flex-1 py-3 rounded-[16px] bg-white/70 hover:bg-white border border-white/90 font-bold text-xs text-slate-600 active:scale-95 transition-all cursor-pointer"
                >
                  Reset All
                </button>
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  className="flex-1 py-3 rounded-[16px] bg-gradient-to-r from-[#FF2D55] to-[#FF456E] text-white font-black text-xs shadow-md shadow-pink-500/25 active:scale-95 transition-all cursor-pointer"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
