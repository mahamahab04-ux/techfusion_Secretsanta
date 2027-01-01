import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Search,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fetchNearbyOsmMechanics,
  INDIAN_CITY_CENTERS,
  reverseGeocodeNominatim,
  searchLocationNominatim,
} from '../data/mechanicsData';
import { createBooking } from '../services/db';
import type { MechanicBooking, MechanicShop } from '../types';
import { cn, formatINR, uid } from '../utils/format';

export const MechanicsPage: React.FC = () => {
  const {
    authUser,
    profile,
    activeVehicle,
    activeClaimForFlow,
    selectedMechanicForClaim,
    setSelectedMechanicForClaim,
    bookings,
    notify,
  } = useApp();

  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const defaultCity = useMemo(() => {
    const userCity = (profile?.city || '').toLowerCase();
    return (
      INDIAN_CITY_CENTERS.find((c) => userCity && c.name.toLowerCase().includes(userCity)) ||
      INDIAN_CITY_CENTERS[0]
    );
  }, [profile?.city]);

  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number; label: string }>({
    lat: defaultCity.lat,
    lng: defaultCity.lng,
    label: `${defaultCity.name}, ${defaultCity.state}`,
  });
  const [searchInput, setSearchInput] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(6);
  const [shops, setShops] = useState<MechanicShop[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const [filterEv, setFilterEv] = useState(false);
  const [filterVehicleMatch, setFilterVehicleMatch] = useState(false);

  const [bookingShop, setBookingShop] = useState<MechanicShop | null>(null);
  const [slotDate, setSlotDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [slotTime, setSlotTime] = useState('10:30 AM');
  const [towingNeeded, setTowingNeeded] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadRealShops = useCallback(
    async (lat: number, lng: number, radiusM: number) => {
      setLoading(true);
      setErrorMsg(null);
      const { shops: live, error } = await fetchNearbyOsmMechanics(lat, lng, radiusM);
      setShops(live);
      if (error) {
        setErrorMsg(error);
      } else {
        setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      }
      setLoading(false);
    },
    []
  );

  // Initialize Realistic OpenStreetMap Street Map (real roads, rivers, landmarks!)
  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const map = L.map(mapEl.current, { zoomControl: true }).setView([userLoc.lat, userLoc.lng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    // Fetch real workshops immediately on load!
    loadRealShops(userLoc.lat, userLoc.lng, radiusKm * 1000);

    // Also try real browser GPS silently
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const addr = await reverseGeocodeNominatim(lat, lng);
          setUserLoc({ lat, lng, label: addr || `${lat.toFixed(4)}, ${lng.toFixed(4)}` });
          map.setView([lat, lng], 13);
          loadRealShops(lat, lng, radiusKm * 1000);
        },
        () => {
          // Stay on user's city real coordinates cleanly
        },
        { timeout: 6000 }
      );
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredShops = useMemo(() => {
    return shops.filter((s) => {
      if (filterEv && !s.evCertified) return false;
      if (filterVehicleMatch && activeVehicle && !s.vehicleTypes.includes(activeVehicle.vehicleType)) return false;
      return true;
    });
  }, [shops, filterEv, filterVehicleMatch, activeVehicle]);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();

    // User location marker
    L.circleMarker([userLoc.lat, userLoc.lng], {
      radius: 9,
      fillColor: '#B88A3B',
      color: '#FFFFFF',
      weight: 3,
      fillOpacity: 1,
    })
      .bindPopup(`<strong>Search Center</strong><br/><span style="font-size:11px">${userLoc.label}</span>`)
      .addTo(layer);

    filteredShops.forEach((shop) => {
      L.circleMarker([shop.lat, shop.lng], {
        radius: 8,
        fillColor: shop.isCashlessPartner ? '#059669' : '#DC2626',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 0.92,
      })
        .bindPopup(
          `<div style="min-width:200px;font-family:inherit">
            <strong style="color:#171411">${shop.name}</strong><br/>
            <span style="color:#5c5346;font-size:11px">${shop.address}</span><br/>
            <span style="color:#059669;font-size:11px;font-weight:700">${shop.distanceKm} km away · OpenStreetMap</span>
            ${shop.phone ? `<br/><span style="font-size:11px">Tel: ${shop.phone}</span>` : ''}
            <br/><a href="https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}" target="_blank" rel="noreferrer" style="color:#9A6F26;font-size:11px;font-weight:700">Open Live Directions →</a>
          </div>`
        )
        .addTo(layer);
    });
  }, [filteredShops, userLoc]);

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      notify('Geolocation unavailable', 'Select a city or search your area name.', 'warning');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const addr = await reverseGeocodeNominatim(lat, lng);
        setUserLoc({ lat, lng, label: addr || `${lat.toFixed(4)}, ${lng.toFixed(4)}` });
        mapRef.current?.setView([lat, lng], 13);
        await loadRealShops(lat, lng, radiusKm * 1000);
        notify('GPS locked', 'Loaded real OpenStreetMap workshops near you.', 'success');
      },
      () => {
        setLoading(false);
        notify('GPS blocked', 'Use the city search bar to inspect any area live.', 'warning');
      }
    );
  };

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    setLoading(true);
    const geo = await searchLocationNominatim(searchInput.trim());
    if (!geo) {
      setLoading(false);
      notify('Location not found', 'Try a city or locality name in India (e.g. T. Nagar, Chennai).', 'warning');
      return;
    }
    setUserLoc({ lat: geo.lat, lng: geo.lng, label: geo.displayName });
    mapRef.current?.setView([geo.lat, geo.lng], 13);
    await loadRealShops(geo.lat, geo.lng, radiusKm * 1000);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !bookingShop) return;
    setSubmitting(true);
    try {
      const booking: MechanicBooking = {
        id: uid('bk'),
        ownerId: authUser.uid,
        claimId: activeClaimForFlow?.id,
        vehiclePlate: activeVehicle?.plateNumber || 'N/A',
        vehicleLabel: activeVehicle ? `${activeVehicle.year} ${activeVehicle.make} ${activeVehicle.model}` : 'Vehicle',
        mechanic: bookingShop,
        slotDate,
        slotTime,
        towingNeeded,
        attachedDamageSummary: activeClaimForFlow
          ? `${activeClaimForFlow.damageItems.length} damaged zones · ${formatINR(activeClaimForFlow.costBreakdown.grossTotalInr)}`
          : undefined,
        estimatedQuoteInr: activeClaimForFlow?.costBreakdown.grossTotalInr,
        status: 'requested',
        createdAt: new Date().toISOString(),
      };
      await createBooking(authUser.uid, booking);
      setSelectedMechanicForClaim(bookingShop);
      setBookingShop(null);
      notify('Appointment saved', `Prepared booking for ${bookingShop.name}.`, 'success');
    } catch (err) {
      notify('Booking failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold-700">
            Live OpenStreetMap · Overpass API · Nominatim
          </p>
          <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white lg:text-3xl">
            Real-Time Nearby Garages
          </h1>
          <p className="text-xs text-[#6B6152] dark:text-slate-400">
            100% live workshop locations, real distances, OSM phone/hours & Google Maps directions — zero synthetic ratings.
          </p>
        </div>
        <button
          onClick={handleUseMyGps}
          disabled={loading}
          className="gold-gradient flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
        >
          <LocateFixed className="h-4 w-4" />
          {loading ? 'Querying Live Map…' : 'Use My Real GPS'}
        </button>
      </div>

      {/* Live Search + Radius + Quick City Chips */}
      <div className="panel-card space-y-3 rounded-2xl p-4">
        <form onSubmit={handleSearchCity} className="flex flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-gold-600" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search any Indian area (e.g. Guindy Chennai, Indiranagar Bengaluru)…"
              className="app-input w-full rounded-xl py-2.5 pl-10 pr-4 text-xs sm:text-sm"
            />
          </div>
          <select
            value={radiusKm}
            onChange={(e) => {
              const km = Number(e.target.value);
              setRadiusKm(km);
              loadRealShops(userLoc.lat, userLoc.lng, km * 1000);
            }}
            className="app-input rounded-xl px-3 py-2 text-xs font-bold"
          >
            <option value={3}>3 km radius</option>
            <option value={6}>6 km radius</option>
            <option value={10}>10 km radius</option>
            <option value={15}>15 km radius</option>
          </select>
          <button type="submit" disabled={loading} className="gold-gradient rounded-xl px-5 py-2.5 text-xs font-bold text-white">
            Search Live
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {INDIAN_CITY_CENTERS.slice(0, 7).map((city) => (
            <button
              key={city.name}
              type="button"
              onClick={() => {
                setUserLoc({ lat: city.lat, lng: city.lng, label: `${city.name}, ${city.state}` });
                mapRef.current?.setView([city.lat, city.lng], 13);
                loadRealShops(city.lat, city.lng, radiusKm * 1000);
              }}
              className="rounded-full border border-[#E6D9BD] bg-[#FCF9F2] px-3 py-1 text-[11px] font-semibold text-[#4A4135] hover:border-gold-400 hover:bg-gold-100"
            >
              {city.name}
            </button>
          ))}
          <button
            onClick={() => setFilterVehicleMatch((v) => !v)}
            className={cn(
              'ml-auto flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold',
              filterVehicleMatch ? 'border-gold-500 bg-gold-100 text-gold-800' : 'border-[#EAE1CC] bg-white text-[#6B6152]'
            )}
          >
            <Wrench className="h-3 w-3" /> Fit {activeVehicle?.vehicleType.toUpperCase()}
          </button>
          <button
            onClick={() => setFilterEv((v) => !v)}
            className={cn(
              'flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold',
              filterEv ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-[#EAE1CC] bg-white text-[#6B6152]'
            )}
          >
            <Zap className="h-3 w-3" /> EV Tagged
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B6152]">
          <span className="truncate">
            Center: <strong className="text-onyx-900 dark:text-white">{userLoc.label}</strong> ({filteredShops.length} real workshops found)
          </span>
          {lastUpdated && <span className="font-mono">Updated {lastUpdated} · Live OSM</span>}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-semibold text-amber-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Realistic OpenStreetMap Street Map */}
        <div className="panel-card overflow-hidden rounded-3xl lg:col-span-7">
          <div ref={mapEl} className="h-[320px] w-full sm:h-[420px] lg:h-[520px]" />
        </div>

        {/* Real Workshop Cards */}
        <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1 lg:col-span-5 lg:max-h-[520px]">
          {loading && (
            <div className="panel-card rounded-2xl p-8 text-center text-xs font-semibold text-[#6B6152]">
              Querying live OpenStreetMap Overpass API for real workshops…
            </div>
          )}

          {!loading &&
            filteredShops.map((shop) => {
              const isSelected = selectedMechanicForClaim?.id === shop.id;
              return (
                <div
                  key={shop.id}
                  className={cn(
                    'panel-card rounded-2xl p-4 transition',
                    isSelected && 'ring-2 ring-gold-500'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                            shop.brand ? 'bg-emerald-100 text-emerald-700' : 'bg-gold-100 text-gold-800'
                          )}
                        >
                          {shop.brand ? `Authorized · ${shop.brand}` : 'OpenStreetMap Live'}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-onyx-900 dark:text-gold-200">
                          {shop.distanceKm} km
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-extrabold text-onyx-900 dark:text-white">{shop.name}</h3>
                      <p className="mt-0.5 flex items-start gap-1 text-[11px] text-[#6B6152]">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-gold-600" />
                        <span>{shop.address}</span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-semibold text-[#4A4135]">
                    {shop.specializations.slice(0, 3).map((sp) => (
                      <span key={sp} className="rounded bg-ivory-200 px-2 py-0.5">{sp}</span>
                    ))}
                    {shop.openingHours && (
                      <span className="flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
                        <Clock className="h-3 w-3" /> {shop.openingHours}
                      </span>
                    )}
                    {shop.phone && (
                      <a href={`tel:${shop.phone}`} className="flex items-center gap-1 rounded bg-gold-100 px-2 py-0.5 text-gold-800 hover:underline">
                        <Phone className="h-3 w-3" /> {shop.phone}
                      </a>
                    )}
                    {shop.website && (
                      <a href={shop.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-slate-700 hover:underline">
                        <Globe className="h-3 w-3" /> Website
                      </a>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-1 rounded-xl border border-[#DDD0B5] bg-white px-3 py-2 text-[11px] font-bold text-onyx-900 hover:bg-ivory-100"
                    >
                      <Navigation className="h-3.5 w-3.5 text-gold-600" />
                      Directions
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                    <button
                      onClick={() => {
                        mapRef.current?.setView([shop.lat, shop.lng], 16);
                        setSelectedMechanicForClaim(shop);
                        notify('Workshop selected', shop.name, 'info');
                      }}
                      className="flex-1 rounded-xl border border-[#DDD0B5] bg-[#FCF9F2] py-2 text-[11px] font-bold text-onyx-900 hover:bg-gold-100"
                    >
                      {isSelected ? '✓ Selected' : 'Attach to Claim'}
                    </button>
                    <button
                      onClick={() => setBookingShop(shop)}
                      className="gold-gradient rounded-xl px-3.5 py-2 text-[11px] font-bold text-white"
                    >
                      Book Slot
                    </button>
                  </div>
                </div>
              );
            })}

          {!loading && !filteredShops.length && !errorMsg && (
            <div className="panel-card rounded-2xl p-8 text-center text-xs text-[#6B6152]">
              No matching workshops found in {radiusKm} km. Increase radius or turn off filters.
            </div>
          )}
        </div>
      </div>

      {bookings.length > 0 && (
        <div className="panel-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-extrabold text-onyx-900 dark:text-white">Booked Repair Appointments</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {bookings.map((b) => (
              <div key={b.id} className="surface-card flex items-center justify-between rounded-xl p-3 text-xs">
                <div>
                  <p className="font-bold text-onyx-900 dark:text-white">{b.mechanic.name}</p>
                  <p className="text-[#6B6152]">{b.slotDate} · {b.slotTime} · {b.vehiclePlate}</p>
                </div>
                <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> {b.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {bookingShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-onyx-950/60 p-4 backdrop-blur-sm">
          <div className="panel-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-onyx-900 dark:text-white">Book Repair Slot</h3>
                <p className="text-xs text-[#6B6152]">{bookingShop.name}</p>
              </div>
              <button onClick={() => setBookingShop(null)} className="rounded-lg p-1 text-[#6B6152] hover:bg-ivory-200">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmBooking} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#5C5346]">Date</label>
                  <input type="date" value={slotDate} onChange={(e) => setSlotDate(e.target.value)} required className="app-input w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#5C5346]">Time Slot</label>
                  <select value={slotTime} onChange={(e) => setSlotTime(e.target.value)} className="app-input w-full rounded-xl px-3 py-2 text-sm">
                    <option>09:30 AM</option><option>10:30 AM</option><option>12:00 PM</option><option>02:30 PM</option><option>04:30 PM</option>
                  </select>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#EAE1CC] bg-[#FCF9F2] p-3 font-medium text-onyx-900">
                <input type="checkbox" checked={towingNeeded} onChange={(e) => setTowingNeeded(e.target.checked)} className="accent-[#B88A3B]" />
                Request flatbed towing pickup
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBookingShop(null)} className="rounded-xl px-4 py-2 text-xs font-bold text-[#6B6152]">Cancel</button>
                <button type="submit" disabled={submitting} className="gold-gradient flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white">
                  <Calendar className="h-3.5 w-3.5" /> {submitting ? 'Saving…' : 'Confirm Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
