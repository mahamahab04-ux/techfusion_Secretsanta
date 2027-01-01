import { GoogleGenAI } from '@google/genai';
import { env, pipeline } from '@huggingface/transformers';
import type { ImageQualitySignal, InspectionZone, SurveyorInteriorChecklist } from '../types';
import { GEMINI_MODEL, getGeminiApiKey } from './gemini';

export interface GatekeeperAutoFindings {
  airbagsDeployed: boolean;
  dashboardWarningLights: boolean;
  steeringOrAlignmentIssue: boolean;
  cabinGlassOrWaterIntrusion: boolean;
  seatbeltLockedOrDamaged: boolean;
  radiatorOrCoolantLeak: boolean;
  oilOrFuelLeak: boolean;
  engineMountsOrNoise: boolean;
  evBatteryWarningOrDent: boolean;
  underbodyOrAxleScrape: boolean;
  doorsOrWindowsJammed: boolean;
}

export interface GatekeeperScoreBar {
  friendly: string;
  group: InspectionZone | 'not_vehicle';
  score: number; // 0..100
}

export interface GatekeeperResult {
  accepted: boolean;
  detectedZone: InspectionZone | 'not_vehicle';
  confidence: number; // 0..100
  detectedLabel: string;
  detectedPlateNumber?: string;
  rejectionReason?: string;
  topScores: GatekeeperScoreBar[];
  autoFindings: Partial<Omit<SurveyorInteriorChecklist, 'surveyorNotes'>>;
  autoNotes: string[];
  damageHint: 'none' | 'minor' | 'moderate' | 'severe';
  engine: 'gemini_vision' | 'clip_browser' | 'offline_blocked';
}

type ZeroShotClassifier = (
  image: string,
  candidateLabels: string[],
  options?: { hypothesis_template?: string }
) => Promise<Array<{ label: string; score: number }>>;

let clipPromise: Promise<ZeroShotClassifier> | null = null;
let clipReady = false;

// Configure Transformers.js safely for browser Vite execution (remote HF Hub, browser cache enabled)
env.allowLocalModels = false;
env.useBrowserCache = true;

export function isClipModelReady(): boolean {
  return clipReady;
}

/**
 * Quietly warms up the browser CLIP AI Vision model on Dashboard mount
 * so the first photo upload verifies near-instantly!
 */
export async function preloadVisionModel(
  onStatus?: (state: 'loading' | 'ready' | 'offline', label: string, pct?: number) => void
): Promise<boolean> {
  if (getGeminiApiKey()) {
    onStatus?.('ready', 'Gemini Vision Live', 100);
    return true;
  }
  if (clipReady) {
    onStatus?.('ready', 'CLIP AI Ready (Cached)', 100);
    return true;
  }
  try {
    await getClipClassifier((msg, pct) => onStatus?.('loading', msg, pct));
    onStatus?.('ready', 'CLIP AI Ready', 100);
    return true;
  } catch {
    onStatus?.('offline', 'AI Vision Offline', 0);
    return false;
  }
}

async function getClipClassifier(
  onProgress?: (msg: string, pct?: number) => void
): Promise<ZeroShotClassifier> {
  if (clipPromise) return clipPromise;
  clipPromise = (async () => {
    onProgress?.('Loading real AI Vision Gatekeeper (cached after 1st load)…', 5);
    const clf = await pipeline(
      'zero-shot-image-classification',
      'Xenova/clip-vit-base-patch32',
      {
        dtype: 'q8',
        progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
          if (info.status === 'progress' && typeof info.progress === 'number') {
            const pct = Math.round(info.progress);
            onProgress?.(`Warming AI Vision model… ${pct}%`, pct);
          } else if (info.status === 'ready') {
            clipReady = true;
            onProgress?.('AI Vision Gatekeeper ready', 100);
          }
        },
      }
    );
    clipReady = true;
    return clf as unknown as ZeroShotClassifier;
  })();

  try {
    return await clipPromise;
  } catch (err) {
    clipPromise = null;
    clipReady = false;
    throw err;
  }
}

function parseDataUrl(dataUrl: string): { mime_type: string; data: string } | null {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  return m ? { mime_type: m[1] || 'image/jpeg', data: m[2] } : null;
}

const ZONE_LABELS: Array<{ label: string; group: InspectionZone | 'not_vehicle'; friendly: string }> = [
  // Interior (2 strong anchors)
  {
    label: 'inside interior of a car cabin showing dashboard, steering wheel, seats, or airbags',
    group: 'interior',
    friendly: 'Vehicle Interior / Cabin',
  },
  {
    label: 'close-up of a car dashboard, speedometer gauges, warning lights, or gear console',
    group: 'interior',
    friendly: 'Vehicle Dashboard & Cluster',
  },
  // Exterior (2 strong anchors covering cars, bikes, trucks, autos)
  {
    label: 'outside exterior of a car, suv, sedan, bumper, door, hood, headlight, or windshield',
    group: 'exterior',
    friendly: 'Vehicle Exterior Body',
  },
  {
    label: 'outside exterior of a motorcycle, scooter, truck, lorry, van, or auto-rickshaw',
    group: 'exterior',
    friendly: 'Vehicle Exterior (2W / Commercial)',
  },
  // Engine bay
  {
    label: 'open car hood engine bay with motor, radiator, pipes, wiring, or battery',
    group: 'engine_bay',
    friendly: 'Engine Bay / Under-Hood',
  },
  // Underbody / wheel
  {
    label: 'car tire, alloy wheel, exhaust pipe, brake, suspension, or vehicle underbody',
    group: 'underbody',
    friendly: 'Wheel / Underbody Chassis',
  },
  // Strong negative non-vehicle classes
  {
    label: 'a human face, selfie, portrait, or person standing',
    group: 'not_vehicle',
    friendly: 'Person / Selfie',
  },
  {
    label: 'food, meal, restaurant dish, snack, fruit, or drink',
    group: 'not_vehicle',
    friendly: 'Food / Drink',
  },
  {
    label: 'an animal, dog, cat, bird, or pet',
    group: 'not_vehicle',
    friendly: 'Animal / Pet',
  },
  {
    label: 'a bedroom, living room, office, sofa, chair, table, laptop, or smartphone',
    group: 'not_vehicle',
    friendly: 'Room / Furniture / Electronics',
  },
  {
    label: 'nature, trees, flowers, garden, mountain, beach, sky, or empty street',
    group: 'not_vehicle',
    friendly: 'Nature / Landscape',
  },
  {
    label: 'a screenshot of a website, app screen, text document, chart, invoice, or receipt',
    group: 'not_vehicle',
    friendly: 'Screenshot / Document',
  },
  {
    label: 'a cartoon, anime, drawing, meme, logo, icon, or plain blank wall',
    group: 'not_vehicle',
    friendly: 'Cartoon / Meme / Blank Wall',
  },
];

async function runGeminiGatekeeper(
  dataUrl: string,
  expectedSlot: 'exterior' | 'interior',
  apiKey: string
): Promise<GatekeeperResult> {
  const inline = parseDataUrl(dataUrl);
  if (!inline) {
    return {
      accepted: false,
      detectedZone: 'not_vehicle',
      confidence: 0,
      detectedLabel: 'Unreadable image',
      rejectionReason: 'Image could not be decoded. Please upload a valid JPG/PNG photo.',
      topScores: [],
      autoFindings: {},
      autoNotes: [],
      damageHint: 'none',
      engine: 'gemini_vision',
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: [
      {
        type: 'text',
        text: `You are a STRICT IRDAI motor-insurance image gatekeeper & automatic human surveyor.
The user uploaded this photo into the "${expectedSlot === 'interior' ? 'INTERIOR ONLY (cabin, dashboard, steering wheel, seats, airbags)' : 'EXTERIOR / DAMAGE (outside vehicle, engine bay, or underbody)'}" slot.

Be VERY STRICT:
- If the image is a person, selfie, food, animal, room, laptop, document, screenshot, meme, cartoon, drawing, blank wall, stock logo, or any NON-VEHICLE object, set isRealVehicle=false and detectedZone="not_vehicle".
- Only set detectedZone="interior" if it genuinely shows the INSIDE of a vehicle cabin (dashboard, steering wheel, seats, airbags, cluster, door trim, inside windshield).
- Set detectedZone="engine_bay" if it shows an open hood / motor / radiator / battery bay.
- Set detectedZone="underbody" if it shows wheel / suspension / exhaust / chassis underneath.
- Set detectedZone="exterior" ONLY for the outside body of a car/bike/lorry/EV/auto.
- Read ANY visible license plate number exactly (detectedPlateNumber, empty string if absent).
- Automatically inspect for ALL visible defects (airbagsDeployed, dashboardWarningLights, steeringOrAlignmentIssue, cabinGlassOrWaterIntrusion, seatbeltLockedOrDamaged, radiatorOrCoolantLeak, oilOrFuelLeak, engineMountsOrNoise, evBatteryWarningOrDent, underbodyOrAxleScrape, doorsOrWindowsJammed). Do NOT ask the user to tick anything.
Return strictly valid JSON.`,
      },
      { type: 'image', mime_type: inline.mime_type, data: inline.data },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          isRealVehicle: { type: 'boolean' },
          detectedZone: { type: 'string', enum: ['exterior', 'interior', 'engine_bay', 'underbody', 'not_vehicle'] },
          confidence: { type: 'number' },
          detectedObject: { type: 'string' },
          detectedPlateNumber: { type: 'string' },
          damageLevel: { type: 'string', enum: ['none', 'minor', 'moderate', 'severe'] },
          autoNotes: { type: 'array', items: { type: 'string' } },
          airbagsDeployed: { type: 'boolean' },
          dashboardWarningLights: { type: 'boolean' },
          steeringOrAlignmentIssue: { type: 'boolean' },
          cabinGlassOrWaterIntrusion: { type: 'boolean' },
          seatbeltLockedOrDamaged: { type: 'boolean' },
          radiatorOrCoolantLeak: { type: 'boolean' },
          oilOrFuelLeak: { type: 'boolean' },
          engineMountsOrNoise: { type: 'boolean' },
          evBatteryWarningOrDent: { type: 'boolean' },
          underbodyOrAxleScrape: { type: 'boolean' },
          doorsOrWindowsJammed: { type: 'boolean' },
        },
        required: ['isRealVehicle', 'detectedZone', 'confidence', 'detectedObject', 'damageLevel'],
      },
    },
  });

  const p = JSON.parse(response.output_text || '{}');
  const zone = String(p.detectedZone || 'not_vehicle') as InspectionZone | 'not_vehicle';
  const conf = Math.max(0, Math.min(100, Math.round(Number(p.confidence ?? 0))));
  const detectedLabel = String(p.detectedObject || zone);
  const detectedPlateNumber = String(p.detectedPlateNumber || '').trim() || undefined;
  const topScores: GatekeeperScoreBar[] = [
    { friendly: detectedLabel, group: zone, score: conf },
    { friendly: zone === 'not_vehicle' ? 'Real Vehicle' : 'Non-Vehicle / False', group: zone === 'not_vehicle' ? 'exterior' : 'not_vehicle', score: Math.max(0, 100 - conf) },
  ];

  if (!p.isRealVehicle || zone === 'not_vehicle' || conf < 50) {
    return {
      accepted: false,
      detectedZone: 'not_vehicle',
      confidence: conf,
      detectedLabel,
      rejectionReason: `REJECTED: Not a real vehicle image (AI detected "${detectedLabel}", ${conf}% confidence). Please upload an actual vehicle photo.`,
      topScores,
      autoFindings: {},
      autoNotes: [],
      damageHint: 'none',
      engine: 'gemini_vision',
    };
  }

  if (expectedSlot === 'interior' && zone !== 'interior') {
    return {
      accepted: false,
      detectedZone: zone,
      confidence: conf,
      detectedLabel,
      rejectionReason: `REJECTED: Interior-only section! AI detected "${detectedLabel}" (${zone.replace('_', ' ')}), NOT a vehicle interior. Upload dashboard, steering, airbags, or seats.`,
      topScores,
      autoFindings: {},
      autoNotes: [],
      damageHint: 'none',
      engine: 'gemini_vision',
    };
  }

  if (expectedSlot === 'exterior' && zone === 'interior') {
    return {
      accepted: false,
      detectedZone: zone,
      confidence: conf,
      detectedLabel,
      rejectionReason: `This is a vehicle INTERIOR photo ("${detectedLabel}"). Please upload it inside the "Interior Photos Only" section below!`,
      topScores,
      autoFindings: {},
      autoNotes: [],
      damageHint: 'none',
      engine: 'gemini_vision',
    };
  }

  const autoFindings: Partial<Omit<SurveyorInteriorChecklist, 'surveyorNotes'>> = {
    airbagsDeployed: Boolean(p.airbagsDeployed),
    dashboardWarningLights: Boolean(p.dashboardWarningLights),
    steeringOrAlignmentIssue: Boolean(p.steeringOrAlignmentIssue),
    cabinGlassOrWaterIntrusion: Boolean(p.cabinGlassOrWaterIntrusion),
    seatbeltLockedOrDamaged: Boolean(p.seatbeltLockedOrDamaged),
    radiatorOrCoolantLeak: Boolean(p.radiatorOrCoolantLeak),
    oilOrFuelLeak: Boolean(p.oilOrFuelLeak),
    engineMountsOrNoise: Boolean(p.engineMountsOrNoise),
    evBatteryWarningOrDent: Boolean(p.evBatteryWarningOrDent),
    underbodyOrAxleScrape: Boolean(p.underbodyOrAxleScrape),
    doorsOrWindowsJammed: Boolean(p.doorsOrWindowsJammed),
  };

  return {
    accepted: true,
    detectedZone: zone,
    confidence: conf,
    detectedLabel,
    detectedPlateNumber,
    topScores,
    autoFindings,
    autoNotes: Array.isArray(p.autoNotes) ? p.autoNotes.map(String) : [],
    damageHint: (['none', 'minor', 'moderate', 'severe'].includes(String(p.damageLevel))
      ? String(p.damageLevel)
      : 'moderate') as GatekeeperResult['damageHint'],
    engine: 'gemini_vision',
  };
}

/**
 * STRICT Real-Image Gatekeeper & Automatic AI Defect Surveyor.
 * - Rejects fake, unrelated, non-vehicle images immediately (ZERO fake damage boxes/costs!)
 * - Interior-only upload slot STRICTLY accepts ONLY genuine vehicle interior photos!
 * - Automatically detects interior/engine/damage findings so the user NEVER ticks a checklist.
 */
export async function validateAndAutoInspectPhoto(params: {
  dataUrl: string;
  expectedSlot: 'exterior' | 'interior';
  width: number;
  height: number;
  signal: ImageQualitySignal;
  onProgress?: (msg: string) => void;
}): Promise<GatekeeperResult> {
  const { dataUrl, expectedSlot, width, height, signal, onProgress } = params;

  // Instant sanity reject for blank, solid-color, overly dark/washed-out, or tiny icons
  if (width < 80 || height < 80 || signal.isBlankOrLowInfo || signal.brightnessMean < 14 || signal.brightnessMean > 246) {
    return {
      accepted: false,
      detectedZone: 'not_vehicle',
      confidence: 0,
      detectedLabel: 'Blank / dark / washed-out image',
      rejectionReason: 'REJECTED: Blank, too dark, overexposed, or solid-color image. Upload a clear real vehicle photo.',
      topScores: [{ friendly: 'Blank / Low Quality', group: 'not_vehicle', score: 99 }],
      autoFindings: {},
      autoNotes: [],
      damageHint: 'none',
      engine: 'offline_blocked',
    };
  }

  // Priority 1: Live Gemini Vision (highest accuracy when key is set)
  const apiKey = getGeminiApiKey();
  if (apiKey) {
    onProgress?.('AI Vision verifying photo authenticity & checking damage…');
    try {
      return await runGeminiGatekeeper(dataUrl, expectedSlot, apiKey);
    } catch {
      // Fall through to on-device CLIP Vision Gatekeeper
    }
  }

  // Priority 2: Real On-Device Zero-Shot CLIP Vision (@huggingface/transformers)
  let classifier: ZeroShotClassifier;
  try {
    classifier = await getClipClassifier(onProgress);
  } catch {
    return {
      accepted: false,
      detectedZone: 'not_vehicle',
      confidence: 0,
      detectedLabel: 'AI Vision Offline',
      rejectionReason:
        'Built-in browser AI Vision model could not download right now (check internet connection once and retry). Image held back so unverified photos cannot bypass checks.',
      topScores: [],
      autoFindings: {},
      autoNotes: [],
      damageHint: 'none',
      engine: 'offline_blocked',
    };
  }

  onProgress?.(
    expectedSlot === 'interior'
      ? 'Checking if photo is genuinely a vehicle interior…'
      : 'Verifying photo is a real vehicle & inspecting damage…'
  );

  const labelMap = new Map(ZONE_LABELS.map((l) => [l.label, l]));
  const raw = await classifier(dataUrl, ZONE_LABELS.map((l) => l.label));
  const topScores: GatekeeperScoreBar[] = raw.slice(0, 5).map((r) => {
    const meta = labelMap.get(r.label);
    return {
      friendly: meta?.friendly || r.label,
      group: meta?.group || 'not_vehicle',
      score: Math.round(r.score * 100),
    };
  });

  let interiorProb = 0;
  let exteriorProb = 0;
  let engineProb = 0;
  let underbodyProb = 0;
  let nonVehicleProb = 0;

  for (const r of raw) {
    const meta = labelMap.get(r.label);
    if (!meta) continue;
    if (meta.group === 'interior') interiorProb += r.score;
    else if (meta.group === 'exterior') exteriorProb += r.score;
    else if (meta.group === 'engine_bay') engineProb += r.score;
    else if (meta.group === 'underbody') underbodyProb += r.score;
    else nonVehicleProb += r.score;
  }

  const top = raw[0];
  const topMeta = labelMap.get(top.label);
  const vehicleBodyProb = exteriorProb + engineProb + underbodyProb;

  // Hard reject non-vehicle / fake images FIRST
  if (topMeta?.group === 'not_vehicle' || nonVehicleProb >= 0.34) {
    return {
      accepted: false,
      detectedZone: 'not_vehicle',
      confidence: Math.round(top.score * 100),
      detectedLabel: topMeta?.friendly || 'Non-vehicle object',
      rejectionReason: `REJECTED: Not a vehicle image! AI detected "${topMeta?.friendly || 'unrelated object'}" (${Math.round(
        Math.max(top.score, nonVehicleProb) * 100
      )}%). Upload a real vehicle photo.`,
      topScores,
      autoFindings: {},
      autoNotes: [],
      damageHint: 'none',
      engine: 'clip_browser',
    };
  }

  // Strict Interior-Only Enforcement
  if (expectedSlot === 'interior') {
    const isGenuineInterior =
      interiorProb >= 0.48 &&
      interiorProb > exteriorProb * 1.15 &&
      interiorProb > engineProb * 1.2 &&
      interiorProb > underbodyProb * 1.2 &&
      interiorProb > nonVehicleProb * 1.35;

    if (!isGenuineInterior) {
      const winner =
        exteriorProb >= engineProb && exteriorProb >= underbodyProb
          ? `Exterior Vehicle (${Math.round(exteriorProb * 100)}%)`
          : engineProb >= underbodyProb
          ? `Engine Bay (${Math.round(engineProb * 100)}%)`
          : `Wheel / Underbody (${Math.round(underbodyProb * 100)}%)`;

      return {
        accepted: false,
        detectedZone: exteriorProb >= engineProb ? 'exterior' : 'engine_bay',
        confidence: Math.round(interiorProb * 100),
        detectedLabel: winner,
        rejectionReason: `REJECTED: Interior-only section! AI detected ${winner} instead of a cabin interior (interior match only ${Math.round(
          interiorProb * 100
        )}%). Upload dashboard, steering wheel, seats, or airbag photos only.`,
        topScores,
        autoFindings: {},
        autoNotes: [],
        damageHint: 'none',
        engine: 'clip_browser',
      };
    }
  } else {
    // Exterior / Damage dropzone rejects Interior photos & rejects ambiguous non-vehicles
    if (interiorProb >= 0.5 && interiorProb > vehicleBodyProb * 1.15) {
      return {
        accepted: false,
        detectedZone: 'interior',
        confidence: Math.round(interiorProb * 100),
        detectedLabel: 'Vehicle Interior / Cabin',
        rejectionReason: `This is a vehicle INTERIOR photo (${Math.round(
          interiorProb * 100
        )}%). Upload it in the "Interior Photos Only" slot below!`,
        topScores,
        autoFindings: {},
        autoNotes: [],
        damageHint: 'none',
        engine: 'clip_browser',
      };
    }

    if (vehicleBodyProb < 0.48 || vehicleBodyProb <= nonVehicleProb * 1.35) {
      return {
        accepted: false,
        detectedZone: 'not_vehicle',
        confidence: Math.round(vehicleBodyProb * 100),
        detectedLabel: topMeta?.friendly || 'Unclear / false image',
        rejectionReason: `REJECTED: Could not confirm a real vehicle in this photo (vehicle confidence ${Math.round(
          vehicleBodyProb * 100
        )}%). Please upload a clear photo of the vehicle damage.`,
        topScores,
        autoFindings: {},
        autoNotes: [],
        damageHint: 'none',
        engine: 'clip_browser',
      };
    }
  }

  // Decide exact accepted zone
  let detectedZone: InspectionZone = 'exterior';
  let confidence = Math.round(exteriorProb * 100);
  let detectedLabel = 'Vehicle Exterior Body';

  if (expectedSlot === 'interior') {
    detectedZone = 'interior';
    confidence = Math.round(interiorProb * 100);
    detectedLabel = 'Vehicle Interior / Cabin';
  } else if (engineProb >= 0.42 && engineProb > exteriorProb) {
    detectedZone = 'engine_bay';
    confidence = Math.round(engineProb * 100);
    detectedLabel = 'Engine Bay / Under-Hood';
  } else if (underbodyProb >= 0.42 && underbodyProb > exteriorProb) {
    detectedZone = 'underbody';
    confidence = Math.round(underbodyProb * 100);
    detectedLabel = 'Wheel / Underbody Chassis';
  } else {
    confidence = Math.round(Math.max(exteriorProb, vehicleBodyProb * 0.85) * 100);
  }

  // Pass 2: AUTOMATIC AI Defect Inspection (default = 'none' so clean cars are ALWAYS marked SAFE!)
  onProgress?.(`AI automatically inspecting ${detectedZone.replace('_', ' ')} damages…`);
  const autoFindings: Partial<Omit<SurveyorInteriorChecklist, 'surveyorNotes'>> = {};
  const autoNotes: string[] = [];
  let damageHint: GatekeeperResult['damageHint'] = 'none';

  if (detectedZone === 'interior') {
    const res = await classifier(dataUrl, [
      'deployed white inflated car airbag bursting from steering wheel or dashboard after crash',
      'glowing red or orange warning lights check engine airbag ABS on car dashboard speedometer',
      'shattered cracked windshield glass or glass shards inside car cabin',
      'flooded muddy wet water-damaged car interior seats and floor',
      'torn broken damaged car door panel or seat trim',
      'clean intact undamaged car interior dashboard steering wheel and seats',
      'normal modern car cabin showroom interior in good condition',
    ]);
    const scoreOf = (substr: string) =>
      res.find((r) => r.label.includes(substr))?.score ?? 0;

    const airbag = scoreOf('airbag bursting');
    const warn = scoreOf('warning lights');
    const glass = scoreOf('shattered cracked windshield');
    const flood = scoreOf('flooded muddy');
    const door = scoreOf('torn broken');
    const clean = scoreOf('clean intact') + scoreOf('normal modern car cabin');

    if (airbag >= 0.36 && airbag > clean * 0.7) {
      autoFindings.airbagsDeployed = true;
      autoNotes.push(`AI detected deployed SRS airbag (${Math.round(airbag * 100)}%)`);
    }
    if (warn >= 0.38 && warn > clean * 0.75) {
      autoFindings.dashboardWarningLights = true;
      autoNotes.push(`AI detected active dashboard warning light(s) (${Math.round(warn * 100)}%)`);
    }
    if (glass >= 0.38 && glass > clean * 0.75) {
      autoFindings.cabinGlassOrWaterIntrusion = true;
      autoNotes.push(`AI detected shattered/cracked cabin glass (${Math.round(glass * 100)}%)`);
    }
    if (flood >= 0.38 && flood > clean * 0.75) {
      autoFindings.cabinGlassOrWaterIntrusion = true;
      autoNotes.push(`AI detected cabin flood/water damage (${Math.round(flood * 100)}%)`);
    }
    if (door >= 0.40 && door > clean * 0.8) {
      autoFindings.doorsOrWindowsJammed = true;
      autoNotes.push(`AI detected interior door/trim damage (${Math.round(door * 100)}%)`);
    }

    if (autoFindings.airbagsDeployed) {
      damageHint = 'severe';
    } else if (autoNotes.length > 0) {
      damageHint = 'moderate';
    } else {
      damageHint = 'none';
      autoNotes.push(`SAFE — AI verified intact cabin interior (${Math.round(Math.max(clean, 0.5) * 100)}% clean, no damage)`);
    }
  } else if (detectedZone === 'engine_bay') {
    const res = await classifier(dataUrl, [
      'damaged leaking oil coolant smoke or crushed radiator inside open car engine bay',
      'broken disconnected wires or shifted engine mounts under car hood',
      'clean intact undamaged car engine bay and radiator',
      'normal tidy engine compartment in working condition',
    ]);
    const scoreOf = (substr: string) =>
      res.find((r) => r.label.includes(substr))?.score ?? 0;
    const leak = scoreOf('leaking oil coolant');
    const mounts = scoreOf('disconnected wires');
    const clean = scoreOf('clean intact') + scoreOf('normal tidy engine');
    if (leak >= 0.38 && leak > clean * 0.75) {
      autoFindings.radiatorOrCoolantLeak = true;
      autoFindings.oilOrFuelLeak = true;
      autoNotes.push(`AI detected radiator/coolant/oil damage in engine bay (${Math.round(leak * 100)}%)`);
      damageHint = 'severe';
    } else if (mounts >= 0.40 && mounts > clean * 0.8) {
      autoFindings.engineMountsOrNoise = true;
      autoNotes.push(`AI detected harness/mount disruption under hood (${Math.round(mounts * 100)}%)`);
      damageHint = 'moderate';
    } else {
      damageHint = 'none';
      autoNotes.push(`SAFE — AI inspected engine bay: clean, no leaks detected (${Math.round(Math.max(clean, 0.5) * 100)}%)`);
    }
  } else {
    // Exterior or underbody — balanced clean vs damage comparison so undamaged cars NEVER trigger fake damage!
    const res = await classifier(dataUrl, [
      'severely crushed wrecked smashed car accident collision damage',
      'dented car bumper bent fender cracked headlight or broken windshield damage',
      'deep scratch or paint scuff damage on car body panel',
      'clean shiny undamaged showroom car exterior with no dents or scratches',
      'normal intact vehicle parked on road in perfect undamaged condition',
    ]);
    const scoreOf = (substr: string) =>
      res.find((r) => r.label.includes(substr))?.score ?? 0;
    const severe = scoreOf('severely crushed');
    const mod = scoreOf('dented car bumper');
    const minor = scoreOf('deep scratch');
    const clean = scoreOf('clean shiny undamaged') + scoreOf('normal intact vehicle');
    const totalDamage = severe + mod + minor;

    if (severe >= 0.32 && severe >= clean * 0.75) {
      damageHint = 'severe';
      autoNotes.push(`AI detected severe structural/collision damage (${Math.round(severe * 100)}%)`);
      if (detectedZone === 'underbody') autoFindings.underbodyOrAxleScrape = true;
    } else if (mod >= 0.34 && (mod + severe) >= clean * 0.85) {
      damageHint = 'moderate';
      autoNotes.push(`AI detected moderate panel dent / lamp / glass damage (${Math.round(mod * 100)}%)`);
    } else if (minor >= 0.36 && totalDamage > clean * 1.15) {
      damageHint = 'minor';
      autoNotes.push(`AI detected minor cosmetic scratch / scuff (${Math.round(minor * 100)}%)`);
    } else {
      damageHint = 'none';
      autoNotes.push(`SAFE — No visible damage detected (${Math.round(Math.max(clean, 1 - totalDamage) * 100)}% intact)`);
    }
  }

  return {
    accepted: true,
    detectedZone,
    confidence,
    detectedLabel,
    topScores,
    autoFindings,
    autoNotes,
    damageHint,
    engine: 'clip_browser',
  };
}

/**
 * Automatically aggregates AI-detected defects from ALL accepted photos
 * so the user NEVER has to manually tick checkboxes.
 */
export function buildAutoChecklistFromPhotos(
  photos: Array<{ aiFindings?: Partial<Omit<SurveyorInteriorChecklist, 'surveyorNotes'>>; aiDetectedSummary?: string }>
): SurveyorInteriorChecklist {
  const merged: SurveyorInteriorChecklist = {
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
  const notes: string[] = [];
  for (const p of photos) {
    if (p.aiFindings) {
      for (const [k, v] of Object.entries(p.aiFindings)) {
        if (v === true && k in merged) {
          (merged as unknown as Record<string, boolean>)[k] = true;
        }
      }
    }
    if (p.aiDetectedSummary) notes.push(p.aiDetectedSummary);
  }
  merged.surveyorNotes = notes.join(' | ');
  return merged;
}
