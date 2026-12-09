import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Megaphone, 
  MessageSquare, 
  ClipboardList, 
  Send, 
  Pin, 
  Trash2, 
  Search, 
  Bell, 
  Plus, 
  Check, 
  CheckCheck, 
  Loader2, 
  Edit2, 
  Calendar, 
  User, 
  AlertCircle, 
  X, 
  ChevronRight, 
  Clock, 
  Eye, 
  MoreVertical,
  CheckSquare,
  CornerDownRight,
  Filter
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useRealtimeData } from '../context/RealtimeDataContext';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  serverTimestamp, 
  where,
  getDocs,
  writeBatch,
  arrayUnion,
  setDoc
} from 'firebase/firestore';

// Types
interface UserProfile {
  id: string;
  uid?: string;
  staffId?: string;
  name: string;
  role: 'admin' | 'staff';
  branch: string;
  mobile: string;
  profileImage?: string;
}

interface Announcement {
  id: string;
  title: string;
  description: string;
  createdBy: string;
  createdAt: any;
  isPinned: boolean;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  branch: string;
  profilePhoto: string;
  message: string;
  timestamp: any;
  date: string;
  time: string;
  seenBy: string[];
  isPinned?: boolean;
}

interface Task {
  id: string;
  title: string;
  description: string;
  assignedTo: string; // Staff ID
  priority: 'Low' | 'Medium' | 'High';
  status: 'Pending' | 'In Progress' | 'Completed';
  dueDate: string;
  createdBy: string;
  createdAt: any;
}

interface TypingStatus {
  id: string;
  name: string;
  timestamp: number;
}

interface TeamHubProps {
  currentUser: UserProfile | null;
}

export default function TeamHub({ currentUser }: TeamHubProps) {
  // Safe Fallbacks for User Profile
  const currentUserId = currentUser?.staffId || currentUser?.id || 'A1-SYSTEM';
  const currentUserName = currentUser?.name || 'A1 Staff';
  const currentUserRole = currentUser?.role || 'staff';
  const currentUserBranch = currentUser?.branch || 'Valavanur';
  const isAdmin = currentUserRole === 'admin';

  // State Variables
  const [activeTab, setActiveTab] = useState<'announcements' | 'chat' | 'tasks'>('announcements');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Firestore Lists
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingStatus[]>([]);

  // Loading States
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);
  const [loadingChat, setLoadingChat] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(true);

  // Form Modals
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [announcementForm, setAnnouncementForm] = useState({
    id: '',
    title: '',
    description: '',
    isPinned: false
  });

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({
    id: '',
    title: '',
    description: '',
    assignedTo: '',
    priority: 'Medium' as 'Low' | 'Medium' | 'High',
    status: 'Pending' as 'Pending' | 'In Progress' | 'Completed',
    dueDate: ''
  });

  // Chat input and typing variables
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const [typingTimeout, setTypingTimeout] = useState<any>(null);
  const [seenPopoverMessage, setSeenPopoverMessage] = useState<ChatMessage | null>(null);

  // Notifications State
  const [lastViewedAnnouncements, setLastViewedAnnouncements] = useState<number>(() => {
    return Number(localStorage.getItem('a1_last_viewed_announcements') || Date.now());
  });

  // Dynamic deterministic cartoon avatar generator
  const getCartoonAvatar = (senderId: string) => {
    const avatarMap = [
      'https://img.freepik.com/free-vector/businessman-character-avatar-isolated_24877-60111.jpg',
      'https://img.freepik.com/free-vector/user-member-avatar-face-profile-icon_118419-3544.jpg',
      'https://img.freepik.com/free-vector/smiling-boy-writer-avatar_1308-174411.jpg',
      'https://img.freepik.com/free-vector/creative-girl-avatar-icon_1308-174828.jpg',
      'https://img.freepik.com/free-vector/woman-office-worker-avatar-character_24877-60124.jpg',
      'https://img.freepik.com/free-vector/geek-boy-avatar-icon_1308-174831.jpg'
    ];
    const index = Math.abs(senderId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)) % avatarMap.length;
    return avatarMap[index];
  };

  // -------------------------------------------------------------
  // REAL-TIME FIRESTORE LISTENERS
  // -------------------------------------------------------------

  // 1. Users list synced from centralized RealtimeDataContext
  const { staffDirectory } = useRealtimeData();

  useEffect(() => {
    const list: UserProfile[] = staffDirectory
      .filter((s) => s.status !== false)
      .map((s) => ({
        id: s.staffId,
        staffId: s.staffId,
        name: s.name || 'Unknown',
        role: s.role || 'staff',
        branch: s.branch || 'main_branch',
        mobile: s.mobile || '',
        profileImage: s.profileImage || '',
      }));
    setUsersList(list);
  }, [staffDirectory]);

  const { isAuthenticated } = useAuth();

  // 2. Announcements listener (ordered by isPinned desc, then createdAt desc)
  useEffect(() => {
    if (!isAuthenticated || !auth.currentUser) {
      setAnnouncements([]);
      setLoadingAnnouncements(false);
      return;
    }
    const qAnn = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(qAnn, (snapshot) => {
      const list: Announcement[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        list.push({
          id: doc.id,
          title: data.title || '',
          description: data.description || '',
          createdBy: data.createdBy || 'Admin',
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : (data.createdAt ? new Date(data.createdAt) : new Date()),
          isPinned: !!data.isPinned
        });
      });
      setAnnouncements(list);
      setLoadingAnnouncements(false);
    }, (err: any) => {
      setLoadingAnnouncements(false);
      if (err?.code === 'permission-denied' && !auth.currentUser) return;
      try {
        handleFirestoreError(err, OperationType.LIST, 'announcements');
      } catch {}
    });
    return () => unsubscribe();
  }, [isAuthenticated]);

  // 3. Team Chat messages listener
  useEffect(() => {
    if (!isAuthenticated || !auth.currentUser) {
      setChatMessages([]);
      setLoadingChat(false);
      return;
    }
    const qChat = query(collection(db, 'team_chat'), orderBy('timestamp', 'asc'));
    const unsubscribe = onSnapshot(qChat, (snapshot) => {
      const list: ChatMessage[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        list.push({
          id: doc.id,
          senderId: data.senderId || '',
          senderName: data.senderName || '',
          branch: data.branch || '',
          profilePhoto: data.profilePhoto || '',
          message: data.message || '',
          timestamp: data.timestamp?.toDate ? data.timestamp.toDate() : (data.timestamp ? new Date(data.timestamp) : null),
          date: data.date || '',
          time: data.time || '',
          seenBy: data.seenBy || [],
          isPinned: !!data.isPinned
        });
      });
      setChatMessages(list);
      setLoadingChat(false);
    }, (err: any) => {
      setLoadingChat(false);
      if (err?.code === 'permission-denied' && !auth.currentUser) return;
      try {
        handleFirestoreError(err, OperationType.LIST, 'team_chat');
      } catch {}
    });
    return () => unsubscribe();
  }, [isAuthenticated]);

  // 4. Tasks listener
  useEffect(() => {
    if (!isAuthenticated || !auth.currentUser) {
      setTasks([]);
      setLoadingTasks(false);
      return;
    }
    const qTasks = query(collection(db, 'tasks'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(qTasks, (snapshot) => {
      const list: Task[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        list.push({
          id: doc.id,
          title: data.title || '',
          description: data.description || '',
          assignedTo: data.assignedTo || '',
          priority: data.priority || 'Medium',
          status: data.status || 'Pending',
          dueDate: data.dueDate || '',
          createdBy: data.createdBy || 'Admin',
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : (data.createdAt ? new Date(data.createdAt) : new Date())
        });
      });
      setTasks(list);
      setLoadingTasks(false);
    }, (err: any) => {
      setLoadingTasks(false);
      if (err?.code === 'permission-denied' && !auth.currentUser) return;
      try {
        handleFirestoreError(err, OperationType.LIST, 'tasks');
      } catch {}
    });
    return () => unsubscribe();
  }, [isAuthenticated]);

  // 5. Typing Users listener
  useEffect(() => {
    if (!isAuthenticated || !auth.currentUser) {
      setTypingUsers([]);
      return;
    }
    const qTyping = query(collection(db, 'team_typing'));
    const unsubscribe = onSnapshot(qTyping, (snapshot) => {
      const list: TypingStatus[] = [];
      const now = Date.now();
      snapshot.forEach((doc) => {
        const data = doc.data();
        // filter out current user and stale typing statuses (> 5 seconds old)
        if (doc.id !== currentUserId && data.timestamp > now - 5000) {
          list.push({
            id: doc.id,
            name: data.name || 'Someone',
            timestamp: data.timestamp
          });
        }
      });
      setTypingUsers(list);
    }, (err: any) => {
      if (err?.code === 'permission-denied' && !auth.currentUser) return;
      try {
        handleFirestoreError(err, OperationType.LIST, 'team_typing');
      } catch {}
    });
    return () => unsubscribe();
  }, [currentUserId, isAuthenticated]);

  // Clean up typing status on unmount
  useEffect(() => {
    return () => {
      if (currentUserId && auth.currentUser) {
        deleteDoc(doc(db, 'team_typing', currentUserId)).catch(() => {});
      }
    };
  }, [currentUserId]);

  // Scroll to bottom on new chat messages
  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      markAllChatMessagesAsSeen();
    }
  }, [chatMessages, activeTab]);

  // Sync viewed announcements
  useEffect(() => {
    if (activeTab === 'announcements') {
      const now = Date.now();
      setLastViewedAnnouncements(now);
      localStorage.setItem('a1_last_viewed_announcements', String(now));
    }
  }, [activeTab, announcements]);

  // -------------------------------------------------------------
  // HELPER FUNCTIONS & ACTIONS
  // -------------------------------------------------------------

  // Mark all unread messages as seen
  const markAllChatMessagesAsSeen = async () => {
    const unreadMessages = chatMessages.filter(
      (m) => !m.seenBy.includes(currentUserId)
    );
    if (unreadMessages.length === 0) return;

    try {
      const batch = writeBatch(db);
      unreadMessages.forEach((msg) => {
        const docRef = doc(db, 'team_chat', msg.id);
        batch.update(docRef, {
          seenBy: arrayUnion(currentUserId)
        });
      });
      await batch.commit();
    } catch (err) {
      console.error("Error marking messages as seen:", err);
    }
  };

  // Manage Typing Status in Firestore
  const handleTyping = () => {
    // Write typing status to firestore
    const typingRef = doc(db, 'team_typing', currentUserId);
    setDoc(typingRef, {
      name: currentUserName,
      timestamp: Date.now()
    }).catch((err) => console.error("Error setting typing status:", err));

    // Clear old timeout
    if (typingTimeout) clearTimeout(typingTimeout);

    // Set new timeout to clear typing state after 4 seconds
    const timeout = setTimeout(() => {
      deleteDoc(doc(db, 'team_typing', currentUserId)).catch(() => {});
    }, 4000);

    setTypingTimeout(timeout);
  };

  // Send Chat Message
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const messageText = chatInput.trim();
    setChatInput('');

    // Clear typing indicator immediately
    if (typingTimeout) clearTimeout(typingTimeout);
    deleteDoc(doc(db, 'team_typing', currentUserId)).catch(() => {});

    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

      await addDoc(collection(db, 'team_chat'), {
        senderId: currentUserId,
        senderName: currentUserName,
        branch: currentUserBranch,
        profilePhoto: getCartoonAvatar(currentUserId),
        message: messageText,
        timestamp: serverTimestamp(),
        date: dateStr,
        time: timeStr,
        seenBy: [currentUserId],
        isPinned: false
      });
    } catch (err) {
      console.error("Error sending message:", err);
    }
  };

  // Delete message (Admin Only)
  const handleDeleteChatMessage = async (msgId: string) => {
    if (!isAdmin) return;
    if (window.confirm("Are you sure you want to delete this message?")) {
      try {
        await deleteDoc(doc(db, 'team_chat', msgId));
      } catch (err) {
        console.error("Error deleting message:", err);
      }
    }
  };

  // Toggle Pinned message (Admin Only)
  const handleTogglePinChatMessage = async (msg: ChatMessage) => {
    if (!isAdmin) return;
    try {
      // First unpin any other pinned message to maintain max 1 pinned chat message
      const pinnedMsgs = chatMessages.filter(m => m.isPinned && m.id !== msg.id);
      const batch = writeBatch(db);
      pinnedMsgs.forEach(pm => {
        batch.update(doc(db, 'team_chat', pm.id), { isPinned: false });
      });

      batch.update(doc(db, 'team_chat', msg.id), {
        isPinned: !msg.isPinned
      });

      await batch.commit();
    } catch (err) {
      console.error("Error pinning chat message:", err);
    }
  };

  // Save Announcement (Create or Update - Admin Only)
  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementForm.title.trim() || !announcementForm.description.trim()) return;

    try {
      if (announcementForm.id) {
        // Edit existing
        const docRef = doc(db, 'announcements', announcementForm.id);
        await updateDoc(docRef, {
          title: announcementForm.title,
          description: announcementForm.description,
          isPinned: announcementForm.isPinned
        });
      } else {
        // Create new
        await addDoc(collection(db, 'announcements'), {
          title: announcementForm.title,
          description: announcementForm.description,
          createdBy: currentUserName,
          createdAt: Date.now(),
          isPinned: announcementForm.isPinned
        });
      }
      setShowAnnouncementModal(false);
      setAnnouncementForm({ id: '', title: '', description: '', isPinned: false });
    } catch (err) {
      console.error("Error saving announcement:", err);
    }
  };

  // Delete Announcement (Admin Only)
  const handleDeleteAnnouncement = async (id: string) => {
    if (!isAdmin) return;
    if (window.confirm("Delete this announcement?")) {
      try {
        await deleteDoc(doc(db, 'announcements', id));
      } catch (err) {
        console.error("Error deleting announcement:", err);
      }
    }
  };

  // Toggle Pin Announcement (Admin Only)
  const handleTogglePinAnnouncement = async (ann: Announcement) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'announcements', ann.id), {
        isPinned: !ann.isPinned
      });
    } catch (err) {
      console.error("Error pinning announcement:", err);
    }
  };

  // Save Task (Create or Update - Admin Only)
  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim() || !taskForm.assignedTo) return;

    try {
      if (taskForm.id) {
        // Edit existing
        await updateDoc(doc(db, 'tasks', taskForm.id), {
          title: taskForm.title,
          description: taskForm.description,
          assignedTo: taskForm.assignedTo,
          priority: taskForm.priority,
          status: taskForm.status,
          dueDate: taskForm.dueDate
        });
      } else {
        // Create new
        await addDoc(collection(db, 'tasks'), {
          title: taskForm.title,
          description: taskForm.description,
          assignedTo: taskForm.assignedTo,
          priority: taskForm.priority,
          status: 'Pending',
          dueDate: taskForm.dueDate,
          createdBy: currentUserName,
          createdAt: Date.now()
        });
      }
      setShowTaskModal(false);
      setTaskForm({
        id: '',
        title: '',
        description: '',
        assignedTo: '',
        priority: 'Medium',
        status: 'Pending',
        dueDate: ''
      });
    } catch (err) {
      console.error("Error saving task:", err);
    }
  };

  // Update own Task Status (Staff and Admin both can do this for their own)
  const handleUpdateTaskStatus = async (taskId: string, newStatus: 'Pending' | 'In Progress' | 'Completed') => {
    try {
      await updateDoc(doc(db, 'tasks', taskId), {
        status: newStatus
      });
    } catch (err) {
      console.error("Error updating task status:", err);
    }
  };

  // Delete Task (Admin Only)
  const handleDeleteTask = async (taskId: string) => {
    if (!isAdmin) return;
    if (window.confirm("Are you sure you want to delete this task?")) {
      try {
        await deleteDoc(doc(db, 'tasks', taskId));
      } catch (err) {
        console.error("Error deleting task:", err);
      }
    }
  };

  // Get user name from ID
  const getUserName = (id: string) => {
    const found = usersList.find(u => u.id === id || u.staffId === id);
    return found ? found.name : id;
  };

  // Date Divider Helpers
  const formatSeparatorDate = (dateStr: string) => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const formatToCompare = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

    if (dateStr === formatToCompare(today)) {
      return 'Today';
    } else if (dateStr === formatToCompare(yesterday)) {
      return 'Yesterday';
    }
    return dateStr;
  };

  // -------------------------------------------------------------
  // SEARCH FILTERING
  // -------------------------------------------------------------
  const filteredAnnouncements = announcements.filter(ann => {
    if (!searchQuery) return true;
    const queryLower = searchQuery.toLowerCase();
    return ann.title.toLowerCase().includes(queryLower) || 
           ann.description.toLowerCase().includes(queryLower) ||
           ann.createdBy.toLowerCase().includes(queryLower);
  });

  const filteredChatMessages = chatMessages.filter(msg => {
    if (!searchQuery) return true;
    const queryLower = searchQuery.toLowerCase();
    return msg.message.toLowerCase().includes(queryLower) || 
           msg.senderName.toLowerCase().includes(queryLower) ||
           msg.senderId.toLowerCase().includes(queryLower) ||
           msg.date.toLowerCase().includes(queryLower);
  });

  const filteredTasks = tasks.filter(task => {
    if (!searchQuery) return true;
    const queryLower = searchQuery.toLowerCase();
    const assignedName = getUserName(task.assignedTo).toLowerCase();
    return task.title.toLowerCase().includes(queryLower) || 
           task.description.toLowerCase().includes(queryLower) ||
           task.assignedTo.toLowerCase().includes(queryLower) ||
           assignedName.includes(queryLower);
  });

  // Announcements pin/unpin sorting helper
  const sortedAnnouncements = [...filteredAnnouncements].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return b.createdAt - a.createdAt; // newest first
  });

  // Calculate unread items for notification badge
  const unreadChatCount = chatMessages.filter(m => m.senderId !== currentUserId && !m.seenBy.includes(currentUserId)).length;
  const newAnnouncementsCount = announcements.filter(ann => {
    const isNew = ann.createdAt > lastViewedAnnouncements;
    return isNew && ann.createdBy !== currentUserName;
  }).length;
  const myAssignedPendingTasksCount = tasks.filter(t => t.assignedTo === currentUserId && t.status !== 'Completed').length;

  const totalNotificationCount = unreadChatCount + newAnnouncementsCount + myAssignedPendingTasksCount;

  // Active Pinned Chat Message banner content
  const pinnedChatMessage = chatMessages.find(m => m.isPinned);

  return (
    <div className="w-full bg-neutral-50 rounded-2xl overflow-hidden shadow-md border border-neutral-200/50 flex flex-col min-h-[600px] text-neutral-800" id="team-hub-module">
      
      {/* ------------------------------------------------------------- */}
      {/* TOP APP BAR (Professional Google Sans Header) */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white border-b border-neutral-200 px-4 py-3 flex items-center justify-between shadow-sm sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-neutral-900 text-white rounded-xl">
            <MessageSquare size={18} strokeWidth={2.5} />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-neutral-900" style={{ fontFamily: '"Google Sans", sans-serif' }}>
              Team Hub
            </h1>
            <p className="text-xs text-neutral-500 font-medium">Daily Communication Desk</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Real-time search toggle */}
          <div className="relative flex items-center">
            <AnimatePresence>
              {isSearchOpen && (
                <motion.input
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 180, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  type="text"
                  placeholder="Search hub..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="px-3 py-1 bg-neutral-100 border border-neutral-300 rounded-full text-xs outline-none focus:ring-1 focus:ring-neutral-400 mr-2"
                />
              )}
            </AnimatePresence>
            <button 
              onClick={() => {
                setIsSearchOpen(!isSearchOpen);
                if (isSearchOpen) setSearchQuery('');
              }}
              className="p-2 text-neutral-600 hover:bg-neutral-100 rounded-full transition-colors cursor-pointer"
              title="Search"
            >
              {isSearchOpen ? <X size={18} /> : <Search size={18} />}
            </button>
          </div>

          {/* Quick Notification Badge in Header */}
          <div className="relative">
            <button className="p-2 text-neutral-600 hover:bg-neutral-100 rounded-full transition-colors relative cursor-pointer" title="Workspace Notifications">
              <Bell size={18} />
              {totalNotificationCount > 0 && (
                <span className="absolute top-1 right-1 bg-[#FF3B30] text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white animate-pulse">
                  {totalNotificationCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* THREE INTERACTIVE TABS */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white border-b border-neutral-200 px-2 flex justify-around">
        <button
          onClick={() => { setActiveTab('announcements'); setSearchQuery(''); }}
          className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer relative ${
            activeTab === 'announcements' 
              ? 'border-neutral-900 text-neutral-950 font-bold' 
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
          style={{ fontFamily: '"Google Sans", sans-serif' }}
        >
          <Megaphone size={16} />
          Announcements
          {newAnnouncementsCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-[#FF9500] text-white text-[9px] font-bold rounded-full">
              {newAnnouncementsCount}
            </span>
          )}
        </button>

        <button
          onClick={() => { setActiveTab('chat'); setSearchQuery(''); }}
          className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer relative ${
            activeTab === 'chat' 
              ? 'border-neutral-900 text-neutral-950 font-bold' 
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
          style={{ fontFamily: '"Google Sans", sans-serif' }}
        >
          <MessageSquare size={16} />
          Team Chat
          {unreadChatCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-[#FF3B30] text-white text-[9px] font-bold rounded-full">
              {unreadChatCount}
            </span>
          )}
        </button>

        <button
          onClick={() => { setActiveTab('tasks'); setSearchQuery(''); }}
          className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer relative ${
            activeTab === 'tasks' 
              ? 'border-neutral-900 text-neutral-950 font-bold' 
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
          style={{ fontFamily: '"Google Sans", sans-serif' }}
        >
          <ClipboardList size={16} />
          Tasks
          {myAssignedPendingTasksCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-[#34C759] text-white text-[9px] font-bold rounded-full">
              {myAssignedPendingTasksCount}
            </span>
          )}
        </button>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* MAIN DYNAMIC MODULE DESKS */}
      {/* ------------------------------------------------------------- */}
      <div className="flex-1 p-4 flex flex-col min-h-0 relative">
        <AnimatePresence mode="wait">
          
          {/* ========================================================== */}
          {/* 📢 ANNOUNCEMENTS TAB DESK */}
          {/* ========================================================== */}
          {activeTab === 'announcements' && (
            <motion.div
              key="announcements-desk"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex-1 flex flex-col space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <h2 className="text-base font-bold tracking-tight text-neutral-950" style={{ fontFamily: '"Google Sans", sans-serif' }}>
                    Company Board
                  </h2>
                  <p className="text-xs text-neutral-500 font-medium">Pinned and recent business bulletins</p>
                </div>

                {isAdmin && (
                  <button
                    onClick={() => {
                      setAnnouncementForm({ id: '', title: '', description: '', isPinned: false });
                      setShowAnnouncementModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-lg shadow transition-colors cursor-pointer"
                  >
                    <Plus size={14} /> Create Announcement
                  </button>
                )}
              </div>

              {loadingAnnouncements ? (
                <div className="flex-1 flex flex-col items-center justify-center py-20 text-neutral-400">
                  <Loader2 className="animate-spin text-neutral-400 mb-2" size={32} />
                  <p className="text-xs font-semibold">Loading announcements...</p>
                </div>
              ) : sortedAnnouncements.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16 bg-white border border-dashed border-neutral-300 rounded-xl">
                  <Megaphone size={36} className="text-neutral-300 mb-2.5" />
                  <p className="text-sm font-semibold text-neutral-600">No Announcements found</p>
                  <p className="text-xs text-neutral-400 mt-1">Admin announcements will appear here.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sortedAnnouncements.map((ann, idx) => {
                    const isNew = (Date.now() - new Date(ann.createdAt).getTime()) < 24 * 60 * 60 * 1000;
                    return (
                      <motion.div
                        key={ann.id || `ann-${idx}`}
                        layoutId={`ann-${ann.id}`}
                        className={`bg-white border p-4 rounded-xl shadow-sm text-left relative flex flex-col justify-between ${
                          ann.isPinned 
                            ? 'border-neutral-400/80 bg-neutral-50/50' 
                            : 'border-neutral-200'
                        }`}
                        style={{ borderRadius: '12px' }}
                      >
                        {/* Header details */}
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {ann.isPinned && (
                                <span className="px-2 py-0.5 bg-neutral-900 text-white text-[9px] font-bold rounded flex items-center gap-1">
                                  <Pin size={10} className="fill-white" /> Pinned
                                </span>
                              )}
                              {isNew && (
                                <span className="px-2 py-0.5 bg-amber-500 text-white text-[9px] font-bold rounded">
                                  New
                                </span>
                              )}
                            </div>

                            {isAdmin && (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleTogglePinAnnouncement(ann)}
                                  className={`p-1 hover:bg-neutral-100 rounded-full transition-colors ${
                                    ann.isPinned ? 'text-neutral-900' : 'text-neutral-400'
                                  }`}
                                  title={ann.isPinned ? "Unpin Announcement" : "Pin Announcement"}
                                >
                                  <Pin size={14} className={ann.isPinned ? "fill-current" : ""} />
                                </button>
                                <button
                                  onClick={() => {
                                    setAnnouncementForm({
                                      id: ann.id,
                                      title: ann.title,
                                      description: ann.description,
                                      isPinned: ann.isPinned
                                    });
                                    setShowAnnouncementModal(true);
                                  }}
                                  className="p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 rounded-full transition-colors"
                                  title="Edit"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteAnnouncement(ann.id)}
                                  className="p-1 text-neutral-400 hover:bg-red-50 hover:text-[#FF3B30] rounded-full transition-colors"
                                  title="Delete"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </div>

                          <h3 className="text-sm font-bold text-neutral-950 mb-1 leading-tight" style={{ fontFamily: '"Google Sans", sans-serif' }}>
                            {ann.title}
                          </h3>
                          <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line mb-3">
                            {ann.description}
                          </p>
                        </div>

                        {/* Footer details */}
                        <div className="border-t border-neutral-100 pt-2.5 mt-2 flex items-center justify-between text-[11px] text-neutral-400 font-medium">
                          <div className="flex items-center gap-1">
                            <User size={10} />
                            <span>Posted by <strong className="text-neutral-600 font-semibold">{ann.createdBy}</strong></span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock size={10} />
                            <span>
                              {new Date(ann.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{' '}
                              {new Date(ann.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* ========================================================== */}
          {/* 💬 TEAM CHAT TAB DESK */}
          {/* ========================================================== */}
          {activeTab === 'chat' && (
            <motion.div
              key="chat-desk"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex-1 flex flex-col h-[520px] bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden"
              style={{ borderRadius: '12px' }}
            >
              {/* Pinned Message Banner */}
              {pinnedChatMessage && (
                <div className="bg-neutral-50 border-b border-neutral-200 px-3 py-2 flex items-center justify-between text-xs gap-2 select-none relative z-10 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Pin size={12} className="text-neutral-500 fill-neutral-500 shrink-0 animate-bounce" />
                    <div className="min-w-0 text-left">
                      <p className="font-extrabold text-[10px] text-neutral-700 uppercase leading-none">Pinned announcement</p>
                      <p className="text-neutral-500 font-semibold truncate mt-0.5">
                        {pinnedChatMessage.senderName}: {pinnedChatMessage.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button 
                      onClick={() => {
                        // Scroll to that pinned message
                        const el = document.getElementById(`chat-msg-${pinnedChatMessage.id}`);
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className="px-2 py-0.5 bg-neutral-200 hover:bg-neutral-300 rounded font-bold text-[10px] text-neutral-800 transition-all cursor-pointer"
                    >
                      View
                    </button>
                    {isAdmin && (
                      <button 
                        onClick={() => handleTogglePinChatMessage(pinnedChatMessage)}
                        className="text-neutral-400 hover:text-neutral-600 p-0.5 cursor-pointer"
                        title="Unpin Message"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Chat room message feed container */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-neutral-50/30 flex flex-col min-h-0 relative">
                
                {loadingChat ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-neutral-400">
                    <Loader2 className="animate-spin text-neutral-400 mb-2" size={32} />
                    <p className="text-xs font-semibold">Loading team talk...</p>
                  </div>
                ) : filteredChatMessages.length === 0 ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-neutral-400 px-6">
                    <MessageSquare size={36} className="text-neutral-300 mb-2" />
                    <p className="text-xs font-semibold text-neutral-600">No chat history found</p>
                    <p className="text-[11px] text-neutral-400 text-center mt-1">Start communication with everyone right now.</p>
                  </div>
                ) : (
                  <>
                    {/* Render Chat Messages with Date Dividers */}
                    {(() => {
                      let lastDate = '';
                      return filteredChatMessages.map((msg, index) => {
                        const showDivider = msg.date !== lastDate;
                        if (showDivider) lastDate = msg.date;

                        const isOwnMessage = msg.senderId === currentUserId;

                        return (
                          <div key={msg.id || `msg-${index}`} id={`chat-msg-${msg.id}`} className="space-y-2">
                            {/* Date Separator */}
                            {showDivider && (
                              <div className="flex items-center justify-center my-4">
                                <span className="px-3 py-1 bg-white border border-neutral-200 text-neutral-400 font-extrabold text-[10px] uppercase rounded-full shadow-sm">
                                  {formatSeparatorDate(msg.date)}
                                </span>
                              </div>
                            )}

                            {/* Message Block */}
                            <div className={`flex items-start gap-2.5 ${isOwnMessage ? 'flex-row-reverse' : 'flex-row'}`}>
                              
                              {/* Profile Avatar */}
                              <img 
                                src={msg.profilePhoto || getCartoonAvatar(msg.senderId)} 
                                alt={msg.senderName} 
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full border border-neutral-200 shadow-sm shrink-0 object-cover"
                              />

                              {/* Message bubble */}
                              <div className={`max-w-[72%] text-left relative group`}>
                                {/* Header Details (Hide on own messages to look compact if preferred, or keep) */}
                                <div className={`flex items-center gap-1.5 mb-1 text-[11px] font-bold text-neutral-400 ${isOwnMessage ? 'justify-end' : ''}`}>
                                  <span className="text-neutral-800 font-extrabold truncate max-w-[120px]">{msg.senderName}</span>
                                  <span className="text-[9px] font-medium text-neutral-400">({msg.senderId})</span>
                                  <span className="px-1.5 py-0.5 bg-neutral-200/50 rounded-full text-[8.5px] uppercase font-black text-neutral-500 scale-90">
                                    {msg.branch}
                                  </span>
                                </div>

                                {/* Bubble Box */}
                                <div className={`px-3 py-2.5 rounded-2xl shadow-sm text-xs leading-relaxed whitespace-pre-wrap relative ${
                                  isOwnMessage 
                                    ? 'bg-neutral-900 text-white rounded-tr-none' 
                                    : 'bg-white border border-neutral-200 rounded-tl-none text-neutral-950'
                                }`}>
                                  
                                  {/* Pinned visual flag within the bubble */}
                                  {msg.isPinned && (
                                    <div className="flex items-center gap-1 mb-1 pb-1 border-b border-current/20 text-[9px] font-bold text-amber-500">
                                      <Pin size={9} className="fill-current" /> Pinned message
                                    </div>
                                  )}

                                  <p className="font-medium">{msg.message}</p>

                                  {/* Timestamp + checkmark line inside or below bubble */}
                                  <div className={`flex items-center justify-end gap-1 text-[9px] mt-1.5 font-medium ${
                                    isOwnMessage ? 'text-neutral-400' : 'text-neutral-400'
                                  }`}>
                                    <span>{msg.time}</span>
                                    {isOwnMessage && (
                                      <div className="flex items-center">
                                        {msg.seenBy && msg.seenBy.length > 1 ? (
                                          <button 
                                            onClick={() => setSeenPopoverMessage(msg)}
                                            className="hover:scale-105 active:scale-95 transition-all text-neutral-300"
                                            title="View Seen By info"
                                          >
                                            <CheckCheck size={11} className="text-[#34C759]" />
                                          </button>
                                        ) : (
                                          <Check size={11} />
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Context Action menus (Admin options or general onHover buttons) */}
                                {isAdmin && (
                                  <div className={`absolute top-5 -right-6 hidden group-hover:flex flex-col gap-0.5 bg-white border border-neutral-200 shadow rounded-lg p-0.5 z-10 ${
                                    isOwnMessage ? 'right-auto -left-6' : '-right-6'
                                  }`}>
                                    <button
                                      onClick={() => handleTogglePinChatMessage(msg)}
                                      className={`p-1 hover:bg-neutral-100 rounded text-neutral-500 hover:text-neutral-800 ${msg.isPinned ? 'text-amber-500 bg-amber-50' : ''}`}
                                      title={msg.isPinned ? "Unpin message" : "Pin message"}
                                    >
                                      <Pin size={11} className={msg.isPinned ? 'fill-current' : ''} />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteChatMessage(msg.id)}
                                      className="p-1 hover:bg-red-50 rounded text-neutral-400 hover:text-[#FF3B30]"
                                      title="Delete"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                )}

                                {/* Seen Indicator trigger for non-admins to see they have blue double checks */}
                                {!isOwnMessage && msg.seenBy && msg.seenBy.length > 1 && (
                                  <div className="absolute -bottom-4 right-1 text-[8.5px] font-bold text-neutral-400/85">
                                    Seen by {msg.seenBy.length} members
                                  </div>
                                )}

                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Typing indicator state bar */}
              {typingUsers.length > 0 && (
                <div className="bg-white border-t border-neutral-150 px-4 py-1.5 flex items-center gap-1.5 text-[10.5px] font-bold text-neutral-400 text-left select-none shrink-0 animate-pulse">
                  <div className="flex gap-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <p>
                    {typingUsers.map(u => u.name).join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                  </p>
                </div>
              )}

              {/* Message Composer Footer */}
              <form onSubmit={handleSendChatMessage} className="bg-white border-t border-neutral-200 p-3 flex gap-2 items-center select-none shrink-0">
                <input
                  type="text"
                  placeholder="Type a message..."
                  value={chatInput}
                  onChange={(e) => {
                    setChatInput(e.target.value);
                    handleTyping();
                  }}
                  className="flex-1 bg-neutral-100 border border-neutral-200 px-4 py-2 text-xs rounded-full outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-medium"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className={`p-2.5 rounded-full flex items-center justify-center shadow-sm transition-all text-white ${
                    chatInput.trim() 
                      ? 'bg-neutral-900 hover:bg-neutral-800 cursor-pointer' 
                      : 'bg-neutral-200 cursor-not-allowed text-neutral-400'
                  }`}
                >
                  <Send size={14} />
                </button>
              </form>
            </motion.div>
          )}

          {/* ========================================================== */}
          {/* ✅ TASKS TAB DESK */}
          {/* ========================================================== */}
          {activeTab === 'tasks' && (
            <motion.div
              key="tasks-desk"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex-1 flex flex-col space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <h2 className="text-base font-bold tracking-tight text-neutral-950" style={{ fontFamily: '"Google Sans", sans-serif' }}>
                    Task Board
                  </h2>
                  <p className="text-xs text-neutral-500 font-medium">Official daily assigned work sheets</p>
                </div>

                {isAdmin && (
                  <button
                    onClick={() => {
                      setTaskForm({
                        id: '',
                        title: '',
                        description: '',
                        assignedTo: '',
                        priority: 'Medium',
                        status: 'Pending',
                        dueDate: ''
                      });
                      setShowTaskModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-lg shadow transition-colors cursor-pointer"
                  >
                    <Plus size={14} /> Assign Task
                  </button>
                )}
              </div>

              {loadingTasks ? (
                <div className="flex-1 flex flex-col items-center justify-center py-20 text-neutral-400">
                  <Loader2 className="animate-spin text-neutral-400 mb-2" size={32} />
                  <p className="text-xs font-semibold">Loading tasks...</p>
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16 bg-white border border-dashed border-neutral-300 rounded-xl">
                  <ClipboardList size={36} className="text-neutral-300 mb-2.5" />
                  <p className="text-sm font-semibold text-neutral-600">No Tasks found</p>
                  <p className="text-xs text-neutral-400 mt-1">Admin created tasks will show up here.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredTasks.map((task, idx) => {
                    const isAssignedToMe = task.assignedTo === currentUserId;
                    const canUpdateStatus = isAdmin || isAssignedToMe;

                    return (
                      <div
                        key={task.id || `task-${idx}`}
                        className="bg-white border border-neutral-200 p-4.5 rounded-xl shadow-sm text-left flex flex-col justify-between"
                        style={{ borderRadius: '12px' }}
                      >
                        {/* Upper Details */}
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            {/* Priority Badge */}
                            <span className={`px-2.5 py-0.5 text-[9.5px] font-bold rounded-full ${
                              task.priority === 'High' 
                                ? 'bg-[#FF3B30]/10 text-[#FF3B30]' 
                                : task.priority === 'Medium'
                                ? 'bg-orange-100 text-orange-600'
                                : 'bg-[#34C759]/10 text-[#34C759]'
                            }`}>
                              {task.priority} Priority
                            </span>

                            {/* Admin Controls */}
                            {isAdmin && (
                              <div className="flex items-center gap-1 select-none">
                                <button
                                  onClick={() => {
                                    setTaskForm({
                                      id: task.id,
                                      title: task.title,
                                      description: task.description,
                                      assignedTo: task.assignedTo,
                                      priority: task.priority,
                                      status: task.status,
                                      dueDate: task.dueDate
                                    });
                                    setShowTaskModal(true);
                                  }}
                                  className="p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 rounded-full transition-colors cursor-pointer"
                                  title="Edit Task"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="p-1 text-neutral-400 hover:bg-red-50 hover:text-[#FF3B30] rounded-full transition-colors cursor-pointer"
                                  title="Delete Task"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </div>

                          <h3 className="text-sm font-bold text-neutral-950 leading-tight mb-1" style={{ fontFamily: '"Google Sans", sans-serif' }}>
                            {task.title}
                          </h3>
                          <p className="text-xs text-neutral-500 leading-relaxed font-medium mb-3">
                            {task.description || 'No description provided.'}
                          </p>
                        </div>

                        {/* Lower details */}
                        <div className="border-t border-neutral-100 pt-3.5 mt-2 flex flex-col gap-2.5 select-none">
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-neutral-500 font-medium">
                            <div>
                              <span>Assigned to: </span>
                              <strong className="text-neutral-800 font-bold">{getUserName(task.assignedTo)}</strong>
                              <span className="text-neutral-400 font-normal scale-90 ml-0.5">({task.assignedTo})</span>
                            </div>
                            
                            {task.dueDate && (
                              <div className="flex items-center gap-1 text-[#FF9500]">
                                <Calendar size={10} />
                                <span>Due: <strong>{task.dueDate}</strong></span>
                              </div>
                            )}
                          </div>

                          {/* Status Pill and Status Toggle dropdown */}
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] text-neutral-400 font-semibold uppercase tracking-wider">
                              Status
                            </span>

                            {canUpdateStatus ? (
                              <select
                                value={task.status}
                                onChange={(e) => handleUpdateTaskStatus(task.id, e.target.value as any)}
                                className={`px-2.5 py-1 text-xs font-bold rounded-lg outline-none border transition-all cursor-pointer ${
                                  task.status === 'Completed'
                                    ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                                    : task.status === 'In Progress'
                                    ? 'bg-blue-50 text-blue-600 border-blue-200'
                                    : 'bg-neutral-100 text-neutral-600 border-neutral-300'
                                }`}
                              >
                                <option value="Pending">Pending</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Completed">Completed</option>
                              </select>
                            ) : (
                              <span className={`px-2.5 py-1 text-xs font-bold rounded-lg border ${
                                task.status === 'Completed'
                                  ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                                  : task.status === 'In Progress'
                                  ? 'bg-blue-50 text-blue-600 border-blue-200'
                                  : 'bg-neutral-100 text-neutral-600 border-neutral-300'
                              }`}>
                                {task.status}
                              </span>
                            )}
                          </div>
                        </div>

                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 📋 MODAL: CREATE / EDIT ANNOUNCEMENT (Admin Only) */}
      {/* ------------------------------------------------------------- */}
      <AnimatePresence>
        {showAnnouncementModal && (
          <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl border border-neutral-200 max-w-md w-full overflow-hidden shadow-xl text-left flex flex-col"
              style={{ borderRadius: '12px' }}
            >
              <div className="bg-neutral-900 px-4 py-3 text-white flex items-center justify-between select-none">
                <h3 className="font-bold text-sm tracking-tight" style={{ fontFamily: '"Google Sans", sans-serif' }}>
                  {announcementForm.id ? "Edit Announcement" : "Create Announcement"}
                </h3>
                <button 
                  onClick={() => setShowAnnouncementModal(false)}
                  className="text-neutral-400 hover:text-white p-1 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveAnnouncement} className="p-4 space-y-3.5 select-none">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter announcement title..."
                    value={announcementForm.title}
                    onChange={(e) => setAnnouncementForm({ ...announcementForm, title: e.target.value })}
                    className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    Description / Bulletin content
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Enter bulletin description here..."
                    value={announcementForm.description}
                    onChange={(e) => setAnnouncementForm({ ...announcementForm, description: e.target.value })}
                    className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-medium leading-relaxed"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1 select-none">
                  <input
                    type="checkbox"
                    id="ann-pin-chk"
                    checked={announcementForm.isPinned}
                    onChange={(e) => setAnnouncementForm({ ...announcementForm, isPinned: e.target.checked })}
                    className="w-4 h-4 rounded text-neutral-900 border-neutral-300 focus:ring-neutral-400"
                  />
                  <label htmlFor="ann-pin-chk" className="text-xs text-neutral-700 font-bold cursor-pointer select-none">
                    Pin to Top of announcements list
                  </label>
                </div>

                <div className="pt-3 border-t border-neutral-100 flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAnnouncementModal(false)}
                    className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    {announcementForm.id ? "Save Changes" : "Post Announcement"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------- */}
      {/* 📋 MODAL: CREATE / EDIT TASK (Admin Only) */}
      {/* ------------------------------------------------------------- */}
      <AnimatePresence>
        {showTaskModal && (
          <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl border border-neutral-200 max-w-md w-full overflow-hidden shadow-xl text-left flex flex-col"
              style={{ borderRadius: '12px' }}
            >
              <div className="bg-neutral-900 px-4 py-3 text-white flex items-center justify-between select-none">
                <h3 className="font-bold text-sm tracking-tight" style={{ fontFamily: '"Google Sans", sans-serif' }}>
                  {taskForm.id ? "Edit Assigned Task" : "Assign Team Task"}
                </h3>
                <button 
                  onClick={() => setShowTaskModal(false)}
                  className="text-neutral-400 hover:text-white p-1 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveTask} className="p-4 space-y-3.5 select-none">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    Task Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter task name/activity..."
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                    className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    Task Description
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Provide description or specifications..."
                    value={taskForm.description}
                    onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                    className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-medium leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      Assign Staff
                    </label>
                    <select
                      required
                      value={taskForm.assignedTo}
                      onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}
                      className="w-full bg-neutral-50 border border-neutral-200 px-2.5 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-bold text-neutral-800 cursor-pointer"
                    >
                      <option value="">Select Staff...</option>
                      {usersList.map((user, idx) => (
                        <option key={`${user.id || 'usr'}-${idx}`} value={user.id}>
                          {user.name} ({user.branch})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      Priority Rank
                    </label>
                    <select
                      value={taskForm.priority}
                      onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as any })}
                      className="w-full bg-neutral-50 border border-neutral-200 px-2.5 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-bold text-neutral-800 cursor-pointer"
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                      Due Date & Time
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Today, 5:00 PM"
                      value={taskForm.dueDate}
                      onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                      className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-semibold text-neutral-800"
                    />
                  </div>

                  {taskForm.id && (
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        Task Progress Status
                      </label>
                      <select
                        value={taskForm.status}
                        onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value as any })}
                        className="w-full bg-neutral-50 border border-neutral-200 px-2.5 py-2 text-xs rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-neutral-400 font-bold text-neutral-800 cursor-pointer"
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-neutral-100 flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowTaskModal(false)}
                    className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    {taskForm.id ? "Save Task" : "Assign Task"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------- */}
      {/* 📋 SEEN BY MODAL POPOVER DETAILS (Admin View) */}
      {/* ------------------------------------------------------------- */}
      <AnimatePresence>
        {seenPopoverMessage && (
          <div className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-xl border border-neutral-200 max-w-xs w-full overflow-hidden shadow-lg text-left"
              style={{ borderRadius: '12px' }}
            >
              <div className="bg-neutral-900 px-3 py-2 text-white flex items-center justify-between select-none">
                <span className="font-bold text-xs tracking-tight" style={{ fontFamily: '"Google Sans", sans-serif' }}>
                  Seen Status Details
                </span>
                <button 
                  onClick={() => setSeenPopoverMessage(null)}
                  className="text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="p-3 max-h-48 overflow-y-auto space-y-2 select-none">
                <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider mb-2">
                  Message Seen By ({seenPopoverMessage.seenBy.length - 1}):
                </p>
                {seenPopoverMessage.seenBy
                  .filter((id) => id !== seenPopoverMessage.senderId)
                  .map((id, idx) => (
                    <div key={`${id || 'seen'}-${idx}`} className="flex items-center gap-2 text-xs font-semibold text-neutral-800">
                      <div className="w-2 h-2 rounded-full bg-green-500" />
                      <span>{getUserName(id)}</span>
                      <span className="text-[10px] text-neutral-400 font-normal">({id})</span>
                    </div>
                  ))}
                {seenPopoverMessage.seenBy.filter((id) => id !== seenPopoverMessage.senderId).length === 0 && (
                  <p className="text-xs text-neutral-500 font-medium">No other members have read this message yet.</p>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
