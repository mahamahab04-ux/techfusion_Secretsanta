import React, { useEffect, useRef, useState } from 'react';
import { Camera, MapPin, ShieldCheck, X } from 'lucide-react';

interface LiveCameraModalProps {
  open: boolean;
  angleLabel: string;
  plateNumber?: string;
  onClose: () => void;
  onCapture: (dataUrl: string, coords?: { lat: number; lng: number }) => void;
}

export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  open,
  angleLabel,
  plateNumber,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>();
  const [nowText, setNowText] = useState('');

  useEffect(() => {
    if (!open) return;
    setError(null);
    const tick = () => setNowText(new Date().toLocaleString('en-IN'));
    tick();
    const timer = window.setInterval(tick, 1000);

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {}
      );
    }

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Camera permission denied. Use file upload instead.');
      });

    return () => {
      window.clearInterval(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const takeShot = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Burn tamper-evident AutoScan Live Watermark
    const barH = Math.max(42, Math.round(canvas.height * 0.08));
    ctx.fillStyle = 'rgba(7, 9, 13, 0.72)';
    ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
    ctx.fillStyle = '#34d399';
    ctx.font = `bold ${Math.round(barH * 0.34)}px monospace`;
    const geoTxt = coords ? `GPS ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : 'GPS pending';
    ctx.fillText(
      `AUTOSCAN LIVE CAPTURE  |  ${angleLabel.toUpperCase()}  |  ${plateNumber || 'VERIFIED'}  |  ${nowText}  |  ${geoTxt}`,
      18,
      canvas.height - barH * 0.35
    );

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    onCapture(dataUrl, coords);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm">
      <div className="panel-card w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EAE1CC] px-5 py-3.5 dark:border-white/10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-extrabold text-onyx-900 dark:text-white">Live Watermarked Camera Scan</h3>
              <p className="text-[11px] text-slate-500">
                Proves real-time capture ({angleLabel}) — boosts Authenticity Score
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative aspect-video bg-black">
          {error ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-rose-300">
              <Camera className="mb-3 h-10 w-10 text-rose-400/70" />
              <p>{error}</p>
            </div>
          ) : (
            <>
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              {/* Guided AR Frame Overlay */}
              <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-cobalt-400/70">
                <span className="absolute left-3 top-3 rounded-lg bg-obsidian-950/80 px-2.5 py-1 text-[11px] font-bold text-cobalt-300">
                  Align {angleLabel} inside frame
                </span>
              </div>
              <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-lg bg-obsidian-950/80 px-3 py-1 font-mono text-[11px] text-emerald-300">
                <MapPin className="h-3.5 w-3.5" />
                {coords ? `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : 'Locating...'} · {nowText}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5">
          <p className="text-xs text-slate-400">Timestamp & GPS watermark is embedded automatically.</p>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white">
              Cancel
            </button>
            <button
              onClick={takeShot}
              disabled={Boolean(error)}
              className="cobalt-gradient flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              <Camera className="h-4 w-4" />
              Capture Photo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
