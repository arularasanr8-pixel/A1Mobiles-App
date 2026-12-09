import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Camera, 
  Upload, 
  X, 
  Check, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Trash2, 
  Sparkles,
  RefreshCw,
  Video,
  Image as ImageIcon
} from 'lucide-react';
import { UserProfile } from '../context/AuthContext';
import { useRealtimeData } from '../context/RealtimeDataContext';
import { handleFirestoreError, OperationType } from '../lib/firebase';

interface ProfilePhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  setCurrentUser?: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setStatusMessage?: (msg: string | null) => void;
}

export const ProfilePhotoModal: React.FC<ProfilePhotoModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  setCurrentUser,
  setStatusMessage,
}) => {
  const { batchSaveUserProfile } = useRealtimeData();
  // Modes: 'select' (choose camera or files) | 'live_camera' (webcam stream) | 'crop' (adjust & save)
  const [mode, setMode] = useState<'select' | 'live_camera' | 'crop'>('select');

  // Hidden inputs
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Live video stream ref
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Crop & Adjust states
  const [selectedImageSrc, setSelectedImageSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isSaving, setIsSaving] = useState(false);

  // Reset when opened/closed
  useEffect(() => {
    if (isOpen) {
      setMode('select');
      setSelectedImageSrc(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setCameraError(null);
    } else {
      stopLiveCamera();
    }
  }, [isOpen]);

  // Clean up video stream on unmount
  useEffect(() => {
    return () => {
      stopLiveCamera();
    };
  }, []);

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  // Start live webcam if user clicks live camera
  const startLiveCamera = async (facing: 'user' | 'environment' = 'user') => {
    try {
      stopLiveCamera();
      setCameraError(null);
      setMode('live_camera');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        // Fallback to native camera input
        cameraInputRef.current?.click();
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.warn('getUserMedia error, falling back to camera input:', err);
      setCameraError('Camera access unavailable. Using device camera app.');
      // Fallback to native capture input
      setTimeout(() => {
        cameraInputRef.current?.click();
      }, 300);
    }
  };

  const handleCaptureFromVideo = () => {
    if (!videoRef.current) return;
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      const size = Math.min(video.videoWidth || 480, video.videoHeight || 480);
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sx = ((video.videoWidth || size) - size) / 2;
      const sy = ((video.videoHeight || size) - size) / 2;
      ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

      const capturedData = canvas.toDataURL('image/jpeg', 0.85);
      stopLiveCamera();
      setSelectedImageSrc(capturedData);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setMode('crop');
    } catch (err) {
      console.error('Error capturing video frame:', err);
    }
  };

  // Handle file or native camera capture
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        stopLiveCamera();
        setSelectedImageSrc(event.target.result as string);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setMode('crop');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Mouse & Touch Drag Handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      const touch = e.touches[0];
      setDragStart({ x: touch.clientX - pan.x, y: touch.clientY - pan.y });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      setPan({
        x: touch.clientX - dragStart.x,
        y: touch.clientY - dragStart.y,
      });
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  // Apply Crop & Save
  const handleSaveCroppedImage = async () => {
    if (!selectedImageSrc) return;
    setIsSaving(true);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw new Error('Canvas context not available');
      }

      const img = new Image();
      img.onload = async () => {
        try {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, 256, 256);

          const containerSize = 220;
          const canvasSize = 256;
          const scaleFactor = canvasSize / containerSize;

          ctx.translate(canvasSize / 2, canvasSize / 2);
          ctx.scale(zoom, zoom);
          ctx.translate((pan.x * scaleFactor) / zoom, (pan.y * scaleFactor) / zoom);

          const imgAspect = img.width / img.height;
          let drawW = containerSize;
          let drawH = containerSize;

          if (imgAspect > 1) {
            drawH = containerSize / imgAspect;
          } else {
            drawW = containerSize * imgAspect;
          }

          const finalW = drawW * scaleFactor;
          const finalH = drawH * scaleFactor;

          ctx.drawImage(img, -finalW / 2, -finalH / 2, finalW, finalH);

          // Highly compressed base64 JPEG (typically 12-18KB)
          const base64Data = canvas.toDataURL('image/jpeg', 0.72);

          // Save atomically across canonical + alias Firestore user documents
          const staffId = (currentUser?.staffId || currentUser?.id || 'ADM001').toUpperCase();
          try {
            await batchSaveUserProfile(staffId, { profileImage: base64Data });
          } catch (dbErr: any) {
            try {
              handleFirestoreError(dbErr, OperationType.WRITE, `users/${staffId}`);
            } catch {}
            console.warn('Firestore profileImage save warning:', dbErr);
          }

          // Update state and localStorage (never cache password)
          if (currentUser && setCurrentUser) {
            const { password: _omitted, ...safeUser } = { ...currentUser, profileImage: base64Data };
            setCurrentUser(safeUser);
            try {
              localStorage.setItem('a1_cached_user', JSON.stringify(safeUser));
            } catch {}
          }

          if (setStatusMessage) {
            setStatusMessage('✓ Profile photo updated successfully!');
            setTimeout(() => setStatusMessage(null), 3000);
          }

          setIsSaving(false);
          onClose();
        } catch (err: any) {
          console.error('Error applying crop:', err);
          setIsSaving(false);
          if (setStatusMessage) {
            setStatusMessage(`Error: ${err.message || 'Could not save photo'}`);
            setTimeout(() => setStatusMessage(null), 3000);
          }
        }
      };

      img.onerror = () => {
        setIsSaving(false);
        if (setStatusMessage) {
          setStatusMessage('Failed to load image for cropping');
          setTimeout(() => setStatusMessage(null), 3000);
        }
      };

      img.src = selectedImageSrc;
    } catch (err: any) {
      console.error('Save error:', err);
      setIsSaving(false);
    }
  };

  // Remove custom photo & restore default
  const handleRemovePhoto = async () => {
    try {
      const staffId = (currentUser?.staffId || currentUser?.id || 'ADM001').toUpperCase();
      try {
        await batchSaveUserProfile(staffId, { profileImage: null });
      } catch (dbErr: any) {
        try {
          handleFirestoreError(dbErr, OperationType.WRITE, `users/${staffId}`);
        } catch {}
      }

      if (currentUser && setCurrentUser) {
        const { password: _omitted, ...safeUser } = { ...currentUser, profileImage: undefined };
        setCurrentUser(safeUser);
        try {
          localStorage.setItem('a1_cached_user', JSON.stringify(safeUser));
        } catch {}
      }

      if (setStatusMessage) {
        setStatusMessage('Profile photo removed');
        setTimeout(() => setStatusMessage(null), 2500);
      }
      onClose();
    } catch (err: any) {
      console.error(err);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (!isSaving) {
              stopLiveCamera();
              onClose();
            }
          }}
          className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm cursor-pointer"
        />

        {/* Hidden Input Elements */}
        {/* 1. Camera Input (Opens native Camera on phones) */}
        <input
          type="file"
          ref={cameraInputRef}
          accept="image/*"
          capture="user"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* 2. Files Input (Opens gallery/file manager) */}
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Modal Window Container */}
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 16 }}
          transition={{ type: 'spring', damping: 28, stiffness: 380 }}
          className="relative z-10 w-full max-w-[340px] bg-white/95 backdrop-blur-2xl border border-white/80 rounded-[30px] p-5 shadow-[0_20px_50px_rgba(255,160,190,0.35),0_10px_25px_rgba(0,0,0,0.08),inset_0_1.5px_2px_rgba(255,255,255,0.95)] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Glass Specular Highlight */}
          <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-white/70 to-transparent pointer-events-none rounded-t-[30px]" />

          {/* Close Button */}
          <button
            type="button"
            onClick={() => {
              stopLiveCamera();
              onClose();
            }}
            disabled={isSaving}
            className="absolute top-4 right-4 w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer active:scale-95"
            title="Close"
          >
            <X size={15} strokeWidth={2.4} />
          </button>

          {/* ========================================================= */}
          {/* STEP 1: SELECT SOURCE (Camera or Files)                   */}
          {/* ========================================================= */}
          {mode === 'select' && (
            <div className="flex flex-col items-center text-center space-y-4 pt-1">
              {/* Header Icon */}
              <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-pink-500 to-rose-400 text-white flex items-center justify-center shadow-[0_8px_20px_rgba(255,45,85,0.3)]">
                <Camera size={26} strokeWidth={2.3} />
              </div>

              <div>
                <h3 className="text-[17px] font-black text-slate-900 tracking-tight">
                  Change Profile Photo
                </h3>
                <p className="text-[11.5px] text-slate-500 mt-1 leading-snug">
                  Choose how you want to upload your photo
                </p>
              </div>

              {/* Action Buttons */}
              <div className="w-full space-y-2.5 pt-1">
                {/* 1. Camera Button */}
                <button
                  type="button"
                  id="btn-profile-camera"
                  onClick={() => {
                    // Try launching live viewfinder first or fallback to capture input
                    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                      startLiveCamera('user');
                    } else {
                      cameraInputRef.current?.click();
                    }
                  }}
                  className="w-full py-3.5 px-4 rounded-[18px] bg-gradient-to-r from-[#FF2D55] to-[#FF4B72] text-white flex items-center justify-between shadow-[0_8px_20px_rgba(255,45,85,0.28)] hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                      <Camera size={18} strokeWidth={2.4} />
                    </div>
                    <div className="text-left">
                      <div className="text-[13px] font-bold tracking-tight">Take Photo</div>
                      <div className="text-[10px] text-white/80">Use Device Camera</div>
                    </div>
                  </div>
                  <Sparkles size={16} className="text-white/80 group-hover:rotate-12 transition-transform" />
                </button>

                {/* 2. Choose from Files / Gallery */}
                <button
                  type="button"
                  id="btn-profile-files"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3.5 px-4 rounded-[18px] bg-white border border-slate-200/90 hover:border-pink-300 text-slate-800 flex items-center justify-between shadow-2xs hover:bg-pink-50/40 active:scale-[0.98] transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-slate-100 group-hover:bg-pink-100 text-slate-700 group-hover:text-[#FF2D55] flex items-center justify-center shrink-0 transition-colors">
                      <Upload size={17} strokeWidth={2.4} />
                    </div>
                    <div className="text-left">
                      <div className="text-[13px] font-bold text-slate-900 tracking-tight">Choose from Files</div>
                      <div className="text-[10px] text-slate-400">Browse Photos & Gallery</div>
                    </div>
                  </div>
                  <ImageIcon size={16} className="text-slate-400 group-hover:text-[#FF2D55] transition-colors" />
                </button>

                {/* 3. Remove Photo Option (if user has custom photo) */}
                {currentUser?.profileImage && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="w-full py-2.5 px-3 rounded-[14px] text-rose-500 hover:text-rose-600 hover:bg-rose-50/70 text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Trash2 size={13} strokeWidth={2.2} />
                    <span>Remove Profile Photo</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 2: LIVE CAMERA VIEWFINDER                            */}
          {/* ========================================================= */}
          {mode === 'live_camera' && (
            <div className="flex flex-col items-center text-center space-y-3 pt-1">
              <h3 className="text-[15px] font-black text-slate-900 tracking-tight">
                Camera Viewfinder
              </h3>

              {cameraError ? (
                <div className="p-4 bg-amber-50 text-amber-800 rounded-xl text-xs">
                  {cameraError}
                </div>
              ) : (
                <div className="relative w-[220px] h-[220px] rounded-full overflow-hidden border-4 border-[#FF2D55] shadow-xl bg-black">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {/* Shutter Button & Switch Camera */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
                    setCameraFacing(nextFacing);
                    startLiveCamera(nextFacing);
                  }}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer active:scale-95"
                  title="Switch Camera"
                >
                  <RotateCw size={16} />
                </button>

                <button
                  type="button"
                  id="btn-camera-capture"
                  onClick={handleCaptureFromVideo}
                  className="w-14 h-14 rounded-full bg-[#FF2D55] text-white flex items-center justify-center shadow-lg shadow-pink-500/40 hover:scale-105 active:scale-90 transition-all cursor-pointer"
                  title="Capture Photo"
                >
                  <div className="w-11 h-11 rounded-full border-2 border-white flex items-center justify-center">
                    <Camera size={20} strokeWidth={2.5} />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopLiveCamera();
                    cameraInputRef.current?.click();
                  }}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer active:scale-95"
                  title="System Camera App"
                >
                  <Video size={16} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopLiveCamera();
                  setMode('select');
                }}
                className="text-[11.5px] text-slate-500 hover:text-slate-800 font-semibold pt-1"
              >
                Back to options
              </button>
            </div>
          )}

          {/* ========================================================= */}
          {/* STEP 3: PREVIEW, CROP & ADJUST                            */}
          {/* ========================================================= */}
          {mode === 'crop' && selectedImageSrc && (
            <div className="flex flex-col items-center text-center space-y-3 pt-1">
              <div>
                <h3 className="text-[16px] font-black text-slate-900 tracking-tight">
                  Adjust Profile Photo
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Drag to reposition • Pinch or slide to zoom
                </p>
              </div>

              {/* Crop Circular Mask Viewport */}
              <div
                className="relative w-[210px] h-[210px] rounded-full overflow-hidden ring-4 ring-[#FF2D55] ring-offset-2 ring-offset-white shadow-2xl cursor-grab active:cursor-grabbing bg-slate-100 touch-none"
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
              >
                <div
                  className="w-full h-full flex items-center justify-center"
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transition: isDragging ? 'none' : 'transform 0.05s ease-out',
                  }}
                >
                  <img
                    src={selectedImageSrc}
                    alt="Crop preview"
                    className="max-w-none w-full h-full object-cover select-none pointer-events-none"
                    draggable={false}
                  />
                </div>
              </div>

              {/* Zoom Slider Control */}
              <div className="w-full max-w-[240px] flex items-center gap-2 pt-1">
                <ZoomOut size={14} className="text-slate-400 shrink-0" />
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="w-full accent-[#FF2D55] cursor-pointer"
                />
                <ZoomIn size={14} className="text-slate-400 shrink-0" />
              </div>

              {/* Actions: Cancel vs Save */}
              <div className="w-full flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('select');
                    setSelectedImageSrc(null);
                  }}
                  disabled={isSaving}
                  className="flex-1 py-2.5 rounded-[14px] border border-slate-200 text-slate-700 hover:bg-slate-50 text-[12px] font-bold active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  id="btn-save-cropped-photo"
                  onClick={handleSaveCroppedImage}
                  disabled={isSaving}
                  className="flex-1 py-2.5 rounded-[14px] bg-gradient-to-r from-[#FF2D55] to-[#FF4B72] text-white text-[12px] font-bold shadow-md shadow-pink-500/25 hover:brightness-105 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} strokeWidth={2.6} />
                      <span>Save Photo</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
