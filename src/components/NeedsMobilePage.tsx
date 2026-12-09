import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ChevronLeft, 
  Menu,
  Plus, 
  Search, 
  SlidersHorizontal, 
  Clock, 
  CheckCircle2, 
  ShoppingCart, 
  Flag, 
  ChevronRight, 
  Package, 
  User, 
  Calendar, 
  FileText, 
  X, 
  Check, 
  AlertCircle, 
  Sparkles,
  Layers,
  Trash2,
  Share2,
  Store,
  ChevronDown,
  Camera,
  Image as ImageIcon,
  Eye,
  Download,
  ZoomIn,
  Truck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  updateDoc, 
  serverTimestamp,
  getDocs
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { notifyNeedsAdded, notifyNeedsUpdated } from '../lib/notifications';
import { useRealtimeData, canonicalizeStaffId, normalizeCanonicalBranch } from '../context/RealtimeDataContext';
import { StaffDeliveryPerformanceCard } from './StaffDeliveryPerformanceCard';
import { AdminBranchSelector } from './AdminBranchSelector';

export interface NeedItemRecord {
  id: string;
  itemName: string;
  category: string;
  quantity: number;
  requestedBy: string;
  requestDate: string;
  neededDate: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Pending' | 'Approved' | 'Purchased' | 'Delivered' | 'Rejected';
  notes?: string;
  estCost?: number;
  imageUrl?: string;
  photos?: string[];
  branch: string;
  createdAt?: any;
  approvedBy?: string;
  approvedAt?: string;
  purchasedAt?: string;
  deliveredBy?: string;
  deliveredAt?: string;
}

export interface NeedsStaffMemberConfig {
  id: string;
  name: string;
  aliases: string[];
  photo: string;
  ringBorderClass: string;
  barColorClass: string;
}

export const DEFAULT_NEEDS_STAFF: NeedsStaffMemberConfig[] = [
  {
    id: 'STF002',
    name: 'Arul',
    aliases: ['arul', 'arun', 'stf002', 'staff002', 'arularasan'],
    photo: '/arul.png',
    ringBorderClass: 'border-[#10B981]',
    barColorClass: 'bg-[#10B981]',
  },
  {
    id: 'STF001',
    name: 'Lokesh',
    aliases: ['lokesh', 'logesh', 'stf001', 'staff001'],
    photo: '/lokesh.png',
    ringBorderClass: 'border-[#3B82F6]',
    barColorClass: 'bg-[#3B82F6]',
  },
  {
    id: 'STF003',
    name: 'Dhinesh',
    aliases: ['dhinesh', 'dinesh', 'stf003', 'staff003'],
    photo: '/dhinesh.png',
    ringBorderClass: 'border-[#F97316]',
    barColorClass: 'bg-[#F97316]',
  },
  {
    id: 'STF004',
    name: 'Krishna',
    aliases: ['krishna', 'stf004', 'staff004'],
    photo: '/krishna.png',
    ringBorderClass: 'border-[#8B5CF6]',
    barColorClass: 'bg-[#8B5CF6]',
  },
];

/**
 * Resolves the primary staff member assigned or associated with a need item.
 * Prioritizes deliveredBy, then requestedBy, then approvedBy.
 */
export function getAssignedStaffForNeed(item: NeedItemRecord): NeedsStaffMemberConfig {
  const candidates = [
    item.deliveredBy,
    item.requestedBy,
    item.approvedBy,
  ].filter(Boolean);

  for (const c of candidates) {
    const s = String(c).toLowerCase().trim();
    if (s.includes('krishna') || s.includes('stf004')) return DEFAULT_NEEDS_STAFF[3]; // Krishna
    if (s.includes('lokesh') || s.includes('logesh') || s.includes('stf001')) return DEFAULT_NEEDS_STAFF[1]; // Lokesh
    if (s.includes('dhinesh') || s.includes('dinesh') || s.includes('stf003')) return DEFAULT_NEEDS_STAFF[2]; // Dhinesh
    if (s.includes('arul') || s.includes('arun') || s.includes('stf002')) return DEFAULT_NEEDS_STAFF[0]; // Arul
  }

  return DEFAULT_NEEDS_STAFF[0];
}

interface NeedsMobilePageProps {
  currentUser?: {
    staffId: string;
    name: string;
    role: string;
    branch: string;
    profileImage?: string;
  } | null;
  selectedBranch?: string;
  setSelectedBranch?: (branch: 'all' | 'main_branch' | 'branch_2') => void;
  onBack?: () => void;
  onOpenMenu?: () => void;
  initialOpenCreate?: boolean;
  onCloseCreate?: () => void;
}

// Utility to compress uploaded images via canvas to ensure safe Firestore storage and fast loading
const compressImage = (file: File, maxWidth = 1024, quality = 0.75): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// Sample product thumbnail presets
const PRODUCT_IMAGE_PRESETS: Record<string, string> = {
  'airpods': 'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=150&auto=format&fit=crop&q=80',
  'charger': 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=150&auto=format&fit=crop&q=80',
  'iphone': 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=150&auto=format&fit=crop&q=80',
  'case': 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=150&auto=format&fit=crop&q=80',
  'battery': 'https://images.unsplash.com/photo-1619725002198-6a689b72f41d?w=150&auto=format&fit=crop&q=80',
  'display': 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=150&auto=format&fit=crop&q=80',
  'speaker': 'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=150&auto=format&fit=crop&q=80',
  'camera': 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=150&auto=format&fit=crop&q=80',
};

const CATEGORIES = [
  'Accessories',
  'Mobile',
  'Spare Parts',
  'Display',
  'Battery',
  'Charger',
  'Pouch & Cases',
  'Tempered Glass',
  'Tools',
  'Other'
];

const INITIAL_MOCK_NEEDS: Omit<NeedItemRecord, 'createdAt'>[] = [
  {
    id: 'ND-001',
    itemName: 'AirPods Pro (2nd Gen)',
    category: 'Accessories',
    quantity: 10,
    requestedBy: 'Arun',
    requestDate: '01 Sep 2025',
    neededDate: '01 Sep 2025',
    priority: 'High',
    status: 'Pending',
    notes: 'Customer urgent inquiries for Type-C version',
    estCost: 18990,
    imageUrl: 'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=150&auto=format&fit=crop&q=80',
    branch: 'main_branch'
  },
  {
    id: 'ND-002',
    itemName: 'Charger 20W',
    category: 'Accessories',
    quantity: 20,
    requestedBy: 'Kumar',
    requestDate: '01 Sep 2025',
    neededDate: '02 Sep 2025',
    priority: 'Medium',
    status: 'Pending',
    notes: 'Original Apple 20W Power Adapter fast moving',
    estCost: 1450,
    imageUrl: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=150&auto=format&fit=crop&q=80',
    branch: 'main_branch'
  },
  {
    id: 'ND-003',
    itemName: 'iPhone 15 128GB',
    category: 'Mobile',
    quantity: 5,
    requestedBy: 'Arun',
    requestDate: '30 Aug 2025',
    neededDate: '03 Sep 2025',
    priority: 'High',
    status: 'Approved',
    notes: 'Black & Blue colors preferred by buyers',
    estCost: 65000,
    imageUrl: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=150&auto=format&fit=crop&q=80',
    branch: 'main_branch',
    approvedBy: 'Admin'
  },
  {
    id: 'ND-004',
    itemName: 'Silicone Case',
    category: 'Accessories',
    quantity: 15,
    requestedBy: 'Kumar',
    requestDate: '29 Aug 2025',
    neededDate: '03 Sep 2025',
    priority: 'Low',
    status: 'Approved',
    notes: 'For iPhone 14/15 MagSafe compatible',
    estCost: 450,
    imageUrl: 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=150&auto=format&fit=crop&q=80',
    branch: 'main_branch',
    approvedBy: 'Admin'
  },
  {
    id: 'ND-005',
    itemName: 'Battery',
    category: 'Spare Parts',
    quantity: 10,
    requestedBy: 'Arun',
    requestDate: '28 Aug 2025',
    neededDate: '31 Aug 2025',
    priority: 'Medium',
    status: 'Purchased',
    notes: 'iPhone 11 & 12 high capacity replacement packs',
    estCost: 1200,
    imageUrl: 'https://images.unsplash.com/photo-1619725002198-6a689b72f41d?w=150&auto=format&fit=crop&q=80',
    branch: 'main_branch',
    purchasedAt: '31 Aug 2025'
  },
  {
    id: 'ND-006',
    itemName: 'Display Folder iPhone 13',
    category: 'Display',
    quantity: 8,
    requestedBy: 'Dhinesh',
    requestDate: '01 Sep 2025',
    neededDate: '04 Sep 2025',
    priority: 'High',
    status: 'Pending',
    notes: 'GX OLED Grade A quality',
    estCost: 4200,
    imageUrl: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=150&auto=format&fit=crop&q=80',
    branch: 'main_branch'
  },
  {
    id: 'ND-007',
    itemName: 'Type-C to C Braided Cable',
    category: 'Accessories',
    quantity: 25,
    requestedBy: 'Krishna',
    requestDate: '01 Sep 2025',
    neededDate: '02 Sep 2025',
    priority: 'Medium',
    status: 'Pending',
    notes: '60W fast charging cables for iPhone 15 series',
    estCost: 290,
    branch: 'main_branch'
  },
  {
    id: 'ND-008',
    itemName: 'Tempered Glass 9H',
    category: 'Tempered Glass',
    quantity: 50,
    requestedBy: 'Kumar',
    requestDate: '31 Aug 2025',
    neededDate: '02 Sep 2025',
    priority: 'Low',
    status: 'Pending',
    notes: 'iPhone 13, 14, 15 all models edge-to-edge',
    estCost: 65,
    branch: 'main_branch'
  },
  {
    id: 'ND-009',
    itemName: 'Back Camera Flex 12 Pro',
    category: 'Spare Parts',
    quantity: 3,
    requestedBy: 'Dhinesh',
    requestDate: '30 Aug 2025',
    neededDate: '01 Sep 2025',
    priority: 'High',
    status: 'Pending',
    notes: 'OEM original pull module',
    estCost: 3500,
    branch: 'main_branch'
  },
  {
    id: 'ND-010',
    itemName: 'Sim Tray Set Multi-Color',
    category: 'Spare Parts',
    quantity: 12,
    requestedBy: 'Logesh',
    requestDate: '30 Aug 2025',
    neededDate: '03 Sep 2025',
    priority: 'Low',
    status: 'Pending',
    notes: 'iPhone XR/11/12 assorted colors',
    estCost: 80,
    branch: 'main_branch'
  },
  {
    id: 'ND-011',
    itemName: 'iPhone 13 128GB Midnight',
    category: 'Mobile',
    quantity: 3,
    requestedBy: 'Arun',
    requestDate: '29 Aug 2025',
    neededDate: '02 Sep 2025',
    priority: 'High',
    status: 'Approved',
    notes: 'Customer pre-booked units with advance',
    estCost: 48000,
    imageUrl: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=150&auto=format&fit=crop&q=80',
    branch: 'main_branch',
    approvedBy: 'Admin'
  },
  {
    id: 'ND-012',
    itemName: 'EarPods 3.5mm & Lightning',
    category: 'Accessories',
    quantity: 10,
    requestedBy: 'Krishna',
    requestDate: '27 Aug 2025',
    neededDate: '30 Aug 2025',
    priority: 'Low',
    status: 'Purchased',
    notes: 'Wired earphones in retail packaging',
    estCost: 1100,
    branch: 'main_branch',
    purchasedAt: '30 Aug 2025'
  },
  {
    id: 'ND-013',
    itemName: 'Type-C OTG Connector',
    category: 'Accessories',
    quantity: 15,
    requestedBy: 'Arul',
    requestDate: '26 Aug 2025',
    neededDate: '28 Aug 2025',
    priority: 'Medium',
    status: 'Delivered',
    notes: 'Delivered to Koliyanur Branch inventory',
    estCost: 150,
    branch: 'main_branch',
    deliveredBy: 'Arul',
    deliveredAt: '28 Aug 2025'
  },
  {
    id: 'ND-014',
    itemName: 'iPhone 14 Screen Guard 11D',
    category: 'Tempered Glass',
    quantity: 30,
    requestedBy: 'Krishna',
    requestDate: '25 Aug 2025',
    neededDate: '27 Aug 2025',
    priority: 'Low',
    status: 'Delivered',
    notes: 'Delivered and placed in accessories rack',
    estCost: 80,
    branch: 'main_branch',
    deliveredBy: 'Krishna',
    deliveredAt: '27 Aug 2025'
  },
  {
    id: 'ND-015',
    itemName: 'Battery Adhesive Strips',
    category: 'Spare Parts',
    quantity: 50,
    requestedBy: 'Dhinesh',
    requestDate: '24 Aug 2025',
    neededDate: '26 Aug 2025',
    priority: 'Medium',
    status: 'Delivered',
    notes: 'Delivered to service station bench',
    estCost: 40,
    branch: 'main_branch',
    deliveredBy: 'Dhinesh',
    deliveredAt: '26 Aug 2025'
  },
  {
    id: 'ND-016',
    itemName: 'Fast Charger Cable 2M',
    category: 'Accessories',
    quantity: 12,
    requestedBy: 'Logesh',
    requestDate: '23 Aug 2025',
    neededDate: '25 Aug 2025',
    priority: 'High',
    status: 'Delivered',
    notes: 'Delivered to main branch front desk',
    estCost: 220,
    branch: 'main_branch',
    deliveredBy: 'Lokesh',
    deliveredAt: '25 Aug 2025'
  }
];

export const NeedsMobilePage: React.FC<NeedsMobilePageProps> = ({
  currentUser,
  selectedBranch = 'main_branch',
  setSelectedBranch,
  onBack,
  onOpenMenu,
  initialOpenCreate = false,
  onCloseCreate,
}) => {
  const [needs, setNeeds] = useState<NeedItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Approved' | 'Purchased' | 'Delivered' | 'High Priority'>('All');
  const [selectedStaff, setSelectedStaff] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'Newest' | 'Oldest' | 'Quantity' | 'Priority'>('Newest');
  const [showSortDropdown, setShowSortDropdown] = useState(false);

  // Modals
  const [isNewNeedModalOpen, setIsNewNeedModalOpen] = useState(initialOpenCreate);

  useEffect(() => {
    if (initialOpenCreate) {
      setIsNewNeedModalOpen(true);
    }
  }, [initialOpenCreate]);
  const [selectedNeed, setSelectedNeed] = useState<NeedItemRecord | null>(null);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  
  // New Need Form States
  const [formItemName, setFormItemName] = useState('');
  const [formCategory, setFormCategory] = useState('Accessories');
  const [formQuantity, setFormQuantity] = useState('10');
  const [formNeededDate, setFormNeededDate] = useState('02 Sep 2025');
  const [formPriority, setFormPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [formNotes, setFormNotes] = useState('');
  const [formEstCost, setFormEstCost] = useState('');
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState<boolean>(false);

  // Input refs for Camera and Gallery/Files
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const detailPhotoInputRef = useRef<HTMLInputElement>(null);

  // Full Screen Image Preview Lightbox State
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState<number>(0);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);

  const openFullPreview = (images: string[], index = 0, title = '') => {
    if (!images || images.length === 0) return;
    setPreviewImages(images);
    setPreviewIndex(index);
    setPreviewTitle(title);
    setIsPreviewOpen(true);
  };

  // Keyboard navigation for image preview
  useEffect(() => {
    if (!isPreviewOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPreviewOpen(false);
      } else if (e.key === 'ArrowLeft') {
        setPreviewIndex(prev => (prev > 0 ? prev - 1 : previewImages.length - 1));
      } else if (e.key === 'ArrowRight') {
        setPreviewIndex(prev => (prev < previewImages.length - 1 ? prev + 1 : 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewOpen, previewImages.length]);
  
  // Feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const { needs: rtNeeds, staffDirectory, isInitialLoading: rtNeedsLoading } = useRealtimeData();

  // Sync needs from centralized RealtimeDataContext sorted newest first and scoped by selectedBranch
  useEffect(() => {
    const targetBranch =
      selectedBranch && selectedBranch !== 'all'
        ? normalizeCanonicalBranch(selectedBranch)
        : 'all';

    const scoped = (rtNeeds as NeedItemRecord[]).filter((n) => {
      if (targetBranch === 'all') return true;
      const nb = n.branch ? normalizeCanonicalBranch(n.branch) : 'main_branch';
      return nb === 'all' || nb === targetBranch;
    });

    const sorted = [...scoped].sort((a, b) => {
      const toMs = (val: any) => {
        if (!val) return 0;
        if (typeof val === 'number') return val;
        if (typeof val?.toMillis === 'function') {
          try {
            return val.toMillis();
          } catch {
            return 0;
          }
        }
        if (typeof val?.seconds === 'number') return val.seconds * 1000;
        const t = new Date(val).getTime();
        return isNaN(t) ? 0 : t;
      };
      const diff = toMs(b.createdAt) - toMs(a.createdAt);
      if (diff !== 0) return diff;
      return String(b.requestDate || '').localeCompare(String(a.requestDate || ''));
    });
    setNeeds(sorted);
    setLoading(rtNeedsLoading);
  }, [rtNeeds, rtNeedsLoading, selectedBranch]);

  // Compute Summary Metrics
  const metrics = useMemo(() => {
    const total = needs.length;
    const pending = needs.filter(n => n.status === 'Pending').length;
    const approved = needs.filter(n => n.status === 'Approved').length;
    const purchased = needs.filter(n => n.status === 'Purchased').length;
    const delivered = needs.filter(n => n.status === 'Delivered').length;
    return { total, pending, approved, purchased, delivered };
  }, [needs]);

  // Compute Staff Delivery Performance for Needs using live staffDirectory names & photos
  const staffList = useMemo(() => {
    return DEFAULT_NEEDS_STAFF.map((staff) => {
      const liveStaff = staffDirectory.find(
        (s) => canonicalizeStaffId(s.staffId) === canonicalizeStaffId(staff.id)
      );
      const staffNeeds = needs.filter((n) => getAssignedStaffForNeed(n).id === staff.id);
      const totalEntries = staffNeeds.length;
      const deliveredCount = staffNeeds.filter((n) => n.status === 'Delivered').length;

      const rawPercentage = totalEntries > 0 ? (deliveredCount / totalEntries) * 100 : 0;
      const oneDec = Math.floor(rawPercentage * 10) / 10;
      const percentageFormatted = rawPercentage === 0
        ? '0'
        : (rawPercentage % 1 === 0 ? rawPercentage.toFixed(0) : oneDec.toFixed(1));

      return {
        ...staff,
        name: liveStaff?.name || staff.name,
        photo: liveStaff?.profileImage || staff.photo,
        deliveredCount,
        totalEntries,
        percentage: rawPercentage,
        percentageFormatted,
      };
    });
  }, [needs, staffDirectory]);

  // Filter and Search Needs
  const filteredNeeds = useMemo(() => {
    return needs.filter((item) => {
      // Status Filter
      if (statusFilter === 'Pending' && item.status !== 'Pending') return false;
      if (statusFilter === 'Approved' && item.status !== 'Approved') return false;
      if (statusFilter === 'Purchased' && item.status !== 'Purchased') return false;
      if (statusFilter === 'Delivered' && item.status !== 'Delivered') return false;
      if (statusFilter === 'High Priority' && item.priority !== 'High') return false;

      // Staff Filter from Staff Delivery Performance card
      if (selectedStaff) {
        const staff = getAssignedStaffForNeed(item);
        const selLower = selectedStaff.toLowerCase().trim();
        if (
          staff.name.toLowerCase() !== selLower &&
          !staff.aliases.includes(selLower)
        ) {
          return false;
        }
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.itemName?.toLowerCase().includes(q);
        const matchesCat = item.category?.toLowerCase().includes(q);
        const matchesRequester = item.requestedBy?.toLowerCase().includes(q);
        const matchesNotes = item.notes?.toLowerCase().includes(q);
        if (!matchesName && !matchesCat && !matchesRequester && !matchesNotes) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'Quantity') return b.quantity - a.quantity;
      if (sortBy === 'Priority') {
        const priorityOrder: Record<string, number> = { 'High': 3, 'Medium': 2, 'Low': 1 };
        return (priorityOrder[b.priority] || 0) - (priorityOrder[a.priority] || 0);
      }
      if (sortBy === 'Oldest') return a.id.localeCompare(b.id);
      return b.id.localeCompare(a.id); // Default newest
    });
  }, [needs, statusFilter, selectedStaff, searchQuery, sortBy]);

  // Quick helper to resolve primary image
  const getItemImage = (item: NeedItemRecord) => {
    if (item.photos && item.photos.length > 0) return item.photos[0];
    if (item.imageUrl) return item.imageUrl;
    const nameLower = item.itemName.toLowerCase();
    for (const [key, url] of Object.entries(PRODUCT_IMAGE_PRESETS)) {
      if (nameLower.includes(key)) return url;
    }
    return null;
  };

  // Helper to resolve all photos for gallery / lightbox
  const getItemPhotos = (item: NeedItemRecord): string[] => {
    if (item.photos && item.photos.length > 0) return item.photos;
    if (item.imageUrl) return [item.imageUrl];
    const preset = getItemImage(item);
    return preset ? [preset] : [];
  };

  // Handle Photo selection from Camera or Files / Gallery for Create Need modal
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remainingSlots = 5 - formPhotos.length;
    if (remainingSlots <= 0) {
      showToast('Maximum 5 photos allowed per request', 'error');
      return;
    }

    const filesToProcess = (Array.from(files) as File[]).slice(0, remainingSlots);
    setIsProcessingPhotos(true);

    try {
      const processed: string[] = [];
      for (const file of filesToProcess) {
        if (!file.type.startsWith('image/')) continue;
        const base64 = await compressImage(file, 1024, 0.75);
        processed.push(base64);
      }
      setFormPhotos(prev => [...prev, ...processed]);
      showToast(`${processed.length} photo${processed.length > 1 ? 's' : ''} added!`);
    } catch (err) {
      console.error('Failed to process image:', err);
      showToast('Error processing image. Please try another.', 'error');
    } finally {
      setIsProcessingPhotos(false);
      e.target.value = '';
    }
  };

  // Attach additional photo to an existing need item
  const handleAttachPhotoToExistingNeed = async (needId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const newPhotos: string[] = [];
      for (const file of (Array.from(files) as File[])) {
        if (!file.type.startsWith('image/')) continue;
        const base64 = await compressImage(file, 1024, 0.75);
        newPhotos.push(base64);
      }
      if (newPhotos.length === 0) return;
      const existingNeed = needs.find(n => n.id === needId);
      const prevPhotos = existingNeed?.photos && existingNeed.photos.length > 0 
        ? existingNeed.photos 
        : existingNeed?.imageUrl 
          ? [existingNeed.imageUrl] 
          : [];
      const updatedPhotos = [...prevPhotos, ...newPhotos];
      
      const firstPhoto = updatedPhotos[0] || '';
      await updateDoc(doc(db, 'needs', needId), {
        photos: updatedPhotos,
        imageUrl: firstPhoto
      });

      setNeeds(prev => prev.map(item => item.id === needId ? { ...item, photos: updatedPhotos, imageUrl: firstPhoto } : item));
      setSelectedNeed(prev => prev && prev.id === needId ? { ...prev, photos: updatedPhotos, imageUrl: firstPhoto } : prev);
      showToast('Photo attached to need successfully!');
    } catch (err) {
      console.error('Error attaching photo:', err);
      showToast('Failed to attach photo', 'error');
    } finally {
      e.target.value = '';
    }
  };

  // Actions
  const handleCreateNewNeed = async () => {
    if (!formItemName.trim()) {
      showToast('Please enter an item name', 'error');
      return;
    }

    const nextNum = needs.length + 1;
    const newId = `ND-${String(nextNum).padStart(3, '0')}`;
    const requester = currentUser?.name || 'Arun';

    // Pick image matching preset if available
    let presetImg = '';
    const nameLower = formItemName.toLowerCase();
    for (const [key, url] of Object.entries(PRODUCT_IMAGE_PRESETS)) {
      if (nameLower.includes(key)) {
        presetImg = url;
        break;
      }
    }

    const finalImageUrl = formPhotos.length > 0 ? formPhotos[0] : presetImg;

    const newRecord: NeedItemRecord = {
      id: newId,
      itemName: formItemName.trim(),
      category: formCategory,
      quantity: parseInt(formQuantity, 10) || 1,
      requestedBy: requester,
      requestDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      neededDate: formNeededDate || 'Soon',
      priority: formPriority,
      status: 'Pending',
      notes: formNotes.trim(),
      ...(formEstCost && !isNaN(Number(formEstCost)) ? { estCost: Number(formEstCost) } : {}),
      imageUrl: finalImageUrl,
      photos: formPhotos,
      branch: currentUser?.branch || selectedBranch || 'main_branch'
    };

    // Filter out any undefined values to strictly adhere to Firestore data constraints
    const firestoreData = Object.fromEntries(
      Object.entries({
        ...newRecord,
        createdAt: serverTimestamp()
      }).filter(([_, v]) => v !== undefined)
    );

    try {
      await setDoc(doc(db, 'needs', newId), firestoreData);
      
      // Trigger dynamic notification
      notifyNeedsAdded(
        newRecord.itemName,
        newRecord.quantity,
        newRecord.requestedBy,
        newRecord.branch || 'all',
        currentUser?.staffId,
        newId
      ).catch(() => {});

      showToast(`Need request for "${newRecord.itemName}" sent to owner!`);
      setIsNewNeedModalOpen(false);
      // Reset form
      setFormItemName('');
      setFormCategory('Accessories');
      setFormQuantity('10');
      setFormNotes('');
      setFormEstCost('');
      setFormPhotos([]);
    } catch (err: any) {
      console.error('Error saving need:', err);
      // Local fallback
      setNeeds(prev => [newRecord, ...prev]);
      showToast(`Need request created!`);
      setIsNewNeedModalOpen(false);
      setFormPhotos([]);
    }
  };

  const handleUpdateStatus = async (needId: string, newStatus: NeedItemRecord['status']) => {
    try {
      const updates: any = { status: newStatus };
      if (newStatus === 'Approved') {
        updates.approvedBy = currentUser?.name || 'Admin';
        updates.approvedAt = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      } else if (newStatus === 'Purchased') {
        updates.purchasedAt = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      } else if (newStatus === 'Delivered') {
        updates.deliveredBy = currentUser?.name || 'Staff';
        updates.deliveredAt = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      }

      await updateDoc(doc(db, 'needs', needId), updates);
      
      const itemTarget = needs.find(n => n.id === needId);
      notifyNeedsUpdated(
        itemTarget?.itemName || 'Item',
        newStatus,
        itemTarget?.branch || 'all',
        currentUser?.staffId,
        needId
      ).catch(() => {});

      setNeeds(prev => prev.map(item => item.id === needId ? { ...item, ...updates } : item));
      if (selectedNeed && selectedNeed.id === needId) {
        setSelectedNeed(prev => prev ? { ...prev, ...updates } : null);
      }

      showToast(`Need marked as ${newStatus}!`);
    } catch (err) {
      console.warn('Could not update need in Firestore, updating locally:', err);
      setNeeds(prev => prev.map(item => item.id === needId ? { ...item, status: newStatus } : item));
      if (selectedNeed && selectedNeed.id === needId) {
        setSelectedNeed(prev => prev ? { ...prev, status: newStatus } : null);
      }
      showToast(`Need marked as ${newStatus}!`);
    }
  };

  const handleDeleteNeed = async (needId: string) => {
    try {
      await deleteDoc(doc(db, 'needs', needId));
      setNeeds(prev => prev.filter(n => n.id !== needId));
      setIsDetailDrawerOpen(false);
      showToast('Need request removed');
    } catch (err) {
      setNeeds(prev => prev.filter(n => n.id !== needId));
      setIsDetailDrawerOpen(false);
      showToast('Need request removed');
    }
  };

  return (
    <div className="w-full max-w-[400px] mx-auto min-h-screen text-slate-800 flex flex-col font-sans select-none pb-28 pt-1 px-2.5 sm:px-0 mt-2">
      {/* Toast Alert Feedback */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className={`fixed top-4 left-4 right-4 max-w-[328px] mx-auto z-50 p-3 rounded-[16px] flex items-center gap-2.5 text-xs font-bold shadow-[0_10px_30px_rgba(0,0,0,0.15)] ${
              toastMessage.type === 'error' ? 'bg-rose-500/95 text-white' : 'bg-[#0F172A]/90 text-white'
            }`}
          >
            {toastMessage.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-200" />
            ) : (
              <Sparkles className="w-4 h-4 shrink-0 text-pink-300" />
            )}
            <span className="flex-1">{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 1. TOP HEADER */}
      {/* ========================================================================= */}
      <header className="flex items-center justify-between gap-3 pt-2 pb-3 px-1">
        {/* Left: Rounded Glass Back Button + Menu Button */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            id="needs-back-button"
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
              id="needs-menu-button"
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

          {/* Center-Left: Title & Subtitle */}
          <div>
            <h1 className="text-[20px] font-black text-[#0F172A] tracking-tight leading-none">Needs</h1>
            <p className="text-[11px] font-semibold text-slate-400 mt-1 leading-none">Create purchase needs for your shop</p>
          </div>
        </div>

        {/* Right: + New Need Button */}
        <button
          type="button"
          id="header-new-need-button"
          onClick={() => setIsNewNeedModalOpen(true)}
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="h-[38px] px-3 rounded-[14px] bg-white/40 hover:bg-white/60 border border-white/75 text-[#FF2D55] text-[12px] font-black shadow-[0_8px_24px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] backdrop-blur-2xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.8]" />
          <span>New Need</span>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex flex-col gap-3.5 mt-1 px-1">
        {/* Admin-Only Branch Selection for Needs Page */}
        <AdminBranchSelector
          currentUser={currentUser}
          selectedBranch={selectedBranch}
          onSelectBranch={(b) => setSelectedBranch?.(b)}
          contextLabel="Needs Branch"
        />

        {/* ========================================================================= */}
        {/* 2. TODAY'S SUMMARY CARD (5 METRICS: Total, Pending, Approved, Purchased, Delivered) */}
        {/* ========================================================================= */}
        <section
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="bg-white/40 hover:bg-white/50 backdrop-blur-2xl border border-white/75 rounded-[22px] p-3.5 shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all"
        >
          {/* Card Title */}
          <div className="flex items-center gap-2 mb-2.5">
            <Layers className="w-4 h-4 text-[#FF2D55] stroke-[2.4]" />
            <h2 className="text-[11px] font-black text-[#FF2D55] tracking-wider uppercase">
              TODAY&apos;S SUMMARY
            </h2>
          </div>

          {/* 5 Status KPI Cards in 5-Column Responsive Grid */}
          <div className="grid grid-cols-5 gap-1.5">
            {/* 1. Total Needs */}
            <div 
              onClick={() => setStatusFilter('All')}
              className={`rounded-[14px] p-1.5 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                statusFilter === 'All' 
                  ? 'bg-purple-50/90 border border-purple-200 shadow-xs' 
                  : 'bg-white/50 border border-white/80 hover:bg-white/70'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center mb-0.5">
                <Package className="w-3 h-3 stroke-[2.4]" />
              </div>
              <span className="text-[8px] font-bold text-slate-400 leading-none truncate w-full">Total</span>
              <span className="text-[13px] font-black text-[#0F172A] mt-0.5 leading-none">{metrics.total}</span>
              <span className="text-[7.5px] font-bold text-purple-600 mt-0.5 leading-none truncate w-full">All Items</span>
            </div>

            {/* 2. Pending */}
            <div 
              onClick={() => setStatusFilter('Pending')}
              className={`rounded-[14px] p-1.5 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                statusFilter === 'Pending' 
                  ? 'bg-amber-50/90 border border-amber-200 shadow-xs' 
                  : 'bg-white/50 border border-white/80 hover:bg-white/70'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mb-0.5">
                <Clock className="w-3 h-3 stroke-[2.4]" />
              </div>
              <span className="text-[8px] font-bold text-slate-400 leading-none truncate w-full">Pending</span>
              <span className="text-[13px] font-black text-[#0F172A] mt-0.5 leading-none">{metrics.pending}</span>
              <span className="text-[7.5px] font-bold text-amber-600 mt-0.5 leading-none truncate w-full">To Buy</span>
            </div>

            {/* 3. Approved */}
            <div 
              onClick={() => setStatusFilter('Approved')}
              className={`rounded-[14px] p-1.5 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                statusFilter === 'Approved' 
                  ? 'bg-blue-50/90 border border-blue-200 shadow-xs' 
                  : 'bg-white/50 border border-white/80 hover:bg-white/70'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mb-0.5">
                <CheckCircle2 className="w-3 h-3 stroke-[2.4]" />
              </div>
              <span className="text-[8px] font-bold text-slate-400 leading-none truncate w-full">Approved</span>
              <span className="text-[13px] font-black text-[#0F172A] mt-0.5 leading-none">{metrics.approved}</span>
              <span className="text-[7.5px] font-bold text-blue-600 mt-0.5 leading-none truncate w-full">Approved</span>
            </div>

            {/* 4. Purchased */}
            <div 
              onClick={() => setStatusFilter('Purchased')}
              className={`rounded-[14px] p-1.5 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                statusFilter === 'Purchased' 
                  ? 'bg-amber-50/90 border border-amber-300 shadow-xs' 
                  : 'bg-white/50 border border-white/80 hover:bg-white/70'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mb-0.5">
                <ShoppingCart className="w-3 h-3 stroke-[2.4]" />
              </div>
              <span className="text-[8px] font-bold text-slate-400 leading-none truncate w-full">Bought</span>
              <span className="text-[13px] font-black text-[#0F172A] mt-0.5 leading-none">{metrics.purchased}</span>
              <span className="text-[7.5px] font-bold text-amber-600 mt-0.5 leading-none truncate w-full">Purchased</span>
            </div>

            {/* 5. Delivered */}
            <div 
              onClick={() => setStatusFilter('Delivered')}
              className={`rounded-[14px] p-1.5 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                statusFilter === 'Delivered' 
                  ? 'bg-emerald-50/90 border border-emerald-300 shadow-xs' 
                  : 'bg-white/50 border border-white/80 hover:bg-white/70'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-0.5">
                <Truck className="w-3 h-3 stroke-[2.4]" />
              </div>
              <span className="text-[8px] font-bold text-slate-400 leading-none truncate w-full">Delivered</span>
              <span className="text-[13px] font-black text-[#10B981] mt-0.5 leading-none">{metrics.delivered}</span>
              <span className="text-[7.5px] font-bold text-emerald-600 mt-0.5 leading-none truncate w-full">Delivered</span>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 2.5 STAFF DELIVERY PERFORMANCE CARD (Matching Uploaded Reference Design)  */}
        {/* Strictly calculates Delivered needs count for each staff member           */}
        {/* ========================================================================= */}
        <StaffDeliveryPerformanceCard
          customStaffStats={staffList}
          selectedStaff={selectedStaff}
          onSelectStaff={(staffName) =>
            setSelectedStaff((prev) => (prev === staffName ? null : staffName))
          }
        />

        {/* ========================================================================= */}
        {/* 3. SEARCH & FILTER ROW */}
        {/* ========================================================================= */}
        <section className="flex items-center gap-2">
          {/* Search Bar */}
          <div 
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="flex-1 h-[44px] bg-white/40 hover:bg-white/60 focus-within:bg-white/80 border border-white/75 rounded-[16px] px-3 flex items-center gap-2 shadow-[0_4px_16px_rgba(255,175,195,0.15),inset_0_1px_2px_rgba(255,255,255,0.85)] transition-all"
          >
            <Search className="w-4 h-4 text-slate-400 stroke-[2.2] shrink-0" />
            <input
              type="text"
              id="needs-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by item name, category or notes"
              className="w-full bg-transparent text-[11px] font-bold text-slate-800 placeholder-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button 
                type="button" 
                onClick={() => setSearchQuery('')}
                className="w-4 h-4 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-[10px]"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Trigger Button */}
          <button
            type="button"
            id="needs-filter-button"
            onClick={() => setIsFilterModalOpen(true)}
            style={{
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
            }}
            className="h-[44px] px-3 rounded-[16px] bg-white/40 hover:bg-white/60 border border-white/75 text-[#FF2D55] text-[12px] font-black flex items-center gap-1.5 shadow-[0_4px_16px_rgba(255,175,195,0.15),inset_0_1px_2px_rgba(255,255,255,0.85)] backdrop-blur-2xl active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 stroke-[2.4]" />
            <span>Filter</span>
          </button>
        </section>

        {/* ========================================================================= */}
        {/* 4. STATUS FILTER CHIPS */}
        {/* ========================================================================= */}
        <section className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {/* All */}
          <button
            type="button"
            onClick={() => setStatusFilter('All')}
            className={`px-3.5 py-1.5 rounded-[12px] text-[11.5px] font-extrabold transition-all cursor-pointer shrink-0 ${
              statusFilter === 'All'
                ? 'bg-[#FFEAF0] text-[#FF2D55] border border-[#FF2D55]/30 shadow-xs'
                : 'bg-white/40 hover:bg-white/60 text-slate-600 border border-white/70 backdrop-blur-md'
            }`}
          >
            All
          </button>

          {/* Pending */}
          <button
            type="button"
            onClick={() => setStatusFilter('Pending')}
            className={`px-3 py-1.5 rounded-[12px] text-[11.5px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              statusFilter === 'Pending'
                ? 'bg-amber-50 text-amber-700 border border-amber-300 shadow-xs'
                : 'bg-white/40 hover:bg-white/60 text-slate-600 border border-white/70 backdrop-blur-md'
            }`}
          >
            <Clock className="w-3.5 h-3.5 stroke-[2.4] text-amber-500" />
            <span>Pending</span>
          </button>

          {/* Approved */}
          <button
            type="button"
            onClick={() => setStatusFilter('Approved')}
            className={`px-3 py-1.5 rounded-[12px] text-[11.5px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              statusFilter === 'Approved'
                ? 'bg-blue-50 text-blue-700 border border-blue-300 shadow-xs'
                : 'bg-white/40 hover:bg-white/60 text-slate-600 border border-white/70 backdrop-blur-md'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.4] text-blue-500" />
            <span>Approved</span>
          </button>

          {/* Purchased */}
          <button
            type="button"
            onClick={() => setStatusFilter('Purchased')}
            className={`px-3 py-1.5 rounded-[12px] text-[11.5px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              statusFilter === 'Purchased'
                ? 'bg-amber-50 text-amber-700 border border-amber-300 shadow-xs'
                : 'bg-white/40 hover:bg-white/60 text-slate-600 border border-white/70 backdrop-blur-md'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5 stroke-[2.4] text-amber-500" />
            <span>Purchased</span>
          </button>

          {/* Delivered */}
          <button
            type="button"
            onClick={() => setStatusFilter('Delivered')}
            className={`px-3 py-1.5 rounded-[12px] text-[11.5px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              statusFilter === 'Delivered'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 shadow-xs'
                : 'bg-white/40 hover:bg-white/60 text-slate-600 border border-white/70 backdrop-blur-md'
            }`}
          >
            <Truck className="w-3.5 h-3.5 stroke-[2.4] text-emerald-500" />
            <span>Delivered</span>
          </button>

          {/* High Priority */}
          <button
            type="button"
            onClick={() => setStatusFilter('High Priority')}
            className={`px-3 py-1.5 rounded-[12px] text-[11.5px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              statusFilter === 'High Priority'
                ? 'bg-rose-50 text-rose-700 border border-rose-300 shadow-xs'
                : 'bg-white/40 hover:bg-white/60 text-slate-600 border border-white/70 backdrop-blur-md'
            }`}
          >
            <Flag className="w-3.5 h-3.5 stroke-[2.4] text-rose-500" />
            <span>High Priority</span>
          </button>
        </section>

        {/* ========================================================================= */}
        {/* 5. NEEDS LIST SECTION */}
        {/* ========================================================================= */}
        <section className="flex flex-col gap-2.5 mt-1">
          {/* Section Header */}
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[12px] font-black text-[#0F172A] uppercase tracking-wider">
              NEEDS LIST ({filteredNeeds.length})
            </h3>

            {/* Sort Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSortDropdown(!showSortDropdown)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 bg-white/40 border border-white/70 px-2 py-0.5 rounded-lg backdrop-blur-sm"
              >
                <span>Sort: {sortBy}</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {showSortDropdown && (
                <div 
                  style={{
                    backdropFilter: 'blur(24px)',
                    WebkitBackdropFilter: 'blur(24px)',
                  }}
                  className="absolute right-0 top-6 mt-1 w-32 bg-white/90 border border-white/80 rounded-[14px] shadow-lg py-1 z-30 flex flex-col text-left"
                >
                  {(['Newest', 'Oldest', 'Quantity', 'Priority'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSortBy(s);
                        setShowSortDropdown(false);
                      }}
                      className={`px-3 py-1.5 text-[11px] font-bold text-left transition-colors ${
                        sortBy === s ? 'text-[#FF2D55] bg-pink-50/50' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Cards List */}
          {loading ? (
            <div className="py-12 text-center text-slate-400 text-xs font-bold">
              Loading shop purchase needs...
            </div>
          ) : filteredNeeds.length === 0 ? (
            <div 
              style={{
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
              }}
              className="bg-white/40 backdrop-blur-2xl border border-white/75 rounded-[22px] p-8 text-center shadow-sm flex flex-col items-center justify-center gap-2"
            >
              <Package className="w-10 h-10 text-slate-300 stroke-[1.5]" />
              <p className="text-[13px] font-black text-slate-700">No purchase needs found</p>
              <p className="text-[11px] font-semibold text-slate-400">
                {searchQuery ? 'Try changing your search keywords' : 'Click "+ New Need" to add a purchase request'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredNeeds.map((item, idx) => {
                const img = getItemImage(item);
                return (
                  <div
                    key={(item as any)._docId || `${item.id || 'need'}-${idx}`}
                    onClick={() => {
                      setSelectedNeed(item);
                      setIsDetailDrawerOpen(true);
                    }}
                    style={{
                      backdropFilter: 'blur(24px)',
                      WebkitBackdropFilter: 'blur(24px)',
                    }}
                    className="bg-white/40 hover:bg-white/55 backdrop-blur-2xl border border-white/75 rounded-[22px] p-3 flex items-center justify-between shadow-[0_8px_28px_rgba(255,175,195,0.18),inset_0_1px_2px_rgba(255,255,255,0.85)] hover:shadow-[0_12px_32px_rgba(255,175,195,0.26)] transition-all cursor-pointer active:scale-[0.99]"
                  >
                    {/* LEFT: Item Image Container */}
                    <div className="flex items-center min-w-0 flex-1 gap-2.5">
                      <div 
                        onClick={(e) => {
                          const photos = getItemPhotos(item);
                          if (photos.length > 0) {
                            e.stopPropagation();
                            openFullPreview(photos, 0, item.itemName);
                          }
                        }}
                        className="relative group/thumb w-[52px] h-[52px] rounded-[16px] bg-white/70 border border-white/90 p-1 flex items-center justify-center shrink-0 shadow-2xs overflow-hidden cursor-pointer hover:ring-2 hover:ring-[#FF2D55]/30 hover:scale-105 transition-all"
                        title={img ? "Tap to preview full photo" : undefined}
                      >
                        {img ? (
                          <>
                            <img 
                              src={img} 
                              alt={item.itemName} 
                              className="w-full h-full object-cover rounded-xl"
                              referrerPolicy="no-referrer"
                            />
                            {/* Tap zoom hint on hover */}
                            <div className="absolute inset-0 bg-black/25 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center text-white rounded-xl">
                              <Eye className="w-4 h-4 drop-shadow-sm" />
                            </div>
                            {/* Multiple photos count badge */}
                            {item.photos && item.photos.length > 1 && (
                              <span className="absolute bottom-1 right-1 bg-black/75 text-white font-mono text-[8px] font-extrabold px-1 rounded-sm leading-tight shadow-xs">
                                +{item.photos.length - 1}
                              </span>
                            )}
                          </>
                        ) : (
                          <Package className="w-6 h-6 text-slate-400 stroke-[1.8]" />
                        )}
                      </div>

                      {/* CENTER: Details */}
                      <div className="text-left min-w-0 flex-1 pr-1">
                        <h4 className="text-[12.5px] font-black text-[#0F172A] truncate leading-tight">
                          {item.itemName}
                        </h4>
                        <p className="text-[10px] font-semibold text-slate-400 mt-0.5 truncate leading-none">
                          Category: {item.category}
                        </p>
                        <p className="text-[10.5px] font-bold text-slate-700 mt-1 leading-none">
                          Need Qty: <span className="font-extrabold text-[#0F172A]">{item.quantity}</span>
                        </p>

                        {/* Priority Badge */}
                        <div className="mt-1.5 flex items-center">
                          {item.priority === 'High' ? (
                            <span className="inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-md bg-rose-50/90 text-rose-600 border border-rose-200">
                              <Flag className="w-2.5 h-2.5 stroke-[2.6]" />
                              High Priority
                            </span>
                          ) : item.priority === 'Medium' ? (
                            <span className="inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-md bg-amber-50/90 text-amber-600 border border-amber-200">
                              <Flag className="w-2.5 h-2.5 stroke-[2.6]" />
                              Medium Priority
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-md bg-emerald-50/90 text-emerald-600 border border-emerald-200">
                              <Flag className="w-2.5 h-2.5 stroke-[2.6]" />
                              Low Priority
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* RIGHT: Needed On Date & Status Badge & Chevron */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right flex flex-col items-end">
                        <span className="text-[9px] font-semibold text-slate-400 leading-none">Needed On</span>
                        <span className="text-[10.5px] font-black text-slate-700 mt-0.5 leading-tight">
                          {item.neededDate}
                        </span>

                        <span className="text-[9px] font-semibold text-slate-400 mt-1.5 leading-none">Status</span>
                        
                        {/* Status Glass Badge */}
                        {item.status === 'Pending' ? (
                          <div className="mt-0.5 px-2 py-0.5 rounded-full bg-pink-50/90 border border-pink-200 text-[#FF2D55] text-[9.5px] font-black flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5 stroke-[2.6]" />
                            <span>Pending</span>
                          </div>
                        ) : item.status === 'Approved' ? (
                          <div className="mt-0.5 px-2 py-0.5 rounded-full bg-blue-50/90 border border-blue-200 text-blue-600 text-[9.5px] font-black flex items-center gap-1">
                            <Check className="w-2.5 h-2.5 stroke-[2.6]" />
                            <span>Approved</span>
                          </div>
                        ) : item.status === 'Purchased' ? (
                          <div className="mt-0.5 px-2 py-0.5 rounded-full bg-amber-50/90 border border-amber-200 text-amber-700 text-[9.5px] font-black flex items-center gap-1">
                            <ShoppingCart className="w-2.5 h-2.5 stroke-[2.6]" />
                            <span>Purchased</span>
                          </div>
                        ) : item.status === 'Delivered' ? (
                          <div className="mt-0.5 px-2 py-0.5 rounded-full bg-emerald-50/90 border border-emerald-200 text-emerald-700 text-[9.5px] font-black flex items-center gap-1">
                            <Truck className="w-2.5 h-2.5 stroke-[2.6]" />
                            <span>Delivered</span>
                          </div>
                        ) : (
                          <div className="mt-0.5 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-500 text-[9.5px] font-black">
                            Rejected
                          </div>
                        )}
                      </div>

                      <ChevronRight className="w-4 h-4 text-slate-400 stroke-[2] shrink-0" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ========================================================================= */}
        {/* 6. BOTTOM BANNER CARD: CREATE NEW NEED */}
        {/* ========================================================================= */}
        <section
          style={{
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
          }}
          className="bg-white/40 hover:bg-white/50 backdrop-blur-2xl border border-white/75 rounded-[22px] p-3.5 flex items-center justify-between shadow-[0_8px_28px_rgba(255,175,195,0.22),inset_0_1px_2px_rgba(255,255,255,0.85)] mt-2"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-pink-100/90 text-[#FF2D55] flex items-center justify-center shrink-0">
              <ShoppingCart className="w-5 h-5 stroke-[2.4]" />
            </div>
            <div>
              <h4 className="text-[12.5px] font-black text-[#0F172A] leading-tight">Create New Need</h4>
              <p className="text-[10px] font-semibold text-slate-500 mt-0.5 leading-tight">
                Add items you need to purchase for your shop.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsNewNeedModalOpen(true)}
            className="h-[36px] px-3 rounded-[12px] bg-pink-50/90 hover:bg-pink-100 border border-pink-200 text-[#FF2D55] text-[11px] font-black flex items-center gap-1 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
            <span>Create Need</span>
          </button>
        </section>
      </main>

      {/* ========================================================================= */}
      {/* DIALOG 1: NEW NEED FORM MODAL */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isNewNeedModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 280 }}
              style={{
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
              }}
              className="w-full max-w-[400px] bg-white/90 backdrop-blur-2xl border border-white/80 rounded-t-[28px] sm:rounded-[28px] p-5 shadow-[0_-12px_40px_rgba(0,0,0,0.12)] flex flex-col gap-3.5 max-h-[90vh] overflow-y-auto"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-pink-100 text-[#FF2D55] flex items-center justify-center">
                    <Plus className="w-4 h-4 stroke-[2.8]" />
                  </div>
                  <div>
                    <h3 className="text-[15px] font-black text-[#0F172A] leading-tight">Create Need Request</h3>
                    <p className="text-[10px] font-semibold text-slate-400">Sent directly to shop owner for review</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewNeedModalOpen(false);
                    onCloseCreate?.();
                  }}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Form Fields */}
              <div className="space-y-3 text-left">
                {/* Item Name */}
                <div>
                  <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5 mb-1">
                    <span>Item Name</span>
                    <span className="text-[#FF2D55]">*</span>
                  </label>
                  <input
                    type="text"
                    value={formItemName}
                    onChange={(e) => setFormItemName(e.target.value)}
                    placeholder="e.g. AirPods Pro (2nd Gen)"
                    className="w-full h-[42px] bg-white border border-slate-200 focus:border-[#FF2D55] rounded-[12px] px-3 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none shadow-2xs"
                  />
                </div>

                {/* Category & Quantity */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5 mb-1">
                      <span>Category</span>
                      <span className="text-[#FF2D55]">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                        className="w-full h-[42px] bg-white border border-slate-200 focus:border-[#FF2D55] rounded-[12px] px-2.5 text-xs font-bold text-slate-800 focus:outline-none appearance-none cursor-pointer pr-6 shadow-2xs"
                      >
                        {CATEGORIES.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-3.5" />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-0.5 mb-1">
                      <span>Quantity</span>
                      <span className="text-[#FF2D55]">*</span>
                    </label>
                    <input
                      type="number"
                      value={formQuantity}
                      onChange={(e) => setFormQuantity(e.target.value)}
                      placeholder="10"
                      className="w-full h-[42px] bg-white border border-slate-200 focus:border-[#FF2D55] rounded-[12px] px-3 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none shadow-2xs"
                    />
                  </div>
                </div>

                {/* Needed By Date & Est. Cost */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#0F172A] mb-1 block">
                      Needed By
                    </label>
                    <input
                      type="text"
                      value={formNeededDate}
                      onChange={(e) => setFormNeededDate(e.target.value)}
                      placeholder="02 Sep 2025"
                      className="w-full h-[42px] bg-white border border-slate-200 focus:border-[#FF2D55] rounded-[12px] px-3 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none shadow-2xs"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#0F172A] mb-1 block">
                      Est. Price (₹)
                    </label>
                    <input
                      type="number"
                      value={formEstCost}
                      onChange={(e) => setFormEstCost(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-[42px] bg-white border border-slate-200 focus:border-[#FF2D55] rounded-[12px] px-3 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none shadow-2xs"
                    />
                  </div>
                </div>

                {/* Priority Selection */}
                <div>
                  <label className="text-[11px] font-bold text-[#0F172A] mb-1 block">
                    Priority
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Low', 'Medium', 'High'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setFormPriority(p)}
                        className={`h-[38px] rounded-[12px] text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          formPriority === p
                            ? p === 'High'
                              ? 'bg-rose-500 text-white shadow-xs'
                              : p === 'Medium'
                              ? 'bg-amber-500 text-white shadow-xs'
                              : 'bg-emerald-500 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <Flag className="w-3 h-3" />
                        <span>{p}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="text-[11px] font-bold text-[#0F172A] mb-1 block">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Customer inquiries, preferred vendor, or details..."
                    className="w-full bg-white border border-slate-200 focus:border-[#FF2D55] rounded-[12px] p-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none shadow-2xs resize-none"
                  />
                </div>

                {/* Attach Photos Section (Camera or Files) */}
                <div className="pt-0.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-[#FF2D55]" />
                      <span>Product Photos</span>
                    </label>
                    <span className="text-[10px] font-bold text-slate-400">
                      {formPhotos.length}/5 photos
                    </span>
                  </div>

                  {/* Hidden inputs for Camera and File picker */}
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />

                  {/* Upload Action Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={formPhotos.length >= 5 || isProcessingPhotos}
                      className="h-[40px] px-2.5 rounded-[13px] bg-white border border-slate-200 hover:border-[#FF2D55] text-slate-700 hover:text-[#FF2D55] text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-2xs hover:bg-pink-50/40 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#FF2D55]" />
                      <span>Camera</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={formPhotos.length >= 5 || isProcessingPhotos}
                      className="h-[40px] px-2.5 rounded-[13px] bg-white border border-slate-200 hover:border-blue-500 text-slate-700 hover:text-blue-600 text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-2xs hover:bg-blue-50/40 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-blue-500" />
                      <span>Files / Gallery</span>
                    </button>
                  </div>

                  {/* Compression / Processing Loading State */}
                  {isProcessingPhotos && (
                    <div className="flex items-center justify-center gap-2 py-1.5 text-[11px] font-bold text-slate-500 bg-slate-50 rounded-[12px] border border-slate-200">
                      <div className="w-3.5 h-3.5 border-2 border-[#FF2D55] border-t-transparent rounded-full animate-spin" />
                      <span>Optimizing photo quality...</span>
                    </div>
                  )}

                  {/* Attached Photos Thumbnail Strip */}
                  {formPhotos.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto py-1.5 px-0.5 no-scrollbar">
                      {formPhotos.map((photo, pIdx) => (
                        <div
                          key={`form-photo-${pIdx}`}
                          className="relative group shrink-0 w-[64px] h-[64px] rounded-[14px] bg-slate-100 border-2 border-slate-200 hover:border-[#FF2D55] overflow-hidden shadow-2xs cursor-pointer transition-all"
                          onClick={() => openFullPreview(formPhotos, pIdx, formItemName || 'New Need Photo')}
                          title="Click to preview full size"
                        >
                          <img
                            src={photo}
                            alt={`Upload ${pIdx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          {/* Eye hover hint */}
                          <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Eye className="w-4 h-4 drop-shadow-xs" />
                          </div>
                          {/* Remove button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFormPhotos(prev => prev.filter((_, i) => i !== pIdx));
                            }}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center shadow-xs cursor-pointer z-10 transition-colors"
                            title="Remove Photo"
                          >
                            <X className="w-3 h-3 stroke-[2.5]" />
                          </button>
                          {/* Number badge */}
                          <span className="absolute bottom-1 left-1 text-[8.5px] font-mono font-bold text-white bg-black/60 px-1 rounded-sm leading-none">
                            {pIdx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Submit Button & Helper text */}
              <div className="pt-2 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={handleCreateNewNeed}
                  className="w-full h-[46px] rounded-[16px] bg-gradient-to-r from-[#FF2D55] via-[#FF3864] to-[#FF456E] text-white text-[13px] font-black flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(255,45,85,0.35)] active:scale-95 transition-all cursor-pointer"
                >
                  <Check className="w-4 h-4 stroke-[2.6]" />
                  <span>Send Need</span>
                </button>
                <p className="text-[10px] text-center font-semibold text-slate-400">
                  Your request will be sent to the shop owner for review.
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* DIALOG 2: NEED DETAIL & APPROVAL DRAWER */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isDetailDrawerOpen && selectedNeed && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 280 }}
              style={{
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
              }}
              className="w-full max-w-[400px] bg-white/95 backdrop-blur-2xl border border-white/80 rounded-t-[28px] sm:rounded-[28px] p-5 shadow-[0_-12px_40px_rgba(0,0,0,0.12)] flex flex-col gap-4 max-h-[90vh] overflow-y-auto text-left"
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{selectedNeed.id}</span>
                  <h3 className="text-[16px] font-black text-[#0F172A] leading-tight mt-0.5">{selectedNeed.itemName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDetailDrawerOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status Timeline Workflow */}
              <div className="bg-slate-50 border border-slate-200/60 rounded-[18px] p-3.5 flex flex-col gap-2">
                <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider">
                  WORKFLOW TIMELINE
                </span>
                
                <div className="grid grid-cols-5 gap-1 relative text-center">
                  {/* Step 1: Requested */}
                  <div className="flex flex-col items-center">
                    <div className="w-6 h-6 rounded-full bg-[#FF2D55] text-white flex items-center justify-center text-[10px] font-black shadow-xs">
                      ✓
                    </div>
                    <span className="text-[8.5px] font-bold text-[#0F172A] mt-1 leading-none">Requested</span>
                  </div>

                  {/* Step 2: Reviewed */}
                  <div className="flex flex-col items-center">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${
                      selectedNeed.status !== 'Pending' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'
                    }`}>
                      {selectedNeed.status !== 'Pending' ? '✓' : '2'}
                    </div>
                    <span className="text-[8.5px] font-bold text-slate-600 mt-1 leading-none">Reviewed</span>
                  </div>

                  {/* Step 3: Approved */}
                  <div className="flex flex-col items-center">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${
                      selectedNeed.status === 'Approved' || selectedNeed.status === 'Purchased' || selectedNeed.status === 'Delivered' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'
                    }`}>
                      {selectedNeed.status === 'Approved' || selectedNeed.status === 'Purchased' || selectedNeed.status === 'Delivered' ? '✓' : '3'}
                    </div>
                    <span className="text-[8.5px] font-bold text-slate-600 mt-1 leading-none">Approved</span>
                  </div>

                  {/* Step 4: Purchased */}
                  <div className="flex flex-col items-center">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${
                      selectedNeed.status === 'Purchased' || selectedNeed.status === 'Delivered' ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-500'
                    }`}>
                      {selectedNeed.status === 'Purchased' || selectedNeed.status === 'Delivered' ? '✓' : '4'}
                    </div>
                    <span className="text-[8.5px] font-bold text-slate-600 mt-1 leading-none">Purchased</span>
                  </div>

                  {/* Step 5: Delivered */}
                  <div className="flex flex-col items-center">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${
                      selectedNeed.status === 'Delivered' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                    }`}>
                      {selectedNeed.status === 'Delivered' ? '✓' : '5'}
                    </div>
                    <span className="text-[8.5px] font-bold text-slate-600 mt-1 leading-none">Delivered</span>
                  </div>
                </div>
              </div>

              {/* Detailed Specs Grid */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-[14px] bg-slate-50 border border-slate-100">
                  <span className="text-[9.5px] font-bold text-slate-400 block">Category</span>
                  <span className="font-extrabold text-[#0F172A]">{selectedNeed.category}</span>
                </div>
                <div className="p-2.5 rounded-[14px] bg-slate-50 border border-slate-100">
                  <span className="text-[9.5px] font-bold text-slate-400 block">Required Qty</span>
                  <span className="font-extrabold text-[#FF2D55] text-[13px]">{selectedNeed.quantity} Units</span>
                </div>
                <div className="p-2.5 rounded-[14px] bg-slate-50 border border-slate-100">
                  <span className="text-[9.5px] font-bold text-slate-400 block">Requested By</span>
                  <span className="font-extrabold text-[#0F172A]">{selectedNeed.requestedBy}</span>
                </div>
                <div className="p-2.5 rounded-[14px] bg-slate-50 border border-slate-100">
                  <span className="text-[9.5px] font-bold text-slate-400 block">Needed Date</span>
                  <span className="font-extrabold text-[#0F172A]">{selectedNeed.neededDate}</span>
                </div>
              </div>

              {/* Notes */}
              {selectedNeed.notes && (
                <div className="p-3 rounded-[14px] bg-pink-50/60 border border-pink-100">
                  <span className="text-[9.5px] font-black text-[#FF2D55] uppercase tracking-wider block mb-0.5">
                    Staff Notes
                  </span>
                  <p className="text-[11.5px] font-semibold text-slate-700 leading-relaxed">
                    {selectedNeed.notes}
                  </p>
                </div>
              )}

              {/* Photos Gallery in Detail Drawer */}
              {getItemPhotos(selectedNeed).length > 0 && (
                <div className="bg-slate-50 border border-slate-200/60 rounded-[18px] p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[9.5px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-[#FF2D55]" />
                      ATTACHED PHOTOS ({getItemPhotos(selectedNeed).length})
                    </span>
                    <span className="text-[9.5px] font-bold text-pink-600">Tap to expand</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {getItemPhotos(selectedNeed).map((pUrl, pIdx) => (
                      <div
                        key={`detail-photo-${pIdx}`}
                        onClick={() => openFullPreview(getItemPhotos(selectedNeed), pIdx, selectedNeed.itemName)}
                        className="relative group aspect-square rounded-[14px] bg-white border border-slate-200 overflow-hidden shadow-2xs cursor-pointer hover:border-[#FF2D55] transition-all"
                        title="Tap for full screen preview"
                      >
                        <img
                          src={pUrl}
                          alt={`${selectedNeed.itemName} photo ${pIdx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Eye className="w-4 h-4" />
                        </div>
                        <span className="absolute bottom-1 right-1 text-[8.5px] font-mono font-bold text-white bg-black/60 px-1 rounded-sm leading-none">
                          {pIdx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Add More Photos in Detail Drawer */}
              <div className="flex items-center justify-between px-1">
                <input
                  ref={detailPhotoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleAttachPhotoToExistingNeed(selectedNeed.id, e)}
                />
                <button
                  type="button"
                  onClick={() => detailPhotoInputRef.current?.click()}
                  className="text-[11px] font-extrabold text-[#FF2D55] hover:text-[#e0264b] flex items-center gap-1 py-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                  <span>Attach more photos</span>
                </button>
              </div>

              {/* Owner Action Buttons */}
              <div className="pt-2 flex flex-col gap-2">
                {selectedNeed.status === 'Pending' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(selectedNeed.id, 'Rejected')}
                      className="flex-1 h-[44px] rounded-[14px] bg-rose-50 text-rose-600 border border-rose-200 text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                    >
                      <X className="w-3.5 h-3.5 stroke-[2.6]" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(selectedNeed.id, 'Approved')}
                      className="flex-1 h-[44px] rounded-[14px] bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                      <span>Approve</span>
                    </button>
                  </div>
                ) : selectedNeed.status === 'Approved' ? (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedNeed.id, 'Purchased')}
                    className="w-full h-[46px] rounded-[16px] bg-gradient-to-r from-amber-500 to-amber-600 text-white text-xs font-black flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(245,158,11,0.3)] active:scale-95 transition-all cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4 stroke-[2.4]" />
                    <span>Mark as Purchased</span>
                  </button>
                ) : selectedNeed.status === 'Purchased' ? (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedNeed.id, 'Delivered')}
                    className="w-full h-[46px] rounded-[16px] bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-black flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(16,185,129,0.3)] active:scale-95 transition-all cursor-pointer"
                  >
                    <Truck className="w-4 h-4 stroke-[2.4]" />
                    <span>Mark as Delivered</span>
                  </button>
                ) : selectedNeed.status === 'Delivered' ? (
                  <div className="p-3 rounded-[14px] bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-black flex items-center justify-center gap-2 text-center">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Need Item Delivered to Shop / Customer ✓</span>
                  </div>
                ) : (
                  <div className="p-3 rounded-[14px] bg-slate-50 border border-slate-200 text-slate-500 text-xs font-black flex items-center justify-center gap-2 text-center">
                    <span>Request Closed / Rejected</span>
                  </div>
                )}

                {/* Delete / Remove request */}
                <button
                  type="button"
                  onClick={() => handleDeleteNeed(selectedNeed.id)}
                  className="text-[11px] font-bold text-slate-400 hover:text-rose-500 text-center py-1 flex items-center justify-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete Request</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* DIALOG 3: FILTER DRAWER */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isFilterModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 280 }}
              style={{
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
              }}
              className="w-full max-w-[400px] bg-white/95 backdrop-blur-2xl border border-white/80 rounded-t-[28px] sm:rounded-[28px] p-5 shadow-[0_-12px_40px_rgba(0,0,0,0.12)] flex flex-col gap-4 text-left"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-[15px] font-black text-[#0F172A]">Filter Needs</h3>
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status Filter selection */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 mb-1.5 block">Status</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['All', 'Pending', 'Approved', 'Purchased', 'Delivered'] as const).map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`h-[36px] rounded-[12px] text-xs font-black transition-all ${
                        statusFilter === s ? 'bg-[#FF2D55] text-white shadow-xs' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sort selection */}
              <div>
                <label className="text-[11px] font-bold text-slate-600 mb-1.5 block">Sort By</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Newest', 'Oldest', 'Quantity', 'Priority'] as const).map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSortBy(s)}
                      className={`h-[36px] rounded-[12px] text-xs font-black transition-all ${
                        sortBy === s ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFilterModalOpen(false)}
                className="w-full h-[44px] rounded-[14px] bg-[#FF2D55] text-white text-xs font-black mt-2"
              >
                Apply Filters
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* DIALOG 4: FULL-SCREEN IMAGE PREVIEW LIGHTBOX */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isPreviewOpen && previewImages.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-2xl flex flex-col justify-between p-4 select-none"
            onClick={() => setIsPreviewOpen(false)}
          >
            {/* Top Bar: Title, Count, Download, Close */}
            <div 
              className="flex items-center justify-between z-10 pt-2 px-1"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col min-w-0 pr-2">
                <h3 className="text-white text-[14px] font-black truncate max-w-[200px]">
                  {previewTitle || 'Photo Preview'}
                </h3>
                <span className="text-white/60 text-[11px] font-mono">
                  Photo {previewIndex + 1} of {previewImages.length}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Download / Open in new tab */}
                <a
                  href={previewImages[previewIndex]}
                  download={`need-photo-${previewIndex + 1}.jpg`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Download Image"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Download className="w-4 h-4" />
                </a>

                {/* Close button */}
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Close (Esc)"
                >
                  <X className="w-5 h-5 stroke-[2.5]" />
                </button>
              </div>
            </div>

            {/* Middle: Main Image Container with Next / Prev buttons */}
            <div 
              className="relative flex-1 flex items-center justify-center min-h-0 my-3"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Previous Button */}
              {previewImages.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewIndex(prev => (prev > 0 ? prev - 1 : previewImages.length - 1));
                  }}
                  className="absolute left-2 sm:left-4 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center active:scale-95 transition-all shadow-lg"
                  title="Previous photo"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              {/* Main Image */}
              <motion.div
                key={`preview-active-${previewIndex}`}
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.92, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="max-w-full max-h-full flex items-center justify-center p-2"
              >
                <img
                  src={previewImages[previewIndex]}
                  alt={`${previewTitle} ${previewIndex + 1}`}
                  className="max-h-[72vh] max-w-[92vw] sm:max-w-[420px] object-contain rounded-2xl shadow-2xl border border-white/15"
                  referrerPolicy="no-referrer"
                />
              </motion.div>

              {/* Next Button */}
              {previewImages.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewIndex(prev => (prev < previewImages.length - 1 ? prev + 1 : 0));
                  }}
                  className="absolute right-2 sm:right-4 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center active:scale-95 transition-all shadow-lg"
                  title="Next photo"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Bottom: Thumbnail strip when multiple photos */}
            {previewImages.length > 1 ? (
              <div 
                className="flex items-center justify-center gap-2 overflow-x-auto py-2 px-1 z-10 no-scrollbar"
                onClick={(e) => e.stopPropagation()}
              >
                {previewImages.map((thumb, idx) => (
                  <button
                    key={`strip-thumb-${idx}`}
                    type="button"
                    onClick={() => setPreviewIndex(idx)}
                    className={`shrink-0 w-12 h-12 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      previewIndex === idx ? 'border-[#FF2D55] scale-105 shadow-md' : 'border-white/30 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={thumb}
                      alt={`Thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-center py-2 text-white/50 text-[11px] font-semibold">
                Tap anywhere outside to close
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
