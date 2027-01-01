import type {
  CostBreakdown,
  DamagedPartItem,
  InsurancePolicy,
  MaterialClass,
  PlateVerification,
  SafetyAssessment,
  SurveyorInteriorChecklist,
  VehicleType,
} from '../types';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatPlate(plate: string): string {
  return plate.toUpperCase().replace(/[^A-Z0-9\-\s]/g, '').trim();
}

export function normalizePlateCompact(plate: string): string {
  return plate.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const VALID_INDIAN_STATE_CODES = new Set([
  'AN', 'AP', 'AR', 'AS', 'BR', 'CG', 'CH', 'DD', 'DL', 'DN', 'GA', 'GJ',
  'HP', 'HR', 'JH', 'JK', 'KA', 'KL', 'LA', 'LD', 'MH', 'ML', 'MN', 'MP',
  'MZ', 'NL', 'OD', 'OR', 'PB', 'PY', 'RJ', 'SK', 'TN', 'TR', 'TS', 'TG',
  'UK', 'UP', 'WB', 'BH',
]);

export function isValidIndianPlateFormat(plate: string): boolean {
  const compact = normalizePlateCompact(plate);
  if (compact.length < 7 || compact.length > 11) return false;
  const std = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/.test(compact);
  const bh = /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/.test(compact);
  if (!std && !bh) return false;
  if (std) return VALID_INDIAN_STATE_CODES.has(compact.slice(0, 2));
  return true;
}

function ocrNormalize(p: string): string {
  return normalizePlateCompact(p)
    .replace(/O/g, '0')
    .replace(/I/g, '1')
    .replace(/S/g, '5')
    .replace(/B/g, '8');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export function verifyIndianPlate(registeredPlate: string, detectedPlate?: string): PlateVerification {
  const regFmt = formatPlate(registeredPlate);
  const regCompact = normalizePlateCompact(regFmt);

  if (!detectedPlate || !detectedPlate.trim()) {
    return {
      registeredPlate: regFmt,
      detectedPlate: undefined,
      formatValid: isValidIndianPlateFormat(regFmt),
      status: 'not_checked',
      confidence: 55,
      reason: 'No number plate text detected/entered. Upload a plate-visible exterior photo for full ANPR verification.',
    };
  }

  const detFmt = formatPlate(detectedPlate);
  const detCompact = normalizePlateCompact(detFmt);
  if (!isValidIndianPlateFormat(detFmt)) {
    return {
      registeredPlate: regFmt,
      detectedPlate: detFmt,
      formatValid: false,
      status: 'mismatch',
      confidence: 12,
      reason: `Detected plate "${detFmt}" is NOT a valid Indian RTO / Bharat Series format — flagged as spam/fake plate.`,
    };
  }

  if (regCompact === detCompact) {
    return {
      registeredPlate: regFmt,
      detectedPlate: detFmt,
      formatValid: true,
      status: 'exact_match',
      confidence: 99,
      reason: `Detected plate "${detFmt}" exactly matches registered vehicle "${regFmt}".`,
    };
  }

  if (levenshtein(ocrNormalize(regCompact), ocrNormalize(detCompact)) <= 1 && Math.abs(regCompact.length - detCompact.length) <= 1) {
    return {
      registeredPlate: regFmt,
      detectedPlate: detFmt,
      formatValid: true,
      status: 'partial_match',
      confidence: 74,
      reason: `Detected plate "${detFmt}" closely matches "${regFmt}" (glare/angle variance). Adjuster confirmation advised.`,
    };
  }

  return {
    registeredPlate: regFmt,
    detectedPlate: detFmt,
    formatValid: true,
    status: 'mismatch',
    confidence: 6,
    reason: `SPAM ALERT: Plate "${detFmt}" does NOT match registered vehicle "${regFmt}". Wrong vehicle / fraud suspected.`,
  };
}

/**
 * Indian Motor Tariff (IRDAI) part depreciation schedule by material & vehicle age.
 */
export function getIndianTariffDepreciationRate(
  material: MaterialClass,
  vehicleYear: number,
  policyType: InsurancePolicy['policyType'],
  zeroDepAddOn?: boolean
): { rate: number; label: string } {
  if (policyType === 'Third-Party') return { rate: 1, label: 'Third-Party (100% Own Damage excluded)' };
  if (policyType === 'Zero-Dep' || zeroDepAddOn) return { rate: 0, label: 'Zero-Dep (0% depreciation)' };
  if (material === 'glass') return { rate: 0, label: 'Glass (0% per IMT)' };
  if (material === 'plastic' || material === 'rubber') return { rate: 0.5, label: 'Plastic/Rubber (50% per IMT)' };
  if (material === 'fiberglass') return { rate: 0.3, label: 'Fiberglass (30% per IMT)' };

  const age = Math.max(0, new Date().getFullYear() - vehicleYear);
  if (age <= 0.5) return { rate: 0, label: 'Metal ≤6m (0%)' };
  if (age <= 1) return { rate: 0.05, label: 'Metal 6m–1y (5%)' };
  if (age <= 2) return { rate: 0.1, label: 'Metal 1–2y (10%)' };
  if (age <= 3) return { rate: 0.15, label: 'Metal 2–3y (15%)' };
  if (age <= 4) return { rate: 0.25, label: 'Metal 3–4y (25%)' };
  if (age <= 5) return { rate: 0.35, label: 'Metal 4–5y (35%)' };
  if (age <= 10) return { rate: 0.4, label: 'Metal 5–10y (40%)' };
  return { rate: 0.5, label: 'Metal >10y (50%)' };
}

/**
 * Combined Exterior + Interior + Engine Bay + Underbody 3-Color Safety Verdict
 * RED = Highly Risky to Drive · YELLOW = Moderate (Caution) · GREEN = Okay to Drive
 */
export function computeSafetyAssessment(
  items: DamagedPartItem[],
  vehicleType: VehicleType,
  checklist?: SurveyorInteriorChecklist
): SafetyAssessment {
  const active = items.filter((i) => !i.isPreExisting);
  let penalty = 0;
  const riskFactors: string[] = [];
  let towRequired = false;

  // Interior / Engine / Underbody critical checklist checks FIRST (human surveyor priority!)
  if (checklist?.airbagsDeployed) {
    penalty += 75;
    towRequired = true;
    riskFactors.push('Airbags deployed inside cabin — DO NOT DRIVE (structural & restraint failure).');
  }
  if (checklist?.oilOrFuelLeak) {
    penalty += 72;
    towRequired = true;
    riskFactors.push('Oil or fuel leak detected in engine bay — fire / seizure hazard.');
  }
  if (checklist?.radiatorOrCoolantLeak) {
    penalty += 58;
    towRequired = true;
    riskFactors.push('Radiator / coolant leak detected — severe overheating risk.');
  }
  if (checklist?.evBatteryWarningOrDent) {
    penalty += 78;
    towRequired = true;
    riskFactors.push('EV High-Voltage battery dent / warning — thermal shock hazard.');
  }
  if (checklist?.steeringOrAlignmentIssue) {
    penalty += 50;
    towRequired = true;
    riskFactors.push('Steering pull / suspension alignment failure detected.');
  }
  if (checklist?.seatbeltLockedOrDamaged) {
    penalty += 42;
    riskFactors.push('Seatbelt pretensioner locked — occupant restraint compromised.');
  }
  if (checklist?.dashboardWarningLights) {
    penalty += 22;
    riskFactors.push('Dashboard warning lights active (Check Engine / ABS / SRS).');
  }
  if (checklist?.underbodyOrAxleScrape) {
    penalty += 30;
    riskFactors.push('Underbody / axle scrape detected — lift inspection required.');
  }

  for (const d of active) {
    if (d.inspectionZone === 'engine_bay' && d.severity === 'severe') {
      penalty += 42;
      towRequired = true;
      riskFactors.push(`Severe engine bay damage: ${d.partName}.`);
    } else if (d.inspectionZone === 'interior' && d.severity === 'severe') {
      penalty += 38;
      towRequired = true;
      riskFactors.push(`Severe interior/safety damage: ${d.partName}.`);
    } else if (d.severity === 'severe') {
      penalty += 32;
      if (['windshield', 'front_fork', 'wheels', 'battery_pack', 'cab'].includes(d.partId)) {
        towRequired = true;
      }
      riskFactors.push(`Severe damage on ${d.partName} (${d.inspectionZone.replace('_', ' ')}).`);
    } else if (d.severity === 'moderate') {
      penalty += 16;
    } else {
      penalty += 5;
    }
  }

  const score = Math.max(6, Math.min(98, 100 - penalty));
  const hasModerate = active.some((d) => d.severity === 'moderate');

  if (towRequired || score < 46) {
    return {
      status: 'unsafe_tow',
      colorTone: 'red',
      stageLevel: score < 30 ? 4 : 3,
      stageLabel: score < 30 ? 'Stage 4 · Critical (Highly Risky)' : 'Stage 3 · High Risk',
      score,
      headline: 'IT IS HIGHLY RISKY TO DRIVE — DO NOT DRIVE / TOW REQUIRED',
      maxRecommendedSpeedKmh: 0,
      towingRecommended: true,
      riskFactors: riskFactors.length ? riskFactors : ['Critical exterior, interior, or engine-bay damage detected.'],
      actionChecklist: [
        'Keep hazard lights ON and do NOT drive on public roads.',
        vehicleType === 'ev'
          ? 'Do NOT charge the EV or touch exposed orange HV cables.'
          : 'Do NOT crank the engine if oil, fuel, or coolant is leaking underneath.',
        'Call 24×7 Emergency Flatbed Tow (Highway Helpline 1073).',
        'Download this full Exterior + Interior Surveyor PDF before handover.',
      ],
    };
  }

  if (score < 85 || hasModerate) {
    return {
      status: 'caution',
      colorTone: 'yellow',
      stageLevel: 2,
      stageLabel: 'Stage 2 · Moderate Caution',
      score,
      headline: 'IT IS MODERATE — DRIVE WITH CAUTION (MAX 40 KM/H)',
      maxRecommendedSpeedKmh: 40,
      towingRecommended: false,
      riskFactors: riskFactors.length ? riskFactors : ['Moderate damage requires careful daylight drive to garage.'],
      actionChecklist: [
        'Drive slowly below 40 km/h strictly in daylight to the nearest cashless garage.',
        'Verify no warning lights, weird smells, or steering pull before departing.',
        'Secure any loose trim/bumper flaps so they do not snag tyres.',
      ],
    };
  }

  if (active.length === 0 && !towRequired && penalty === 0) {
    return {
      status: 'safe',
      colorTone: 'green',
      stageLevel: 1,
      stageLabel: 'Stage 1 · Safe (No Damage)',
      score: 98,
      headline: 'NO DAMAGE DETECTED — VEHICLE IS COMPLETELY SAFE TO DRIVE',
      maxRecommendedSpeedKmh: 100,
      towingRecommended: false,
      riskFactors: ['Zero structural, exterior, interior, airbag, or mechanical damage detected.'],
      actionChecklist: [
        'Vehicle is intact and safe for regular driving.',
        'No insurance claim is required (Estimated Repair: ₹0).',
        'Download the Safe Vehicle Inspection Certificate if needed for records.',
      ],
    };
  }

  return {
    status: 'safe',
    colorTone: 'green',
    stageLevel: 1,
    stageLabel: 'Stage 1 · Okay to Drive',
    score,
    headline: 'IT IS OKAY TO DRIVE — MINOR COSMETIC DAMAGE ONLY',
    maxRecommendedSpeedKmh: 75,
    towingRecommended: false,
    riskFactors: riskFactors.length ? riskFactors : ['No structural, interior airbag, engine, or brake hazards detected.'],
    actionChecklist: [
      'Vehicle is okay for normal city driving until your booked workshop slot.',
      'Check tyre pressure and lights briefly before your next trip.',
      'Compare repair bill against NCB loss before finalizing the claim.',
    ],
  };
}

export function toDateValue(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    const d = (val as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatDateShort(iso?: unknown): string {
  const d = toDateValue(iso);
  if (!d) return typeof iso === 'string' ? iso : '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso?: unknown): string {
  const d = toDateValue(iso);
  if (!d) return typeof iso === 'string' ? iso : '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function calculateCostBreakdown(
  items: DamagedPartItem[],
  policy: InsurancePolicy,
  vehicleYear = 2023,
  vehicleType: VehicleType = 'car'
): CostBreakdown {
  const activeItems = items.filter((i) => !i.isPreExisting);

  const exteriorTotalInr = activeItems
    .filter((i) => i.inspectionZone === 'exterior')
    .reduce((s, i) => s + i.subtotalInr, 0);
  const interiorTotalInr = activeItems
    .filter((i) => i.inspectionZone === 'interior')
    .reduce((s, i) => s + i.subtotalInr, 0);
  const engineBayTotalInr = activeItems
    .filter((i) => i.inspectionZone === 'engine_bay')
    .reduce((s, i) => s + i.subtotalInr, 0);
  const underbodyTotalInr = activeItems
    .filter((i) => i.inspectionZone === 'underbody')
    .reduce((s, i) => s + i.subtotalInr, 0);

  const partsTotalInr = activeItems.reduce((s, i) => s + (i.selectedAction === 'polish' ? 0 : i.partCostInr), 0);
  const laborTotalInr = activeItems.reduce((s, i) => s + i.laborCostInr, 0);
  const paintTotalInr = activeItems.reduce((s, i) => s + i.paintCostInr, 0);

  // Human surveyor tear-down contingency (5% hidden bracket/clip/wiring reserve when severe items exist)
  const hasSevere = activeItems.some((i) => i.severity === 'severe');
  const hiddenContingencyInr = hasSevere
    ? Math.round(((partsTotalInr + laborTotalInr) * 0.05) / 50) * 50
    : 0;

  const subtotalInr = partsTotalInr + laborTotalInr + paintTotalInr + hiddenContingencyInr;
  const gstInr = Math.round(subtotalInr * 0.18);
  const grossTotalInr = subtotalInr + gstInr;

  // Material-wise Indian Motor Tariff Depreciation
  let depreciationInr = 0;
  const depNoteSet = new Set<string>();
  if (policy.policyType === 'Third-Party') {
    depreciationInr = grossTotalInr;
    depNoteSet.add('Third-Party policy excludes own-vehicle damage');
  } else {
    for (const item of activeItems) {
      if (item.selectedAction === 'polish') continue;
      const { rate, label } = getIndianTariffDepreciationRate(
        item.material,
        vehicleYear,
        policy.policyType,
        policy.zeroDepAddOn
      );
      depreciationInr += Math.round(item.partCostInr * rate);
      depNoteSet.add(label);
    }
  }

  const compulsoryDeductible =
    policy.policyType === 'Third-Party'
      ? 0
      : policy.deductible || (vehicleType === 'bike' ? 100 : vehicleType === 'lorry' ? 5000 : 1000);
  const deductibleInr = Math.min(compulsoryDeductible, grossTotalInr);

  const safeIdv = policy.idv || Math.max(grossTotalInr, 1);
  const eligibleAmount = Math.max(0, grossTotalInr - depreciationInr - deductibleInr);
  const insuranceCoversInr =
    policy.policyType === 'Third-Party' ? 0 : Math.min(eligibleAmount, safeIdv);
  const outOfPocketInr = Math.max(0, grossTotalInr - insuranceCoversInr);

  const idvUtilizationPercent = Math.min(100, Math.round((grossTotalInr / safeIdv) * 100));
  const isTotalLossCandidate = idvUtilizationPercent >= 75;
  const firRecommended = grossTotalInr >= 50000 || isTotalLossCandidate;

  const estimatedAnnualOdPremium = Math.max(3500, Math.round(safeIdv * 0.018));
  const currentNcbBenefit = Math.round(estimatedAnnualOdPremium * ((policy.ncbPercent || 0) / 100));
  const nextYearLostNcb = Math.round(estimatedAnnualOdPremium * 0.2);
  const estimatedNcbLossInr = currentNcbBenefit + nextYearLostNcb;

  let shouldClaimAdvice: CostBreakdown['shouldClaimAdvice'] = 'claim';
  let shouldClaimReason = `Insurance covers ${formatINR(insuranceCoversInr)} after IMT depreciation & deductible.`;

  if (policy.policyType === 'Third-Party') {
    shouldClaimAdvice = 'pay_yourself';
    shouldClaimReason = 'Third-Party policy does not cover own damage. Upgrade to Zero-Dep / Comprehensive.';
  } else if (isTotalLossCandidate) {
    shouldClaimAdvice = 'claim';
    shouldClaimReason = `Total repair (${idvUtilizationPercent}% of IDV) crosses IRDAI 75% Constructive Total Loss (CTL) threshold.`;
  } else if (grossTotalInr === 0) {
    shouldClaimAdvice = 'pay_yourself';
    shouldClaimReason = 'No claimable damage detected yet.';
  } else if (insuranceCoversInr <= estimatedNcbLossInr) {
    shouldClaimAdvice = 'pay_yourself';
    shouldClaimReason = `Payout (${formatINR(insuranceCoversInr)}) is lower than losing your ${policy.ncbPercent}% NCB (~${formatINR(estimatedNcbLossInr)}).`;
  } else if (insuranceCoversInr < estimatedNcbLossInr * 1.6) {
    shouldClaimAdvice = 'borderline';
    shouldClaimReason = `Payout (${formatINR(insuranceCoversInr)}) only slightly exceeds estimated NCB loss (~${formatINR(estimatedNcbLossInr)}).`;
  }

  const estimatedDays = activeItems.length
    ? Math.max(2, Math.min(21, Math.max(...activeItems.map((i) => i.repairDays))))
    : 0;

  return {
    exteriorTotalInr,
    interiorTotalInr,
    engineBayTotalInr,
    underbodyTotalInr,
    hiddenContingencyInr,
    partsTotalInr,
    laborTotalInr,
    paintTotalInr,
    subtotalInr,
    gstInr,
    grossTotalInr,
    depreciationInr,
    deductibleInr,
    insuranceCoversInr,
    outOfPocketInr,
    estimatedNcbLossInr,
    idvUtilizationPercent,
    isTotalLossCandidate,
    firRecommended,
    shouldClaimAdvice,
    shouldClaimReason,
    estimatedDays,
    depreciationNotes: Array.from(depNoteSet),
  };
}

export function generateVerificationCode(seed: string): string {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 33) ^ seed.charCodeAt(i);
  }
  const part = (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `AS-${part.slice(0, 4)}-${part.slice(4, 8)}`;
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
