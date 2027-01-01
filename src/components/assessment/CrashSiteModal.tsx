import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, PhoneCall, X } from 'lucide-react';
import type { CrashSite } from '../../types';

interface CrashSiteModalProps {
  open: boolean;
  initial?: CrashSite;
  onClose: () => void;
  onSave: (site: CrashSite) => void;
}

export const CrashSiteModal: React.FC<CrashSiteModalProps> = ({
  open,
  initial,
  onClose,
  onSave,
}) => {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  const [lat, setLat] = useState(initial?.lat ?? 13.0827);
  const [lng, setLng] = useState(initial?.lng ?? 80.2707);
  const [address, setAddress] = useState(initial?.address ?? 'Anna Salai, Chennai, Tamil Nadu');
  const [occurredAt, setOccurredAt] = useState(
    initial?.occurredAt ? initial.occurredAt.slice(0, 16) : new Date().toISOString().slice(0, 16)
  );
  const [weather, setWeather] = useState(initial?.weather ?? 'Clear / Dry');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [firNumber, setFirNumber] = useState(initial?.firNumber ?? '');
  const [towingRequested, setTowingRequested] = useState(initial?.towingRequested ?? false);

  useEffect(() => {
    if (!open || !mapEl.current) return;
    const map = L.map(mapEl.current).setView([lat, lng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    const marker = L.circleMarker([lat, lng], {
      radius: 9,
      fillColor: '#ef4444',
      color: '#ffffff',
      weight: 2,
      fillOpacity: 0.9,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      setLat(e.latlng.lat);
      setLng(e.latlng.lng);
      marker.setLatLng(e.latlng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.setView([lat, lng]);
    }
  }, [lat, lng]);

  if (!open) return null;

  const detectGps = () => {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setLat(pos.coords.latitude);
      setLng(pos.coords.longitude);
      setAddress(`GPS Pin (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      lat,
      lng,
      address,
      occurredAt: new Date(occurredAt).toISOString(),
      weather,
      description,
      firNumber: firNumber.trim() || undefined,
      towingRequested,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="panel-card max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-rose-500" />
            <div>
              <h3 className="text-base font-extrabold text-onyx-900 dark:text-white">Add Crash Site & SOS Details</h3>
              <p className="text-xs text-slate-500">
                Cross-checked against uploaded photo GPS metadata for fraud verification.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative mb-4 h-52 overflow-hidden rounded-xl border border-[#EAE1CC] dark:border-white/10">
          <div ref={mapEl} className="h-full w-full" />
          <button
            type="button"
            onClick={detectGps}
            className="absolute right-3 top-3 z-[400] flex items-center gap-1.5 rounded-lg border border-[#DDD0B5] bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow hover:bg-[#FCF9F2]"
          >
            <LocateFixed className="h-3.5 w-3.5 text-gold-600" />
            Use My GPS
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Accident location landmark / street"
            required
            className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Date & Time</label>
              <input
                type="datetime-local"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                required
                className="app-input w-full rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Weather / Road</label>
              <select
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="app-input w-full rounded-xl px-3.5 py-2 text-sm"
              >
                <option>Clear / Dry</option>
                <option>Heavy Rain / Wet</option>
                <option>Fog / Low Visibility</option>
                <option>Night / Poor Lighting</option>
              </select>
            </div>
          </div>
          <input
            value={firNumber}
            onChange={(e) => setFirNumber(e.target.value)}
            placeholder="Police FIR / CSR Number (optional)"
            className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Brief incident summary..."
            className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-rose-800">
              <input
                type="checkbox"
                checked={towingRequested}
                onChange={(e) => setTowingRequested(e.target.checked)}
                className="rounded accent-rose-600"
              />
              Request 24×7 Emergency Towing / RSA
            </label>
            <a
              href="tel:1073"
              className="flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white"
            >
              <PhoneCall className="h-3 w-3" />
              SOS 1073
            </a>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-bold text-slate-500">
              Cancel
            </button>
            <button type="submit" className="cobalt-gradient rounded-xl px-5 py-2 text-xs font-bold text-white">
              Pin Crash Site
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
