import React, { useState, useEffect } from 'react';
import { 
  ChevronLeft, 
  Save, 
  Package, 
  LayoutGrid, 
  Tag, 
  Lock, 
  FileText, 
  Image as ImageIcon, 
  CloudUpload, 
  Briefcase, 
  ShieldAlert, 
  IndianRupee, 
  ChevronDown, 
  Truck, 
  User, 
  X, 
  Check,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MAIN_STOCK_CATEGORIES,
  MainStockCategory,
  SUBCATEGORY_SKU_PREFIX,
  getSubCategoriesForMain,
} from '../utils/stockCategories';

export interface AddStockFormData {
  name: string;
  category: string;
  subCategory: string;
  sku: string;
  description: string;
  imageFile: File | null;
  imagePreview: string | null;
  currentStock: string;
  minStockLevel: string;
  purchasePrice: string;
  sellingPrice: string;
  unit: string;
  supplierName: string;
  notes: string;
  branch: 'main_branch' | 'branch_2';
}

interface AddStockMobilePageProps {
  onBack: () => void;
  onSave: (data: AddStockFormData) => Promise<void> | void;
  existingProducts?: any[];
  currentUserBranch?: string;
  isSaving?: boolean;
}

const UNITS = ["Pieces", "Box", "Unit", "Pcs", "Set", "Pair", "Meter", "Kg"];

export const AddStockMobilePage: React.FC<AddStockMobilePageProps> = ({
  onBack,
  onSave,
  existingProducts = [],
  currentUserBranch = 'main_branch',
  isSaving = false
}) => {
  // Form State
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState<'' | MainStockCategory>('');
  const [subCategory, setSubCategory] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');

  const availableSubCategories = category ? getSubCategoriesForMain(category) : [];
  
  // Image State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  
  // Stock State
  const [currentStock, setCurrentStock] = useState('');
  const [minStockLevel, setMinStockLevel] = useState('5');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [unit, setUnit] = useState('Pieces');
  
  // Supplier State
  const [supplierName, setSupplierName] = useState('');
  const [notes, setNotes] = useState('');
  
  // Validation / Error Feedback
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Automatic SKU generation based on Sub-Category / Main Category
  useEffect(() => {
    if (!category) {
      setSku('');
      return;
    }

    const prefix =
      (subCategory && SUBCATEGORY_SKU_PREFIX[subCategory]) ||
      category.trim().substring(0, 3).toUpperCase() ||
      'STK';
    
    // Find highest sequence number for this prefix among existing products
    const matchingCodes = existingProducts
      .map(p => (p.id || '').toUpperCase())
      .filter(id => id.startsWith(prefix));

    let maxNum = 0;
    matchingCodes.forEach(code => {
      const numPart = code.substring(prefix.length).replace(/[^0-9]/g, '');
      const num = parseInt(numPart, 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    });

    const nextNum = maxNum + 1;
    const generatedSku = `${prefix}-${String(nextNum).padStart(2, '0')}`;
    setSku(generatedSku);
  }, [category, subCategory, productName, existingProducts]);

  // Handle Image Upload
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setErrorMessage('Image size exceeds 2MB limit');
        setTimeout(() => setErrorMessage(null), 3000);
        return;
      }
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageFile(null);
    setImagePreview(null);
  };

  // Submit Handler
  const handleFormSubmit = () => {
    if (!productName.trim()) {
      setErrorMessage('Please enter a product name');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }
    if (!category) {
      setErrorMessage('Please select a main category');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }
    if (!subCategory) {
      setErrorMessage('Please select a sub-category');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }
    if (!currentStock.trim()) {
      setErrorMessage('Please enter current stock quantity');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }
    if (!purchasePrice.trim()) {
      setErrorMessage('Please enter purchase price');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }
    if (!sellingPrice.trim()) {
      setErrorMessage('Please enter selling price');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }

    const branch = (currentUserBranch === 'branch_2' || currentUserBranch === 'valavanur') 
      ? 'branch_2' 
      : 'main_branch';

    onSave({
      name: productName.trim(),
      category,
      subCategory,
      sku: sku || `STK-${Date.now().toString().slice(-4)}`,
      description: description.trim(),
      imageFile,
      imagePreview,
      currentStock,
      minStockLevel: minStockLevel || '5',
      purchasePrice,
      sellingPrice,
      unit: unit || 'Pieces',
      supplierName: supplierName.trim(),
      notes: notes.trim(),
      branch
    });
  };

  return (
    <div 
      className="w-full max-w-[400px] mx-auto min-h-screen text-slate-800 flex flex-col font-sans select-none pb-28 pt-1 px-2.5 sm:px-0"
    >
      {/* Toast Error Alert */}
      <AnimatePresence>
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="fixed top-4 left-4 right-4 max-w-[328px] mx-auto z-50 bg-rose-500/90 text-white p-3 rounded-[16px] shadow-[0_10px_30px_rgba(244,63,94,0.35)] flex items-center gap-2.5 text-xs font-bold"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{errorMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 1. HEADER ROW */}
      {/* ========================================================================= */}
      <header className="flex items-center justify-between gap-3 pt-2 pb-3 px-1">
        {/* Left: Rounded Glass Back Button */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            id="add-stock-back-button"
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

          {/* Center-Left: Title & Subtitle */}
          <div>
            <h1 className="text-[20px] font-black text-[#0F172A] tracking-tight leading-none">Add Stock</h1>
            <p className="text-[11px] font-semibold text-slate-400 mt-1 leading-none">Add new item to your stock</p>
          </div>
        </div>

        {/* Right: Glass Save Stock Button */}
        <button
          type="button"
          id="header-save-stock-button"
          onClick={handleFormSubmit}
          disabled={isSaving}
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="h-[38px] px-3.5 rounded-[14px] bg-white/40 hover:bg-white/60 border border-white/75 text-[#FF2D55] text-[12.5px] font-black shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] backdrop-blur-2xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4 stroke-[2.4]" />
          <span>Save Stock</span>
        </button>
      </header>

      {/* Main Form Cards Container */}
      <main className="flex flex-col gap-3.5 mt-1 px-1">
        {/* ========================================================================= */}
        {/* 2. PRODUCT INFORMATION CARD */}
        {/* ========================================================================= */}
        <section 
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="bg-white/40 hover:bg-white/50 backdrop-blur-2xl border border-white/75 rounded-[22px] p-4 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all"
        >
          {/* Card Title */}
          <div className="flex items-center gap-2 mb-3">
            <Package className="w-4 h-4 text-[#FF2D55] stroke-[2.4]" />
            <h2 className="text-[11px] font-black text-[#FF2D55] tracking-wider uppercase">
              PRODUCT INFORMATION
            </h2>
          </div>

          <div className="space-y-3">
            {/* Row 1: Product Name (Full Width) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                <span>Product Name</span>
                <span className="text-[#FF2D55] font-black">*</span>
              </label>
              <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                <Package className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                <input
                  type="text"
                  id="input-product-name"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Redmi Note 13 Combo, Nokia 105, BT Speaker"
                  className="w-full bg-transparent text-[11.5px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Row 2: Main Category & Sub-Category */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Main Category */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                  <span>Main Category</span>
                  <span className="text-[#FF2D55] font-black">*</span>
                </label>
                <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-1.5 relative transition-all shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)]">
                  <LayoutGrid className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                  <select
                    id="select-product-category"
                    value={category}
                    onChange={(e) => {
                      const nextMain = e.target.value as MainStockCategory;
                      setCategory(nextMain);
                      const subs = getSubCategoriesForMain(nextMain);
                      setSubCategory(subs[0]?.id || '');
                    }}
                    className="w-full bg-transparent text-[11px] font-bold text-slate-800 focus:outline-none appearance-none cursor-pointer pr-4"
                  >
                    <option value="" disabled className="text-slate-400">Select category</option>
                    {MAIN_STOCK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} className="text-slate-800 bg-white font-semibold">
                        {cat}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
                </div>
              </div>

              {/* Sub-Category */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                  <span>Sub-Category</span>
                  <span className="text-[#FF2D55] font-black">*</span>
                </label>
                <div className={`h-[44px] border rounded-[14px] px-2.5 flex items-center gap-1.5 relative transition-all shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] ${
                  category
                    ? 'bg-white/60 hover:bg-white/80 focus-within:bg-white border-white/80 focus-within:border-[#FF2D55]/40'
                    : 'bg-white/35 border-white/60 opacity-70'
                }`}>
                  <Tag className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                  <select
                    id="select-product-subcategory"
                    value={subCategory}
                    disabled={!category}
                    onChange={(e) => setSubCategory(e.target.value)}
                    className="w-full bg-transparent text-[11px] font-bold text-slate-800 focus:outline-none appearance-none cursor-pointer pr-4 disabled:cursor-not-allowed"
                  >
                    <option value="" disabled className="text-slate-400">
                      {category ? 'Select sub-category' : 'Pick category first'}
                    </option>
                    {availableSubCategories.map((sub) => (
                      <option key={sub.id} value={sub.id} className="text-slate-800 bg-white font-semibold">
                        {sub.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
                </div>
              </div>
            </div>

            {/* Second Row: SKU & Description */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* SKU (Auto-generated & Locked) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A]">SKU</label>
                <div className="h-[44px] bg-white/40 border border-white/70 rounded-[14px] px-2.5 flex items-center justify-between gap-1.5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] cursor-not-allowed select-all">
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    <Tag className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                    <span className="text-[11.5px] font-mono font-bold text-slate-700 truncate">
                      {sku || 'Auto-generated'}
                    </span>
                  </div>
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                <p className="text-[9.5px] font-semibold text-slate-400 leading-none pl-0.5">
                  SKU will be generated automatically
                </p>
              </div>

              {/* Description */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A]">Description (Optional)</label>
                <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                  <FileText className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                  <input
                    type="text"
                    id="input-product-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Enter product description"
                    className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 3. PRODUCT IMAGE CARD */}
        {/* ========================================================================= */}
        <section 
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="bg-white/40 hover:bg-white/50 backdrop-blur-2xl border border-white/75 rounded-[22px] p-4 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all"
        >
          {/* Card Title */}
          <div className="flex items-center gap-2 mb-3">
            <ImageIcon className="w-4 h-4 text-[#FF2D55] stroke-[2.4]" />
            <h2 className="text-[11px] font-black text-[#FF2D55] tracking-wider uppercase">
              PRODUCT IMAGE
            </h2>
          </div>

          {/* Frosted Dashed Upload Box */}
          <label 
            htmlFor="stock-product-image-input" 
            className="border-dashed border-2 border-[#FF2D55]/30 hover:border-[#FF2D55]/60 bg-white/30 hover:bg-white/50 rounded-[18px] p-4 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer relative overflow-hidden group min-h-[116px] text-center"
          >
            <input
              type="file"
              id="stock-product-image-input"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleImageChange}
            />

            {imagePreview ? (
              <div className="relative w-full h-[110px] rounded-[14px] overflow-hidden">
                <img 
                  src={imagePreview} 
                  alt="Product preview" 
                  className="w-full h-full object-contain bg-white/60 p-1"
                />
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  className="absolute top-2 right-2 w-6 h-6 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-md active:scale-90 transition-transform"
                  title="Remove Image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                {/* Pink Cloud Upload Icon */}
                <div className="w-10 h-10 rounded-full bg-pink-50/80 border border-pink-100 flex items-center justify-center text-[#FF2D55] shadow-2xs">
                  <CloudUpload className="w-5 h-5 stroke-[2.3]" />
                </div>
                <div>
                  <p className="text-[12.5px] font-black text-[#0F172A] leading-tight">
                    Upload Product Image
                  </p>
                  <p className="text-[10.5px] font-semibold text-slate-400 mt-0.5 leading-none">
                    JPG, PNG up to 2MB
                  </p>
                </div>
              </>
            )}
          </label>
        </section>

        {/* ========================================================================= */}
        {/* 4. STOCK INFORMATION CARD */}
        {/* ========================================================================= */}
        <section 
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="bg-white/40 hover:bg-white/50 backdrop-blur-2xl border border-white/75 rounded-[22px] p-4 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all"
        >
          {/* Card Title */}
          <div className="flex items-center gap-2 mb-3">
            <svg className="w-4 h-4 text-[#FF2D55]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/>
              <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/>
              <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>
            </svg>
            <h2 className="text-[11px] font-black text-[#FF2D55] tracking-wider uppercase">
              STOCK INFORMATION
            </h2>
          </div>

          <div className="space-y-3">
            {/* Row 1: Current Stock & Min. Stock Level */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Current Stock */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                  <span>Current Stock</span>
                  <span className="text-[#FF2D55] font-black">*</span>
                </label>
                <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                  <Briefcase className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                  <input
                    type="number"
                    id="input-current-stock"
                    value={currentStock}
                    onChange={(e) => setCurrentStock(e.target.value)}
                    placeholder="Enter current stock"
                    className="w-full bg-transparent text-[11.5px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Min. Stock Level */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                  <span>Min. Stock Level</span>
                  <span className="text-[#FF2D55] font-black">*</span>
                </label>
                <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                  <ShieldAlert className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                  <input
                    type="number"
                    id="input-min-stock-level"
                    value={minStockLevel}
                    onChange={(e) => setMinStockLevel(e.target.value)}
                    placeholder="Enter minimum stock"
                    className="w-full bg-transparent text-[11.5px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Purchase Price & Selling Price */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Purchase Price */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                  <span>Purchase Price (₹)</span>
                  <span className="text-[#FF2D55] font-black">*</span>
                </label>
                <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                  <IndianRupee className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                  <input
                    type="number"
                    id="input-purchase-price"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    placeholder="Enter purchase price"
                    className="w-full bg-transparent text-[11.5px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Selling Price */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5">
                  <span>Selling Price (₹)</span>
                  <span className="text-[#FF2D55] font-black">*</span>
                </label>
                <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                  <IndianRupee className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                  <input
                    type="number"
                    id="input-selling-price"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="Enter selling price"
                    className="w-full bg-transparent text-[11.5px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Unit (Full Width) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-[#0F172A]">Unit</label>
              <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 relative transition-all shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)]">
                <Tag className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                <select
                  id="select-product-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full bg-transparent text-[11.5px] font-bold text-slate-800 focus:outline-none appearance-none cursor-pointer pr-4"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u} className="text-slate-800 bg-white font-semibold">
                      {u}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 5. SUPPLIER INFORMATION CARD (OPTIONAL) */}
        {/* ========================================================================= */}
        <section 
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="bg-white/40 hover:bg-white/50 backdrop-blur-2xl border border-white/75 rounded-[22px] p-4 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all"
        >
          {/* Card Title */}
          <div className="flex items-center gap-2 mb-3">
            <Truck className="w-4 h-4 text-[#FF2D55] stroke-[2.4]" />
            <h2 className="text-[11px] font-black text-[#FF2D55] tracking-wider uppercase">
              SUPPLIER INFORMATION (OPTIONAL)
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Supplier Name */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-[#0F172A]">Supplier Name</label>
              <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                <User className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                <input
                  type="text"
                  id="input-supplier-name"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Enter supplier name"
                  className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Notes */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-[#0F172A]">Notes (Optional)</label>
              <div className="h-[44px] bg-white/60 hover:bg-white/80 focus-within:bg-white border border-white/80 focus-within:border-[#FF2D55]/40 rounded-[14px] px-2.5 flex items-center gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-all">
                <FileText className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                <input
                  type="text"
                  id="input-supplier-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter notes"
                  className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 6. BOTTOM ACTIONS */}
        {/* ========================================================================= */}
        <section className="flex items-center gap-2.5 mt-1 pt-1">
          {/* Cancel Button */}
          <button
            type="button"
            id="bottom-cancel-button"
            onClick={onBack}
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="flex-1 h-[48px] rounded-[16px] bg-white/40 hover:bg-white/60 border border-[#FF2D55]/30 hover:border-[#FF2D55] text-[#FF2D55] text-[13px] font-black backdrop-blur-2xl flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2.6]" />
            <span>Cancel</span>
          </button>

          {/* Save Stock Button */}
          <button
            type="button"
            id="bottom-save-stock-button"
            onClick={handleFormSubmit}
            disabled={isSaving}
            className="flex-1 h-[48px] rounded-[16px] bg-gradient-to-r from-[#FF2D55] via-[#FF3864] to-[#FF456E] hover:opacity-95 text-white text-[13px] font-black flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(255,45,85,0.38)] active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 stroke-[2.4]" />
            <span>Save Stock</span>
          </button>
        </section>
      </main>
    </div>
  );
};
