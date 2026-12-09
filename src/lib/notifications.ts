import { auth, db } from './firebase';
import { collection, doc, setDoc, getDocs, deleteDoc } from 'firebase/firestore';
import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';

export interface NotificationActionButton {
  label: string;
  action: string;
  pageId?: string;
  url?: string;
}

export interface Notification {
  id: string;
  category: 'Attendance' | 'Sales' | 'Service' | 'Stock' | 'Customer' | 'Needs' | 'Admin' | 'Reports' | 'Staff' | 'System' | 'Leave' | 'General';
  type?: string;
  title: string;
  description: string;
  body?: string;
  createdAt: number;
  date: string;
  time: string;
  branch: string; // 'Valavanur' | 'Koliyanur' | 'all'
  branchId?: string;
  role: string;   // 'admin' | 'staff' | 'all'
  readBy: string[];
  deletedBy: string[];
  pageId?: string; // Tab ID ('sales', 'service', 'stock', 'team', 'customers', 'reports', 'home', 'needs')
  referenceId?: string;
  actionButtons?: NotificationActionButton[];
}

export function getNotificationRelativeTime(timestamp: any): string {
  if (!timestamp) return 'just now';
  let date: Date;
  if (typeof timestamp === 'number') {
    date = new Date(timestamp);
  } else if (typeof timestamp === 'string') {
    date = new Date(timestamp);
  } else if (timestamp?.toDate && typeof timestamp.toDate === 'function') {
    date = timestamp.toDate();
  } else if (timestamp?.seconds) {
    date = new Date(timestamp.seconds * 1000);
  } else {
    return 'just now';
  }

  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (isNaN(diffSec) || diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return 'yesterday';
  return `${diffDays}d ago`;
}

export interface NotificationPreferences {
  // Primary Notification Controls
  enableCheckInReminder: boolean;
  enableCheckOutReminder: boolean;
  enableSalesNotif: boolean;
  enableServiceNotif: boolean;
  enableSound: boolean;
  enableVibration: boolean;
  checkInTime: string;  // Format HH:mm e.g. "08:30"
  checkOutTime: string; // Format HH:mm e.g. "18:30"

  // Additional Categories
  enableAttendance: boolean;
  enableSales: boolean;
  enableService: boolean;
  enableStock: boolean;
  enableCustomer: boolean;
  enableAdmin: boolean;
  enableReports: boolean;
}

export const DEFAULT_NOTIF_PREFS: NotificationPreferences = {
  enableCheckInReminder: true,
  enableCheckOutReminder: true,
  enableSalesNotif: true,
  enableServiceNotif: true,
  enableSound: false,
  enableVibration: false,
  checkInTime: "08:30",
  checkOutTime: "18:30",

  enableAttendance: true,
  enableSales: true,
  enableService: true,
  enableStock: true,
  enableCustomer: true,
  enableAdmin: true,
  enableReports: true
};

export const ANDROID_HIGH_PRIORITY_CHANNEL = {
  id: 'high_priority_channel',
  name: 'High Priority Alerts',
  description: 'Critical notifications for Services, Sales, Payments, Low Stock, and Admin Announcements',
  importance: 'HIGH', // Android 8.0 - 16 (API 26-36)
  lockscreenVisibility: 'PUBLIC'
};

// Deduplication mechanism to prevent duplicate notifications
const processedNotificationKeys = new Set<string>();

export function isDuplicateNotification(dedupKey: string): boolean {
  if (!dedupKey) return false;
  if (processedNotificationKeys.has(dedupKey)) {
    return true;
  }
  processedNotificationKeys.add(dedupKey);
  // Auto expire deduplication key after 10 seconds
  setTimeout(() => {
    processedNotificationKeys.delete(dedupKey);
  }, 10000);
  return false;
}

/**
 * Requirement 2: Every logged-in staff device must automatically register its FCM token in Firestore.
 * Collection: users
 * Store: fcmToken, branchId, role, deviceName, lastUpdated
 */
let isPushListenersInitialized = false;
let lastRegisteredStaffId: string | null = null;
let lastRegisteredTime = 0;

export async function registerFCMToken(currentUser: any) {
  if (typeof window === 'undefined' || !currentUser) return;
  const staffDocId = (currentUser.staffId || currentUser.id || '').toUpperCase();
  if (!staffDocId) return;

  // Guard: on Capacitor Android, PushNotifications.register() calls FirebaseMessaging.getInstance()
  // which throws a fatal IllegalStateException if google-services.json is not bundled in the APK.
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    const nativeBridge = (window as any).AndroidAppUpdater;
    if (typeof nativeBridge?.hasNativeFirebase !== 'function' || !nativeBridge.hasNativeFirebase()) {
      console.warn('Skipping native Android PushNotifications.register(): google-services.json is not configured.');
      return;
    }
  }

  const deviceName = getDeviceModelName();

  // Prevent repeated checks within 30 mins
  const now = Date.now();
  if (lastRegisteredStaffId === staffDocId && (now - lastRegisteredTime < 30 * 60 * 1000)) {
    return;
  }

  try {
    let permStatus = { receive: 'denied' };
    try {
      permStatus = await PushNotifications.checkPermissions();
      if (permStatus.receive === 'prompt' || permStatus.receive === 'prompt-with-rationale') {
        permStatus = await PushNotifications.requestPermissions();
      }
    } catch {
      // Not implemented on web or native plugin missing — do not modify Firestore users doc on startup
      return;
    }

    if (!isPushListenersInitialized) {
      isPushListenersInitialized = true;

      try {
        PushNotifications.addListener('registration', async (token) => {
          if (!staffDocId || !token?.value || !auth.currentUser) return;
          // Only store fcmToken metadata; never overwrite uid, role, branch, status, or account details
          const userRef = doc(db, 'users', staffDocId);
          await setDoc(
            userRef,
            {
              fcmToken: token.value,
              deviceName,
              lastUpdated: Date.now(),
            },
            { merge: true }
          ).catch((err) => console.warn('Firestore FCM token save warning:', err));
        });

        PushNotifications.addListener('registrationError', (error: any) => {
          console.warn('Capacitor Push registration error:', error);
        });

        PushNotifications.addListener('pushNotificationReceived', (notification) => {
          const title = notification.title || 'A1 Mobiles ERP Notification';
          const body = notification.body || '';
          const pageId = notification.data?.pageId || 'home';
          triggerNativeNotification(title, body, pageId);
        });

        PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
          const pageId = notification.notification.data?.pageId || 'home';
          window.location.href = `/?page=${pageId}`;
        });
      } catch (listenerErr) {
        console.warn('PushNotifications listener setup warning:', listenerErr);
      }
    }

    if (permStatus.receive === 'granted') {
      await PushNotifications.register().catch((err) =>
        console.warn('PushNotifications.register error:', err)
      );
    }

    lastRegisteredStaffId = staffDocId;
    lastRegisteredTime = now;
  } catch (err) {
    console.warn('registerFCMToken exception:', err);
  }
}

function getDeviceModelName(): string {
  if (typeof window === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) {
    return 'Android App / Mobile Device';
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'iOS Device';
  } else if (/Macintosh/i.test(ua)) {
    return 'Mac Desktop';
  } else if (/Windows/i.test(ua)) {
    return 'Windows PC';
  }
  return 'Web Device';
}

export function getNotificationPreferences(): NotificationPreferences {
  if (typeof window === 'undefined') return DEFAULT_NOTIF_PREFS;
  try {
    const saved = localStorage.getItem('a1_notif_prefs');
    if (saved) {
      return { 
        ...DEFAULT_NOTIF_PREFS, 
        ...JSON.parse(saved),
        enableSound: false,
        enableVibration: false 
      };
    }
  } catch (e) {
    console.warn('Failed to parse notification preferences:', e);
  }
  return DEFAULT_NOTIF_PREFS;
}

export function saveNotificationPreferences(prefs: NotificationPreferences) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('a1_notif_prefs', JSON.stringify({ ...prefs, enableSound: false, enableVibration: false }));
  } catch (e) {
    console.warn('Failed to save notification preferences:', e);
  }
}

/**
 * Purges all notifications from Firestore database.
 * Used when user requests to delete all existing notifications.
 */
export async function purgeAllNotificationsFromFirestore() {
  try {
    const snapshot = await getDocs(collection(db, 'notifications'));
    if (!snapshot.empty) {
      const deletePromises = snapshot.docs.map(docSnap => deleteDoc(docSnap.ref));
      await Promise.all(deletePromises);
      console.log(`Successfully purged ${snapshot.docs.length} notifications from Firestore.`);
    }
  } catch (err) {
    console.warn('Error purging notifications from Firestore:', err);
  }
}

export interface NotificationExtraMeta {
  customerName?: string;
  customerMobile?: string;
  amount?: number;
  deviceModel?: string;
  status?: string;
  relatedRecordId?: string;
  relatedRecordType?: 'invoice' | 'service' | 'stock' | 'customer' | 'attendance' | 'general';
  isArchived?: boolean;
}

export async function createNotification(
  category: 'Attendance' | 'Sales' | 'Service' | 'Stock' | 'Customer' | 'Admin' | 'Reports' | 'Staff' | 'System' | 'Leave' | 'General',
  title: string,
  description: string,
  branch: string = 'all',
  role: string = 'all',
  pageId?: string,
  actionButtons?: NotificationActionButton[],
  referenceId?: string,
  type?: string,
  creatorStaffId?: string,
  extraMeta?: NotificationExtraMeta
) {
  try {
    if (!auth.currentUser) return;
    const notificationsRef = collection(db, 'notifications');
    const newDoc = doc(notificationsRef);
    const now = new Date();
    
    // Formatting date as YYYY-MM-DD
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    const notificationData: Record<string, any> = {
      id: newDoc.id,
      notificationId: newDoc.id,
      category,
      type: type || category,
      eventType: type || category,
      title: title || '',
      description: description || '',
      message: description || '',
      body: description || '',
      createdAt: now.getTime(),
      date: dateStr,
      time: timeStr,
      branch: branch || 'all',
      branchId: branch || 'all',
      role: role || 'all',
      readBy: [],
      deletedBy: [],
      isRead: false,
      isArchived: extraMeta?.isArchived || false,
      referenceId: referenceId || extraMeta?.relatedRecordId || newDoc.id,
      relatedRecordId: extraMeta?.relatedRecordId || referenceId || newDoc.id,
      relatedRecordType: extraMeta?.relatedRecordType || (category === 'Sales' ? 'invoice' : category === 'Service' ? 'service' : category === 'Stock' ? 'stock' : 'general')
    };

    if (extraMeta?.customerName) notificationData.customerName = extraMeta.customerName;
    if (extraMeta?.customerMobile) notificationData.customerMobile = extraMeta.customerMobile;
    if (extraMeta?.amount !== undefined) notificationData.amount = extraMeta.amount;
    if (extraMeta?.deviceModel) notificationData.deviceModel = extraMeta.deviceModel;
    if (extraMeta?.status) notificationData.status = extraMeta.status;

    if (pageId !== undefined && pageId !== null) {
      notificationData.pageId = pageId;
    }

    if (creatorStaffId !== undefined && creatorStaffId !== null) {
      notificationData.creatorStaffId = creatorStaffId;
    }

    if (actionButtons !== undefined && actionButtons !== null) {
      notificationData.actionButtons = actionButtons.map(btn => {
        const cleanBtn: Record<string, any> = {
          label: btn.label || '',
          action: btn.action || ''
        };
        if (btn.pageId !== undefined && btn.pageId !== null) cleanBtn.pageId = btn.pageId;
        if (btn.url !== undefined && btn.url !== null) cleanBtn.url = btn.url;
        return cleanBtn;
      });
    }

    // Clean any undefined keys from notificationData before writing to Firestore
    Object.keys(notificationData).forEach(key => {
      if (notificationData[key] === undefined) {
        delete notificationData[key];
      }
    });

    await setDoc(newDoc, notificationData);

    // Check preferences before triggering push/sound
    const prefs = getNotificationPreferences();
    const isCategoryEnabled = 
      (category === 'Attendance' && prefs.enableAttendance) ||
      (category === 'Sales' && prefs.enableSales) ||
      (category === 'Service' && prefs.enableService) ||
      (category === 'Stock' && prefs.enableStock) ||
      (category === 'Customer' && prefs.enableCustomer) ||
      (category === 'Admin' && prefs.enableAdmin) ||
      (category === 'Reports' && prefs.enableReports) ||
      category === 'Staff' || category === 'System' || category === 'Leave' || category === 'General';

    if (isCategoryEnabled) {
      triggerNativeNotification(title, description, pageId, actionButtons);
    }

    console.log('Notification created in Firestore:', newDoc.id);
  } catch (error) {
    console.error('Error creating notification:', error);
  }
}

/**
 * Service Status Changed Notification
 */
export async function notifyServiceStatusChanged(
  jobSheetNo: string,
  newStatus: string,
  customerName?: string,
  deviceModel?: string,
  branchId: string = 'all',
  technician?: string
) {
  const dedupKey = `service-status-${jobSheetNo}-${newStatus}`;
  if (isDuplicateNotification(dedupKey)) return;

  let title = 'Service Update';
  let description = `Service ID ${jobSheetNo} status changed to ${newStatus}.`;

  if (newStatus.toLowerCase() === 'delivered') {
    title = 'Service Delivered';
    description = `Service ID ${jobSheetNo} marked as Delivered.`;
  } else if (newStatus.toLowerCase() === 'ready') {
    title = 'Service Ready';
    description = `Service ID ${jobSheetNo} marked as Ready for pickup.`;
  } else if (newStatus.toLowerCase() === 'repairing') {
    title = 'Service Update';
    description = `Service ID ${jobSheetNo} status changed to Repairing.`;
  } else if (newStatus.toLowerCase() === 'checking') {
    title = 'Service Update';
    description = `Service ID ${jobSheetNo} inspection in progress.`;
  }

  await createNotification(
    'Service',
    title,
    description,
    branchId,
    'all',
    'service',
    [{ label: 'Open Service', action: 'open_service', pageId: 'service' }],
    jobSheetNo,
    'service_status_changed',
    technician,
    {
      customerName,
      deviceModel,
      status: newStatus,
      relatedRecordId: jobSheetNo,
      relatedRecordType: 'service'
    }
  );
}

// Register Service Worker for Mobile Web Push Notifications
let swRegistration: ServiceWorkerRegistration | null = null;

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !Capacitor.isNativePlatform()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/firebase-messaging-sw.js').then((reg) => {
      swRegistration = reg;
      console.log('firebase-messaging-sw registered:', reg.scope);
    }).catch(() => {
      navigator.serviceWorker.register('/sw.js').then((reg) => {
        swRegistration = reg;
      }).catch(() => {});
    });
  });
}

// Web Audio API Alarm Sound generator - Permanently disabled per user request
export function playNotificationAlarmSound() {
  // Notification sound removed and muted completely
  return;
}

// Trigger Device Vibration Pattern - Disabled per user request
export function triggerNotificationVibration() {
  return;
}

export function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return Promise.resolve('denied' as NotificationPermission);
  }
  return Notification.requestPermission();
}

export async function requestAndroidNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  try {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  } catch (e) {
    console.warn('POST_NOTIFICATIONS permission request failed:', e);
    return false;
  }
}

export function triggerNativeNotification(
  title: string, 
  body: string, 
  pageId: string = 'home',
  actionButtons?: NotificationActionButton[]
) {
  if (typeof window === 'undefined') return;

  // Sound and vibration completely disabled
  if (!('Notification' in window)) return;

  const swActions = (actionButtons || []).map(b => ({
    action: b.action,
    title: b.label
  }));

  const options: any = {
    body,
    icon: '/icon.png',
    badge: '/icon.png',
    tag: `a1-erp-${pageId}-${Date.now()}`,
    silent: true,
    channelId: ANDROID_HIGH_PRIORITY_CHANNEL.id,
    data: { pageId: pageId || 'home' },
    actions: swActions.length > 0 ? swActions : [
      { action: 'open_service', title: 'Open Service' },
      { action: 'view_invoice', title: 'View Invoice' }
    ]
  };

  const sendWithNotification = () => {
    if (swRegistration && 'showNotification' in swRegistration) {
      swRegistration.showNotification(title, options).catch(() => {
        try { new Notification(title, options); } catch (e) {}
      });
    } else {
      try { new Notification(title, options); } catch (e) {}
    }
  };

  if (Notification.permission === 'granted') {
    sendWithNotification();
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then((permission) => {
      if (permission === 'granted') {
        sendWithNotification();
      }
    });
  }
}

export async function notifyOtherStaffInBranch(branchId: string, creatorStaffId?: string, title: string = '', body: string = '', pageId: string = 'home') {
  try {
    if (!auth.currentUser) return;
    const usersRef = collection(db, 'users');
    const snapshot = await getDocs(usersRef);
    const tokens: string[] = [];
    snapshot.forEach((userDoc) => {
      const data = userDoc.data();
      const userStaffId = (data.staffId || userDoc.id || '').toUpperCase();
      const userBranch = data.branchId || data.branch || 'all';
      const token = data.fcmToken;

      if (creatorStaffId && userStaffId === creatorStaffId.toUpperCase()) {
        return;
      }
      const matchesBranch = branchId === 'all' || userBranch === 'all' || userBranch.toLowerCase() === branchId.toLowerCase();
      if (matchesBranch && token) {
        tokens.push(token);
      }
    });

    if (tokens.length > 0) {
      await fetch('https://a1mobiles-fcm-server.onrender.com/sendNotification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tokens,
          title,
          body,
          pageId,
        }),
      }).catch(err => console.warn('FCM server request failed:', err));
    }
  } catch (err) {
    console.warn('notifyOtherStaffInBranch error:', err);
  }
}

/**
 * Requirement 4.1: New Service Created Notification
 * Title: New Service Created
 * Body: Customer: {customerName}\nDevice: {deviceName}
 */
export async function notifyServiceCreated(jobSheetNo: string, customerName: string, deviceName?: string, branchId: string = 'all', creatorStaffId?: string) {
  const prefs = getNotificationPreferences();
  if (!prefs.enableServiceNotif) return;
  const dedupKey = `service-${jobSheetNo}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'New Service Created';
  const body = `Customer: ${customerName || 'Walk-in Customer'}\nDevice: ${deviceName || 'Mobile Device'}`;

  await notifyOtherStaffInBranch(branchId, creatorStaffId, title, body, 'service');

  // Store in Firestore DB for Notification Center history
  await createNotification(
    'Service',
    title,
    body,
    branchId,
    'all',
    'service',
    [{ label: 'Open Job Sheet', action: 'open_service', pageId: 'service' }],
    jobSheetNo,
    'Service',
    creatorStaffId
  );
}

/**
 * Requirement 4.2: New Sale Created Notification
 * Title: New Sale Created
 * Body: Invoice #{invoiceNumber}\nAmount ₹{amount}
 */
export async function notifySaleSaved(invoiceNo: string, amount: number | string, branchId: string = 'all', creatorStaffId?: string) {
  const prefs = getNotificationPreferences();
  if (!prefs.enableSalesNotif) return;
  const dedupKey = `sale-${invoiceNo}`;
  if (isDuplicateNotification(dedupKey)) return;

  const formattedAmount = Number(amount || 0).toLocaleString('en-IN');
  const title = 'New Sale Created';
  const body = `Invoice #${invoiceNo}\nAmount ₹${formattedAmount}`;

  await notifyOtherStaffInBranch(branchId, creatorStaffId, title, body, 'sales');

  await createNotification(
    'Sales',
    title,
    body,
    branchId,
    'all',
    'sales',
    [{ label: 'View Invoice', action: 'view_invoice', pageId: 'sales' }],
    invoiceNo,
    'Sales',
    creatorStaffId
  );
}

/**
 * Requirement 4.3: Payment Received Notification
 * Title: Payment Received
 * Body: Invoice #{invoiceNumber} | Amount ₹{amount} ({paymentMode})
 */
export async function notifyPaymentReceived(invoiceNo: string, amount: number | string, customerName?: string, paymentMode?: string, branchId: string = 'all') {
  const prefs = getNotificationPreferences();
  if (!prefs.enableSalesNotif) return;
  const dedupKey = `payment-${invoiceNo}-${amount}`;
  if (isDuplicateNotification(dedupKey)) return;

  const formattedAmount = Number(amount || 0).toLocaleString('en-IN');
  const title = 'Payment Received';
  const modeStr = paymentMode ? ` (${paymentMode})` : '';
  const body = `Invoice #${invoiceNo} | Amount ₹${formattedAmount}${modeStr}`;

  await createNotification(
    'Sales',
    title,
    body,
    branchId,
    'all',
    'sales',
    [{ label: 'View Receipt', action: 'view_invoice', pageId: 'sales' }],
    invoiceNo,
    'Payment'
  );
}

/**
 * Requirement 4.4: Low Stock Alert Notification
 * Title: Low Stock Alert
 * Body: {productName} is low in stock! Remaining: {quantity} units.
 */
export async function notifyLowStockAlert(productName: string, quantity: number, branchId: string = 'all') {
  const prefs = getNotificationPreferences();
  if (!prefs.enableStock) return;
  const dedupKey = `stock-${productName}-${quantity}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'Low Stock Alert';
  const body = `${productName} is low in stock! Remaining: ${quantity} units.`;

  await createNotification(
    'Stock',
    title,
    body,
    branchId,
    'all',
    'stock',
    [{ label: 'View Inventory', action: 'view_stock', pageId: 'stock' }],
    productName,
    'Stock'
  );
}

/**
 * Requirement 4.5: Customer Added Notification
 * Title: Customer Added
 * Body: Customer: {customerName} ({customerMobile})
 */
export async function notifyCustomerAdded(customerName: string, customerMobile: string, branchId: string = 'all') {
  const prefs = getNotificationPreferences();
  if (!prefs.enableCustomer) return;
  const dedupKey = `customer-${customerMobile}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'Customer Added';
  const body = `Customer: ${customerName} (${customerMobile})`;

  await createNotification(
    'Customer',
    title,
    body,
    branchId,
    'all',
    'customers',
    [{ label: 'View Customer', action: 'view_customer', pageId: 'customers' }],
    customerMobile,
    'Customer'
  );
}

/**
 * New Stock Added Notification
 */
export async function notifyStockAdded(
  productName: string,
  quantity: number | string,
  branchId: string = 'all',
  creatorStaffId?: string,
  productId?: string
) {
  const dedupKey = `stock-add-${productId || productName}-${quantity}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'New Stock Added';
  const description = `${productName} - ${quantity} PCS added to inventory.`;

  await createNotification(
    'Stock',
    title,
    description,
    branchId,
    'all',
    'stock',
    [{ label: 'View Stock', action: 'view_stock', pageId: 'stock' }],
    productId || productName,
    'stock_added',
    creatorStaffId,
    {
      relatedRecordId: productId || productName,
      relatedRecordType: 'stock'
    }
  );
}

/**
 * Stock Quantity Updated Notification
 */
export async function notifyStockUpdated(
  productName: string,
  newQuantity: number | string,
  branchId: string = 'all',
  creatorStaffId?: string,
  productId?: string
) {
  const dedupKey = `stock-upd-${productId || productName}-${newQuantity}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'Stock Quantity Updated';
  const description = `${productName} stock updated to ${newQuantity} PCS.`;

  await createNotification(
    'Stock',
    title,
    description,
    branchId,
    'all',
    'stock',
    [{ label: 'View Stock', action: 'view_stock', pageId: 'stock' }],
    productId || productName,
    'stock_updated',
    creatorStaffId,
    {
      relatedRecordId: productId || productName,
      relatedRecordType: 'stock'
    }
  );
}

/**
 * Needs Item Added Notification
 */
export async function notifyNeedsAdded(
  itemName: string,
  quantity: number | string,
  requester?: string,
  branchId: string = 'all',
  creatorStaffId?: string,
  needId?: string
) {
  const dedupKey = `need-add-${needId || itemName}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'New Needs Item Added';
  const description = `${itemName} (${quantity} Qty) requested by ${requester || 'Staff'}.`;

  await createNotification(
    'Needs' as any,
    title,
    description,
    branchId,
    'all',
    'needs',
    [{ label: 'Open Needs', action: 'open_needs', pageId: 'needs' }],
    needId || itemName,
    'needs_added',
    creatorStaffId,
    {
      relatedRecordId: needId || itemName,
      relatedRecordType: 'general'
    }
  );
}

/**
 * Needs Item Updated Notification
 */
export async function notifyNeedsUpdated(
  itemName: string,
  newStatus: string,
  branchId: string = 'all',
  creatorStaffId?: string,
  needId?: string
) {
  const dedupKey = `need-upd-${needId || itemName}-${newStatus}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'Needs Item Updated';
  const description = `${itemName} status updated to ${newStatus}.`;

  await createNotification(
    'Needs' as any,
    title,
    description,
    branchId,
    'all',
    'needs',
    [{ label: 'Open Needs', action: 'open_needs', pageId: 'needs' }],
    needId || itemName,
    'needs_updated',
    creatorStaffId,
    {
      relatedRecordId: needId || itemName,
      relatedRecordType: 'general'
    }
  );
}

/**
 * Staff Attendance Check-in Notification
 */
export async function notifyStaffCheckIn(
  staffName: string,
  branchId: string = 'all',
  timeStr: string = '',
  staffId?: string
) {
  const dedupKey = `checkin-${staffId || staffName}-${new Date().toISOString().split('T')[0]}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'Staff Check-in';
  const description = `${staffName} checked in at ${branchId === 'all' ? 'store' : branchId} (${timeStr || 'on time'}).`;

  await createNotification(
    'Attendance',
    title,
    description,
    branchId,
    'all',
    'team',
    [{ label: 'View Attendance', action: 'view_attendance', pageId: 'team' }],
    staffId || staffName,
    'attendance_checkin',
    staffId,
    {
      relatedRecordId: staffId || staffName,
      relatedRecordType: 'attendance'
    }
  );
}

/**
 * Staff Attendance Check-out Notification
 */
export async function notifyStaffCheckOut(
  staffName: string,
  branchId: string = 'all',
  timeStr: string = '',
  staffId?: string
) {
  const dedupKey = `checkout-${staffId || staffName}-${new Date().toISOString().split('T')[0]}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'Staff Check-out';
  const description = `${staffName} checked out at ${timeStr || 'closing'}.`;

  await createNotification(
    'Attendance',
    title,
    description,
    branchId,
    'all',
    'team',
    [{ label: 'View Attendance', action: 'view_attendance', pageId: 'team' }],
    staffId || staffName,
    'attendance_checkout',
    staffId,
    {
      relatedRecordId: staffId || staffName,
      relatedRecordType: 'attendance'
    }
  );
}

/**
 * Requirement 4.6: Admin Announcement Notification
 * Title: Admin Announcement
 * Body: {announcementText}
 */
export async function notifyAdminAnnouncement(announcementTitle: string, announcementText: string, branchId: string = 'all') {
  const prefs = getNotificationPreferences();
  if (!prefs.enableAdmin) return;
  const dedupKey = `admin-${announcementText.slice(0, 15)}`;
  if (isDuplicateNotification(dedupKey)) return;

  const title = 'Admin Announcement';
  const body = announcementText || announcementTitle;

  await createNotification(
    'Admin',
    title,
    body,
    branchId,
    'all',
    'home',
    [{ label: 'View Announcement', action: 'view_home', pageId: 'home' }],
    announcementTitle,
    'Admin'
  );
}

/**
 * Requirement 5: Service Ready Notification
 * When status changes to Ready For Pickup:
 * Notify: "Service Ready for Pickup."
 */
export async function notifyServiceReady(jobSheetNo: string, customerName?: string) {
  const prefs = getNotificationPreferences();
  if (!prefs.enableServiceNotif) return;

  const title = 'Service Ready for Pickup.';
  const description = `Job Sheet #${jobSheetNo}${customerName ? ` (${customerName})` : ''} is tested and ready for customer pickup.`;

  // 1. Store in Firestore DB
  await createNotification(
    'Service',
    title,
    description,
    'all',
    'all',
    'service',
    [{ label: 'Deliver Service', action: 'open_service', pageId: 'service' }]
  );

  // 2. Trigger High-Priority Local Notification
  triggerNativeNotification(title, description, 'service', [
    { label: 'Deliver Service', action: 'open_service', pageId: 'service' }
  ]);
}

/**
 * Requirement 1: Check-in Reminder
 * Title: "Good Morning"
 * Message: "Don't forget to check in today."
 * When tapped -> opens Attendance page ('team').
 */
export async function triggerCheckInReminder(staffName?: string) {
  const prefs = getNotificationPreferences();
  if (!prefs.enableCheckInReminder) return;

  const title = 'Good Morning';
  const description = "Don't forget to check in today.";

  await createNotification(
    'Attendance',
    title,
    description,
    'all',
    'all',
    'team',
    [{ label: 'Open Attendance', action: 'check_in', pageId: 'team' }]
  );

  triggerNativeNotification(title, description, 'team', [
    { label: 'Open Attendance', action: 'check_in', pageId: 'team' }
  ]);
}

/**
 * Requirement 2: Check-out Reminder
 * Title: "Check-out Reminder"
 * Message: "You checked in today but have not checked out yet."
 * Must include sound, vibration, lock screen. When tapped -> opens Attendance page ('team').
 */
export async function triggerCheckOutReminder(staffName?: string) {
  const prefs = getNotificationPreferences();
  if (!prefs.enableCheckOutReminder) return;

  const title = 'Check-out Reminder';
  const description = 'You checked in today but have not checked out yet.';

  await createNotification(
    'Attendance',
    title,
    description,
    'all',
    'all',
    'team',
    [{ label: 'Open Attendance', action: 'check_out', pageId: 'team' }]
  );

  triggerNativeNotification(title, description, 'team', [
    { label: 'Open Attendance', action: 'check_out', pageId: 'team' }
  ]);
}

/**
 * Admin Notification Helper: Triggers notifications for Admin whenever staff performs an action
 */
export async function notifyAdminOnStaffAction(
  actionType: 'sale' | 'service' | 'attendance' | 'stock' | 'customer' | 'return' | 'exchange',
  details: string,
  branch: string = 'all',
  staffName: string = 'Staff'
) {
  const titles: Record<string, string> = {
    sale: '🛒 New Sale Created',
    service: '🔧 New Service Logged',
    attendance: '🕒 Staff Attendance Event',
    stock: '📦 Stock Quantity Updated',
    customer: '👤 New Customer Record',
    return: '🔄 Return Processed',
    exchange: '🔀 Device Exchange Recorded'
  };

  const pages: Record<string, string> = {
    sale: 'sales',
    service: 'service',
    attendance: 'team',
    stock: 'stock',
    customer: 'customers',
    return: 'sales',
    exchange: 'sales'
  };

  await createNotification(
    'Admin',
    `Admin Alert: ${titles[actionType] || 'Staff Activity'}`,
    `${staffName} (${branch}): ${details}`,
    branch,
    'admin',
    pages[actionType] || 'home'
  );
}

/**
 * Checks time and triggers daily scheduled reminders & notifications across all channels
 * Disabled per user request ("ipo irukura notifications and its sound ellame delete pannidu edhuvum theva illa")
 */
export function checkAndTriggerAllScheduledReminders(
  _currentUser: any,
  _attendanceLogs: any[] = [],
  _transactions: any[] = [],
  _products: any[] = []
) {
  // Automated reminder alarms and popups disabled per user request
  return;
}

