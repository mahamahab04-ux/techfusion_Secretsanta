import type {
  DamagedPartItem,
  DetectedHotspotBox,
  ImageQualitySignal,
  InspectionZone,
  MaterialClass,
  PerImageSafetyResult,
  RepairAction,
  SafetyStageLevel,
  Severity,
  StoredPhoto,
  SurveyorInteriorChecklist,
  Vehicle,
} from '../types';
import { getVehicleMeta } from '../data/vehicleCatalog';

const CACHE_KEY = 'autoscan_deterministic_scan_cache_v1';

export const DEFAULT_INTERIOR_CHECKLIST: SurveyorInteriorChecklist = {
  airbagsDeployed: false,
  dashboardWarningLights: false,
  steeringOrAlignmentIssue: false,
  cabinGlassOrWaterIntrusion: false,
  seatbeltLockedOrDamaged: false,
  radiatorOrCoolantLeak: false,
  oilOrFuelLeak: false,
  engineMountsOrNoise: false,
  evBatteryWarningOrDent: false,
  underbodyOrAxleScrape: false,
  doorsOrWindowsJammed: false,
  surveyorNotes: '',
};

interface CachedScanResult {
  key: string;
  items: DamagedPartItem[];
  exactTotalInr: number;
}

function getCacheMap(): Record<string, CachedScanResult> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as Record<string, CachedScanResult>;
  } catch {
    return {};
  }
}

function saveCacheEntry(entry: CachedScanResult): void {
  try {
    const map = getCacheMap();
    map[entry.key] = entry;
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getMakePriceMultiplier(make: string): number {
  const m = make.toLowerCase();
  if (/(mercedes|bmw|audi|volvo|lexus|jaguar|land rover|porsche)/.test(m)) return 2.45;
  if (/(toyota|byd|skoda|volkswagen|mg|kia|mahindra|hyundai)/.test(m)) return 1.15;
  if (/(honda|tata ev|jeep)/.test(m)) return 1.1;
  if (/(bharatbenz|ashok leyland|tata motors|eicher)/.test(m)) return 1.05;
  return 0.96; // Maruti, Hero, Bajaj, TVS, Piaggio, Tata passenger value tier
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = src;
  });
}

function deterministicHashInt(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Spatial 6x4 Grid Damage Locator:
 * Measures real per-cell Sobel edge density, dark crease/void contrast,
 * saturation drop (bare metal / scratch primer), and rust/warning hues directly
 * from the uploaded image pixels. 100% deterministic — same image = identical boxes & prices!
 */
export async function detectImageHotspotsAndStage(params: {
  dataUrl: string;
  dHash: string;
  zone: InspectionZone;
  vehicle: Vehicle;
  signal: ImageQualitySignal;
  elaScore: number;
  aiDamageHint?: 'none' | 'minor' | 'moderate' | 'severe';
}): Promise<PerImageSafetyResult> {
  const { dataUrl, dHash, zone, vehicle, signal, elaScore, aiDamageHint } = params;
  const cols = 6;
  const rows = 4;
  const cellScores: Array<{ c: number; r: number; edge: number; dark: number; satDrop: number; rust: number; score: number }> = [];

  try {
    const img = await loadImage(dataUrl);
    const w = 240;
    const h = 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const lum = new Float32Array(w * h);
      const sat = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const r = px[i * 4];
        const g = px[i * 4 + 1];
        const b = px[i * 4 + 2];
        lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        sat[i] = mx > 0 ? (mx - mn) / mx : 0;
      }

      const cw = Math.floor(w / cols);
      const ch = Math.floor(h / rows);

      // Global baseline luminance and saturation for anomaly contrast
      let gLum = 0;
      let gSat = 0;
      for (let i = 0; i < w * h; i++) {
        gLum += lum[i];
        gSat += sat[i];
      }
      gLum /= w * h;
      gSat /= w * h;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          let strongEdges = 0;
          let darkCnt = 0;
          let satLow = 0;
          let rustCnt = 0;
          let sumL = 0;
          let cnt = 0;
          for (let y = r * ch + 1; y < Math.min(h - 1, (r + 1) * ch - 1); y++) {
            for (let x = c * cw + 1; x < Math.min(w - 1, (c + 1) * cw - 1); x++) {
              const idx = y * w + x;
              const gx = Math.abs(lum[idx + 1] - lum[idx - 1]);
              const gy = Math.abs(lum[idx + w] - lum[idx - w]);
              if (gx + gy > 44) strongEdges++;
              if (lum[idx] < Math.max(38, gLum * 0.42)) darkCnt++;
              if (sat[idx] < gSat * 0.55) satLow++;
              const red = px[idx * 4];
              const grn = px[idx * 4 + 1];
              const blu = px[idx * 4 + 2];
              if (red > 115 && red > grn * 1.4 && red > blu * 1.55) rustCnt++;
              sumL += lum[idx];
              cnt++;
            }
          }
          const edge = Math.min(100, Math.round((strongEdges / Math.max(cnt, 1)) * 310));
          const dark = Math.min(100, Math.round((darkCnt / Math.max(cnt, 1)) * 220));
          const satDrop = Math.min(100, Math.round((satLow / Math.max(cnt, 1)) * 110));
          const rust = Math.min(100, Math.round((rustCnt / Math.max(cnt, 1)) * 260));
          const meanL = sumL / Math.max(cnt, 1);
          const lumDev = Math.min(30, Math.round(Math.abs(meanL - gLum) * 0.35));

          // Slightly prefer central body area over extreme sky corners
          const centerWeight = r === 0 && (c === 0 || c === cols - 1) ? 0.65 : r === rows - 1 ? 0.92 : 1.08;
          const score = Math.min(
            100,
            Math.round((edge * 0.46 + dark * 0.3 + rust * 0.14 + satDrop * 0.1 + lumDev * 0.2) * centerWeight)
          );
          cellScores.push({ c, r, edge, dark, satDrop, rust, score });
        }
      }
    }
  } catch {
    // fallback handled below
  }

  const meta = getVehicleMeta(vehicle.vehicleType);
  const makeMult = getMakePriceMultiplier(vehicle.make);
  const zoneMult = zone === 'engine_bay' ? 1.45 : zone === 'interior' ? 1.25 : zone === 'underbody' ? 1.15 : 1.0;

  // Deterministic ranking of real image regions (non-overlapping top 2..4 cells)
  const ranked = [...cellScores].sort((a, b) => b.score - a.score || a.r - b.r || a.c - b.c);
  const picked: typeof cellScores = [];
  const maxBoxes =
    aiDamageHint === 'none'
      ? 0
      : aiDamageHint === 'severe'
      ? 4
      : aiDamageHint === 'minor'
      ? 1
      : signal.edgeDensity > 54
      ? 4
      : signal.edgeDensity > 30
      ? 3
      : 2;
  for (const cell of ranked) {
    if (picked.length >= maxBoxes) break;
    const tooClose = picked.some((p) => Math.abs(p.c - cell.c) + Math.abs(p.r - cell.r) <= 1);
    if (!tooClose && cell.score >= 22) picked.push(cell);
  }
  if (maxBoxes > 0 && !picked.length && ranked.length) picked.push(ranked[0]);

  const zoneLabelsByType: Record<InspectionZone, string[]> = {
    exterior: meta.parts.map((p) => p.label),
    interior: ['Airbag / Steering Module', 'Dashboard & Cluster', 'Front Cabin Glass / Trim', 'Seatbelt & Door Trim'],
    engine_bay: ['Radiator & Condenser Core', 'Engine Mounts / Bay Harness', 'Coolant / Hose Line', 'Battery / ECU Housing'],
    underbody: ['Lower Arm / Suspension', 'Oil Sump / Floor Pan', 'Exhaust Pipe / Catalytic', 'HV Battery / Chassis Rail'],
  };

  const labelPool = zoneLabelsByType[zone];
  const baseSeed = deterministicHashInt(`${dHash}|${zone}|${vehicle.vehicleType}`);

  const hotspots: DetectedHotspotBox[] = picked.map((cell, idx) => {
    const severity: Severity =
      aiDamageHint === 'severe'
        ? idx === 0
          ? 'severe'
          : cell.score >= 42
          ? 'severe'
          : 'moderate'
        : aiDamageHint === 'minor'
        ? 'minor'
        : cell.score >= 60
        ? 'severe'
        : cell.score >= 38
        ? 'moderate'
        : 'minor';
    const basePart =
      zone === 'engine_bay'
        ? 14500
        : zone === 'interior'
        ? 16800
        : zone === 'underbody'
        ? 12200
        : meta.parts[(baseSeed + cell.c * 3 + cell.r * 5) % meta.parts.length].basePartPriceInr;
    const sevFactor = severity === 'severe' ? 1.0 : severity === 'moderate' ? 0.56 : 0.24;
    // Rounded cleanly to nearest ₹50 — 100% deterministic from cell score + vehicle pricing!
    const exactInr = Math.max(
      1200,
      Math.round((basePart * sevFactor * makeMult * (0.88 + (cell.score % 25) / 100)) / 50) * 50
    );

    const x = Math.max(4, Math.min(72, Math.round((cell.c / cols) * 100) - 2));
    const y = Math.max(6, Math.min(68, Math.round((cell.r / rows) * 100) - 2));
    const w = Math.min(30, 100 - x - 3);
    const h = Math.min(30, 100 - y - 3);

    return {
      id: `hs-${dHash.slice(0, 6)}-${cell.r}${cell.c}`,
      x,
      y,
      w: Math.max(16, w),
      h: Math.max(18, h),
      score: cell.score,
      severity,
      label: labelPool[(baseSeed + idx * 2 + cell.c) % labelPool.length],
      estimatedInr: exactInr,
    };
  });

  const exactEstCostInr = Math.round(
    (hotspots.reduce((s, h) => s + h.estimatedInr, 0) * zoneMult) / 50
  ) * 50;

  const avgHotspot = Math.round(
    hotspots.reduce((s, h) => s + h.score, 0) / Math.max(hotspots.length, 1)
  );
  const peakHotspot = Math.max(...hotspots.map((h) => h.score), 0);

  // Deterministic Severity -> Red / Yellow / Green Traffic-Light Safety Score
  const riskIndex =
    aiDamageHint === 'none'
      ? 4
      : aiDamageHint === 'severe'
      ? Math.max(66, Math.min(94, Math.round(peakHotspot * 0.45 + avgHotspot * 0.35 + 24)))
      : aiDamageHint === 'minor'
      ? Math.min(24, Math.round(peakHotspot * 0.25 + 6))
      : Math.round(
          Math.min(
            100,
            peakHotspot * 0.45 +
              avgHotspot * 0.35 +
              signal.edgeDensity * 0.12 +
              signal.darkFractureRatio * 0.08 +
              (zone === 'engine_bay' || zone === 'underbody' ? 8 : 0)
          )
        );
  const safetyScore = Math.max(6, Math.min(98, 100 - riskIndex));

  let stage: SafetyStageLevel = 1;
  let label = aiDamageHint === 'none' ? 'Stage 1 · Safe (No Damage Detected)' : 'Stage 1 · Safe (Okay to Drive)';
  let shortLabel = aiDamageHint === 'none' ? 'No Damage' : 'Okay';
  let status: PerImageSafetyResult['status'] = 'safe';
  let colorTone: PerImageSafetyResult['colorTone'] = 'green';
  let verdictText =
    aiDamageHint === 'none'
      ? 'SAFE — NO DAMAGE DETECTED. Vehicle appears intact and okay to drive!'
      : 'It is OKAY to drive — minor cosmetic damage detected.';
  let maxSpeedKmh = aiDamageHint === 'none' ? 100 : 75;
  let towingRequired = false;

  if (safetyScore < 38 || (peakHotspot >= 70 && zone !== 'exterior')) {
    stage = 4;
    label = 'Stage 4 · Critical (Highly Risky)';
    shortLabel = 'High Risk';
    status = 'unsafe_tow';
    colorTone = 'red';
    verdictText = 'IT IS HIGHLY RISKY TO DRIVE — DO NOT DRIVE! Request towing immediately.';
    maxSpeedKmh = 0;
    towingRequired = true;
  } else if (safetyScore < 56) {
    stage = 3;
    label = 'Stage 3 · High Risk (Restricted)';
    shortLabel = 'High Risk';
    status = 'unsafe_tow';
    colorTone = 'red';
    verdictText = 'IT IS HIGHLY RISKY TO DRIVE — restrict to emergency tow or nearest workshop only.';
    maxSpeedKmh = 20;
    towingRequired = true;
  } else if (safetyScore < 74) {
    stage = 2;
    label = 'Stage 2 · Moderate Caution';
    shortLabel = 'Moderate';
    status = 'caution';
    colorTone = 'yellow';
    verdictText = 'IT IS MODERATE — drive with caution in daylight under 40 km/h.';
    maxSpeedKmh = 40;
    towingRequired = false;
  }

  const drivers: string[] = [
    aiDamageHint === 'none'
      ? `Zone inspected: ${zone.replace('_', ' ').toUpperCase()} · No significant damage detected`
      : `Zone inspected: ${zone.replace('_', ' ').toUpperCase()} · ${hotspots.length} damage spot(s) marked`,
    `Peak anomaly intensity: ${peakHotspot}/100 (Edge ${signal.edgeDensity}/100 · Shadow ${signal.darkFractureRatio}/100)`,
    `Deterministic fingerprint: #${dHash.slice(0, 10)} (re-uploading gives exact same ₹${exactEstCostInr.toLocaleString('en-IN')})`,
  ];
  if (signal.redRustRatio >= 28) drivers.push(`Elevated rust/oxidation cue (${signal.redRustRatio}/100) — check pre-existing age`);
  if (elaScore >= 60) drivers.push(`Pixel compression anomaly (ELA ${elaScore}/100) — verify originality`);

  return {
    stage,
    label,
    shortLabel,
    status,
    colorTone,
    verdictText,
    score: safetyScore,
    maxSpeedKmh,
    towingRequired,
    estMinCostInr: exactEstCostInr === 0 ? 0 : Math.max(500, Math.round((exactEstCostInr * 0.88) / 100) * 100),
    estMaxCostInr: exactEstCostInr === 0 ? 0 : Math.round((exactEstCostInr * 1.12) / 100) * 100,
    exactEstCostInr,
    summary: verdictText,
    drivers,
    hotspots,
  };
}

/**
 * Builds deterministic itemized exterior + interior + engine + underbody damage line items
 * mimicking a human IRDAI insurance surveyor checking both INSIDE and OUTSIDE!
 * Re-scanning the exact same photo hashes ALWAYS returns the EXACT SAME ₹ rupee prices.
 */
export function buildDeterministicSurveyorEstimate(params: {
  vehicle: Vehicle;
  photos: StoredPhoto[];
  checklist: SurveyorInteriorChecklist;
}): DamagedPartItem[] {
  const { vehicle, photos, checklist } = params;
  const meta = getVehicleMeta(vehicle.vehicleType);
  const makeMult = getMakePriceMultiplier(vehicle.make);

  const hashCombo = [...photos]
    .map((p) => `${p.inspectionZone || 'exterior'}:${p.dHash}`)
    .sort()
    .join('|');
  const checkSig = JSON.stringify(checklist);
  const cacheKey = `${vehicle.vehicleType}|${vehicle.make}|${vehicle.year}|${hashCombo}|${checkSig}`;
  const cached = getCacheMap()[cacheKey];
  if (cached) return cached.items;

  const items: DamagedPartItem[] = [];
  const usedKeys = new Set<string>();

  // 1) Derive line items directly from EVERY uploaded photo's marked hotspot boxes (exterior + interior + engine + underbody!)
  for (const photo of photos) {
    const zone: InspectionZone = photo.inspectionZone || 'exterior';
    const stage = photo.safetyStage;
    if (!stage) continue;

    for (const hs of stage.hotspots) {
      const partSeed = deterministicHashInt(`${photo.dHash}|${hs.id}|${zone}`);
      const def = meta.parts[partSeed % meta.parts.length];
      const uniqueKey = `${zone}-${hs.label}`;
      if (usedKeys.has(uniqueKey)) continue;
      usedKeys.add(uniqueKey);

      const material: MaterialClass =
        zone === 'interior'
          ? 'electronic'
          : zone === 'engine_bay'
          ? 'metal'
          : zone === 'underbody'
          ? 'metal'
          : def.material || inferMaterial(def.id);

      const action: RepairAction =
        hs.severity === 'severe' ? 'replace' : hs.severity === 'minor' ? 'polish' : 'repair';
      const partCostInr = action === 'polish' ? 0 : hs.estimatedInr;
      const laborCostInr = Math.round(
        ((zone === 'engine_bay' ? 3200 : zone === 'interior' ? 2800 : 1900) *
          makeMult *
          (hs.severity === 'severe' ? 1.25 : hs.severity === 'minor' ? 0.55 : 0.9)) /
          50
      ) * 50;
      const paintCostInr =
        zone === 'exterior' && action !== 'polish'
          ? Math.round((2400 * makeMult * (hs.severity === 'severe' ? 1.2 : 0.8)) / 50) * 50
          : 0;

      items.push({
        id: `dmg-${photo.id.slice(-5)}-${hs.id.slice(-4)}`,
        partId: zone === 'exterior' ? def.id : `${zone}_${hs.id.slice(-3)}`,
        partName: hs.label,
        zoneGroup:
          zone === 'exterior'
            ? def.zoneGroup
            : zone === 'interior'
            ? 'Interior & Cabin'
            : zone === 'engine_bay'
            ? 'Engine Bay'
            : 'Underbody / Chassis',
        inspectionZone: zone,
        material,
        damageTypes:
          hs.severity === 'severe'
            ? ['deformation', 'fracture', 'crack']
            : hs.severity === 'moderate'
            ? ['dent', 'scratches']
            : ['surface scuff'],
        severity: hs.severity,
        confidence: Math.min(97, Math.max(76, 74 + Math.round(hs.score * 0.23))),
        recommendedAction: action,
        selectedAction: action,
        selectedTier: 'oem',
        partCostInr,
        laborCostInr,
        paintCostInr,
        subtotalInr: partCostInr + laborCostInr + paintCostInr,
        repairDays: hs.severity === 'severe' ? 5 : hs.severity === 'moderate' ? 3 : 1,
        description: `Marked on ${zone.replace('_', ' ')} photo #${photo.dHash.slice(0, 8)} (anomaly ${hs.score}/100).`,
        photoUrl: photo.previewDataUrl || photo.url,
        photoId: photo.id,
        isPreExisting: (photo.qualitySignal?.redRustRatio || 0) > 48 && hs.severity === 'minor',
        box: { x: hs.x, y: hs.y, w: hs.w, h: hs.h },
      });
    }
  }

  // 2) Add REAL Human-Surveyor Interior / Engine / Mechanical Checklist Findings!
  const addChecklistItem = (
    enabled: boolean,
    partId: string,
    partName: string,
    zone: InspectionZone,
    material: MaterialClass,
    basePart: number,
    baseLabor: number,
    severity: Severity,
    days: number,
    desc: string
  ) => {
    if (!enabled) return;
    const pCost = Math.round((basePart * makeMult) / 50) * 50;
    const lCost = Math.round((baseLabor * makeMult) / 50) * 50;
    items.push({
      id: `chk-${partId}`,
      partId,
      partName,
      zoneGroup: zone === 'interior' ? 'Interior & Cabin' : zone === 'engine_bay' ? 'Engine Bay' : 'Underbody / Chassis',
      inspectionZone: zone,
      material,
      damageTypes: ['internal inspection finding'],
      severity,
      confidence: 100,
      recommendedAction: 'replace',
      selectedAction: 'replace',
      selectedTier: 'oem',
      partCostInr: pCost,
      laborCostInr: lCost,
      paintCostInr: 0,
      subtotalInr: pCost + lCost,
      repairDays: days,
      description: desc,
    });
  };

  addChecklistItem(
    checklist.airbagsDeployed,
    'airbag_system',
    'SRS Airbags, Clockspring & Module Reset',
    'interior',
    'electronic',
    vehicle.vehicleType === 'lorry' ? 42000 : vehicle.vehicleType === 'bike' || vehicle.vehicleType === 'auto' ? 0 : 48000,
    8500,
    'severe',
    7,
    'Deployed airbags require module replacement, dashboard trim & SRS recalibration (Human Surveyor Priority).'
  );
  addChecklistItem(
    checklist.dashboardWarningLights,
    'ecu_diagnostics',
    'OBD-II Fault Diagnostics & Sensor Harness',
    'interior',
    'electronic',
    6500,
    2400,
    'moderate',
    2,
    'Check-Engine / ABS / SRS warning light active — sensor wiring scan required.'
  );
  addChecklistItem(
    checklist.steeringOrAlignmentIssue,
    'steering_rack',
    'Steering Column / Tie-Rod & 4-Wheel Alignment',
    'underbody',
    'metal',
    14200,
    3800,
    'severe',
    4,
    'Steering pull or vibration indicates suspension arm or tie-rod bend.'
  );
  addChecklistItem(
    checklist.cabinGlassOrWaterIntrusion,
    'cabin_glass_trim',
    'Cabin Glass Cleanup, Sealant & Carpet Dry',
    'interior',
    'glass',
    5200,
    2600,
    'moderate',
    3,
    'Interior glass shards or moisture ingress inside cabin/electronics.'
  );
  addChecklistItem(
    checklist.seatbeltLockedOrDamaged,
    'seatbelt_pretensioner',
    'Seatbelt Pretensioner Assembly',
    'interior',
    'rubber',
    7800,
    1800,
    'severe',
    3,
    'Crash-locked seatbelt pretensioner must be replaced before road use.'
  );
  addChecklistItem(
    checklist.radiatorOrCoolantLeak,
    'radiator_condenser',
    'Radiator Core, AC Condenser & Coolant Flush',
    'engine_bay',
    'metal',
    16500,
    4600,
    'severe',
    4,
    'Coolant leak / bent radiator fins — engine overheating & seizure hazard.'
  );
  addChecklistItem(
    checklist.oilOrFuelLeak,
    'oil_sump_fuel',
    'Oil Sump / Fuel Line Seal & Pressure Test',
    'engine_bay',
    'metal',
    11800,
    4200,
    'severe',
    4,
    'Active oil or fuel leak — fire & engine damage hazard. DO NOT START.'
  );
  addChecklistItem(
    checklist.engineMountsOrNoise,
    'engine_mounts',
    'Engine Mount Brackets & Vibration Dampers',
    'engine_bay',
    'rubber',
    8400,
    3500,
    'moderate',
    3,
    'Shifted mounts or knocking noise detected under hood inspection.'
  );
  addChecklistItem(
    checklist.evBatteryWarningOrDent,
    'ev_hv_pack',
    'EV HV Battery Isolation Test & Underbody Guard',
    'underbody',
    'electronic',
    38000,
    12000,
    'severe',
    10,
    'High-Voltage battery shield impact — mandatory OEM thermal & insulation test.'
  );
  addChecklistItem(
    checklist.underbodyOrAxleScrape,
    'underbody_axle',
    'Lower Arm, Axle Boot & Anti-Rust Undercoat',
    'underbody',
    'metal',
    12600,
    3400,
    'moderate',
    3,
    'Underbody scrape or exhaust/axle deformation detected during lift check.'
  );
  addChecklistItem(
    checklist.doorsOrWindowsJammed,
    'door_latch_regulator',
    'Door Pillar Alignment & Power Window Regulator',
    'interior',
    'metal',
    7600,
    2400,
    'moderate',
    2,
    'Jammed door hinge/window regulator indicates frame or side-impact shift.'
  );

  const exactTotalInr = items.reduce((s, i) => s + i.subtotalInr, 0);
  saveCacheEntry({ key: cacheKey, items, exactTotalInr });
  return items;
}

export function inferMaterial(partId: string): MaterialClass {
  const id = partId.toLowerCase();
  if (/windshield|glass|window/.test(id)) return 'glass';
  if (/bumper|fairing|visor|cowl|mirror|flap/.test(id)) return 'plastic';
  if (/tyre|wheel|exhaust_mount|seat/.test(id)) return 'rubber';
  if (/headlight|taillamp|sensor|battery|port|ecu|airbag/.test(id)) return 'electronic';
  if (/canopy|fiber/.test(id)) return 'fiberglass';
  return 'metal';
}
