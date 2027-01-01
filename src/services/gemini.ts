import { GoogleGenAI } from '@google/genai';
import type {
  AuthenticityCheckItem,
  AuthenticityReport,
  ClaimRecord,
  CrashSite,
  DamagedPartItem,
  PartTier,
  RepairAction,
  SafetyAssessment,
  Severity,
  StoredPhoto,
  Vehicle,
} from '../types';
import { getVehicleMeta } from '../data/vehicleCatalog';
import { hammingDistance, rgbDistance } from './forensics';
import {
  computeSafetyAssessment,
  generateVerificationCode,
  uid,
  verifyIndianPlate,
} from '../utils/format';
import {
  buildDeterministicSurveyorEstimate,
  DEFAULT_INTERIOR_CHECKLIST,
  inferMaterial,
} from './spatialAnalyzer';
import type { SurveyorInteriorChecklist } from '../types';

const SESSION_GEMINI_KEY = 'autoscan_gemini_api_key_session';
export const GEMINI_MODEL = 'gemini-helium';

export function getGeminiApiKey(): string | null {
  const sessionKey = sessionStorage.getItem(SESSION_GEMINI_KEY)?.trim();
  if (sessionKey) return sessionKey;
  const envKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  return envKey || null;
}

export function setSessionGeminiApiKey(key: string): void {
  if (key.trim()) {
    sessionStorage.setItem(SESSION_GEMINI_KEY, key.trim());
  } else {
    sessionStorage.removeItem(SESSION_GEMINI_KEY);
  }
}

export function hasGeminiKey(): boolean {
  return Boolean(getGeminiApiKey());
}

function getClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function extractBase64(dataUrlOrRaw: string): { mime_type: string; data: string } | null {
  if (!dataUrlOrRaw) return null;
  const match = dataUrlOrRaw.match(/^data:([^;]+);base64,(.+)$/);
  if (match) return { mime_type: match[1] || 'image/jpeg', data: match[2] };
  return null;
}

async function toInlineImageBlock(
  photo: StoredPhoto
): Promise<{ type: 'image'; mime_type: string; data: string } | null> {
  const src = photo.previewDataUrl || photo.url;
  const parsed = extractBase64(src);
  if (parsed) return { type: 'image', mime_type: parsed.mime_type, data: parsed.data };
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    const buf = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return { type: 'image', mime_type: blob.type || 'image/jpeg', data: btoa(binary) };
  } catch {
    return null;
  }
}

export interface DuplicateLookupResult {
  found: boolean;
  matchType?: 'exact_baseline' | 'previous_claim' | 'duplicate_in_batch';
  distance: number;
  detail?: string;
}

/**
 * Advanced 6-Layer Anti-Fraud & Plate Verification Shield.
 * Runs BEFORE generating repair costs and flags spam / fake images / false plates.
 */
export async function runAuthenticityShield(params: {
  vehicle: Vehicle;
  uploadedPhotos: StoredPhoto[];
  crashSite?: CrashSite;
  detectedPlateInput?: string;
  existingHashes: Array<{ dHash: string; kind: 'baseline' | 'claim'; claimId?: string }>;
}): Promise<AuthenticityReport> {
  const { vehicle, uploadedPhotos, crashSite, detectedPlateInput, existingHashes } = params;
  const checks: AuthenticityCheckItem[] = [];
  const spamReasons: string[] = [];

  // Layer 1: Duplicate / Reuse Perceptual Hash Check
  let dupResult: DuplicateLookupResult = { found: false, distance: 64 };
  for (let i = 0; i < uploadedPhotos.length; i++) {
    const p = uploadedPhotos[i];
    for (let j = i + 1; j < uploadedPhotos.length; j++) {
      const d = hammingDistance(p.dHash, uploadedPhotos[j].dHash);
      if (d <= 4 && !dupResult.found) {
        dupResult = {
          found: true,
          matchType: 'duplicate_in_batch',
          distance: d,
          detail: `Photos #${i + 1} and #${j + 1} are near-identical duplicates (hash distance ${d}/64).`,
        };
      }
    }
    for (const bp of vehicle.baselinePhotos) {
      const d = hammingDistance(p.dHash, bp.dHash);
      if (d <= 8) {
        dupResult = {
          found: true,
          matchType: 'exact_baseline',
          distance: d,
          detail: `Uploaded photo matches your pre-accident baseline (${bp.angle}) photo (hash distance ${d}/64).`,
        };
      }
    }
    for (const eh of existingHashes) {
      const d = hammingDistance(p.dHash, eh.dHash);
      if (d <= 8) {
        dupResult = {
          found: true,
          matchType: eh.kind === 'baseline' ? 'exact_baseline' : 'previous_claim',
          distance: d,
          detail:
            eh.kind === 'claim'
              ? `Image matches a previously submitted claim (${eh.claimId || 'archive'}) — reused/spam image!`
              : `Image matches a stored baseline vehicle photo.`,
        };
      }
    }
  }
  if (dupResult.found && dupResult.detail) spamReasons.push(dupResult.detail);

  checks.push({
    id: 'duplicate_hash',
    label: 'Duplicate & Reuse Shield (dHash)',
    status: dupResult.found ? 'fail' : 'pass',
    score: dupResult.found ? 10 : 98,
    detail: dupResult.found
      ? dupResult.detail || 'Matching perceptual hash found.'
      : `All ${uploadedPhotos.length} photo fingerprint(s) are unique vs. baseline & claim archive.`,
  });

  // Layer 2: Image Authenticity & Blank/Screenshot Heuristic
  const blankPhotos = uploadedPhotos.filter((p) => p.qualitySignal?.isBlankOrLowInfo);
  const screenshotPhotos = uploadedPhotos.filter((p) => p.qualitySignal?.aspectIsScreenshot);
  if (blankPhotos.length > 0) {
    spamReasons.push('Blank, solid-color, or extremely low-detail image detected (not a real vehicle damage photo).');
  }
  if (screenshotPhotos.length > 0) {
    spamReasons.push('Image aspect ratio & resolution match a phone/desktop screenshot instead of an original camera photo.');
  }
  checks.push({
    id: 'image_quality',
    label: 'Image Integrity & Non-Screenshot Check',
    status: blankPhotos.length > 0 ? 'fail' : screenshotPhotos.length > 0 ? 'warn' : 'pass',
    score: blankPhotos.length > 0 ? 12 : screenshotPhotos.length > 0 ? 48 : 94,
    detail:
      blankPhotos.length > 0
        ? 'Low-entropy / blank image rejected — upload a clear photo of the damaged vehicle.'
        : screenshotPhotos.length > 0
        ? `${screenshotPhotos.length} photo(s) look like screen captures. Prefer Live Camera Scan.`
        : `Sharp real-world visual entropy detected (avg detail ${Math.round(
            uploadedPhotos.reduce((s, p) => s + (p.qualitySignal?.entropyScore ?? 65), 0) /
              Math.max(uploadedPhotos.length, 1)
          )}/100).`,
  });

  // Layer 3: EXIF / Metadata & Live Capture Forensics
  const liveCount = uploadedPhotos.filter((p) => p.source === 'live_camera').length;
  const allFlags = uploadedPhotos.flatMap((p) => p.metadata?.suspiciousFlags ?? []);
  const editedDetected = uploadedPhotos.some((p) => p.metadata?.editedSoftwareDetected);
  if (editedDetected) {
    spamReasons.push(`Editing/AI software metadata found (${allFlags.join(', ')}).`);
  }
  const exifScore = editedDetected
    ? 18
    : liveCount === uploadedPhotos.length && liveCount > 0
    ? 99
    : allFlags.length === 0
    ? 92
    : Math.max(45, 86 - allFlags.length * 14);

  checks.push({
    id: 'exif_metadata',
    label: 'EXIF, GPS & Live-Capture Forensics',
    status: editedDetected ? 'fail' : allFlags.length > 0 ? 'warn' : 'pass',
    score: exifScore,
    detail: editedDetected
      ? `Editing software detected: ${allFlags.join(' • ')}`
      : liveCount > 0
      ? `${liveCount}/${uploadedPhotos.length} photo(s) verified via live watermarked camera.`
      : allFlags.length > 0
      ? allFlags.slice(0, 2).join(' • ')
      : 'Timestamps, camera signature, and location appear consistent.',
  });

  // Layer 4: Error Level Analysis (ELA) Pixel Tampering Check
  const avgEla =
    uploadedPhotos.reduce((s, p) => s + (p.elaScore ?? 15), 0) / Math.max(uploadedPhotos.length, 1);
  const maxEla = Math.max(...uploadedPhotos.map((p) => p.elaScore ?? 15));
  const elaTampered = maxEla >= 74;
  const elaWarn = !elaTampered && maxEla >= 54;
  if (elaTampered) {
    spamReasons.push(`High pixel tampering anomaly (ELA ${Math.round(maxEla)}/100) — possible spliced/edited damage.`);
  }
  checks.push({
    id: 'ela_tampering',
    label: 'Pixel Forensics (ELA Heatmap)',
    status: elaTampered ? 'fail' : elaWarn ? 'warn' : 'pass',
    score: Math.max(10, Math.round(100 - maxEla * 0.85)),
    detail: elaTampered
      ? `High compression anomaly (${Math.round(maxEla)}/100) — possible doctored damage region.`
      : elaWarn
      ? `Moderate compression variance (peak ${Math.round(maxEla)}/100). Adjuster can inspect heatmap.`
      : `Clean uniform JPEG compression signature (avg ${Math.round(avgEla)}/100).`,
  });

  // Layer 5: Gemini Vision ANPR License Plate + Baseline Diffing
  const ai = getClient();
  let detectedPlateFromAi: string | undefined;
  let matchesRegisteredVehicle = true;
  let preExistingDamageDetected = false;
  let aiGeneratedSuspected = false;
  let summary = '';
  let engine: AuthenticityReport['engine'] = 'local_forensics_only';

  // Color profile sanity hint against baseline
  const baselineColors = vehicle.baselinePhotos.map((p) => p.averageRgb).filter(Boolean) as [number, number, number][];
  if (baselineColors.length > 0) {
    const avgBase: [number, number, number] = [
      Math.round(baselineColors.reduce((s, c) => s + c[0], 0) / baselineColors.length),
      Math.round(baselineColors.reduce((s, c) => s + c[1], 0) / baselineColors.length),
      Math.round(baselineColors.reduce((s, c) => s + c[2], 0) / baselineColors.length),
    ];
    const minDist = Math.min(...uploadedPhotos.map((p) => rgbDistance(p.averageRgb, avgBase)));
    if (minDist > 165) matchesRegisteredVehicle = false;
  }

  if (ai) {
    try {
      const content: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [
        {
          type: 'text',
          text: `You are an expert IRDAI motor-insurance fraud & ANPR investigator in India.
Registered vehicle:
- Type: ${vehicle.vehicleType.toUpperCase()}
- Make & Model: ${vehicle.year} ${vehicle.make} ${vehicle.model} (${vehicle.variant})
- Color: ${vehicle.color}
- Registered Plate: ${vehicle.plateNumber}
${crashSite ? `- Crash site: ${crashSite.address} on ${crashSite.occurredAt}` : ''}

Inspect the uploaded photo(s):
1. Read ANY visible license plate number exactly (detectedPlateNumber, empty string if hidden/absent).
2. Confirm if the photo actually shows a real vehicle (not a cartoon, meme, document, or unrelated object).
3. Confirm whether vehicle type/color/model matches the registered vehicle.
4. Detect whether damage looks OLD/pre-existing (rust, faded paint, dirt inside dents, already in baseline).
5. Detect whether the image is AI-generated, screenshot-of-a-screen, stock photo, or Photoshopped.
Return ONLY valid JSON.`,
        },
      ];

      for (const bp of vehicle.baselinePhotos.slice(0, 2)) {
        const blk = await toInlineImageBlock(bp);
        if (blk) {
          content.push({ type: 'text', text: `[BASELINE PHOTO - ${bp.angle.toUpperCase()}]` });
          content.push(blk);
        }
      }
      for (const [idx, up] of uploadedPhotos.slice(0, 4).entries()) {
        const blk = await toInlineImageBlock(up);
        if (blk) {
          content.push({ type: 'text', text: `[CLAIM ACCIDENT PHOTO #${idx + 1} - source:${up.source}]` });
          content.push(blk);
        }
      }

      const response = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: content,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              isOriginal: { type: 'boolean' },
              isRealVehiclePhoto: { type: 'boolean' },
              detectedPlateNumber: { type: 'string' },
              matchesRegisteredVehicle: { type: 'boolean' },
              preExistingDamageDetected: { type: 'boolean' },
              aiGeneratedSuspected: { type: 'boolean' },
              tamperingSuspected: { type: 'boolean' },
              visionConfidenceScore: { type: 'number' },
              vehicleMatchReason: { type: 'string' },
              oldDamageReason: { type: 'string' },
              authenticitySummary: { type: 'string' },
            },
            required: [
              'isOriginal',
              'isRealVehiclePhoto',
              'detectedPlateNumber',
              'matchesRegisteredVehicle',
              'preExistingDamageDetected',
              'aiGeneratedSuspected',
              'tamperingSuspected',
              'visionConfidenceScore',
              'vehicleMatchReason',
              'oldDamageReason',
              'authenticitySummary',
            ],
          },
        },
      });

      const parsed = JSON.parse(response.output_text || '{}');
      engine = 'gemini_plus_forensics';
      detectedPlateFromAi = String(parsed.detectedPlateNumber || '').trim() || undefined;
      matchesRegisteredVehicle = Boolean(parsed.matchesRegisteredVehicle) && Boolean(parsed.isRealVehiclePhoto);
      preExistingDamageDetected = Boolean(parsed.preExistingDamageDetected);
      aiGeneratedSuspected = Boolean(parsed.aiGeneratedSuspected) || !Boolean(parsed.isRealVehiclePhoto);
      const visionScore = Math.max(0, Math.min(100, Number(parsed.visionConfidenceScore ?? 78)));
      summary = String(parsed.authenticitySummary || '');

      if (!parsed.isRealVehiclePhoto) {
        spamReasons.push('Gemini Vision detected that the uploaded photo is NOT a genuine vehicle damage photo.');
      }
      if (aiGeneratedSuspected) {
        spamReasons.push('Synthetic / AI-generated or screen-spoof imagery suspected.');
      }
      if (!matchesRegisteredVehicle) {
        spamReasons.push(String(parsed.vehicleMatchReason || 'Vehicle type/color/model mismatch.'));
      }

      checks.push({
        id: 'gemini_vehicle_match',
        label: 'AI Vehicle & Baseline Match (Gemini)',
        status: matchesRegisteredVehicle ? 'pass' : 'fail',
        score: matchesRegisteredVehicle ? Math.max(84, visionScore) : 16,
        detail: String(parsed.vehicleMatchReason || 'Evaluated vehicle category, color & shape.'),
      });

      checks.push({
        id: 'gemini_old_damage',
        label: 'New vs. Pre-Existing Damage Diff',
        status: preExistingDamageDetected ? 'warn' : 'pass',
        score: preExistingDamageDetected ? 40 : 95,
        detail: String(parsed.oldDamageReason || 'Checked rust, fading & baseline overlap.'),
      });
    } catch (err) {
      checks.push({
        id: 'gemini_vehicle_match',
        label: 'AI Vehicle & Baseline Match (Gemini)',
        status: 'warn',
        score: 70,
        detail: `Live Gemini check unavailable (${err instanceof Error ? err.message : 'network'}). Using local forensics.`,
      });
    }
  } else {
    checks.push({
      id: 'local_vehicle_check',
      label: 'Vehicle Color & Baseline Consistency',
      status: matchesRegisteredVehicle ? 'pass' : 'warn',
      score: matchesRegisteredVehicle ? 86 : 48,
      detail: matchesRegisteredVehicle
        ? `Lighting & baseline color signature consistent with ${vehicle.color} ${vehicle.make} ${vehicle.model}.`
        : `Color profile differs sharply from baseline photos of your ${vehicle.color} ${vehicle.make}.`,
    });
  }

  // Layer 6: License Plate Number Verification (OCR / User Entered vs Registered Plate!)
  const plateToCheck = (detectedPlateFromAi || detectedPlateInput || '').trim() || undefined;
  const plateVerification = verifyIndianPlate(vehicle.plateNumber, plateToCheck);
  if (plateVerification.status === 'mismatch') {
    spamReasons.push(plateVerification.reason);
  }
  checks.push({
    id: 'plate_verification',
    label: 'Number Plate Match & RTO Check',
    status:
      plateVerification.status === 'exact_match'
        ? 'pass'
        : plateVerification.status === 'mismatch'
        ? 'fail'
        : 'warn',
    score: plateVerification.confidence,
    detail: plateVerification.reason,
  });

  // Compute Weighted Trust Score & Verdict
  const avgCheck = Math.round(
    checks.reduce((s, c) => s + c.score, 0) / Math.max(checks.length, 1)
  );
  const hardSpamTrigger =
    dupResult.found ||
    blankPhotos.length > 0 ||
    plateVerification.status === 'mismatch' ||
    aiGeneratedSuspected ||
    editedDetected;

  const overallScore = hardSpamTrigger
    ? Math.min(28, avgCheck)
    : elaTampered || !matchesRegisteredVehicle
    ? Math.min(48, avgCheck)
    : avgCheck;

  let verdict: AuthenticityReport['verdict'] = 'verified';
  if (hardSpamTrigger || overallScore < 42) {
    verdict = 'flagged_spam';
  } else if (elaTampered || !matchesRegisteredVehicle || preExistingDamageDetected || overallScore < 72) {
    verdict = 'review_required';
  }

  if (!summary) {
    if (verdict === 'flagged_spam') {
      summary = `SPAM / FRAUD ALERT: ${spamReasons[0] || 'Uploaded image or number plate failed authenticity checks.'} Standard claim payout is locked — download the Fraud Inspection Report or retake using Live Camera.`;
    } else if (verdict === 'review_required') {
      summary = 'Moderate forensic warnings detected (e.g., missing plate photo or compression variance). Preliminary safety & INR estimate is ready for adjuster confirmation.';
    } else {
      summary = 'VERIFIED ORIGINAL: Image fingerprint, metadata, pixel forensics, and plate check passed. Safe to proceed with AI damage estimate & claim report.';
    }
  }

  const verificationCode = generateVerificationCode(
    `${vehicle.plateNumber}|${uploadedPhotos.map((p) => p.dHash).join(',')}|${verdict}|${overallScore}`
  );

  return {
    overallScore,
    verdict,
    isOriginal: verdict !== 'flagged_spam',
    matchesRegisteredVehicle,
    duplicateMatchFound: dupResult.found,
    duplicateMatchDetail: dupResult.detail,
    preExistingDamageDetected,
    aiGeneratedSuspected,
    tamperingSuspected: elaTampered || editedDetected,
    plateVerification,
    spamReasons,
    verificationCode,
    summary,
    checks,
    analyzedAt: new Date().toISOString(),
    engine,
    photoHashesChecked: uploadedPhotos.map((p) => p.dHash),
  };
}

/**
 * Damage Detection, Safety Assessment & INR Cost Estimation.
 * Uses Gemini Vision when key is set; otherwise runs image-driven Local Vision Signal Analysis.
 */
export async function analyzeDamagesWithGemini(params: {
  vehicle: Vehicle;
  uploadedPhotos: StoredPhoto[];
  checklist?: SurveyorInteriorChecklist;
}): Promise<{
  items: DamagedPartItem[];
  safety: SafetyAssessment;
  usedLiveAi: boolean;
  note?: string;
}> {
  const { vehicle, uploadedPhotos, checklist = DEFAULT_INTERIOR_CHECKLIST } = params;
  const meta = getVehicleMeta(vehicle.vehicleType);
  const validPartIds = meta.parts.map((p) => p.id);
  const partMap = new Map(meta.parts.map((p) => [p.id, p]));
  const ai = getClient();

  if (!ai) {
    // 100% deterministic spatial pixel analysis + interior/engine/underbody human surveyor checklist
    const items = buildDeterministicSurveyorEstimate({
      vehicle,
      photos: uploadedPhotos,
      checklist,
    });

    return {
      items,
      safety: computeSafetyAssessment(items, vehicle.vehicleType, checklist),
      usedLiveAi: false,
      note: 'Analyzed via Deterministic 6×4 Spatial Damage Engine (Exterior + Interior + Engine + Underbody). Same image always produces identical ₹ cost & marked hotspots.',
    };
  }

  try {
    const content: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [
      {
        type: 'text',
        text: `You are an IRDAI-certified Indian motor insurance surveyor & automotive safety engineer.
Vehicle: ${vehicle.year} ${vehicle.make} ${vehicle.model} (${vehicle.vehicleType.toUpperCase()}, ${vehicle.fuelType}, Plate: ${vehicle.plateNumber}, Color: ${vehicle.color}).
Valid partId values (use ONLY these):
${meta.parts.map((p) => `- ${p.id}: ${p.label} (base part ₹${p.basePartPriceInr}, base labor ₹${p.baseLaborInr})`).join('\n')}

Identify ALL visibly damaged parts, their normalized bounding box (x, y, w, h in percentages 0..100 on the image), severity, recommended action, and whether the vehicle is SAFE TO DRIVE. Return ONLY valid JSON.`,
      },
    ];

    for (const [idx, up] of uploadedPhotos.slice(0, 5).entries()) {
      const blk = await toInlineImageBlock(up);
      if (blk) {
        content.push({ type: 'text', text: `[ACCIDENT PHOTO #${idx + 1}]` });
        content.push(blk);
      }
    }

    const response = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: content,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            damages: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  partId: { type: 'string' },
                  damageTypes: { type: 'array', items: { type: 'string' } },
                  severity: { type: 'string', enum: ['minor', 'moderate', 'severe'] },
                  confidence: { type: 'number' },
                  recommendedAction: { type: 'string', enum: ['polish', 'repair', 'replace'] },
                  paintRequired: { type: 'boolean' },
                  description: { type: 'string' },
                  isPreExisting: { type: 'boolean' },
                  boxX: { type: 'number' },
                  boxY: { type: 'number' },
                  boxW: { type: 'number' },
                  boxH: { type: 'number' },
                },
                required: [
                  'partId',
                  'damageTypes',
                  'severity',
                  'confidence',
                  'recommendedAction',
                  'paintRequired',
                  'description',
                ],
              },
            },
          },
          required: ['damages'],
        },
      },
    });

    const parsed = JSON.parse(response.output_text || '{"damages":[]}');
    const rawDamages: Array<Record<string, unknown>> = Array.isArray(parsed.damages) ? parsed.damages : [];

    const items: DamagedPartItem[] = rawDamages
      .filter((d) => validPartIds.includes(String(d.partId)))
      .map((d, idx) => {
        const def = partMap.get(String(d.partId))!;
        const severity = (['minor', 'moderate', 'severe'].includes(String(d.severity))
          ? String(d.severity)
          : 'moderate') as Severity;
        const action = (['polish', 'repair', 'replace'].includes(String(d.recommendedAction))
          ? String(d.recommendedAction)
          : severity === 'severe'
          ? 'replace'
          : severity === 'minor'
          ? 'polish'
          : 'repair') as RepairAction;
        const priced = priceDamagedPart({
          basePartPriceInr: def.basePartPriceInr,
          baseLaborInr: def.baseLaborInr,
          severity,
          action,
          tier: 'oem',
          paintRequired: Boolean(d.paintRequired),
        });
        return {
          id: uid('dmg'),
          partId: def.id,
          partName: def.label,
          zoneGroup: def.zoneGroup,
          inspectionZone: def.inspectionZone || 'exterior',
          material: def.material || inferMaterial(def.id),
          damageTypes: Array.isArray(d.damageTypes) ? d.damageTypes.map(String) : ['dent'],
          severity,
          confidence: Math.max(40, Math.min(99, Math.round(Number(d.confidence ?? 86)))),
          recommendedAction: action,
          selectedAction: action,
          selectedTier: 'oem',
          ...priced,
          repairDays: Math.max(1, Math.round(def.estimatedDays * (severity === 'severe' ? 1.2 : 0.8))),
          description: String(d.description || 'AI-detected exterior damage.'),
          photoUrl: uploadedPhotos[idx % uploadedPhotos.length]?.previewDataUrl || uploadedPhotos[idx % uploadedPhotos.length]?.url,
          isPreExisting: Boolean(d.isPreExisting),
          box:
            typeof d.boxX === 'number' && typeof d.boxY === 'number'
              ? {
                  x: Math.max(2, Math.min(80, Number(d.boxX))),
                  y: Math.max(2, Math.min(80, Number(d.boxY))),
                  w: Math.max(12, Math.min(50, Number(d.boxW || 24))),
                  h: Math.max(12, Math.min(50, Number(d.boxH || 24))),
                }
              : undefined,
        };
      });

    return {
      items,
      safety: computeSafetyAssessment(items, vehicle.vehicleType, checklist),
      usedLiveAi: true,
    };
  } catch (err) {
    const empty = buildDeterministicSurveyorEstimate({
      vehicle,
      photos: uploadedPhotos,
      checklist,
    });
    return {
      items: empty,
      safety: computeSafetyAssessment(empty, vehicle.vehicleType, checklist),
      usedLiveAi: false,
      note: `Gemini vision unavailable (${err instanceof Error ? err.message : 'error'}); used deterministic spatial analyzer.`,
    };
  }
}

export function priceDamagedPart(params: {
  basePartPriceInr: number;
  baseLaborInr: number;
  severity: Severity;
  action: RepairAction;
  tier: PartTier;
  paintRequired?: boolean;
}): { partCostInr: number; laborCostInr: number; paintCostInr: number; subtotalInr: number } {
  const tierMult = params.tier === 'oem' ? 1.0 : params.tier === 'aftermarket' ? 0.68 : 0.48;
  const sevLaborMult = params.severity === 'severe' ? 1.25 : params.severity === 'minor' ? 0.55 : 0.9;

  const partCostInr =
    params.action === 'replace'
      ? Math.round(params.basePartPriceInr * tierMult)
      : params.action === 'repair'
      ? Math.round(params.basePartPriceInr * 0.25 * tierMult)
      : 0;

  const laborCostInr = Math.round(
    params.baseLaborInr * sevLaborMult * (params.action === 'polish' ? 0.55 : 1)
  );

  const paintCostInr =
    params.paintRequired === false
      ? 0
      : Math.round(
          params.action === 'polish'
            ? params.baseLaborInr * 0.3
            : params.baseLaborInr * (params.severity === 'severe' ? 0.85 : 0.55)
        );

  return {
    partCostInr,
    laborCostInr,
    paintCostInr,
    subtotalInr: partCostInr + laborCostInr + paintCostInr,
  };
}

export async function streamClaimsAssistant(params: {
  prompt: string;
  previousInteractionId?: string;
  vehicle?: Vehicle | null;
  activeClaim?: ClaimRecord | null;
  cartTotalInr?: number;
  onDelta: (chunk: string) => void;
}): Promise<{ fullText: string; interactionId?: string }> {
  const ai = getClient();
  if (!ai) {
    const q = params.prompt.toLowerCase();
    let msg = '';
    if (q.includes('safe') || q.includes('drive') || q.includes('tow')) {
      const s = params.activeClaim?.safetyAssessment;
      msg = s
        ? `Safety Verdict: **${s.headline}** (Score **${s.score}/100**, Max Speed **${s.maxRecommendedSpeedKmh} km/h**).\n• ${s.actionChecklist.join('\n• ')}`
        : 'Upload your damaged vehicle photo first so I can run the **Road Safety & Drivability Check** (Safe / Caution / Tow Required).';
    } else if (q.includes('ncb') || q.includes('out-of-pocket') || q.includes('should i claim')) {
      const p = params.vehicle?.policy;
      const c = params.activeClaim;
      msg = p
        ? `With **${p.policyType}** (NCB **${p.ncbPercent}%**, Deductible **₹${p.deductible.toLocaleString('en-IN')}**), ${
            c
              ? `estimate is **₹${c.costBreakdown.grossTotalInr.toLocaleString('en-IN')}** (Insurer covers **₹${c.costBreakdown.insuranceCoversInr.toLocaleString('en-IN')}**). **${c.costBreakdown.shouldClaimReason}**`
              : 'scan your damaged photos to compare repair cost vs. losing your NCB.'
          }`
        : 'Register your policy details first to get personalized NCB savings advice!';
    } else if (q.includes('plate') || q.includes('spam') || q.includes('fraud')) {
      msg = 'Our **6-Layer Anti-Fraud Shield** blocks spam automatically when:\n• Uploaded **number plate ≠ registered plate** or fails Indian RTO format\n• Photo is a **duplicate** or matches your baseline image (`dHash`)\n• **Blank, meme, or screenshot** image detected\n• Editing apps (Photoshop/Canva) or high **ELA tampering** anomaly found.';
    } else if (q.includes('document') || q.includes('cashless') || q.includes('pdf')) {
      msg = 'Download your **PDF Claim Packet** right after scanning! Attach:\n1. RC Book & PUC\n2. Valid Driving License\n3. Policy PDF\n4. FIR copy (only for major/3rd-party accidents).';
    } else {
      msg = params.vehicle
        ? `Tracking your **${params.vehicle.year} ${params.vehicle.make} ${params.vehicle.model}** (${params.vehicle.plateNumber}). Ask me about **safety to drive**, **spam/plate checks**, **NCB savings**, or **PDF claim reports**!`
        : 'Ask me about vehicle safety after damage, plate fraud checks, repair costs in ₹, NCB protection, or claim documents!';
    }
    params.onDelta(msg);
    return { fullText: msg };
  }

  const contextLines = [
    'You are AutoScan AI Assistant, a friendly Indian motor-insurance, safety & fraud advisor.',
    'Keep answers concise and formatted clearly in Indian Rupees (₹).',
  ];
  if (params.vehicle) {
    contextLines.push(
      `Vehicle: ${params.vehicle.year} ${params.vehicle.make} ${params.vehicle.model} (${params.vehicle.plateNumber}, ${params.vehicle.fuelType}).`,
      `Policy: ${params.vehicle.policy.insurer} — ${params.vehicle.policy.policyType}, IDV ₹${params.vehicle.policy.idv}, NCB ${params.vehicle.policy.ncbPercent}%.`
    );
  }
  if (params.activeClaim) {
    contextLines.push(
      `Claim ${params.activeClaim.id}: status=${params.activeClaim.status}, authenticity=${params.activeClaim.authenticity.overallScore}% (${params.activeClaim.authenticity.verdict}), gross=₹${params.activeClaim.costBreakdown.grossTotalInr}, safety=${params.activeClaim.safetyAssessment?.headline || 'checked'}.`
    );
  }

  const stream = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: params.prompt,
    system_instruction: contextLines.join('\n'),
    previous_interaction_id: params.previousInteractionId,
    stream: true,
  });

  let fullText = '';
  let interactionId: string | undefined;

  for await (const event of stream) {
    if (event.event_type === 'interaction.created' && event.interaction?.id) {
      interactionId = event.interaction.id;
    } else if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
      const text = event.delta.text ?? '';
      fullText += text;
      params.onDelta(text);
    } else if (event.event_type === 'interaction.completed' && event.interaction?.id) {
      interactionId = event.interaction.id;
    }
  }

  return { fullText, interactionId };
}
