import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  Camera,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  FilePlus2,
  History,
  Lock,
  MapPin,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ScanLine,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useApp } from '../context/AppContext';
import { getVehicleMeta } from '../data/vehicleCatalog';
import { fetchNearbyOsmMechanics, INDIAN_CITY_CENTERS } from '../data/mechanicsData';
import type {
  AuthenticityReport,
  ClaimRecord,
  CrashSite,
  DamagedPartItem,
  InspectionZone,
  MechanicShop,
  PartTier,
  RepairAction,
  SafetyAssessment,
  Severity,
  StoredPhoto,
  SurveyorInteriorChecklist,
} from '../types';
import {
  analyzeImageQualitySignal,
  computeDHash,
  computeElaForensics,
  dataUrlToCompressedBlob,
  extractPhotoMetadata,
  fileToDataUrl,
} from '../services/forensics';
import {
  detectImageHotspotsAndStage,
  inferMaterial,
} from '../services/spatialAnalyzer';
import {
  buildAutoChecklistFromPhotos,
  preloadVisionModel,
  validateAndAutoInspectPhoto,
  type GatekeeperScoreBar,
} from '../services/visionGatekeeper';
import {
  analyzeDamagesWithGemini,
  priceDamagedPart,
  runAuthenticityShield,
} from '../services/gemini';
import {
  createClaim,
  lookupPhotoHash,
  registerPhotoHash,
  saveDraft,
  uploadFileToStorage,
} from '../services/db';
import { downloadClaimPdf } from '../services/pdfReport';
import {
  calculateCostBreakdown,
  cn,
  computeSafetyAssessment,
  formatDateShort,
  formatINR,
  formatPlate,
  uid,
} from '../utils/format';
import { PlateBadge } from '../components/common/PlateBadge';
import { VehicleWireframe } from '../components/common/VehicleWireframe';
import { Vehicle3DStage } from '../components/assessment/Vehicle3DStage';
import { SafetyStagesCard } from '../components/assessment/SafetyStagesCard';
import { LiveCameraModal } from '../components/assessment/LiveCameraModal';
import { CrashSiteModal } from '../components/assessment/CrashSiteModal';

const FINDING_LABELS: Array<{ key: keyof Omit<SurveyorInteriorChecklist, 'surveyorNotes'>; label: string; zone: string }> = [
  { key: 'airbagsDeployed', label: 'SRS Airbags Deployed', zone: 'Interior' },
  { key: 'dashboardWarningLights', label: 'Dashboard Warning Lights ON', zone: 'Interior' },
  { key: 'seatbeltLockedOrDamaged', label: 'Seatbelt Locked / Damaged', zone: 'Interior' },
  { key: 'cabinGlassOrWaterIntrusion', label: 'Cabin Glass / Water Intrusion', zone: 'Interior' },
  { key: 'doorsOrWindowsJammed', label: 'Door / Trim Damage', zone: 'Interior' },
  { key: 'radiatorOrCoolantLeak', label: 'Radiator / Coolant Leak', zone: 'Engine Bay' },
  { key: 'oilOrFuelLeak', label: 'Oil / Fuel Leak', zone: 'Engine Bay' },
  { key: 'engineMountsOrNoise', label: 'Engine Mount / Harness Issue', zone: 'Engine Bay' },
  { key: 'steeringOrAlignmentIssue', label: 'Steering / Alignment Shift', zone: 'Underbody' },
  { key: 'underbodyOrAxleScrape', label: 'Underbody / Axle Damage', zone: 'Underbody' },
  { key: 'evBatteryWarningOrDent', label: 'EV HV Battery Warning / Dent', zone: 'Underbody' },
];

export const DashboardPage: React.FC = () => {
  const {
    authUser,
    profile,
    vehicles,
    activeVehicle,
    setActiveVehicleId,
    claims,
    pendingDraftToLoad,
    setPendingDraftToLoad,
    setActiveClaimForFlow,
    selectedMechanicForClaim,
    notify,
  } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [uploadedPhotos, setUploadedPhotos] = useState<Array<StoredPhoto & { blob?: Blob }>>([]);
  const [activeStagePhotoId, setActiveStagePhotoId] = useState<string | null>(null);
  const [detectedPlateInput, setDetectedPlateInput] = useState('');
  const [crashSite, setCrashSite] = useState<CrashSite | undefined>(undefined);
  const [authenticity, setAuthenticity] = useState<AuthenticityReport | null>(null);
  const [safetyAssessment, setSafetyAssessment] = useState<SafetyAssessment | null>(null);
  const [damageItems, setDamageItems] = useState<DamagedPartItem[]>([]);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [zoneRailFilter, setZoneRailFilter] = useState<string>('all');
  const [nearbyGarages, setNearbyGarages] = useState<MechanicShop[]>([]);

  const [validatingMsg, setValidatingMsg] = useState<string | null>(null);
  const [aiEngineStatus, setAiEngineStatus] = useState<{ state: 'loading' | 'ready' | 'offline'; label: string; pct?: number }>({
    state: 'loading',
    label: 'Preparing AI Vision…',
  });
  const [dragSlot, setDragSlot] = useState<'exterior' | 'interior' | null>(null);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [elaSplit, setElaSplit] = useState(50);
  const [rejectionBanner, setRejectionBanner] = useState<{
    slot: 'exterior' | 'interior';
    detectedLabel: string;
    reason: string;
    topScores?: GatekeeperScoreBar[];
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStage, setAnalyzeStage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedClaim, setSubmittedClaim] = useState<ClaimRecord | null>(null);

  const [cameraSlot, setCameraSlot] = useState<'exterior' | 'interior' | null>(null);
  const [crashModalOpen, setCrashModalOpen] = useState(false);
  const [customizeItem, setCustomizeItem] = useState<DamagedPartItem | null>(null);
  const [manualPartOpen, setManualPartOpen] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<(StoredPhoto & { showEla?: boolean }) | null>(null);
  const [infoModal, setInfoModal] = useState<'driver' | 'vehicle' | 'accident' | 'history' | null>(null);

  useEffect(() => {
    let active = true;
    preloadVisionModel((state, label, pct) => {
      if (active) setAiEngineStatus({ state, label, pct });
    });
    return () => {
      active = false;
    };
  }, []);

  // Load top 2 real nearby OSM workshops quietly for the sidebar preview (no fake data)
  useEffect(() => {
    let active = true;
    const cityKey = (profile?.city || '').toLowerCase();
    const center =
      INDIAN_CITY_CENTERS.find((c) => cityKey && c.name.toLowerCase().includes(cityKey)) ||
      INDIAN_CITY_CENTERS[0];
    fetchNearbyOsmMechanics(center.lat, center.lng, 6000).then(({ shops }) => {
      if (active && shops.length) setNearbyGarages(shops.slice(0, 3));
    });
    return () => {
      active = false;
    };
  }, [profile?.city]);

  useEffect(() => {
    if (!pendingDraftToLoad) return;
    setStep(pendingDraftToLoad.step);
    setUploadedPhotos(pendingDraftToLoad.uploadedPhotos);
    setCrashSite(pendingDraftToLoad.crashSite);
    setAuthenticity(pendingDraftToLoad.authenticity || null);
    setSafetyAssessment(pendingDraftToLoad.safetyAssessment || null);
    setDamageItems(pendingDraftToLoad.damageItems);
    notify('Draft loaded', pendingDraftToLoad.title, 'info');
    setPendingDraftToLoad(null);
  }, [pendingDraftToLoad, setPendingDraftToLoad, notify]);

  const meta = useMemo(() => getVehicleMeta(activeVehicle?.vehicleType || 'car'), [activeVehicle?.vehicleType]);

  // AI auto-populates the surveyor findings from accepted photos (ZERO user checkboxes!)
  const autoChecklist = useMemo(
    () => buildAutoChecklistFromPhotos(uploadedPhotos),
    [uploadedPhotos]
  );

  const activeAutoFindings = useMemo(
    () => FINDING_LABELS.filter((item) => autoChecklist[item.key]),
    [autoChecklist]
  );

  const exteriorCount = useMemo(
    () => uploadedPhotos.filter((p) => (p.inspectionZone || 'exterior') !== 'interior').length,
    [uploadedPhotos]
  );
  const interiorCount = useMemo(
    () => uploadedPhotos.filter((p) => p.inspectionZone === 'interior').length,
    [uploadedPhotos]
  );
  const engineCount = useMemo(
    () => uploadedPhotos.filter((p) => p.inspectionZone === 'engine_bay').length,
    [uploadedPhotos]
  );
  const hasBothSides = exteriorCount > 0 && interiorCount > 0;

  const costBreakdown = useMemo(
    () =>
      calculateCostBreakdown(
        damageItems,
        activeVehicle?.policy || {
          insurer: '',
          policyNumber: '',
          policyType: 'Comprehensive',
          idv: 500000,
          deductible: 1000,
          ncbPercent: 0,
          validFrom: '',
          validTo: '',
          roadsideAssistance: false,
        },
        activeVehicle?.year || 2023,
        activeVehicle?.vehicleType || 'car'
      ),
    [damageItems, activeVehicle]
  );

  const zoneDonutData = useMemo(
    () =>
      [
        { name: 'Exterior', value: costBreakdown.exteriorTotalInr, color: '#B88A3B' },
        { name: 'Interior', value: costBreakdown.interiorTotalInr, color: '#171411' },
        { name: 'Engine Bay', value: costBreakdown.engineBayTotalInr, color: '#DC2626' },
        { name: 'Underbody', value: costBreakdown.underbodyTotalInr, color: '#8C7E68' },
        { name: 'GST + Reserve', value: costBreakdown.gstInr + costBreakdown.hiddenContingencyInr, color: '#E2C581' },
      ].filter((d) => d.value > 0),
    [costBreakdown]
  );

  if (!activeVehicle) return null;

  const buildReportRecord = (id = 'SURVEY-PREVIEW'): ClaimRecord => ({
    id,
    ownerId: authUser?.uid || '',
    ownerName: profile?.displayName || authUser?.email || 'Policyholder',
    vehicleId: activeVehicle.id,
    vehicleSummary: {
      vehicleType: activeVehicle.vehicleType,
      make: activeVehicle.make,
      model: activeVehicle.model,
      year: activeVehicle.year,
      plateNumber: activeVehicle.plateNumber,
      color: activeVehicle.color,
      fuelType: activeVehicle.fuelType,
      odometerKm: activeVehicle.odometerKm,
    },
    policySummary: activeVehicle.policy,
    status:
      authenticity?.verdict === 'flagged_spam'
        ? 'flagged'
        : authenticity?.verdict === 'review_required'
        ? 'pending_review'
        : 'submitted',
    authenticity: authenticity!,
    safetyAssessment: safetyAssessment || undefined,
    interiorChecklist: autoChecklist,
    damageItems,
    costBreakdown,
    uploadedPhotos,
    crashSite,
    selectedMechanic: selectedMechanicForClaim || undefined,
    timeline: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  /**
   * STRICT AI Gatekeeper Upload Handler:
   * - Rejects false/non-vehicle/unrelated images immediately (never fakes boxes or costs!)
   * - Interior-only upload accepts ONLY real vehicle interior photos (dashboard/steering/seats/airbag)
   * - Automatically inspects defects inside & outside (no user checkboxes!)
   */
  const handleIngestPhoto = async (
    expectedSlot: 'exterior' | 'interior',
    blobInput: Blob,
    source: 'upload' | 'live_camera'
  ) => {
    setRejectionBanner(null);
    setValidatingMsg('Preparing image & running AI authenticity gatekeeper…');

    try {
      const raw = await fileToDataUrl(blobInput);
      const { blob, dataUrl } = await dataUrlToCompressedBlob(raw, 1080, 0.84);
      const [{ dHash, averageRgb, width, height }, { elaDataUrl, elaScore }, qualitySignal] =
        await Promise.all([
          computeDHash(dataUrl),
          computeElaForensics(dataUrl),
          analyzeImageQualitySignal(dataUrl),
        ]);

      // REAL AI Gatekeeper (Gemini Vision if key set, else on-device CLIP zero-shot AI!)
      const gate = await validateAndAutoInspectPhoto({
        dataUrl,
        expectedSlot,
        width,
        height,
        signal: qualitySignal,
        onProgress: (msg) => setValidatingMsg(msg),
      });

      if (!gate.accepted) {
        setRejectionBanner({
          slot: expectedSlot,
          detectedLabel: gate.detectedLabel,
          reason: gate.rejectionReason || 'Image rejected — please upload a valid vehicle photo.',
          topScores: gate.topScores,
        });
        notify(
          expectedSlot === 'interior' ? 'Interior Photo Rejected' : 'Invalid Vehicle Image Rejected',
          gate.rejectionReason || 'Not accepted by AI Gatekeeper.',
          'error'
        );
        return;
      }

      if (gate.detectedPlateNumber && !detectedPlateInput.trim()) {
        setDetectedPlateInput(formatPlate(gate.detectedPlateNumber));
      }

      const finalZone: InspectionZone =
        gate.detectedZone === 'not_vehicle' ? expectedSlot : gate.detectedZone;
      const metadata = await extractPhotoMetadata(blobInput, width, height, source, crashSite);
      const safetyStage = await detectImageHotspotsAndStage({
        dataUrl,
        dHash,
        zone: finalZone,
        vehicle: activeVehicle,
        signal: qualitySignal,
        elaScore,
        aiDamageHint: gate.damageHint,
      });

      const photo: StoredPhoto & { blob?: Blob } = {
        id: uid('img'),
        url: dataUrl,
        previewDataUrl: dataUrl,
        angle: `${finalZone}_${uid('a').slice(-4)}`,
        inspectionZone: finalZone,
        dHash,
        averageRgb,
        capturedAt: new Date().toISOString(),
        source,
        metadata,
        elaDataUrl,
        elaScore,
        qualitySignal,
        safetyStage,
        aiCategory: finalZone,
        aiDetectedSummary: gate.autoNotes.length
          ? gate.autoNotes.join(' · ')
          : `${gate.detectedLabel} (${gate.confidence}%)`,
        aiConfidence: gate.confidence,
        aiTopScores: gate.topScores,
        aiDetectedPlate: gate.detectedPlateNumber,
        aiFindings: gate.autoFindings,
        aiDamageSeverityHint: gate.damageHint,
        aiEngine: gate.engine === 'offline_blocked' ? undefined : gate.engine,
        blob,
      };

      setUploadedPhotos((prev) => [...prev, photo]);
      setActiveStagePhotoId(photo.id);
      notify(
        `Verified ${gate.detectedLabel} (${gate.confidence}%)`,
        `${safetyStage.colorTone.toUpperCase()} · ${safetyStage.hotspots.length} spot(s) marked · Exact est. ${formatINR(safetyStage.exactEstCostInr)}`,
        safetyStage.colorTone === 'red' ? 'error' : safetyStage.colorTone === 'yellow' ? 'warning' : 'success'
      );
    } catch (err) {
      notify('Image check failed', err instanceof Error ? err.message : 'Unable to process image', 'error');
    } finally {
      setValidatingMsg(null);
    }
  };

  const handleRunFullSurvey = async () => {
    if (!uploadedPhotos.length) {
      notify('Upload photos first', 'Upload Exterior / Damage & Interior photos for AI inspection.', 'warning');
      return;
    }
    setAnalyzing(true);
    setSubmittedClaim(null);

    try {
      setAnalyzeStage('Checking duplicate hashes vs. baseline & prior claims…');
      const existingHashes: Array<{ dHash: string; kind: 'baseline' | 'claim'; claimId?: string }> = [];
      for (const p of uploadedPhotos) {
        const hit = await lookupPhotoHash(p.dHash);
        if (hit) existingHashes.push({ dHash: hit.dHash, kind: hit.kind, claimId: hit.claimId });
      }
      for (const c of claims) {
        for (const cp of c.uploadedPhotos) {
          existingHashes.push({ dHash: cp.dHash, kind: 'claim', claimId: c.id });
        }
      }

      setAnalyzeStage('Running 6-Layer Anti-Spam & Number Plate Check…');
      const report = await runAuthenticityShield({
        vehicle: activeVehicle,
        uploadedPhotos,
        crashSite,
        detectedPlateInput: detectedPlateInput.trim() || undefined,
        existingHashes,
      });
      setAuthenticity(report);

      setAnalyzeStage('Auto-computing Exterior + Interior AI Surveyor Estimate…');
      const dmgResult = await analyzeDamagesWithGemini({
        vehicle: activeVehicle,
        uploadedPhotos,
        checklist: autoChecklist,
      });

      if (report.verdict === 'flagged_spam') {
        setDamageItems(dmgResult.items);
        setSafetyAssessment(dmgResult.safety);
        notify(
          'SPAM / DUPLICATE OR FALSE PLATE DETECTED',
          report.spamReasons?.[0] || 'Standard claim payout locked — Fraud PDF ready.',
          'error'
        );
        return;
      }

      setDamageItems(dmgResult.items);
      setSafetyAssessment(dmgResult.safety);
      if (dmgResult.items[0]) setSelectedPartId(dmgResult.items[0].partId);

      notify(
        `${dmgResult.safety.colorTone.toUpperCase()} SAFETY VERDICT`,
        `${dmgResult.items.length} AI-detected finding(s) · Exact deterministic estimate ready.`,
        dmgResult.safety.colorTone === 'red' ? 'warning' : 'success'
      );
      setStep(2);
    } catch (err) {
      notify('Survey failed', err instanceof Error ? err.message : 'Unable to analyze', 'error');
    } finally {
      setAnalyzing(false);
      setAnalyzeStage('');
    }
  };

  const handleSaveDraft = async () => {
    if (!authUser) return;
    try {
      await saveDraft(authUser.uid, {
        id: uid('draft'),
        ownerId: authUser.uid,
        vehicleId: activeVehicle.id,
        step,
        title: `${activeVehicle.make} ${activeVehicle.model} — ${new Date().toLocaleDateString('en-IN')}`,
        uploadedPhotos,
        crashSite,
        authenticity: authenticity || undefined,
        safetyAssessment: safetyAssessment || undefined,
        interiorChecklist: autoChecklist,
        damageItems,
        selectedMechanic: selectedMechanicForClaim || undefined,
        updatedAt: new Date().toISOString(),
      });
      notify('Draft saved', 'Resume anytime from Saved Drafts.', 'success');
    } catch (err) {
      notify('Draft error', err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const handleSubmitClaim = async () => {
    if (!authUser || !authenticity) {
      notify('Run AI Analysis first', 'Verify your uploaded photos before submitting.', 'warning');
      return;
    }
    if (!hasBothSides && authenticity.verdict !== 'flagged_spam') {
      setStep(1);
      notify(
        'Both Exterior & Interior Needed',
        exteriorCount === 0
          ? 'Please upload at least 1 Exterior / Damage photo.'
          : 'Please upload at least 1 verified Interior photo so AI inspects inside & outside before claiming.',
        'warning'
      );
      return;
    }
    setSubmitting(true);
    try {
      const claimId = `CLM-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const uploadedFinal: StoredPhoto[] = [];
      for (let i = 0; i < uploadedPhotos.length; i++) {
        const p = uploadedPhotos[i];
        let url = p.url;
        let storagePath = p.storagePath;
        if (p.blob) {
          storagePath = `users/${authUser.uid}/claims/${claimId}/evidence_${i + 1}.jpg`;
          url = await uploadFileToStorage(storagePath, p.blob);
        }
        uploadedFinal.push({
          id: p.id,
          url,
          storagePath,
          angle: p.angle,
          inspectionZone: p.inspectionZone,
          dHash: p.dHash,
          averageRgb: p.averageRgb,
          capturedAt: p.capturedAt,
          source: p.source,
          metadata: p.metadata,
          elaScore: p.elaScore,
          qualitySignal: p.qualitySignal,
          safetyStage: p.safetyStage,
          aiCategory: p.aiCategory,
          aiDetectedSummary: p.aiDetectedSummary,
          aiConfidence: p.aiConfidence,
          aiFindings: p.aiFindings,
          aiDamageSeverityHint: p.aiDamageSeverityHint,
          aiEngine: p.aiEngine,
        });
        await registerPhotoHash({
          dHash: p.dHash,
          ownerId: authUser.uid,
          vehicleId: activeVehicle.id,
          kind: 'claim',
          claimId,
        });
      }

      const now = new Date().toISOString();
      const status =
        authenticity.verdict === 'flagged_spam'
          ? 'flagged'
          : authenticity.verdict === 'review_required'
          ? 'pending_review'
          : 'submitted';

      const newClaim: ClaimRecord = {
        ...buildReportRecord(claimId),
        status,
        uploadedPhotos: uploadedFinal,
        timeline: [
          {
            status,
            label:
              status === 'flagged'
                ? 'Flagged as spam / false plate'
                : 'AI-verified Exterior & Interior claim submitted',
            timestamp: now,
            actor: 'AutoScan AI Vision Surveyor',
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      await createClaim(newClaim);
      setActiveClaimForFlow(newClaim);
      setSubmittedClaim(newClaim);
      notify(`Claim ${claimId} submitted!`, 'Official IRDAI-style PDF packet ready.', 'success');
    } catch (err) {
      notify('Submission failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const applyCustomizeSave = (val: { action: RepairAction; tier: PartTier; severity: Severity; isPreExisting: boolean }) => {
    if (!customizeItem) return;
    const base = meta.parts.find((p) => p.id === customizeItem.partId);
    const priced = priceDamagedPart({
      basePartPriceInr: base?.basePartPriceInr || customizeItem.partCostInr || 10000,
      baseLaborInr: base?.baseLaborInr || customizeItem.laborCostInr || 2500,
      severity: val.severity,
      action: val.action,
      tier: val.tier,
      paintRequired: customizeItem.inspectionZone === 'exterior' && val.action !== 'polish',
    });
    const next = damageItems.map((d) =>
      d.id === customizeItem.id
        ? { ...d, selectedAction: val.action, selectedTier: val.tier, severity: val.severity, isPreExisting: val.isPreExisting, ...priced }
        : d
    );
    setDamageItems(next);
    setSafetyAssessment(computeSafetyAssessment(next, activeVehicle.vehicleType, autoChecklist));
    setCustomizeItem(null);
  };

  const addManualPart = (partId: string, severity: Severity, action: RepairAction, zone: InspectionZone) => {
    const def = meta.parts.find((p) => p.id === partId);
    if (!def) return;
    const priced = priceDamagedPart({
      basePartPriceInr: def.basePartPriceInr,
      baseLaborInr: def.baseLaborInr,
      severity,
      action,
      tier: 'oem',
      paintRequired: zone === 'exterior' && action !== 'polish',
    });
    const next: DamagedPartItem[] = [
      ...damageItems,
      {
        id: uid('dmg'),
        partId: def.id,
        partName: def.label,
        zoneGroup: zone === 'exterior' ? def.zoneGroup : zone.replace('_', ' '),
        inspectionZone: zone,
        material: def.material || inferMaterial(def.id),
        damageTypes: [action === 'polish' ? 'scratches' : severity === 'severe' ? 'deformation' : 'dent'],
        severity,
        confidence: 100,
        recommendedAction: action,
        selectedAction: action,
        selectedTier: 'oem',
        ...priced,
        repairDays: def.estimatedDays,
        description: `Manual ${zone.replace('_', ' ')} surveyor entry.`,
      },
    ];
    setDamageItems(next);
    setSafetyAssessment(computeSafetyAssessment(next, activeVehicle.vehicleType, autoChecklist));
    setManualPartOpen(false);
    setStep(2);
  };

  const handleResetScan = () => {
    setStep(1);
    setUploadedPhotos([]);
    setActiveStagePhotoId(null);
    setSelectedHotspotId(null);
    setDetectedPlateInput('');
    setAuthenticity(null);
    setSafetyAssessment(null);
    setDamageItems([]);
    setSubmittedClaim(null);
    setRejectionBanner(null);
    notify('Ready for new scan', 'Upload photos to start a fresh AI inspection.', 'info');
  };

  const shareOnWhatsApp = (claim: ClaimRecord) => {
    const tone = claim.safetyAssessment?.colorTone?.toUpperCase() || 'PENDING';
    const text = [
      `*AutoScan AI — Claim & Safety Report*`,
      `Ref: ${claim.id}`,
      `Vehicle: ${claim.vehicleSummary.year} ${claim.vehicleSummary.make} ${claim.vehicleSummary.model} (${claim.vehicleSummary.plateNumber})`,
      `Safety Verdict: ${tone} (${claim.safetyAssessment?.score ?? '—'}/100)`,
      `Trust Score: ${claim.authenticity.overallScore}% (${claim.authenticity.verdict.replace('_', ' ').toUpperCase()})`,
      `Est. Repair (incl. GST): ${formatINR(claim.costBreakdown.grossTotalInr)}`,
      `Insurer Payout Est.: ${formatINR(claim.costBreakdown.insuranceCoversInr)}`,
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer');
  };

  const isLockedSpam = authenticity?.verdict === 'flagged_spam';
  const activePhotoForBox = uploadedPhotos.find((p) => p.id === activeStagePhotoId) || uploadedPhotos[0];
  const selectedHotspot = activePhotoForBox?.safetyStage?.hotspots.find((h) => h.id === selectedHotspotId) || null;
  const activeDamageList = useMemo(
    () => damageItems.filter((d) => !d.isPreExisting),
    [damageItems]
  );
  const filteredDamageCards = useMemo(() => {
    if (zoneRailFilter === 'all') return damageItems;
    if (['interior', 'engine_bay', 'underbody'].includes(zoneRailFilter)) {
      return damageItems.filter((d) => d.inspectionZone === zoneRailFilter);
    }
    return damageItems.filter((d) => d.partId === zoneRailFilter);
  }, [damageItems, zoneRailFilter]);

  return (
    <div className="mx-auto max-w-[1460px] space-y-4 overflow-x-hidden">
      {/* Header + 3-Step Horizontal Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="font-display text-2xl font-bold tracking-tight text-onyx-900 dark:text-ivory-50 lg:text-3xl">
            Damage & Safety Assessment
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { n: 1 as const, label: 'Upload & Verify' },
              { n: 2 as const, label: 'Safety & Cost' },
              { n: 3 as const, label: 'Claim Report' },
            ].map((s, idx) => (
              <React.Fragment key={s.n}>
                <button
                  onClick={() => setStep(s.n)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition',
                    step === s.n
                      ? 'gold-gradient text-white shadow-sm'
                      : step > s.n
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'border border-[#EAE1CC] bg-white text-[#6B6152]'
                  )}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/25 text-[10px] font-bold">
                    {s.n}
                  </span>
                  <span className={step === s.n ? 'inline' : 'hidden sm:inline'}>{s.label}</span>
                </button>
                {idx < 2 && <div className="h-px w-3 bg-[#DDD0B5]" />}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'hidden items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold sm:inline-flex',
              aiEngineStatus.state === 'ready'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : aiEngineStatus.state === 'offline'
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : 'border-gold-300 bg-gold-100/70 text-gold-800'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                aiEngineStatus.state === 'ready'
                  ? 'bg-emerald-500'
                  : aiEngineStatus.state === 'offline'
                  ? 'bg-rose-500'
                  : 'animate-pulse bg-gold-600'
              )}
            />
            {aiEngineStatus.label}
          </span>
          {uploadedPhotos.length > 0 && (
            <button
              onClick={handleResetScan}
              className="flex items-center gap-1 rounded-xl border border-[#DDD0B5] bg-white px-3 py-2 text-xs font-bold text-[#5C5346] hover:bg-ivory-100"
              title="Clear current scan and start fresh"
            >
              <RotateCcw className="h-3.5 w-3.5" /> New Scan
            </button>
          )}
          {authenticity && (
            <button
              onClick={() => downloadClaimPdf(submittedClaim || buildReportRecord(), profile)}
              className={cn(
                'flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-sm',
                isLockedSpam ? 'bg-rose-600' : 'bg-emerald-600'
              )}
            >
              <Download className="h-3.5 w-3.5" />
              {isLockedSpam ? 'Download Spam PDF' : 'Download IRDAI PDF'}
            </button>
          )}
          <button
            onClick={handleSaveDraft}
            className="flex items-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white px-3 py-2 text-xs font-bold text-onyx-900 hover:bg-ivory-100"
          >
            <Save className="h-3.5 w-3.5" /> Save Draft
          </button>
        </div>
      </div>

      {vehicles.length > 1 && (
        <div className="sm:hidden">
          <select value={activeVehicle.id} onChange={(e) => setActiveVehicleId(e.target.value)} className="app-input w-full rounded-xl px-3 py-2 text-xs font-bold">
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.make} {v.model} ({v.plateNumber})</option>)}
          </select>
        </div>
      )}

      {/* Main 12-Col Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <div className="panel-card rounded-3xl p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-onyx-900 dark:text-white">
                AI Inspection Overview
              </h2>
              {authenticity && (
                <span
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold',
                    authenticity.verdict === 'verified'
                      ? 'bg-emerald-100 text-emerald-700'
                      : authenticity.verdict === 'flagged_spam'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-800'
                  )}
                >
                  {authenticity.verdict === 'verified' ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                  {isLockedSpam ? `SPAM ALERT · ${authenticity.overallScore}%` : `Trust ${authenticity.overallScore}%`}
                </span>
              )}
            </div>

            {/* Top 4 KPI Summary Cards */}
            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className={cn('rounded-2xl p-4 text-white shadow-md', isLockedSpam ? 'bg-gradient-to-br from-rose-600 to-red-700' : 'gold-gradient')}>
                <p className="font-mono text-xl font-extrabold sm:text-2xl">
                  {isLockedSpam ? 'SPAM' : formatINR(costBreakdown.grossTotalInr)}
                </p>
                <p className="mt-0.5 text-[11px] text-white/90">
                  {isLockedSpam ? 'Payout blocked' : 'Est. repair cost (incl. GST)'}
                </p>
                {!isLockedSpam && costBreakdown.grossTotalInr > 0 && (
                  <p className="mt-1 text-[10px] font-bold text-white">
                    Insurer: {formatINR(costBreakdown.insuranceCoversInr)}
                  </p>
                )}
              </div>

              <div
                className={cn(
                  'rounded-2xl border-2 p-4',
                  safetyAssessment?.colorTone === 'red'
                    ? 'border-rose-500 bg-rose-50 text-rose-900'
                    : safetyAssessment?.colorTone === 'yellow'
                    ? 'border-amber-400 bg-amber-50 text-amber-950'
                    : safetyAssessment?.colorTone === 'green'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                    : 'surface-card'
                )}
              >
                <p className="text-lg font-extrabold">
                  {safetyAssessment
                    ? safetyAssessment.colorTone === 'red'
                      ? 'HIGH RISK'
                      : safetyAssessment.colorTone === 'yellow'
                      ? 'MODERATE'
                      : 'OKAY'
                    : 'PENDING'}
                </p>
                <p className="text-[11px] font-medium opacity-80">
                  {safetyAssessment ? `Score ${safetyAssessment.score}/100` : 'Upload photos'}
                </p>
              </div>

              <div className="surface-card rounded-2xl p-4">
                <p className="text-lg font-extrabold text-onyx-900 dark:text-white">
                  {damageItems.filter((i) => !i.isPreExisting).length} items
                </p>
                <p className="text-[11px] text-[#6B6152]">
                  Ext {exteriorCount} · Int {interiorCount}{engineCount ? ` · Eng ${engineCount}` : ''}
                </p>
              </div>

              <button
                onClick={() => setCrashModalOpen(true)}
                className="relative overflow-hidden rounded-2xl border border-[#EAE1CC] bg-gradient-to-br from-white to-[#F6EFE0] p-4 text-left hover:border-gold-400"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-onyx-900">
                  <MapPin className="h-4 w-4 text-rose-500" />
                  <span>{crashSite ? 'Site Pinned' : 'Pin Crash Site'}</span>
                </div>
                <p className="mt-1 truncate text-[10px] text-[#6B6152]">
                  {crashSite ? crashSite.address : 'Live OSM GPS + SOS'}
                </p>
              </button>
            </div>

            {/* ================= STEP 1: RESTORED SLEEK UPLOAD DROPZONE + STRICT INTERIOR-ONLY GATEKEEPER ================= */}
            {step === 1 && (
              <div className="space-y-4">
                {/* Original Single Clean Dashed Upload Dropzone with Drag-and-Drop */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragSlot('exterior');
                  }}
                  onDragLeave={() => setDragSlot(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragSlot(null);
                    Array.from(e.dataTransfer.files || [])
                      .filter((f) => f.type.startsWith('image/'))
                      .forEach((f) => handleIngestPhoto('exterior', f, 'upload'));
                  }}
                  className={cn(
                    'rounded-2xl border-2 border-dashed p-6 text-center transition',
                    dragSlot === 'exterior'
                      ? 'border-gold-600 bg-gold-100/80 ring-4 ring-gold-300/40'
                      : 'border-gold-300 bg-gradient-to-b from-[#FCF9F2] to-[#F6EFE0]/60'
                  )}
                >
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-100 text-gold-700">
                    <ScanLine className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-onyx-900">
                    Upload Accident Photo for AI Safety, Cost & Spam Check
                  </h3>
                  <p className="mx-auto mt-1 max-w-xl text-xs text-[#5C5346]">
                    AI Vision <strong className="text-onyx-900">strictly rejects false or unrelated photos</strong>, automatically inspects <strong className="text-onyx-900">inside & outside damage</strong> (airbags, warning lights, dents, engine leaks — no manual checkboxes), verifies plate{' '}
                    <span className="font-mono font-bold text-gold-700">{activeVehicle.plateNumber}</span>, and gives deterministic <strong className="text-onyx-900">₹ INR pricing</strong>.
                  </p>

                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <label className="gold-gradient flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-md hover:brightness-105">
                      <Upload className="h-4 w-4" />
                      Upload Damaged Images
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          e.target.value = '';
                          files.forEach((f) => handleIngestPhoto('exterior', f, 'upload'));
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setCameraSlot('exterior')}
                      className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Camera className="h-4 w-4" />
                      Live Camera Scan (Recommended)
                    </button>
                  </div>

                  {/* Clean Inline Interior-Only Upload Strip with Drag-and-Drop (NOT a boxy 4-card grid!) */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragSlot('interior');
                    }}
                    onDragLeave={() => setDragSlot(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragSlot(null);
                      Array.from(e.dataTransfer.files || [])
                        .filter((f) => f.type.startsWith('image/'))
                        .forEach((f) => handleIngestPhoto('interior', f, 'upload'));
                    }}
                    className={cn(
                      'mx-auto mt-5 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm transition',
                      dragSlot === 'interior'
                        ? 'border-gold-600 bg-gold-100 ring-4 ring-gold-300/40'
                        : 'border-[#DFD1B4] bg-white'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-onyx-900">
                          Interior Images Only
                        </span>
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase',
                            interiorCount > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-gold-100 text-gold-800'
                          )}
                        >
                          {interiorCount > 0 ? `${interiorCount} Verified` : 'Cabin / Airbag / Dashboard'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6B6152]">
                        Accepts <strong>ONLY</strong> real cabin interior photos (steering, dashboard, airbags, seats). Exterior or fake images are automatically rejected.
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-gold-400 bg-gold-100/70 px-3.5 py-2 text-[11px] font-bold text-gold-900 hover:bg-gold-100">
                        <Upload className="h-3.5 w-3.5" /> Add Interior
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            e.target.value = '';
                            files.forEach((f) => handleIngestPhoto('interior', f, 'upload'));
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setCameraSlot('interior')}
                        className="flex items-center gap-1 rounded-xl border border-[#DDD0B5] bg-white px-3 py-2 text-[11px] font-bold text-onyx-900 hover:bg-ivory-100"
                      >
                        <Camera className="h-3.5 w-3.5 text-gold-600" /> Live
                      </button>
                    </div>
                  </div>

                  {/* Real-time AI Vision Gatekeeper Progress */}
                  {validatingMsg && (
                    <div className="mx-auto mt-4 flex max-w-xl items-center justify-center gap-2 rounded-xl border border-gold-300 bg-white px-4 py-2.5 text-xs font-bold text-onyx-900 shadow-sm">
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-gold-600 border-t-transparent" />
                      <span>{validatingMsg}</span>
                    </div>
                  )}
                </div>

                {/* Unmistakable AI Rejection Banner with Live Probability Bars */}
                {rejectionBanner && (
                  <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-rose-950 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                          <Ban className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-wide text-rose-700">
                            {rejectionBanner.slot === 'interior'
                              ? 'Rejected — Not a Vehicle Interior Photo'
                              : 'Rejected — Not a Valid Vehicle Image'}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-rose-900">{rejectionBanner.reason}</p>
                          <p className="mt-1 text-[10px] font-medium text-rose-700">
                            Detected: {rejectionBanner.detectedLabel}. No fake damage boxes or ₹ cost generated.
                          </p>
                        </div>
                      </div>
                      <button onClick={() => setRejectionBanner(null)} className="rounded-lg p-1 text-rose-600 hover:bg-rose-100">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {rejectionBanner.topScores && rejectionBanner.topScores.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-rose-200 pt-3 sm:grid-cols-2">
                        {rejectionBanner.topScores.slice(0, 4).map((sc) => (
                          <div key={sc.friendly} className="text-[10px]">
                            <div className="mb-0.5 flex justify-between font-bold text-rose-900">
                              <span className="truncate">{sc.friendly}</span>
                              <span className="font-mono">{sc.score}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-rose-200/80">
                              <div
                                className={cn('h-full rounded-full', sc.group === 'not_vehicle' ? 'bg-rose-600' : 'bg-gold-600')}
                                style={{ width: `${Math.min(100, sc.score)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Automatic AI Surveyor Findings Summary (Read-Only — ZERO User Checkboxes!) */}
                {uploadedPhotos.length > 0 && (
                  <div className="surface-card rounded-2xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-gold-800">
                          <Sparkles className="h-4 w-4 text-gold-600" />
                          AI Auto-Detected Inspection Findings
                        </h3>
                        <p className="text-[11px] text-[#6B6152]">
                          Automatically scanned from your verified photos — no manual checklist needed.
                        </p>
                      </div>
                      <span className="rounded-full bg-gold-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-gold-800">
                        {uploadedPhotos[0].aiEngine === 'gemini_vision' ? 'Gemini Vision' : 'CLIP AI Vision'}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {activeAutoFindings.length > 0 ? (
                        activeAutoFindings.map((f) => (
                          <span
                            key={f.key}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-800"
                          >
                            <AlertTriangle className="h-3 w-3 text-rose-600" />
                            {f.zone}: {f.label}
                          </span>
                        ))
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          No critical airbag, leak, or flood hazards automatically detected in uploaded photos.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Visible Plate Anti-Spam Cross-Check */}
                <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div className="min-w-0 flex-1">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-onyx-900">
                      <ShieldCheck className="h-4 w-4 text-gold-600" />
                      Visible Number Plate Check (Anti-Spam)
                    </label>
                    <p className="text-[11px] text-[#6B6152]">
                      Registered plate: <span className="font-mono font-bold text-onyx-900">{activeVehicle.plateNumber}</span>. Wrong or invalid plates automatically trigger a SPAM ALERT.
                    </p>
                  </div>
                  <input
                    value={detectedPlateInput}
                    onChange={(e) => setDetectedPlateInput(formatPlate(e.target.value))}
                    placeholder={activeVehicle.plateNumber}
                    className="app-input w-full rounded-xl px-3.5 py-2 font-mono text-xs font-bold uppercase sm:w-52"
                  />
                </div>

                {/* Marked Damage Pinpoint Overlay Directly on Uploaded Photo */}
                {activePhotoForBox && (
                  <div className="panel-card overflow-hidden rounded-2xl p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-onyx-900">
                          AI Damage Pinpoint Overlay — {(activePhotoForBox.inspectionZone || 'exterior').replace('_', ' ').toUpperCase()}
                        </p>
                        <p className="font-mono text-[10px] text-[#6B6152]">
                          {activePhotoForBox.aiDetectedSummary || `Hash #${activePhotoForBox.dHash.slice(0, 12)}`}
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setElaSplit(50);
                          setLightboxPhoto(activePhotoForBox);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-[#DDD0B5] bg-white px-2.5 py-1 text-[11px] font-bold text-onyx-900 hover:bg-gold-100"
                      >
                        <Eye className="h-3.5 w-3.5 text-gold-600" /> Inspect ELA
                      </button>
                    </div>
                    <div className="relative h-64 overflow-hidden rounded-xl bg-onyx-950 sm:h-80">
                      <img
                        src={activePhotoForBox.previewDataUrl || activePhotoForBox.url}
                        alt="Marked Damage"
                        className="h-full w-full object-contain"
                      />
                      {activePhotoForBox.safetyStage?.hotspots.map((hs, idx) => {
                        const isSel = selectedHotspotId === hs.id;
                        return (
                          <button
                            key={hs.id}
                            type="button"
                            onClick={() => setSelectedHotspotId(isSel ? null : hs.id)}
                            style={{ left: `${hs.x}%`, top: `${hs.y}%`, width: `${hs.w}%`, height: `${hs.h}%` }}
                            className={cn(
                              'absolute cursor-pointer rounded-lg border-2 text-left transition',
                              isSel && 'z-20 ring-4 ring-white/80',
                              hs.severity === 'severe'
                                ? 'border-rose-500 bg-rose-500/20 hover:bg-rose-500/30'
                                : hs.severity === 'moderate'
                                ? 'border-amber-400 bg-amber-400/20 hover:bg-amber-400/30'
                                : 'border-emerald-400 bg-emerald-400/15 hover:bg-emerald-400/25'
                            )}
                          >
                            <span
                              className={cn(
                                'absolute -top-5 left-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-white shadow',
                                hs.severity === 'severe' ? 'bg-rose-600' : hs.severity === 'moderate' ? 'bg-amber-600' : 'bg-emerald-600'
                              )}
                            >
                              #{idx + 1} {hs.severity.toUpperCase()} · {formatINR(hs.estimatedInr)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {selectedHotspot && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold-300 bg-[#FCF9F2] px-3.5 py-2 text-xs">
                        <div>
                          <span className="font-bold text-onyx-900">{selectedHotspot.label}</span>
                          <span className="ml-2 text-[11px] text-[#6B6152]">
                            Severity: <strong className="uppercase">{selectedHotspot.severity}</strong> · Pixel Anomaly {selectedHotspot.score}/100
                          </span>
                        </div>
                        <span className="font-mono font-extrabold text-gold-800">{formatINR(selectedHotspot.estimatedInr)}</span>
                      </div>
                    )}
                    {activePhotoForBox.aiTopScores && activePhotoForBox.aiTopScores.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#EFE7D5] pt-3 sm:grid-cols-4">
                        {activePhotoForBox.aiTopScores.slice(0, 4).map((sc) => (
                          <div key={sc.friendly} className="text-[10px]">
                            <div className="mb-0.5 flex justify-between font-semibold text-[#5C5346]">
                              <span className="truncate">{sc.friendly}</span>
                              <span className="font-mono font-bold text-onyx-900">{sc.score}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFE7D5]">
                              <div
                                className={cn('h-full rounded-full', sc.group === 'not_vehicle' ? 'bg-rose-400' : 'bg-emerald-600')}
                                style={{ width: `${Math.min(100, sc.score)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Uploaded Evidence Thumbnails */}
                {uploadedPhotos.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {uploadedPhotos.map((p) => {
                      const st = p.safetyStage;
                      return (
                        <div
                          key={p.id}
                          onClick={() => setActiveStagePhotoId(p.id)}
                          className={cn(
                            'surface-card relative cursor-pointer overflow-hidden rounded-xl',
                            activeStagePhotoId === p.id && 'ring-2 ring-gold-500'
                          )}
                        >
                          <img src={p.previewDataUrl || p.url} alt={p.angle} className="h-24 w-full object-cover" />
                          {st && (
                            <span
                              className={cn(
                                'absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase text-white',
                                st.colorTone === 'red' ? 'bg-rose-600' : st.colorTone === 'yellow' ? 'bg-amber-500' : 'bg-emerald-600'
                              )}
                            >
                              {(p.inspectionZone || 'ext').slice(0, 3)} · {p.aiConfidence ?? 90}%
                            </span>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setUploadedPhotos((prev) => prev.filter((x) => x.id !== p.id));
                            }}
                            className="absolute right-1.5 top-1.5 rounded bg-white/90 p-1 text-rose-600"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <div className="p-2 text-[10px]">
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-onyx-900">{st ? formatINR(st.exactEstCostInr) : '—'}</span>
                              <span className="font-mono text-[9px] text-[#6B6152]">ELA {p.elaScore}</span>
                            </div>
                            <p className="truncate text-[#6B6152]">{st?.hotspots.length || 0} spot(s) marked</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {uploadedPhotos.length > 0 && (
                  <SafetyStagesCard
                    photos={uploadedPhotos}
                    activePhotoId={activeStagePhotoId}
                    onSelectPhoto={setActiveStagePhotoId}
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    onClick={() => setManualPartOpen(true)}
                    className="flex items-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white px-4 py-2.5 text-xs font-bold text-onyx-900"
                  >
                    <Plus className="h-4 w-4" /> Log Part Manually
                  </button>
                  <button
                    onClick={handleRunFullSurvey}
                    disabled={analyzing || Boolean(validatingMsg) || !uploadedPhotos.length}
                    className="gold-gradient flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white disabled:opacity-40"
                  >
                    <Sparkles className="h-4 w-4" />
                    {analyzing ? analyzeStage : 'Check Authenticity, Safety & Cost'}
                  </button>
                </div>

                {/* 6-Layer Anti-Spam Audit Breakdown */}
                {authenticity && (
                  <div
                    className={cn(
                      'rounded-2xl border p-4',
                      authenticity.verdict === 'verified' ? 'border-emerald-300 bg-emerald-50' : authenticity.verdict === 'flagged_spam' ? 'border-rose-400 bg-rose-50' : 'border-amber-300 bg-amber-50'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        {isLockedSpam ? <Lock className="mt-0.5 h-5 w-5 text-rose-600" /> : <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-600" />}
                        <div>
                          <p className="text-xs font-extrabold uppercase text-onyx-900">{authenticity.verdict.replace('_', ' ')} · Trust {authenticity.overallScore}%</p>
                          <p className="mt-0.5 text-xs text-[#4A4135]">{authenticity.summary}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => downloadClaimPdf(buildReportRecord('AUDIT'), profile)}
                        className="shrink-0 rounded-lg bg-onyx-900 px-3 py-1.5 text-[11px] font-bold text-gold-200"
                      >
                        PDF
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {authenticity.checks.map((ck) => (
                        <div key={ck.id} className="rounded-xl border border-black/10 bg-white/90 p-2.5 text-[11px]">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-bold text-onyx-900">{ck.label}</span>
                            <span
                              className={cn(
                                'shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase text-white',
                                ck.status === 'pass' ? 'bg-emerald-600' : ck.status === 'fail' ? 'bg-rose-600' : 'bg-amber-500'
                              )}
                            >
                              {ck.status} {ck.score}%
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#5C5346]">{ck.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= STEP 2: SAFETY + 3D + MARKED PHOTOS + ZONE COST BREAKDOWN ================= */}
            {step === 2 && (
              <div className="space-y-4">
                <SafetyStagesCard
                  photos={uploadedPhotos}
                  activePhotoId={activeStagePhotoId}
                  onSelectPhoto={setActiveStagePhotoId}
                  overrideStage={
                    safetyAssessment
                      ? {
                          stage: safetyAssessment.stageLevel ?? 1,
                          colorTone: safetyAssessment.colorTone,
                          score: safetyAssessment.score,
                          headline: safetyAssessment.headline,
                          maxSpeedKmh: safetyAssessment.maxRecommendedSpeedKmh,
                          towingRecommended: safetyAssessment.towingRecommended,
                        }
                      : null
                  }
                />

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="surface-card rounded-xl p-3"><p className="text-[10px] font-bold uppercase text-[#8C7E68]">Exterior</p><p className="font-mono text-base font-extrabold text-onyx-900">{formatINR(costBreakdown.exteriorTotalInr)}</p></div>
                  <div className="surface-card rounded-xl p-3"><p className="text-[10px] font-bold uppercase text-[#8C7E68]">Interior & Airbags</p><p className="font-mono text-base font-extrabold text-onyx-900">{formatINR(costBreakdown.interiorTotalInr)}</p></div>
                  <div className="surface-card rounded-xl p-3"><p className="text-[10px] font-bold uppercase text-[#8C7E68]">Engine Bay / EV</p><p className="font-mono text-base font-extrabold text-onyx-900">{formatINR(costBreakdown.engineBayTotalInr)}</p></div>
                  <div className="surface-card rounded-xl p-3"><p className="text-[10px] font-bold uppercase text-[#8C7E68]">Underbody + 5% Res.</p><p className="font-mono text-base font-extrabold text-onyx-900">{formatINR(costBreakdown.underbodyTotalInr + costBreakdown.hiddenContingencyInr)}</p></div>
                </div>

                {/* Reference Screenshot Layout: Left Parts Overview Rail + Center 3D Studio Showroom */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Left Parts Overview Zone Rail (with red count badges) */}
                  <div className="max-h-[380px] overflow-y-auto rounded-2xl border border-[#EAE1CC] bg-[#FCF9F2] p-2.5 lg:col-span-4">
                    <button
                      onClick={() => {
                        setZoneRailFilter('all');
                        setSelectedPartId(null);
                      }}
                      className={cn(
                        'mb-1.5 flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition',
                        zoneRailFilter === 'all'
                          ? 'gold-gradient text-white shadow-sm'
                          : 'text-onyx-900 hover:bg-gold-100'
                      )}
                    >
                      <span>Parts overview</span>
                      <span
                        className={cn(
                          'flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold',
                          activeDamageList.length > 0 ? 'bg-rose-500 text-white' : 'bg-emerald-600 text-white'
                        )}
                      >
                        {activeDamageList.length}
                      </span>
                    </button>

                    {/* Interior, Engine Bay & Underbody Special Zones */}
                    {[
                      { id: 'interior', label: 'Interior & Cabin' },
                      { id: 'engine_bay', label: 'Engine Bay / Motor' },
                      { id: 'underbody', label: 'Underbody / Chassis' },
                    ].map((sz) => {
                      const cnt = activeDamageList.filter((d) => d.inspectionZone === sz.id).length;
                      return (
                        <button
                          key={sz.id}
                          onClick={() => {
                            setZoneRailFilter(sz.id);
                            setSelectedPartId(null);
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                            zoneRailFilter === sz.id
                              ? 'bg-gold-100 font-bold text-onyx-900 ring-1 ring-gold-400'
                              : 'text-[#5C5346] hover:bg-ivory-200/80'
                          )}
                        >
                          <span className="truncate">{sz.label}</span>
                          {cnt > 0 && (
                            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                              {cnt}
                            </span>
                          )}
                        </button>
                      );
                    })}

                    <div className="my-1.5 h-px bg-[#EAE1CC]" />

                    {meta.parts.map((part) => {
                      const cnt = activeDamageList.filter((d) => d.partId === part.id).length;
                      return (
                        <button
                          key={part.id}
                          onClick={() => {
                            setZoneRailFilter(part.id);
                            setSelectedPartId(part.id);
                          }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition',
                            zoneRailFilter === part.id
                              ? 'bg-gold-100 font-bold text-onyx-900 ring-1 ring-gold-400'
                              : 'text-[#5C5346] hover:bg-ivory-200/80'
                          )}
                        >
                          <span className="truncate">{part.zoneGroup}</span>
                          {cnt > 0 && (
                            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                              {cnt}
                            </span>
                          )}
                        </button>
                      );
                    })}

                    <button
                      onClick={() => setManualPartOpen(true)}
                      className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-gold-400 bg-white py-2 text-[11px] font-bold text-gold-700 hover:bg-gold-100"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add damaged part
                    </button>
                  </div>

                  {/* Right 3D Studio Showroom */}
                  <div className="lg:col-span-8">
                    <Vehicle3DStage
                      vehicleType={activeVehicle.vehicleType}
                      vehicleColor={activeVehicle.color}
                      damageItems={damageItems}
                      selectedPartId={selectedPartId}
                      onSelectPart={(id) => {
                        setSelectedPartId(id);
                        setZoneRailFilter(id);
                      }}
                    />
                  </div>
                </div>

                {/* Clean Safe Banner when NO damage detected! */}
                {activeDamageList.length === 0 && uploadedPhotos.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-5 text-emerald-950">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
                      <div>
                        <h3 className="font-display text-lg font-bold">No Damage Detected — Safe to Drive!</h3>
                        <p className="text-xs text-emerald-800">
                          AI verified your vehicle photo(s) as intact with zero structural, interior, or mechanical damage. Estimated repair cost: <strong>₹0</strong>.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => authenticity && downloadClaimPdf(buildReportRecord('SAFE-CERT'), profile)}
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
                    >
                      <Download className="h-4 w-4" /> Download Safe Cert PDF
                    </button>
                  </div>
                )}

                {/* Zone Cost Donut */}
                {zoneDonutData.length > 0 && (
                  <div className="surface-card grid grid-cols-1 items-center gap-4 rounded-2xl p-4 sm:grid-cols-12">
                    <div className="h-36 sm:col-span-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={zoneDonutData} dataKey="value" innerRadius={34} outerRadius={56} paddingAngle={2}>
                            {zoneDonutData.map((d) => <Cell key={d.name} fill={d.color} />)}
                          </Pie>
                          <Tooltip formatter={(val: number) => formatINR(val)} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-1.5 text-xs sm:col-span-8">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-gold-700">Zone Cost Distribution</p>
                      {zoneDonutData.map((d) => (
                        <div key={d.name} className="flex justify-between">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.name}</span>
                          <span className="font-mono font-bold text-onyx-900">{formatINR(d.value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {uploadedPhotos.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold text-onyx-900">
                      Marked Evidence Photos — Damage Boxes & Deterministic ₹ Per Zone
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {uploadedPhotos.map((p) => {
                        const st = p.safetyStage;
                        return (
                          <div key={p.id} className="surface-card overflow-hidden rounded-2xl">
                            <div className="relative h-40 w-full bg-onyx-950">
                              <img src={p.previewDataUrl || p.url} alt={p.inspectionZone || 'damage'} className="h-full w-full object-contain" />
                              {st?.hotspots.map((hs, idx) => (
                                <div
                                  key={hs.id}
                                  style={{ left: `${hs.x}%`, top: `${hs.y}%`, width: `${hs.w}%`, height: `${hs.h}%` }}
                                  className={cn(
                                    'pointer-events-none absolute rounded border-2',
                                    hs.severity === 'severe' ? 'border-rose-500 bg-rose-500/20' : hs.severity === 'moderate' ? 'border-amber-400 bg-amber-400/20' : 'border-emerald-400 bg-emerald-400/15'
                                  )}
                                >
                                  <span className={cn('absolute -top-4 left-0 whitespace-nowrap rounded px-1 py-0.5 font-mono text-[8px] font-extrabold text-white', hs.severity === 'severe' ? 'bg-rose-600' : hs.severity === 'moderate' ? 'bg-amber-600' : 'bg-emerald-600')}>
                                    #{idx + 1} {formatINR(hs.estimatedInr)}
                                  </span>
                                </div>
                              ))}
                              {st && (
                                <span className={cn('absolute bottom-1.5 right-1.5 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase text-white', st.colorTone === 'red' ? 'bg-rose-600' : st.colorTone === 'yellow' ? 'bg-amber-500' : 'bg-emerald-600')}>
                                  {st.colorTone} · {(p.inspectionZone || 'exterior').replace('_', ' ')}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between px-3 py-2 text-[10px]">
                              <span className="font-mono text-[#6B6152]">#{p.dHash.slice(0, 8)}</span>
                              <span className="font-mono font-extrabold text-onyx-900">{st ? formatINR(st.exactEstCostInr) : '—'}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-onyx-900">
                      Parts Overview Cards ({filteredDamageCards.length})
                    </h3>
                    <button onClick={() => navigate('/parts')} className="flex items-center gap-1 text-xs font-bold text-gold-700 hover:underline">
                      <ShoppingCart className="h-3.5 w-3.5" /> Buy Spare Parts (3 photos each)
                    </button>
                  </div>
                  {filteredDamageCards.map((item) => (
                    <div key={item.id} className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-[#EAE1CC] bg-[#FCF9F2]">
                          {item.photoUrl ? (
                            <img src={item.photoUrl} alt={item.partName} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-gold-600">
                              <Wrench className="h-5 w-5" />
                            </div>
                          )}
                          <span
                            className={cn(
                              'absolute left-1 top-1 rounded px-1 py-0.5 text-[8px] font-extrabold uppercase text-white',
                              item.severity === 'severe' ? 'bg-rose-600' : item.severity === 'moderate' ? 'bg-amber-500' : 'bg-emerald-600'
                            )}
                          >
                            {item.severity}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-extrabold text-onyx-900">{item.partName}</p>
                            <span className="rounded bg-gold-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-gold-800">{item.inspectionZone.replace('_', ' ')}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6B6152]">
                            {item.damageTypes.length} damage ({item.damageTypes.join(', ')}) · {item.material}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px]">
                            <span className="font-mono font-extrabold text-onyx-900">{formatINR(item.subtotalInr)} <span className="font-sans font-normal text-[#8C7E68]">approx. cost</span></span>
                            <span className="flex items-center gap-1 text-[#6B6152]"><Clock className="h-3 w-3 text-gold-600" /> {item.repairDays}d</span>
                            <span className="uppercase text-[10px] font-bold text-gold-700">{item.selectedAction}</span>
                          </div>
                        </div>
                      </div>
                      <button onClick={() => setCustomizeItem(item)} className="flex items-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white px-3.5 py-2 text-[11px] font-bold text-onyx-900 hover:bg-gold-100">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-gold-600" /> Customize
                      </button>
                    </div>
                  ))}
                  {filteredDamageCards.length === 0 && (
                    <div className="surface-card rounded-2xl p-6 text-center text-xs font-medium text-[#6B6152]">
                      No damaged items in this selected zone. Click <strong>Parts overview</strong> to view all.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================= STEP 3: REALISTIC IRDAI CLAIM REPORT ================= */}
            {step === 3 && (
              <div className="space-y-4">
                {!hasBothSides && !isLockedSpam && (
                  <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 text-xs font-bold text-rose-900">
                    <div className="flex items-center gap-2 text-sm">
                      <ShieldAlert className="h-5 w-5 text-rose-600" />
                      Upload Both Exterior & Interior Photos Before Claiming!
                    </div>
                    <p className="mt-1 font-medium">
                      {exteriorCount === 0
                        ? 'Please upload at least 1 real Exterior / Damage photo.'
                        : 'Exterior photo alone is insufficient — upload at least 1 verified Interior photo (dashboard, steering, airbags, or seats) so AI automatically checks inside & outside.'}
                    </p>
                    <button onClick={() => setStep(1)} className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white">
                      Back to Upload Section
                    </button>
                  </div>
                )}

                {submittedClaim ? (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center">
                    <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-600" />
                    <h3 className="font-display text-2xl font-bold text-onyx-900">Claim {submittedClaim.id} Submitted!</h3>
                    <p className="mt-1 text-xs text-[#4A4135]">AI-verified Exterior & Interior claim packet recorded.</p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                      <button onClick={() => downloadClaimPdf(submittedClaim, profile)} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white">
                        <Download className="h-4 w-4" /> Download IRDAI PDF
                      </button>
                      <button onClick={() => shareOnWhatsApp(submittedClaim)} className="flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-white px-4 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50">
                        <Share2 className="h-4 w-4" /> WhatsApp Share
                      </button>
                      <button onClick={() => { navigator.clipboard?.writeText(submittedClaim.id); notify('Copied', `Claim ID ${submittedClaim.id} copied.`, 'info'); }} className="flex items-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white px-4 py-2.5 text-xs font-bold text-onyx-900">
                        <Copy className="h-4 w-4" /> Copy ID
                      </button>
                      <button onClick={() => navigate('/claims')} className="gold-gradient rounded-xl px-5 py-2.5 text-xs font-bold text-white">
                        Track Live Claim
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="surface-card rounded-2xl p-4 text-xs">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-gold-700">Indian Motor Tariff Settlement Math</p>
                      <div className="space-y-1.5">
                        <div className="flex justify-between"><span>Exterior Bodywork</span><span className="font-mono font-bold">{formatINR(costBreakdown.exteriorTotalInr)}</span></div>
                        <div className="flex justify-between"><span>Interior & Safety</span><span className="font-mono font-bold">{formatINR(costBreakdown.interiorTotalInr)}</span></div>
                        <div className="flex justify-between"><span>Engine Bay / Mechanical</span><span className="font-mono font-bold">{formatINR(costBreakdown.engineBayTotalInr)}</span></div>
                        <div className="flex justify-between"><span>Underbody + 5% Reserve</span><span className="font-mono font-bold">{formatINR(costBreakdown.underbodyTotalInr + costBreakdown.hiddenContingencyInr)}</span></div>
                        <div className="flex justify-between"><span>GST (18%)</span><span className="font-mono font-bold">{formatINR(costBreakdown.gstInr)}</span></div>
                        <div className="flex justify-between border-t border-[#EAE1CC] pt-1.5 font-extrabold"><span>Gross Estimate</span><span className="font-mono">{formatINR(costBreakdown.grossTotalInr)}</span></div>
                        <div className="flex justify-between text-rose-700"><span>IMT Depreciation</span><span className="font-mono">-{formatINR(costBreakdown.depreciationInr)}</span></div>
                        <div className="flex justify-between text-rose-700"><span>Compulsory Deductible</span><span className="font-mono">-{formatINR(costBreakdown.deductibleInr)}</span></div>
                        <div className="flex justify-between border-t border-[#EAE1CC] pt-1.5 text-sm font-extrabold text-emerald-700"><span>Insurer Payout</span><span className="font-mono">{formatINR(costBreakdown.insuranceCoversInr)}</span></div>
                        <div className="flex justify-between text-sm font-extrabold text-amber-700"><span>Your Share</span><span className="font-mono">{formatINR(costBreakdown.outOfPocketInr)}</span></div>
                      </div>
                    </div>

                    <div className="surface-card flex flex-col justify-between rounded-2xl p-4 text-xs">
                      <div className="space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-gold-700">Realistic IRDAI Claim Suggestions</p>
                        <ul className="space-y-1.5 text-[11px] text-[#4A4135]">
                          <li>• Keep <strong>RC Book, DL, Policy PDF, PUC</strong> & cancelled cheque ready.</li>
                          <li>• {costBreakdown.firRecommended ? <strong className="text-rose-700">FIR/CSR Recommended</strong> : 'FIR optional'} (estimate {costBreakdown.firRecommended ? '≥ ₹50,000' : '< ₹50,000'}).</li>
                          <li>• IDV Utilization: <strong>{costBreakdown.idvUtilizationPercent}%</strong> {costBreakdown.isTotalLossCandidate ? '(Constructive Total Loss eligible!)' : '(Repairable)'}.</li>
                          <li>• Depreciation Applied: {(costBreakdown.depreciationNotes || []).join(', ') || 'Zero-Dep'}.</li>
                          <li>• NCB Advisor: <strong>{costBreakdown.shouldClaimAdvice.replace('_', ' ').toUpperCase()}</strong> — {costBreakdown.shouldClaimReason}</li>
                        </ul>
                      </div>
                      <div className="mt-4 flex flex-col gap-2">
                        <div className="flex gap-2">
                          <button
                            onClick={() => authenticity && downloadClaimPdf(buildReportRecord('IRDAI-PREVIEW'), profile)}
                            disabled={!authenticity}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white py-2.5 text-xs font-bold text-onyx-900 disabled:opacity-40"
                          >
                            <Download className="h-4 w-4" /> Preview PDF
                          </button>
                          <button
                            onClick={() => window.print()}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white px-3.5 py-2.5 text-xs font-bold text-onyx-900 hover:bg-ivory-100"
                            title="Print report"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => authenticity && shareOnWhatsApp(buildReportRecord('IRDAI-PREVIEW'))}
                            disabled={!authenticity}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-700 disabled:opacity-40"
                            title="Share via WhatsApp"
                          >
                            <Share2 className="h-4 w-4" />
                          </button>
                        </div>
                        <button
                          onClick={handleSubmitClaim}
                          disabled={submitting || !authenticity || (!hasBothSides && !isLockedSpam)}
                          className="gold-gradient flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold text-white disabled:opacity-40"
                        >
                          <FilePlus2 className="h-4 w-4" />
                          {submitting ? 'Submitting…' : 'Submit Verified Claim'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar: General Information (Reference Screenshot Style in White & Gold!) */}
        <div className="space-y-4 xl:col-span-4">
          <div className="panel-card space-y-4 rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-onyx-900">General information</h2>
              <PlateBadge plate={activeVehicle.plateNumber} vehicleType={activeVehicle.vehicleType} />
            </div>

            <div className="flex justify-center rounded-2xl bg-[#FCF9F2] py-3 text-onyx-900">
              <VehicleWireframe type={activeVehicle.vehicleType} className="h-24 w-full max-w-[260px]" />
            </div>

            <div>
              <h3 className="text-base font-extrabold text-onyx-900">
                {activeVehicle.make} {activeVehicle.model}, {activeVehicle.year}
              </h3>
              <p className="text-[11px] uppercase tracking-wider text-[#6B6152]">
                {activeVehicle.variant} · {activeVehicle.odometerKm.toLocaleString('en-IN')} km · {activeVehicle.fuelType}
              </p>
            </div>

            {/* 4 Quick Dossier Tiles with Icons */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'driver' as const, label: 'Driver info', icon: User },
                { key: 'vehicle' as const, label: 'Car details', icon: CarFront },
                { key: 'accident' as const, label: 'Accident details', icon: MapPin },
                { key: 'history' as const, label: 'Accident history', icon: History },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    onClick={() => setInfoModal(t.key)}
                    className="surface-card flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[11px] font-bold text-onyx-900 hover:border-gold-400 hover:bg-gold-100"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-gold-600" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Uploaded Photos Compact 4x2 Thumbnail Grid */}
            <div className="border-t border-[#EFE7D5] pt-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-extrabold text-onyx-900">Uploaded photos ({uploadedPhotos.length})</span>
                {uploadedPhotos.length > 0 && (
                  <button onClick={() => setStep(1)} className="flex items-center text-[11px] font-bold text-gold-700 hover:underline">
                    View all <ChevronRight className="h-3 w-3" />
                  </button>
                )}
              </div>
              {uploadedPhotos.length > 0 ? (
                <div className="grid grid-cols-4 gap-1.5">
                  {uploadedPhotos.slice(0, 8).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setElaSplit(50);
                        setLightboxPhoto(p);
                      }}
                      className="group relative h-14 overflow-hidden rounded-lg border border-[#EAE1CC] bg-[#FCF9F2]"
                      title="Inspect photo & ELA"
                    >
                      <img src={p.previewDataUrl || p.url} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
                      <span
                        className={cn(
                          'absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full ring-1 ring-white',
                          p.safetyStage?.colorTone === 'red' ? 'bg-rose-500' : p.safetyStage?.colorTone === 'yellow' ? 'bg-amber-400' : 'bg-emerald-500'
                        )}
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-[#DFD1B4] bg-[#FCF9F2] py-3 text-center text-[11px] text-[#8C7E68]">
                  Upload photos in Step 1 to see thumbnails
                </p>
              )}
            </div>

            {/* Service Station Partners Live OSM Preview */}
            <div className="border-t border-[#EFE7D5] pt-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-extrabold text-onyx-900">Service station partners</span>
                <button onClick={() => navigate('/mechanics')} className="flex items-center text-[11px] font-bold text-gold-700 hover:underline">
                  View all <ChevronRight className="h-3 w-3" />
                </button>
              </div>
              <div className="space-y-2">
                {selectedMechanicForClaim && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 text-[11px]">
                    <p className="font-bold text-emerald-900">{selectedMechanicForClaim.name}</p>
                    <p className="truncate text-[10px] text-emerald-700">{selectedMechanicForClaim.address}</p>
                  </div>
                )}
                {nearbyGarages
                  .filter((g) => g.id !== selectedMechanicForClaim?.id)
                  .slice(0, 2)
                  .map((g) => (
                    <button
                      key={g.id}
                      onClick={() => navigate('/mechanics')}
                      className="surface-card flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left hover:border-gold-400"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-100 text-gold-700">
                        <Wrench className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-onyx-900">{g.name}</p>
                        <p className="truncate text-[10px] text-[#6B6152]">
                          {g.distanceKm ? `${g.distanceKm} km · ` : ''}{g.city}
                        </p>
                      </div>
                    </button>
                  ))}
                {!selectedMechanicForClaim && nearbyGarages.length === 0 && (
                  <button
                    onClick={() => navigate('/mechanics')}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-[#FCF9F2] py-2 text-[11px] font-bold text-onyx-900 hover:bg-gold-100"
                  >
                    <MapPin className="h-3.5 w-3.5 text-gold-600" /> Explore Live Garages (OSM)
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Signature Action Button (matching "Go to checkout" from reference screenshot) */}
            <button
              onClick={() => {
                if (step < 3) setStep(3);
                else if (authenticity) handleSubmitClaim();
              }}
              className="gold-gradient flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-md hover:brightness-105"
            >
              {step < 3 ? 'Proceed to Claim Report' : 'Submit Verified Claim'}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Live Watermarked Camera Modal */}
      <LiveCameraModal
        open={Boolean(cameraSlot)}
        angleLabel={cameraSlot === 'interior' ? 'INTERIOR CABIN ONLY' : 'EXTERIOR / DAMAGE'}
        plateNumber={activeVehicle.plateNumber}
        onClose={() => setCameraSlot(null)}
        onCapture={async (dataUrl) => {
          if (!cameraSlot) return;
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          await handleIngestPhoto(cameraSlot, blob, 'live_camera');
        }}
      />

      <CrashSiteModal open={crashModalOpen} initial={crashSite} onClose={() => setCrashModalOpen(false)} onSave={setCrashSite} />

      {customizeItem && (
        <CustomizePartModal item={customizeItem} onClose={() => setCustomizeItem(null)} onSave={applyCustomizeSave} />
      )}

      {manualPartOpen && (
        <ManualPartModal parts={meta.parts} onClose={() => setManualPartOpen(false)} onAdd={addManualPart} />
      )}

      {lightboxPhoto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-onyx-950/75 p-4 backdrop-blur-sm">
          <div className="panel-card w-full max-w-2xl overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-[#EAE1CC] px-4 py-3">
              <div>
                <p className="text-sm font-bold text-onyx-900">Forensic ELA Split-Comparison Inspector</p>
                <p className="font-mono text-[11px] text-[#6B6152]">
                  dHash: {lightboxPhoto.dHash} · ELA: {lightboxPhoto.elaScore}/100 · Drag slider to reveal tampering
                </p>
              </div>
              <button onClick={() => setLightboxPhoto(null)} className="rounded-lg p-1 text-[#6B6152] hover:bg-ivory-200"><X className="h-5 w-5" /></button>
            </div>
            <div className="relative h-[55vh] w-full select-none overflow-hidden bg-black">
              <img
                src={lightboxPhoto.previewDataUrl || lightboxPhoto.url}
                alt="Original"
                className="h-full w-full object-contain"
              />
              {lightboxPhoto.elaDataUrl && (
                <img
                  src={lightboxPhoto.elaDataUrl}
                  alt="ELA Tampering Heatmap"
                  style={{ clipPath: `inset(0 ${100 - elaSplit}% 0 0)` }}
                  className="absolute inset-0 h-full w-full object-contain"
                />
              )}
              {lightboxPhoto.elaDataUrl && (
                <>
                  <div
                    style={{ left: `${elaSplit}%` }}
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-gold-400 shadow-[0_0_8px_rgba(255,215,128,0.9)]"
                  />
                  <span className="pointer-events-none absolute left-3 top-3 rounded bg-black/70 px-2 py-0.5 text-[10px] font-bold text-gold-300">
                    ELA Heatmap
                  </span>
                  <span className="pointer-events-none absolute right-3 top-3 rounded bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                    Original
                  </span>
                </>
              )}
            </div>
            {lightboxPhoto.elaDataUrl && (
              <div className="flex items-center gap-3 border-t border-[#EAE1CC] bg-[#FCF9F2] px-4 py-3 text-[11px] font-bold text-[#5C5346]">
                <span>ELA</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={elaSplit}
                  onChange={(e) => setElaSplit(Number(e.target.value))}
                  className="flex-1 accent-[#B88A3B]"
                />
                <span>Original</span>
              </div>
            )}
          </div>
        </div>
      )}

      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-onyx-950/60 p-4 backdrop-blur-sm">
          <div className="panel-card w-full max-w-md rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold capitalize text-onyx-900">{infoModal} info</h3>
              <button onClick={() => setInfoModal(null)}><X className="h-4 w-4" /></button>
            </div>
            {infoModal === 'driver' && <div className="space-y-1.5 text-xs"><p><strong>Name:</strong> {profile?.displayName}</p><p><strong>Phone:</strong> {profile?.phone}</p><p><strong>DL No:</strong> {profile?.licenseNumber}</p><p><strong>City:</strong> {profile?.city}, {profile?.state}</p></div>}
            {infoModal === 'vehicle' && <div className="space-y-1.5 text-xs"><p><strong>Plate:</strong> {activeVehicle.plateNumber}</p><p><strong>Insurer:</strong> {activeVehicle.policy.insurer}</p><p><strong>Plan:</strong> {activeVehicle.policy.policyType} · NCB {activeVehicle.policy.ncbPercent}%</p><p><strong>IDV:</strong> {formatINR(activeVehicle.policy.idv)} · Till {formatDateShort(activeVehicle.policy.validTo)}</p></div>}
            {infoModal === 'accident' && <div className="space-y-1.5 text-xs">{crashSite ? <><p><strong>Address:</strong> {crashSite.address}</p><p><strong>Weather:</strong> {crashSite.weather}</p></> : <p className="text-[#6B6152]">No crash site pinned yet.</p>}</div>}
            {infoModal === 'history' && <div className="space-y-1.5 text-xs">{claims.length ? claims.slice(0, 4).map((c) => <div key={c.id} className="surface-card flex justify-between rounded-xl p-2"><span>{c.id}</span><span className="font-mono font-bold">{formatINR(c.costBreakdown.grossTotalInr)}</span></div>) : <p className="text-[#6B6152]">No past claims.</p>}</div>}
          </div>
        </div>
      )}
    </div>
  );
};

const CustomizePartModal: React.FC<{ item: DamagedPartItem; onClose: () => void; onSave: (v: { action: RepairAction; tier: PartTier; severity: Severity; isPreExisting: boolean }) => void }> = ({ item, onClose, onSave }) => {
  const [action, setAction] = useState<RepairAction>(item.selectedAction);
  const [tier, setTier] = useState<PartTier>(item.selectedTier);
  const [severity, setSeverity] = useState<Severity>(item.severity);
  const [isPreExisting, setIsPreExisting] = useState(Boolean(item.isPreExisting));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-onyx-950/60 p-4 backdrop-blur-sm">
      <div className="panel-card w-full max-w-md rounded-2xl p-5">
        <h3 className="text-base font-extrabold text-onyx-900">Edit: {item.partName}</h3>
        <div className="mt-4 space-y-3 text-xs">
          <select value={action} onChange={(e) => setAction(e.target.value as RepairAction)} className="app-input w-full rounded-xl px-3 py-2 text-sm"><option value="polish">Polish</option><option value="repair">Repair</option><option value="replace">Replace</option></select>
          <select value={tier} onChange={(e) => setTier(e.target.value as PartTier)} className="app-input w-full rounded-xl px-3 py-2 text-sm"><option value="oem">OEM Genuine</option><option value="aftermarket">Aftermarket</option><option value="refurbished">Refurbished</option></select>
          <select value={severity} onChange={(e) => setSeverity(e.target.value as Severity)} className="app-input w-full rounded-xl px-3 py-2 text-sm"><option value="minor">Minor</option><option value="moderate">Moderate</option><option value="severe">Severe</option></select>
          <label className="flex items-center gap-2"><input type="checkbox" checked={isPreExisting} onChange={(e) => setIsPreExisting(e.target.checked)} className="accent-rose-600" /> Exclude as pre-existing</label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-2 text-xs font-bold text-[#6B6152]">Cancel</button>
          <button onClick={() => onSave({ action, tier, severity, isPreExisting })} className="gold-gradient rounded-xl px-5 py-2 text-xs font-bold text-white">Save</button>
        </div>
      </div>
    </div>
  );
};

const ManualPartModal: React.FC<{ parts: ReturnType<typeof getVehicleMeta>['parts']; onClose: () => void; onAdd: (partId: string, sev: Severity, act: RepairAction, zone: InspectionZone) => void }> = ({ parts, onClose, onAdd }) => {
  const [partId, setPartId] = useState(parts[0]?.id || '');
  const [severity, setSeverity] = useState<Severity>('moderate');
  const [action, setAction] = useState<RepairAction>('repair');
  const [zone, setZone] = useState<InspectionZone>('exterior');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-onyx-950/60 p-4 backdrop-blur-sm">
      <div className="panel-card w-full max-w-md rounded-2xl p-5">
        <h3 className="text-base font-extrabold text-onyx-900">Add Inspection Item</h3>
        <div className="mt-4 space-y-3 text-xs">
          <select value={zone} onChange={(e) => setZone(e.target.value as InspectionZone)} className="app-input w-full rounded-xl px-3 py-2 text-sm">
            <option value="exterior">Exterior Body</option><option value="interior">Interior & Cabin</option><option value="engine_bay">Engine Bay</option><option value="underbody">Underbody</option>
          </select>
          <select value={partId} onChange={(e) => setPartId(e.target.value)} className="app-input w-full rounded-xl px-3 py-2 text-sm">{parts.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">
            <select value={severity} onChange={(e) => setSeverity(e.target.value as Severity)} className="app-input rounded-xl px-3 py-2 text-sm"><option value="minor">Minor</option><option value="moderate">Moderate</option><option value="severe">Severe</option></select>
            <select value={action} onChange={(e) => setAction(e.target.value as RepairAction)} className="app-input rounded-xl px-3 py-2 text-sm"><option value="polish">Polish</option><option value="repair">Repair</option><option value="replace">Replace</option></select>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-2 text-xs font-bold text-[#6B6152]">Cancel</button>
          <button onClick={() => onAdd(partId, severity, action, zone)} className="gold-gradient rounded-xl px-5 py-2 text-xs font-bold text-white">Add Item</button>
        </div>
      </div>
    </div>
  );
};
