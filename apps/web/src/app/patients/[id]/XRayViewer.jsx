import React, { useState, useRef, useEffect } from "react";
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  RotateCw, 
  Download, 
  Trash2, 
  Maximize,
  AlertTriangle 
} from "lucide-react";
import { toast } from "sonner";
import { useSecureImage } from "@/hooks/usePatientXrays";
import { useLanguage } from "@/utils/useLanguage";

export default function XRayViewer({ xray, onClose, onDelete }) {
  const { t } = useLanguage();
  const { data: imageUrl, isError, error } = useSecureImage(xray.id);
  const [imgFailed, setImgFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  
  const containerRef = useRef(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Handle Wheel Zoom
  const handleWheel = (e) => {
    e.preventDefault();
    const zoomFactor = -e.deltaY * 0.001;
    setScale((prev) => Math.min(Math.max(0.5, prev + zoomFactor), 5));
  };

  // Handle Drag Panning
  const handlePointerDown = (e) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleDownload = async () => {
    try {
      const token = sessionStorage.getItem("dental_token");
      const response = await fetch(`/api/files/xrays/${xray.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.style.display = "none";
      a.href = url;
      // Extract filename from relative path
      const filename = xray.relative_path.split("/").pop();
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(t("Failed to download X-Ray"));
    }
  };

  const handleDelete = () => {
    if (window.confirm(t("Are you sure you want to delete this X-Ray? This action cannot be undone."))) {
      onDelete(xray.id);
    }
  };

  const fitToScreen = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setRotation(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-sm text-white">
      {/* Toolbar */}
      <div className="flex items-center justify-between p-4 bg-black/50 border-b border-white/10">
        <div className="flex flex-col">
          <span className="font-medium text-lg">{t(xray.xray_type)}</span>
          <span className="text-sm text-white/60">
            {new Date(xray.date_taken).toLocaleDateString()}
          </span>
        </div>
        
        <div className="flex items-center gap-4">
          <button onClick={() => setScale(s => Math.min(s + 0.2, 5))} className="p-2 hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center" title={t("Zoom In")}>
            <ZoomIn size={20} />
          </button>
          <button onClick={() => setScale(s => Math.max(s - 0.2, 0.5))} className="p-2 hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center" title={t("Zoom Out")}>
            <ZoomOut size={20} />
          </button>
          <div className="w-px h-6 bg-white/20" />
          <button onClick={() => setRotation(r => r - 90)} className="p-2 hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center" title={t("Rotate Left")}>
            <RotateCcw size={20} />
          </button>
          <button onClick={() => setRotation(r => r + 90)} className="p-2 hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center" title={t("Rotate Right")}>
            <RotateCw size={20} />
          </button>
          <div className="w-px h-6 bg-white/20" />
          <button onClick={fitToScreen} className="p-2 hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center" title={t("Fit to Screen")}>
            <Maximize size={20} />
          </button>
          <button onClick={handleDownload} className="p-2 hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center" title={t("Download")}>
            <Download size={20} />
          </button>
          <button onClick={handleDelete} className="p-2 text-red-400 hover:bg-red-400/20 rounded-lg transition-colors" title={t("Delete")}>
            <Trash2 size={20} />
          </button>
          <div className="w-px h-6 bg-white/20" />
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-lg transition-colors flex items-center justify-center" title={t("Close")}>
            <X size={24} />
          </button>
        </div>
      </div>

      {/* Viewer Area */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-hidden relative touch-none cursor-grab active:cursor-grabbing"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{
            transform: `translate(${position.x}px, ${position.y}px)`,
          }}
        >
          {(isError || imgFailed) ? (
            <div className="flex flex-col items-center justify-center text-red-400 gap-3">
              <AlertTriangle className="h-10 w-10 text-red-400" />
              <span className="text-lg font-semibold">{t("Failed to load radiograph")}</span>
              <span className="text-sm text-white/40">{error?.message || t("Image could not be decoded")}</span>
            </div>
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt={t("X-Ray")}
              className="max-w-none max-h-none select-none"
              style={{
                transform: `scale(${scale}) rotate(${rotation}deg)`,
                transition: isDragging ? 'none' : 'transform 0.2s ease-out',
                maxWidth: '90vw',
                maxHeight: '90vh',
                objectFit: 'contain'
              }}
              draggable={false}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-white/50 gap-4">
              <div className="w-8 h-8 border-4 border-white/20 border-t-white rounded-full animate-spin" />
              <span>{t("Loading secure image...")}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
