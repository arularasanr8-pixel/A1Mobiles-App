import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, RefreshCw, CheckCircle2, Cloud, Database, ArrowUpRight, X, AlertTriangle, Layers } from 'lucide-react';
import { 
  subscribeQueueState, 
  triggerAutoSync, 
  QueueState, 
  QueueItem, 
  clearAllQueueItems, 
  removeQueueItem 
} from '../services/offlineQueueService';

export const OfflineQueueBanner: React.FC = () => {
  const [state, setState] = useState<QueueState>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount: 0,
    isSyncing: false,
    lastSyncedAt: null,
    items: []
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeQueueState((newState) => {
      setState(newState);
    });

    const handleSyncedEvent = (e: any) => {
      const item = e.detail?.item as QueueItem;
      if (item) {
        setSyncMessage(`Synced ${item.docId} (${item.metadata?.customerName || item.type})`);
        setTimeout(() => {
          setSyncMessage(null);
        }, 4000);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('offline_item_synced', handleSyncedEvent);
    }

    return () => {
      unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('offline_item_synced', handleSyncedEvent);
      }
    };
  }, []);

  const handleManualSync = async () => {
    const res = await triggerAutoSync();
    if (res.syncedCount > 0) {
      setSyncMessage(`Successfully synced ${res.syncedCount} transaction(s)!`);
      setTimeout(() => setSyncMessage(null), 4000);
    }
  };

  // If online and zero pending items and no toast message, render compact connection badge indicator in corner or nothing
  const showBanner = !state.isOnline || state.pendingCount > 0 || state.isSyncing || syncMessage !== null;

  if (!showBanner) {
    return null;
  }

  return (
    <>
      {/* Floating Network & Queue Status Bar */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] sm:max-w-md w-full animate-fade-in px-2">
        <div 
          onClick={() => setIsModalOpen(true)}
          className={`rounded-2xl p-3 border shadow-xl backdrop-blur-xl flex items-center justify-between gap-3 cursor-pointer transition-all duration-300 active:scale-[0.98] ${
            !state.isOnline
              ? 'bg-amber-950/80 border-amber-500/40 text-amber-200 shadow-amber-900/20'
              : state.isSyncing
              ? 'bg-sky-950/80 border-sky-500/40 text-sky-200 shadow-sky-900/20'
              : syncMessage
              ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200 shadow-emerald-900/20'
              : 'bg-rose-950/85 border-rose-500/40 text-rose-200 shadow-rose-900/20'
          }`}
        >
          {/* Status Icon & Message */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-mono text-xs font-bold ${
              !state.isOnline
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse'
                : state.isSyncing
                ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
            }`}>
              {!state.isOnline ? (
                <WifiOff size={16} />
              ) : state.isSyncing ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <Cloud size={16} />
              )}
            </div>

            <div className="flex flex-col min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-black tracking-tight truncate">
                  {!state.isOnline
                    ? 'Offline Mode (IndexedDB Active)'
                    : state.isSyncing
                    ? 'Syncing Offline Queue...'
                    : syncMessage
                    ? syncMessage
                    : `${state.pendingCount} Offline Item(s) Pending`}
                </span>
                {state.pendingCount > 0 && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-white/20 text-white">
                    {state.pendingCount}
                  </span>
                )}
              </div>

              <span className="text-[10px] opacity-80 font-medium truncate mt-0.5">
                {!state.isOnline
                  ? 'Transactions saving to IndexedDB • Will auto-sync when connected'
                  : state.isSyncing
                  ? 'Pushing local sales & repairs to Firestore cloud...'
                  : 'Tap to view local database queue & sync controls'}
              </span>
            </div>
          </div>

          {/* Action Button */}
          <div className="flex items-center gap-1 shrink-0">
            {state.isOnline && state.pendingCount > 0 && !state.isSyncing && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleManualSync();
                }}
                className="px-2.5 py-1 rounded-xl bg-white text-slate-900 text-[11px] font-black shadow-xs flex items-center gap-1 hover:bg-slate-100 cursor-pointer active:scale-95"
              >
                <RefreshCw size={12} className={state.isSyncing ? 'animate-spin' : ''} />
                Sync Now
              </button>
            )}
            <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-white/70">
              <ArrowUpRight size={14} />
            </div>
          </div>
        </div>
      </div>

      {/* Queue Details Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-3 animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden shadow-2xl text-slate-100">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                  <Database size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white tracking-tight flex items-center gap-2">
                    IndexedDB Offline Queue
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono">
                      {state.pendingCount} Items
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">Local-first transaction storage & auto-sync</p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Network Connection Bar */}
            <div className={`px-4 py-2 text-xs font-bold flex items-center justify-between border-b ${
              state.isOnline
                ? 'bg-emerald-950/50 border-emerald-900/50 text-emerald-300'
                : 'bg-amber-950/50 border-amber-900/50 text-amber-300'
            }`}>
              <div className="flex items-center gap-2">
                {state.isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
                <span>Network Status: {state.isOnline ? 'Online (Connected)' : 'Offline'}</span>
              </div>
              {state.lastSyncedAt && (
                <span className="text-[10px] opacity-75 font-mono">
                  Last Sync: {state.lastSyncedAt.toLocaleTimeString()}
                </span>
              )}
            </div>

            {/* Queue Items List */}
            <div className="p-4 flex-1 overflow-y-auto space-y-2.5 no-scrollbar">
              {state.items.length === 0 ? (
                <div className="py-12 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
                  <CheckCircle2 size={36} className="text-emerald-500 opacity-60" />
                  <p className="text-xs font-bold text-slate-300">All Transactions Fully Synced!</p>
                  <p className="text-[11px] text-slate-500 max-w-xs">
                    No pending items in IndexedDB. All sales and repair updates are saved in Firestore cloud.
                  </p>
                </div>
              ) : (
                state.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl bg-slate-800/70 border border-slate-700/60 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center text-[10px] font-mono font-black shrink-0 ${
                        item.type === 'repair'
                          ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}>
                        <span>{item.type === 'repair' ? 'SRV' : 'SALE'}</span>
                      </div>

                      <div className="flex flex-col min-w-0 leading-tight">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-white font-mono">{item.docId}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase ${
                            item.status === 'syncing'
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 animate-pulse'
                              : item.status === 'failed'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          }`}>
                            {item.status}
                          </span>
                        </div>

                        <span className="text-[11px] text-slate-300 font-medium truncate mt-0.5">
                          {item.metadata?.customerName || 'Walk-in Customer'} • {item.metadata?.title || 'Mobile Transaction'}
                        </span>

                        <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1 font-mono">
                          {item.metadata?.amount !== undefined && (
                            <span className="text-emerald-400 font-bold">
                              ₹{Number(item.metadata.amount).toLocaleString('en-IN')}
                            </span>
                          )}
                          <span>•</span>
                          <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
                        </div>

                        {item.lastError && (
                          <span className="text-[9.5px] text-rose-400 mt-1 block truncate">
                            Error: {item.lastError}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => removeQueueItem(item.id)}
                      className="p-1.5 rounded-lg bg-slate-700/50 hover:bg-rose-900/40 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                      title="Discard from queue"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer Controls */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-3">
              {state.items.length > 0 ? (
                <button
                  onClick={async () => {
                    if (confirm('Clear all pending offline items from local queue?')) {
                      await clearAllQueueItems();
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-300 border border-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Clear Queue
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>

                {state.isOnline && state.pendingCount > 0 && (
                  <button
                    onClick={handleManualSync}
                    disabled={state.isSyncing}
                    className="px-4 py-2 rounded-xl bg-[#FF1E56] hover:bg-[#E01B4C] text-white text-xs font-black shadow-md flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={state.isSyncing ? 'animate-spin' : ''} />
                    {state.isSyncing ? 'Syncing...' : 'Sync All to Cloud'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
