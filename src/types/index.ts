export type VehicleType = 'car' | 'bike' | 'lorry' | 'ev' | 'auto';

export type PolicyType = 'Comprehensive' | 'Zero-Dep' | 'Third-Party';

export type UserRole = 'owner' | 'adjuster';

export type PartTier = 'oem' | 'aftermarket' | 'refurbished';

export type RepairAction = 'repair' | 'replace' | 'polish';

export type Severity = 'minor' | 'moderate' | 'severe';

export type SafetyStatus = 'safe' | 'caution' | 'unsafe_tow';

export type SafetyStageLevel = 1 | 2 | 3 | 4;

export type InspectionZone = 'exterior' | 'interior' | 'engine_bay' | 'underbody';

export type MaterialClass = 'metal' | 'plastic' | 'glass' | 'rubber' | 'fiberglass' | 'electronic';

export type PlateMatchStatus = 'exact_match' | 'partial_match' | 'mismatch' | 'unreadable' | 'not_checked';

export type ClaimStatus =
  | 'draft'
  | 'authenticity_checking'
  | 'submitted'
  | 'flagged'
  | 'pending_review'
  | 'rescan_requested'
  | 'approved'
  | 'parts_ordered'
  | 'in_repair'
  | 'ready_for_pickup'
  | 'rejected';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  age?: number;
  address: string;
  city: string;
  state: string;
  licenseNumber: string;
  emergencyContact: string;
  role: UserRole;
  onboardingComplete: boolean;
  activeVehicleId?: string;
  photoURL?: string;
  theme?: 'dark' | 'light';
  createdAt: string;
  updatedAt: string;
}

export type BaselineAngle = 'front' | 'rear' | 'left' | 'right' | 'plate' | 'odometer';

export interface PhotoMetadata {
  dateTimeOriginal?: string;
  make?: string;
  model?: string;
  software?: string;
  gpsLat?: number;
  gpsLng?: number;
  width?: number;
  height?: number;
  fileSize?: number;
  mimeType?: string;
  editedSoftwareDetected?: boolean;
  suspiciousFlags: string[];
}

export interface ImageQualitySignal {
  entropyScore: number;
  edgeDensity: number;
  redRustRatio: number;
  darkFractureRatio: number;
  aspectIsScreenshot: boolean;
  isBlankOrLowInfo: boolean;
  brightnessMean: number;
  visualHashTag: string;
}

export interface DetectedHotspotBox {
  id: string;
  x: number; // % 0..100
  y: number; // % 0..100
  w: number; // % 0..100
  h: number; // % 0..100
  score: number; // 0..100 anomaly intensity
  severity: Severity;
  label: string;
  estimatedInr: number;
}

export interface PerImageSafetyResult {
  stage: SafetyStageLevel;
  label: string;
  shortLabel: string;
  status: SafetyStatus;
  colorTone: 'red' | 'yellow' | 'green';
  verdictText: string;
  score: number;
  maxSpeedKmh: number;
  towingRequired: boolean;
  estMinCostInr: number;
  estMaxCostInr: number;
  exactEstCostInr: number;
  summary: string;
  drivers: string[];
  hotspots: DetectedHotspotBox[];
}

export interface StoredPhoto {
  id: string;
  url: string;
  storagePath?: string;
  angle: string;
  inspectionZone?: InspectionZone;
  dHash: string;
  averageRgb?: [number, number, number];
  capturedAt: string;
  source: 'upload' | 'live_camera';
  metadata?: PhotoMetadata;
  elaDataUrl?: string;
  elaScore?: number;
  qualitySignal?: ImageQualitySignal;
  safetyStage?: PerImageSafetyResult;
  aiCategory?: InspectionZone;
  aiDetectedSummary?: string;
  aiConfidence?: number;
  aiTopScores?: Array<{ friendly: string; group: string; score: number }>;
  aiDetectedPlate?: string;
  aiFindings?: Partial<Omit<SurveyorInteriorChecklist, 'surveyorNotes'>>;
  aiDamageSeverityHint?: 'none' | 'minor' | 'moderate' | 'severe';
  aiEngine?: 'gemini_vision' | 'clip_browser';
  previewDataUrl?: string;
}

export interface SurveyorInteriorChecklist {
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
  surveyorNotes: string;
}

export interface InsurancePolicy {
  insurer: string;
  policyNumber: string;
  policyType: PolicyType;
  idv: number;
  deductible: number;
  ncbPercent: number;
  validFrom: string;
  validTo: string;
  roadsideAssistance: boolean;
  engineProtect?: boolean;
  zeroDepAddOn?: boolean;
  claimRatioPercent?: number;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  vehicleType: VehicleType;
  make: string;
  model: string;
  variant: string;
  year: number;
  fuelType: 'Petrol' | 'Diesel' | 'Electric' | 'CNG' | 'Hybrid';
  plateNumber: string;
  vinLast6: string;
  color: string;
  odometerKm: number;
  rcExpiry: string;
  pucExpiry: string;
  policy: InsurancePolicy;
  baselinePhotos: StoredPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface VehiclePartDefinition {
  id: string;
  label: string;
  zoneGroup: string;
  basePartPriceInr: number;
  baseLaborInr: number;
  estimatedDays: number;
  meshKey: string;
  material?: MaterialClass;
  inspectionZone?: InspectionZone;
  safetyCritical?: boolean;
}

export interface AuthenticityCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  score: number;
}

export interface PlateVerification {
  registeredPlate: string;
  detectedPlate?: string;
  formatValid: boolean;
  status: PlateMatchStatus;
  confidence: number;
  reason: string;
}

export interface SafetyAssessment {
  status: SafetyStatus;
  colorTone: 'red' | 'yellow' | 'green';
  stageLevel?: SafetyStageLevel;
  stageLabel?: string;
  score: number;
  headline: string;
  maxRecommendedSpeedKmh: number;
  towingRecommended: boolean;
  riskFactors: string[];
  actionChecklist: string[];
}

export interface AuthenticityReport {
  overallScore: number;
  verdict: 'verified' | 'review_required' | 'flagged_spam';
  isOriginal: boolean;
  matchesRegisteredVehicle: boolean;
  duplicateMatchFound: boolean;
  duplicateMatchDetail?: string;
  preExistingDamageDetected: boolean;
  aiGeneratedSuspected: boolean;
  tamperingSuspected: boolean;
  plateVerification?: PlateVerification;
  spamReasons?: string[];
  verificationCode?: string;
  summary: string;
  checks: AuthenticityCheckItem[];
  analyzedAt: string;
  engine: 'gemini_plus_forensics' | 'local_forensics_only';
  photoHashesChecked: string[];
}

export interface DamagedPartItem {
  id: string;
  partId: string;
  partName: string;
  zoneGroup: string;
  inspectionZone: InspectionZone;
  material: MaterialClass;
  damageTypes: string[];
  severity: Severity;
  confidence: number;
  recommendedAction: RepairAction;
  selectedAction: RepairAction;
  selectedTier: PartTier;
  partCostInr: number;
  laborCostInr: number;
  paintCostInr: number;
  depreciationInr?: number;
  subtotalInr: number;
  repairDays: number;
  description: string;
  photoUrl?: string;
  photoId?: string;
  isPreExisting?: boolean;
  box?: { x: number; y: number; w: number; h: number };
}

export interface CostBreakdown {
  exteriorTotalInr: number;
  interiorTotalInr: number;
  engineBayTotalInr: number;
  underbodyTotalInr: number;
  hiddenContingencyInr: number;
  partsTotalInr: number;
  laborTotalInr: number;
  paintTotalInr: number;
  subtotalInr: number;
  gstInr: number;
  grossTotalInr: number;
  depreciationInr: number;
  deductibleInr: number;
  insuranceCoversInr: number;
  outOfPocketInr: number;
  estimatedNcbLossInr: number;
  idvUtilizationPercent: number;
  isTotalLossCandidate: boolean;
  firRecommended: boolean;
  shouldClaimAdvice: 'claim' | 'borderline' | 'pay_yourself';
  shouldClaimReason: string;
  estimatedDays: number;
  deterministicSignature?: string;
  depreciationNotes?: string[];
}

export interface CrashSite {
  lat: number;
  lng: number;
  address: string;
  occurredAt: string;
  weather: string;
  description: string;
  firNumber?: string;
  policeStation?: string;
  towingRequested?: boolean;
}

export interface MechanicShop {
  id: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  rating?: number; // undefined for OSM live results (no fabricated ratings!)
  reviewCount?: number;
  phone?: string;
  website?: string;
  openingHours?: string;
  brand?: string;
  isCashlessPartner: boolean;
  insurersSupported: string[];
  vehicleTypes: VehicleType[];
  evCertified: boolean;
  towing24x7: boolean;
  openNow?: boolean;
  waitTimeMins?: number;
  avgTurnaroundDays?: number;
  laborRatePerHrInr?: number;
  specializations: string[];
  source: 'partner_network' | 'osm_live';
}

export interface TimelineEvent {
  status: ClaimStatus;
  label: string;
  timestamp: string;
  actor: string;
  note?: string;
}

export interface ClaimRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  vehicleId: string;
  vehicleSummary: {
    vehicleType: VehicleType;
    make: string;
    model: string;
    year: number;
    plateNumber: string;
    color: string;
    fuelType: string;
    odometerKm: number;
  };
  policySummary: InsurancePolicy;
  status: ClaimStatus;
  authenticity: AuthenticityReport;
  safetyAssessment?: SafetyAssessment;
  interiorChecklist?: SurveyorInteriorChecklist;
  damageItems: DamagedPartItem[];
  costBreakdown: CostBreakdown;
  uploadedPhotos: StoredPhoto[];
  crashSite?: CrashSite;
  selectedMechanic?: MechanicShop;
  linkedOrderId?: string;
  notes?: string;
  adjusterDecision?: 'approved' | 'rejected' | 'rescan_requested';
  adjusterNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  timeline: TimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface SparePartImage {
  url: string;
  angle: string;
  caption: string;
}

export interface SparePartProduct {
  id: string;
  partId: string;
  name: string;
  category: string;
  vehicleTypes: VehicleType[];
  compatibleMakes: string[];
  sku: string;
  hsnCode: string;
  material: MaterialClass;
  inStock: boolean;
  rating: number;
  description: string;
  images: [SparePartImage, SparePartImage, SparePartImage];
  specs: Array<{ label: string; value: string }>;
  tiers: Record<
    PartTier,
    {
      priceInr: number;
      brand: string;
      warrantyMonths: number;
      deliveryDays: number;
      badge: string;
    }
  >;
}

export interface CartItem {
  product: SparePartProduct;
  tier: PartTier;
  quantity: number;
  linkedClaimPartId?: string;
}

export interface PartsOrder {
  id: string;
  ownerId: string;
  claimId?: string;
  items: {
    productId: string;
    name: string;
    tier: PartTier;
    unitPriceInr: number;
    quantity: number;
    brand: string;
  }[];
  subtotalInr: number;
  gstInr: number;
  shippingInr: number;
  totalInr: number;
  deliveryMode: 'home' | 'mechanic';
  deliveryAddress: string;
  mechanicName?: string;
  status: 'placed' | 'confirmed' | 'shipped' | 'delivered';
  createdAt: string;
}

export interface MechanicBooking {
  id: string;
  ownerId: string;
  claimId?: string;
  vehiclePlate: string;
  vehicleLabel: string;
  mechanic: MechanicShop;
  slotDate: string;
  slotTime: string;
  towingNeeded: boolean;
  attachedDamageSummary?: string;
  estimatedQuoteInr?: number;
  status: 'requested' | 'confirmed' | 'in_service' | 'completed';
  createdAt: string;
}

export interface VaultDocument {
  id: string;
  ownerId: string;
  docType: 'RC Book' | 'Driving License' | 'Insurance Policy' | 'PUC Certificate' | 'FIR Copy' | 'KYC (Aadhaar/PAN)' | 'Invoice';
  title: string;
  number?: string;
  expiryDate?: string;
  url: string;
  storagePath?: string;
  uploadedAt: string;
}

export interface AssessmentDraft {
  id: string;
  ownerId: string;
  vehicleId: string;
  step: 1 | 2 | 3;
  title: string;
  uploadedPhotos: StoredPhoto[];
  crashSite?: CrashSite;
  authenticity?: AuthenticityReport;
  safetyAssessment?: SafetyAssessment;
  interiorChecklist?: SurveyorInteriorChecklist;
  damageItems: DamagedPartItem[];
  selectedMechanic?: MechanicShop;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}
