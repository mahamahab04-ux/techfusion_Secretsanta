import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Camera,
  Car,
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  Truck,
  Upload,
  User,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  BASELINE_ANGLES,
  INDIAN_INSURERS,
  INDIAN_STATES,
  VEHICLE_CATALOG,
} from '../data/vehicleCatalog';
import type { BaselineAngle, PolicyType, StoredPhoto, Vehicle, VehicleType } from '../types';
import {
  computeDHash,
  dataUrlToCompressedBlob,
  extractPhotoMetadata,
  fileToDataUrl,
} from '../services/forensics';
import { registerPhotoHash, saveVehicle, updateUserProfile, uploadFileToStorage } from '../services/db';
import { cn, formatPlate, uid } from '../utils/format';
import { LiveCameraModal } from '../components/assessment/LiveCameraModal';
import { PlateBadge } from '../components/common/PlateBadge';

const VEHICLE_TYPE_CARDS: Array<{ type: VehicleType; icon: React.ComponentType<{ className?: string }> }> = [
  { type: 'car', icon: Car },
  { type: 'bike', icon: Bike },
  { type: 'lorry', icon: Truck },
  { type: 'ev', icon: Zap },
  { type: 'auto', icon: Car },
];

export const OnboardingPage: React.FC<{ isAddVehicleMode?: boolean }> = ({ isAddVehicleMode = false }) => {
  const { authUser, profile, notify } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(isAddVehicleMode ? 2 : 1);
  const [saving, setSaving] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  // Step 1: Personal Profile
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [age, setAge] = useState(profile?.age ? String(profile.age) : '');
  const [address, setAddress] = useState(profile?.address || '');
  const [city, setCity] = useState(profile?.city || 'Chennai');
  const [stateName, setStateName] = useState(profile?.state || 'Tamil Nadu');
  const [licenseNumber, setLicenseNumber] = useState(profile?.licenseNumber || '');
  const [emergencyContact, setEmergencyContact] = useState(profile?.emergencyContact || '');

  // Step 2: Vehicle Details
  const [vehicleType, setVehicleType] = useState<VehicleType>('car');
  const meta = VEHICLE_CATALOG[vehicleType];
  const makeOptions = Object.keys(meta.sampleMakes);
  const [make, setMake] = useState(makeOptions[0]);
  const [model, setModel] = useState(meta.sampleMakes[makeOptions[0]][0]);
  const [variant, setVariant] = useState('ZXI+ / Top');
  const [year, setYear] = useState('2023');
  const [fuelType, setFuelType] = useState<'Petrol' | 'Diesel' | 'Electric' | 'CNG' | 'Hybrid'>(meta.defaultFuel);
  const [plateNumber, setPlateNumber] = useState('');
  const [vinLast6, setVinLast6] = useState('');
  const [color, setColor] = useState('Pearl White');
  const [odometerKm, setOdometerKm] = useState('18500');
  const [rcExpiry, setRcExpiry] = useState('2038-05-15');
  const [pucExpiry, setPucExpiry] = useState('2027-06-30');

  // Step 3: Insurance Policy
  const [insurer, setInsurer] = useState(INDIAN_INSURERS[0]);
  const [policyNumber, setPolicyNumber] = useState('');
  const [policyType, setPolicyType] = useState<PolicyType>('Zero-Dep');
  const [idv, setIdv] = useState('850000');
  const [deductible, setDeductible] = useState('1000');
  const [ncbPercent, setNcbPercent] = useState('25');
  const [validFrom, setValidFrom] = useState('2026-04-01');
  const [validTo, setValidTo] = useState('2027-03-31');
  const [roadsideAssistance, setRoadsideAssistance] = useState(true);
  const [engineProtect, setEngineProtect] = useState(true);

  // Step 4: Baseline Digital Twin Photos
  const [baselinePhotos, setBaselinePhotos] = useState<Partial<Record<BaselineAngle, { photo: StoredPhoto; blob: Blob }>>>({});
  const [cameraAngle, setCameraAngle] = useState<BaselineAngle | null>(null);

  const handleSelectVehicleType = (type: VehicleType) => {
    const nextMeta = VEHICLE_CATALOG[type];
    const firstMake = Object.keys(nextMeta.sampleMakes)[0];
    setVehicleType(type);
    setMake(firstMake);
    setModel(nextMeta.sampleMakes[firstMake][0]);
    setFuelType(nextMeta.defaultFuel);
    setIdv(
      type === 'bike' ? '125000' : type === 'lorry' ? '2600000' : type === 'ev' ? '1450000' : type === 'auto' ? '220000' : '850000'
    );
  };

  const ingestBaselinePhoto = async (angle: BaselineAngle, blobInput: Blob, source: 'upload' | 'live_camera') => {
    try {
      const rawUrl = await fileToDataUrl(blobInput);
      const { blob, dataUrl } = await dataUrlToCompressedBlob(rawUrl, 1000, 0.8);
      const { dHash, averageRgb, width, height } = await computeDHash(dataUrl);
      const metadata = await extractPhotoMetadata(blobInput, width, height, source);

      const stored: StoredPhoto = {
        id: uid('base'),
        url: dataUrl,
        previewDataUrl: dataUrl,
        angle,
        dHash,
        averageRgb,
        capturedAt: new Date().toISOString(),
        source,
        metadata,
      };
      setBaselinePhotos((prev) => ({ ...prev, [angle]: { photo: stored, blob } }));
      notify(`${angle.toUpperCase()} baseline captured`, `Hash fingerprint: ${dHash.slice(0, 8)}…`, 'success');
    } catch (err) {
      notify('Image error', err instanceof Error ? err.message : 'Unable to process photo', 'error');
    }
  };

  const validateStep = (s: 1 | 2 | 3 | 4): string | null => {
    if (s === 1) {
      if (!displayName.trim()) return 'Please enter your Full Name.';
      const digits = phone.replace(/\D/g, '');
      if (digits.length < 10) return 'Please enter a valid 10-digit Mobile Number.';
      if (licenseNumber.trim().length < 6) return 'Please enter your Driving License Number.';
      if (!city.trim()) return 'Please enter your City.';
    }
    if (s === 2) {
      if (!make.trim() || !model.trim()) return 'Please select or enter Vehicle Make and Model.';
      const compactPlate = plateNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (compactPlate.length < 7) return 'Please enter a valid Indian Registration Plate (e.g. TN-09-AB-1234).';
      if (!odometerKm || Number(odometerKm) < 0) return 'Please enter the current Odometer reading (km).';
    }
    if (s === 3) {
      if (policyNumber.trim().length < 5) return 'Please enter your Insurance Policy Number.';
      if (!idv || Number(idv) < 10000) return 'Please enter a valid Insured Declared Value (IDV ₹).';
    }
    if (s === 4) {
      if (Object.keys(baselinePhotos).length < 1) {
        return 'Upload or capture at least 1 baseline vehicle photo (Digital Twin) so AI can compare future damage & detect fraud.';
      }
    }
    return null;
  };

  const handleNextStep = () => {
    const err = validateStep(step);
    if (err) {
      setStepError(err);
      notify('Complete required details first', err, 'warning');
      return;
    }
    setStepError(null);
    setStep((step + 1) as 1 | 2 | 3 | 4);
  };

  const handleFinish = async () => {
    if (!authUser) {
      notify('Sign in required', 'Please sign in first.', 'error');
      return;
    }
    if (!isAddVehicleMode) {
      const e1 = validateStep(1);
      if (e1) { setStep(1); setStepError(e1); notify('Profile incomplete', e1, 'warning'); return; }
    }
    const e2 = validateStep(2);
    if (e2) { setStep(2); setStepError(e2); notify('Vehicle details incomplete', e2, 'warning'); return; }
    const e3 = validateStep(3);
    if (e3) { setStep(3); setStepError(e3); notify('Insurance details incomplete', e3, 'warning'); return; }
    const e4 = validateStep(4);
    if (e4) { setStep(4); setStepError(e4); notify('Baseline photo required', e4, 'warning'); return; }
    setStepError(null);

    setSaving(true);
    try {
      const vehicleId = uid('veh');
      const uploadedBaseline: StoredPhoto[] = [];

      for (const [angle, entry] of Object.entries(baselinePhotos)) {
        if (!entry) continue;
        const path = `users/${authUser.uid}/vehicles/${vehicleId}/baseline_${angle}.jpg`;
        const url = await uploadFileToStorage(path, entry.blob);
        uploadedBaseline.push({
          id: entry.photo.id,
          url,
          storagePath: path,
          angle,
          dHash: entry.photo.dHash,
          averageRgb: entry.photo.averageRgb,
          capturedAt: entry.photo.capturedAt,
          source: entry.photo.source,
          metadata: entry.photo.metadata,
        });
        await registerPhotoHash({
          dHash: entry.photo.dHash,
          ownerId: authUser.uid,
          vehicleId,
          kind: 'baseline',
        });
      }

      const now = new Date().toISOString();
      const vehicleDoc: Vehicle = {
        id: vehicleId,
        ownerId: authUser.uid,
        vehicleType,
        make,
        model,
        variant: variant.trim() || 'Standard',
        year: Number(year) || 2023,
        fuelType,
        plateNumber: formatPlate(plateNumber),
        vinLast6: vinLast6.trim().toUpperCase(),
        color,
        odometerKm: Number(odometerKm) || 0,
        rcExpiry,
        pucExpiry,
        policy: {
          insurer,
          policyNumber: policyNumber.trim().toUpperCase(),
          policyType,
          idv: Number(idv) || 500000,
          deductible: Number(deductible) || 1000,
          ncbPercent: Number(ncbPercent) || 0,
          validFrom,
          validTo,
          roadsideAssistance,
          engineProtect,
          zeroDepAddOn: policyType === 'Zero-Dep',
          claimRatioPercent: 0,
        },
        baselinePhotos: uploadedBaseline,
        createdAt: now,
        updatedAt: now,
      };

      await saveVehicle(authUser.uid, vehicleDoc);
      await updateUserProfile(authUser.uid, {
        ...(!isAddVehicleMode
          ? {
              displayName: displayName.trim() || profile?.displayName || 'Driver',
              phone: phone.trim(),
              age: age ? Number(age) : undefined,
              address: address.trim(),
              city: city.trim(),
              state: stateName,
              licenseNumber: licenseNumber.trim().toUpperCase(),
              emergencyContact: emergencyContact.trim(),
            }
          : {}),
        onboardingComplete: true,
        activeVehicleId: vehicleId,
      });

      notify(
        isAddVehicleMode ? 'Vehicle added!' : 'Profile & Digital Twin ready!',
        `${vehicleDoc.year} ${vehicleDoc.make} ${vehicleDoc.model} registered.`,
        'success'
      );
      navigate(isAddVehicleMode ? '/vehicles' : '/dashboard');
    } catch (err) {
      notify('Save failed', err instanceof Error ? err.message : 'Unable to save vehicle.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const baselineCount = Object.keys(baselinePhotos).length;

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-onyx-900 dark:bg-obsidian-950 dark:text-slate-100">
      <div className="gilded-top-rule w-full" />
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="cobalt-gradient flex h-10 w-10 items-center justify-center rounded-xl shadow-md shadow-gold-600/20">
              <FileCheck2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-onyx-900 dark:text-white">
                {isAddVehicleMode ? 'Register New Vehicle' : 'Complete Your Profile Setup'}
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Required to verify number plates, detect spam & calculate insurance payouts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {[
              { n: 1, label: 'Profile' },
              { n: 2, label: 'Vehicle' },
              { n: 3, label: 'Insurance' },
              { n: 4, label: 'Baseline Twin' },
            ]
              .filter((s) => !(isAddVehicleMode && s.n === 1))
              .map((s, idx, arr) => (
                <React.Fragment key={s.n}>
                  <button
                    onClick={() => {
                      if (s.n > step) {
                        const err = validateStep(step);
                        if (err) {
                          setStepError(err);
                          notify('Submit current step first', err, 'warning');
                          return;
                        }
                      }
                      setStepError(null);
                      setStep(s.n as 1 | 2 | 3 | 4);
                    }}
                    className={cn(
                      'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition',
                      step === s.n
                        ? 'cobalt-gradient text-white shadow-sm'
                        : step > s.n
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'border border-[#EAE1CC] bg-white text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400'
                    )}
                  >
                    <span>{step > s.n ? '✓' : s.n}</span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </button>
                  {idx < arr.length - 1 && <div className="h-px w-4 bg-slate-300 dark:bg-white/10" />}
                </React.Fragment>
              ))}
          </div>
        </div>

        <div className="panel-card rounded-3xl p-6 shadow-xl sm:p-8">
          {stepError && (
            <div className="mb-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
              {stepError}
            </div>
          )}
          {step === 1 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2.5 text-gold-600">
                <User className="h-5 w-5" />
                <h2 className="font-display text-xl font-bold text-onyx-900 dark:text-white">
                  Driver & Personal Information
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Full Name *" className="app-input rounded-xl px-4 py-3 text-sm" />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile Number (+91 98765 43210) *" className="app-input rounded-xl px-4 py-3 text-sm" />
                <input value={age} onChange={(e) => setAge(e.target.value)} type="number" min={18} max={100} placeholder="Age (e.g. 27)" className="app-input rounded-xl px-4 py-3 text-sm" />
                <input value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder="Driving License No. (TN09 20200012345)" className="app-input rounded-xl px-4 py-3 font-mono text-sm uppercase" />
                <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street Address" className="app-input rounded-xl px-4 py-3 text-sm sm:col-span-2" />
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="app-input rounded-xl px-4 py-3 text-sm" />
                <select value={stateName} onChange={(e) => setStateName(e.target.value)} className="app-input rounded-xl px-4 py-3 text-sm">
                  {INDIAN_STATES.map((st) => (
                    <option key={st}>{st}</option>
                  ))}
                </select>
                <input value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Emergency Contact Phone" className="app-input rounded-xl px-4 py-3 text-sm sm:col-span-2" />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-onyx-900 dark:text-white">Select Your Vehicle Type</h2>
                <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  3D showroom model, safety checks, parts marketplace & mechanics automatically adapt to your selection.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {VEHICLE_TYPE_CARDS.map(({ type, icon: Icon }) => {
                  const m = VEHICLE_CATALOG[type];
                  const selected = vehicleType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleSelectVehicleType(type)}
                      className={cn(
                        'flex flex-col items-center rounded-2xl border p-4 text-center transition',
                        selected
                          ? 'border-gold-500 bg-gold-100 shadow-sm ring-1 ring-gold-500 dark:bg-cobalt-500/15'
                          : 'border-[#EAE1CC] bg-[#FCF9F2] hover:border-gold-300 dark:border-white/10 dark:bg-white/[0.025]'
                      )}
                    >
                      <Icon className={cn('h-7 w-7', selected ? 'text-gold-600 dark:text-cobalt-300' : 'text-slate-500')} />
                      <span className="mt-2 text-xs font-bold text-onyx-900 dark:text-white">{m.shortLabel}</span>
                      <span className="mt-0.5 text-[10px] font-medium text-slate-500">{m.parts.length} zones</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Make / Brand</label>
                  <select
                    value={make}
                    onChange={(e) => {
                      setMake(e.target.value);
                      setModel(meta.sampleMakes[e.target.value]?.[0] || '');
                    }}
                    className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    {makeOptions.map((mk) => (
                      <option key={mk}>{mk}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Model</label>
                  <input list="vehicle-models" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Model name" className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                  <datalist id="vehicle-models">
                    {(meta.sampleMakes[make] || []).map((md) => (
                      <option key={md} value={md} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Variant / Trim</label>
                  <input value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="e.g. SX(O)" className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Registration Plate *</label>
                  <input value={plateNumber} onChange={(e) => setPlateNumber(e.target.value)} placeholder={meta.plateHint} className="app-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm uppercase" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Year</label>
                  <input type="number" min={1995} max={2027} value={year} onChange={(e) => setYear(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Fuel Type</label>
                  <select value={fuelType} onChange={(e) => setFuelType(e.target.value as Vehicle['fuelType'])} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                    <option>Petrol</option>
                    <option>Diesel</option>
                    <option>Electric</option>
                    <option>CNG</option>
                    <option>Hybrid</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Color</label>
                  <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="Pearl White" className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Odometer (km)</label>
                  <input type="number" value={odometerKm} onChange={(e) => setOdometerKm(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Chassis / VIN (Last 6)</label>
                  <input value={vinLast6} maxLength={17} onChange={(e) => setVinLast6(e.target.value)} placeholder="4A9123" className="app-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm uppercase" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">RC Valid Till</label>
                  <input type="date" value={rcExpiry} onChange={(e) => setRcExpiry(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">PUC Valid Till</label>
                  <input type="date" value={pucExpiry} onChange={(e) => setPucExpiry(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <div className="flex items-end">
                  <div className="surface-card flex w-full items-center justify-between rounded-xl px-3.5 py-2">
                    <span className="text-[11px] font-semibold text-slate-500">Plate Preview</span>
                    <PlateBadge plate={plateNumber || meta.plateHint} vehicleType={vehicleType} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2.5 text-gold-600">
                <ShieldCheck className="h-5 w-5" />
                <h2 className="font-display text-xl font-bold text-onyx-900 dark:text-white">
                  Motor Insurance Policy Details
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Insurance Provider</label>
                  <select value={insurer} onChange={(e) => setInsurer(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                    {INDIAN_INSURERS.map((ins) => (
                      <option key={ins}>{ins}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Policy Number *</label>
                  <input value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} placeholder="e.g. OG-26-1904-00012345" className="app-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm uppercase" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Coverage Plan</label>
                  <select value={policyType} onChange={(e) => setPolicyType(e.target.value as PolicyType)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                    <option value="Zero-Dep">Zero-Dep (Bumper-to-Bumper)</option>
                    <option value="Comprehensive">Comprehensive (Standard Dep.)</option>
                    <option value="Third-Party">Third-Party Only</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">No-Claim Bonus (NCB %)</label>
                  <select value={ncbPercent} onChange={(e) => setNcbPercent(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                    {['0', '20', '25', '35', '45', '50'].map((n) => (
                      <option key={n} value={n}>{n}% NCB</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Insured Declared Value (IDV ₹)</label>
                  <input type="number" value={idv} onChange={(e) => setIdv(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Compulsory Deductible (₹)</label>
                  <input type="number" value={deductible} onChange={(e) => setDeductible(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Valid From</label>
                  <input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">Valid Till</label>
                  <input type="date" value={validTo} onChange={(e) => setValidTo(e.target.value)} className="app-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={roadsideAssistance} onChange={(e) => setRoadsideAssistance(e.target.checked)} className="accent-[#B88A3B]" />
                  24×7 Roadside Assistance (RSA) Add-on
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={engineProtect} onChange={(e) => setEngineProtect(e.target.checked)} className="accent-[#B88A3B]" />
                  Engine / HV Battery Protection Add-on
                </label>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-onyx-900 dark:text-white">
                    Pre-Accident Baseline Digital Twin
                  </h2>
                  <span className="rounded-full bg-gold-100 px-3 py-1 text-xs font-bold text-gold-700 dark:bg-cobalt-500/20 dark:text-cobalt-300">
                    {baselineCount}/6 angles
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Saved baseline hashes catch reused photos, wrong vehicles, and old pre-existing damage automatically during future accident claims.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {BASELINE_ANGLES.map((slot) => {
                  const captured = baselinePhotos[slot.id];
                  return (
                    <div
                      key={slot.id}
                      className={cn(
                        'overflow-hidden rounded-2xl border p-3 transition',
                        captured
                          ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/5'
                          : 'border-[#EAE1CC] bg-[#FCF9F2] dark:border-white/10 dark:bg-white/[0.02]'
                      )}
                    >
                      <div className="relative mb-2.5 flex h-32 items-center justify-center overflow-hidden rounded-xl bg-white dark:bg-obsidian-950">
                        {captured ? (
                          <>
                            <img src={captured.photo.url} alt={slot.label} className="h-full w-full object-cover" />
                            <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              <CheckCircle2 className="h-3 w-3" /> Hashed
                            </span>
                          </>
                        ) : (
                          <div className="px-3 text-center">
                            <Camera className="mx-auto mb-1 h-6 w-6 text-slate-400" />
                            <p className="text-[10px] text-slate-500">{slot.hint}</p>
                          </div>
                        )}
                      </div>
                      <p className="text-xs font-bold text-onyx-900 dark:text-white">{slot.label}</p>
                      <div className="mt-2 flex gap-1.5">
                        <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#DDD0B5] bg-white py-1.5 text-[11px] font-bold text-slate-700 hover:bg-[#FCF9F2] dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
                          <Upload className="h-3 w-3" /> Upload
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) ingestBaselinePhoto(slot.id, file, 'upload');
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setCameraAngle(slot.id)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-gold-600 py-1.5 text-[11px] font-bold text-white hover:bg-gold-1000"
                        >
                          <Camera className="h-3 w-3" /> Live
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-[#EAE1CC] pt-5 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                if (isAddVehicleMode && step === 2) navigate('/vehicles');
                else if (step > 1) setStep((step - 1) as 1 | 2 | 3 | 4);
              }}
              disabled={!isAddVehicleMode && step === 1}
              className="flex items-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-[#FCF9F2] disabled:opacity-40 dark:border-white/10 dark:bg-transparent dark:text-slate-300"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>

            {step < 4 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="cobalt-gradient flex items-center gap-1.5 rounded-xl px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-gold-600/20"
              >
                Next Step <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="cobalt-gradient flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-gold-600/20 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {saving ? 'Saving Digital Twin...' : isAddVehicleMode ? 'Save Vehicle' : 'Finish & Open Dashboard'}
              </button>
            )}
          </div>
        </div>
      </div>

      <LiveCameraModal
        open={Boolean(cameraAngle)}
        angleLabel={cameraAngle ? BASELINE_ANGLES.find((a) => a.id === cameraAngle)?.label || cameraAngle : ''}
        plateNumber={plateNumber}
        onClose={() => setCameraAngle(null)}
        onCapture={async (dataUrl) => {
          if (!cameraAngle) return;
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          await ingestBaselinePhoto(cameraAngle, blob, 'live_camera');
        }}
      />
    </div>
  );
};
