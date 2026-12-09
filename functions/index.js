const functions = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();

/**
 * Firestore Trigger: Listens for new notification documents created in the 'notifications' collection.
 * Reads all staff FCM tokens from Firestore, filters out the creator's token and branch mismatches,
 * and sends high-priority Firebase Cloud Messaging (FCM) push notifications.
 */
exports.sendNotificationPush = functions.firestore
    .document('notifications/{notificationId}')
    .onCreate(async (snapshot, context) => {
        try {
            const notification = snapshot.data();
            if (!notification) return null;

            const title = notification.title || 'A1 Mobiles ERP Notification';
            const body = notification.description || notification.body || 'You have a new update!';
            const pageId = notification.pageId || 'home';
            const notificationBranch = (notification.branch || notification.branchId || 'all').toLowerCase();
            const creatorStaffId = (notification.creatorStaffId || notification.staffId || '').toUpperCase();

            // Fetch all registered user tokens from Firestore 'users' collection
            const usersSnapshot = await admin.firestore().collection('users').get();
            const tokens = [];

            usersSnapshot.forEach((docSnap) => {
                const userData = docSnap.data();
                const userStaffId = (userData.staffId || docSnap.id || '').toUpperCase();
                const userBranch = (userData.branchId || userData.branch || 'all').toLowerCase();
                const token = userData.fcmToken;

                if (!token) return;

                // 5. Exclude the creator's token if creatorStaffId matches
                if (creatorStaffId && userStaffId === creatorStaffId) {
                    return;
                }

                // Check branch match ('all' or matching branch)
                const matchesBranch = notificationBranch === 'all' || userBranch === 'all' || userBranch === notificationBranch;
                if (matchesBranch) {
                    tokens.push(token);
                }
            });

            if (tokens.length === 0) {
                console.log('No target FCM tokens found for push notification.');
                return null;
            }

            // 6 & 7. Send push notifications using Firebase Admin messaging supporting Android background/lock-screen
            const message = {
                notification: {
                    title: title,
                    body: body,
                },
                data: {
                    pageId: pageId,
                    click_action: 'FLUTTER_NOTIFICATION_CLICK',
                    title: title,
                    body: body,
                },
                android: {
                    priority: 'high',
                    notification: {
                        sound: 'default',
                        channelId: 'high_priority_channel',
                        defaultSound: true,
                        defaultVibrateTimings: true,
                        priority: 'high',
                        visibility: 'public'
                    }
                },
                tokens: tokens,
            };

            const response = await admin.messaging().sendEachForMulticast(message);
            console.log(`FCM Push sent successfully: ${response.successCount} success, ${response.failureCount} failure.`);

            // Handle invalid tokens cleanup if needed
            if (response.failureCount > 0) {
                response.responses.forEach((resp, idx) => {
                    if (!resp.success) {
                        const err = resp.error;
                        console.warn(`Failure sending to token ${tokens[idx]}:`, err);
                        // If token is unregistered / invalid, could remove from Firestore if desired
                    }
                });
            }

            return null;
        } catch (error) {
            console.error('Error sending FCM push notification:', error);
            return null;
        }
    });

/**
 * Server-side Admin Authorization helper for Cloud Functions.
 */
async function assertVerifiedAdminCaller(context) {
    if (!context.auth || !context.auth.uid) {
        throw new functions.https.HttpsError('unauthenticated', 'Authentication is required.');
    }

    const db = admin.firestore();
    const uid = context.auth.uid;
    const usersSnap = await db.collection('users').where('uid', '==', uid).limit(5).get();

    if (usersSnap.empty) {
        throw new functions.https.HttpsError('permission-denied', 'Admin profile not found.');
    }

    const adminDoc = usersSnap.docs.find((d) => {
        const data = d.data() || {};
        return data.role === 'admin' && data.status === true;
    });

    if (!adminDoc) {
        throw new functions.https.HttpsError('permission-denied', 'Only active administrators can perform this operation.');
    }

    const data = adminDoc.data() || {};
    return {
        adminId: String(data.staffId || adminDoc.id).toUpperCase(),
        adminUid: uid,
        adminName: String(data.name || 'Administrator'),
    };
}

function isSaleTxnDoc(data, id) {
    const upperId = String(id || data?.id || '').toUpperCase();
    const isInvoice = upperId.startsWith('INV') || upperId.startsWith('ORD') || upperId.startsWith('SAL');
    const isSale = data?.type === 'sale' || data?.isSale === true || isInvoice || data?.category === 'Sales' || data?.category === 'Accessories';
    if (!isSale && (data?.category === 'Service' || data?.type === 'service' || upperId.startsWith('SRV') || upperId.startsWith('JS') || upperId.startsWith('JOB'))) {
        return false;
    }
    return isSale;
}

function isServiceTxnDoc(data, id) {
    if (isSaleTxnDoc(data, id)) return false;
    const upperId = String(id || data?.id || '').toUpperCase();
    const srvJobId = String(data?.serviceJobId || '').toUpperCase();
    return (
        data?.category === 'Service' ||
        data?.type === 'service' ||
        upperId.startsWith('SRV') ||
        upperId.startsWith('JS') ||
        upperId.startsWith('JOB') ||
        srvJobId.startsWith('SRV') ||
        srvJobId.startsWith('JS')
    );
}

/**
 * HTTPS Callable Cloud Function: Server-side verified Admin Clear Data.
 * Never deletes users, app_config, targets, audit_logs, or data_backups.
 */
exports.adminExecuteClearData = functions.https.onCall(async (payload, context) => {
    const caller = await assertVerifiedAdminCaller(context);
    const scope = payload && typeof payload.scope === 'string' ? payload.scope : '';
    const backupVerifiedId = payload && typeof payload.backupVerifiedId === 'string' ? payload.backupVerifiedId.trim() : '';

    const allowedScopes = ['sales', 'service', 'stock', 'attendance', 'customers', 'all'];
    if (!allowedScopes.includes(scope)) {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid clear data category.');
    }
    if (!backupVerifiedId) {
        throw new functions.https.HttpsError('failed-precondition', 'A verified backup is required before deletion.');
    }

    const db = admin.firestore();
    const backupSnap = await db.collection('data_backups').doc(backupVerifiedId).get();
    if (!backupSnap.exists) {
        throw new functions.https.HttpsError('failed-precondition', 'Verified backup record not found on server.');
    }

    const targets = [];
    const breakdown = {};

    const collectCollection = async (colName, filterFn) => {
        const snap = await db.collection(colName).get();
        let count = 0;
        snap.docs.forEach((docSnap) => {
            if (!filterFn || filterFn(docSnap.data() || {}, docSnap.id)) {
                targets.push(docSnap.ref);
                count++;
            }
        });
        if (count > 0) {
            breakdown[colName] = (breakdown[colName] || 0) + count;
        }
    };

    const includeSales = scope === 'sales' || scope === 'all';
    const includeService = scope === 'service' || scope === 'all';
    const includeStock = scope === 'stock' || scope === 'all';
    const includeAttendance = scope === 'attendance' || scope === 'all';
    const includeCustomers = scope === 'customers' || scope === 'all';

    if (includeSales && includeService) {
        await collectCollection('transactions', (d, id) => isSaleTxnDoc(d, id) || isServiceTxnDoc(d, id));
        await collectCollection('payment_transactions');
    } else if (includeSales) {
        await collectCollection('transactions', isSaleTxnDoc);
        await collectCollection('payment_transactions', (d) => d.category !== 'Service');
    } else if (includeService) {
        await collectCollection('transactions', isServiceTxnDoc);
        await collectCollection('payment_transactions', (d) => d.category === 'Service');
    }

    if (includeSales) {
        await collectCollection('sales');
        await collectCollection('returns');
    }
    if (includeService) {
        await collectCollection('service_jobs');
        await collectCollection('services');
    }
    if (includeStock) {
        await collectCollection('products');
        await collectCollection('stock');
    }
    if (includeAttendance) {
        await collectCollection('attendance');
        await collectCollection('attendance_records');
        await collectCollection('leave_requests');
        await collectCollection('leaveRequests');
    }
    if (includeCustomers) {
        await collectCollection('customers');
    }

    const CHUNK = 400;
    for (let i = 0; i < targets.length; i += CHUNK) {
        const batch = db.batch();
        targets.slice(i, i + CHUNK).forEach((ref) => batch.delete(ref));
        await batch.commit();
    }

    const auditId = `AUDIT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    await db.collection('audit_logs').doc(auditId).set({
        id: auditId,
        action: 'CLEAR_DATA',
        adminId: caller.adminId,
        adminUid: caller.adminUid,
        adminName: caller.adminName,
        selectedCategory: scope,
        categoryLabel: scope === 'all' ? 'All Data' : scope.charAt(0).toUpperCase() + scope.slice(1),
        deletedRecordCount: targets.length,
        collectionBreakdown: breakdown,
        backupVerifiedId,
        timestamp: nowIso,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return {
        auditId,
        deletedRecordCount: targets.length,
        collectionBreakdown: breakdown,
        timestamp: nowIso,
    };
});

