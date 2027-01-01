import type { VehiclePartDefinition, VehicleType } from '../types';

export interface VehicleCategoryMeta {
  type: VehicleType;
  label: string;
  shortLabel: string;
  tagline: string;
  sampleMakes: Record<string, string[]>;
  costMultiplier: number;
  laborRatePerHrInr: number;
  defaultFuel: 'Petrol' | 'Diesel' | 'Electric' | 'CNG' | 'Hybrid';
  plateHint: string;
  parts: VehiclePartDefinition[];
}

export const INDIAN_INSURERS = [
  'HDFC ERGO General Insurance',
  'ICICI Lombard',
  'Bajaj Allianz General Insurance',
  'Tata AIG General Insurance',
  'Acko General Insurance',
  'Go Digit General Insurance',
  'New India Assurance',
  'SBI General Insurance',
  'Reliance General Insurance',
  'United India Insurance',
];

export const INDIAN_STATES = [
  'Tamil Nadu',
  'Karnataka',
  'Maharashtra',
  'Delhi',
  'Telangana',
  'Kerala',
  'Gujarat',
  'West Bengal',
  'Rajasthan',
  'Uttar Pradesh',
  'Andhra Pradesh',
  'Punjab',
  'Haryana',
  'Madhya Pradesh',
];

export const BASELINE_ANGLES = [
  { id: 'front', label: 'Front View', hint: 'Straight-on showing bumper, grille & headlamps' },
  { id: 'rear', label: 'Rear View', hint: 'Straight-on showing tail lamps & rear bumper' },
  { id: 'left', label: 'Left Side', hint: 'Full side profile from driver/passenger left' },
  { id: 'right', label: 'Right Side', hint: 'Full side profile from opposite side' },
  { id: 'plate', label: 'License Plate', hint: 'Clear close-up of the registration number plate' },
  { id: 'odometer', label: 'Odometer', hint: 'Dashboard reading showing current kilometres' },
] as const;

export const VEHICLE_CATALOG: Record<VehicleType, VehicleCategoryMeta> = {
  car: {
    type: 'car',
    label: 'Car / SUV',
    shortLabel: 'Car',
    tagline: 'Hatchbacks, Sedans, Compact & Full-Size SUVs',
    costMultiplier: 1.0,
    laborRatePerHrInr: 650,
    defaultFuel: 'Petrol',
    plateHint: 'TN-09-AB-1234',
    sampleMakes: {
      'Maruti Suzuki': ['Swift', 'Baleno', 'Brezza', 'Grand Vitara', 'Dzire', 'Ertiga'],
      Hyundai: ['Creta', 'i20', 'Venue', 'Verna', 'Exter'],
      Tata: ['Nexon', 'Punch', 'Harrier', 'Safari', 'Altroz'],
      Mahindra: ['XUV700', 'Scorpio-N', 'Thar', 'XUV 3XO'],
      Honda: ['City', 'Elevate', 'Amaze'],
      Toyota: ['Innova Hycross', 'Fortuner', 'Urban Cruiser Hyryder'],
      Kia: ['Seltos', 'Sonet', 'Carens'],
      Volkswagen: ['Virtus', 'Taigun'],
      Skoda: ['Slavia', 'Kushaq'],
    },
    parts: [
      { id: 'front_bumper', label: 'Front Bumper', zoneGroup: 'Front', basePartPriceInr: 9500, baseLaborInr: 3200, estimatedDays: 3, meshKey: 'front_bumper' },
      { id: 'hood', label: 'Hood / Bonnet', zoneGroup: 'Hood', basePartPriceInr: 14500, baseLaborInr: 4200, estimatedDays: 4, meshKey: 'hood' },
      { id: 'windshield', label: 'Front Windshield', zoneGroup: 'Windows', basePartPriceInr: 11800, baseLaborInr: 2800, estimatedDays: 2, meshKey: 'windshield' },
      { id: 'headlights', label: 'Headlights (LED/Halogen)', zoneGroup: 'Headlights', basePartPriceInr: 12000, baseLaborInr: 1800, estimatedDays: 2, meshKey: 'headlights' },
      { id: 'left_side', label: 'Left Quarter & Fender', zoneGroup: 'Left side', basePartPriceInr: 10500, baseLaborInr: 3800, estimatedDays: 5, meshKey: 'left_side' },
      { id: 'right_side', label: 'Right Quarter & Fender', zoneGroup: 'Right side', basePartPriceInr: 10500, baseLaborInr: 3800, estimatedDays: 5, meshKey: 'right_side' },
      { id: 'doors', label: 'Doors (Side Panel)', zoneGroup: 'Doors', basePartPriceInr: 16000, baseLaborInr: 4600, estimatedDays: 6, meshKey: 'doors' },
      { id: 'roof', label: 'Roof Panel', zoneGroup: 'Roof', basePartPriceInr: 22000, baseLaborInr: 6500, estimatedDays: 8, meshKey: 'roof' },
      { id: 'mirrors', label: 'ORVM Side Mirrors', zoneGroup: 'Mirrors', basePartPriceInr: 4800, baseLaborInr: 900, estimatedDays: 1, meshKey: 'mirrors' },
      { id: 'trunk', label: 'Boot / Tailgate', zoneGroup: 'Trunk', basePartPriceInr: 13500, baseLaborInr: 4000, estimatedDays: 5, meshKey: 'trunk' },
      { id: 'rear_bumper', label: 'Rear Bumper & Taillamps', zoneGroup: 'Back', basePartPriceInr: 9200, baseLaborInr: 3000, estimatedDays: 3, meshKey: 'rear_bumper' },
      { id: 'wheels', label: 'Alloy Wheels & Tyres', zoneGroup: 'Wheels', basePartPriceInr: 11200, baseLaborInr: 1200, estimatedDays: 1, meshKey: 'wheels' },
    ],
  },
  bike: {
    type: 'bike',
    label: 'Bike / Scooter',
    shortLabel: 'Bike',
    tagline: 'Motorcycles, Commuters, Cruisers & Scooters',
    costMultiplier: 0.42,
    laborRatePerHrInr: 350,
    defaultFuel: 'Petrol',
    plateHint: 'KA-01-MJ-4821',
    sampleMakes: {
      'Royal Enfield': ['Classic 350', 'Hunter 350', 'Meteor 350', 'Himalayan 450', 'Continental GT'],
      Honda: ['Activa 6G', 'CB350', 'Shine', 'Unicorn', 'Dio'],
      TVS: ['Apache RTR 160', 'Apache RR 310', 'Jupiter', 'Ntorq 125', 'Raider'],
      Bajaj: ['Pulsar N160', 'Pulsar NS200', 'Dominar 400', 'Platina'],
      Yamaha: ['MT-15', 'R15 V4', 'FZ-S', 'RayZR'],
      KTM: ['Duke 200', 'Duke 390', 'RC 200', 'Adventure 390'],
      Hero: ['Splendor Plus', 'Xpulse 200', 'Xtreme 160R'],
      Ather: ['450X', 'Rizta'],
      Ola: ['S1 Pro', 'S1 Air'],
    },
    parts: [
      { id: 'headlight_visor', label: 'Headlight & Visor', zoneGroup: 'Front', basePartPriceInr: 3800, baseLaborInr: 850, estimatedDays: 2, meshKey: 'headlights' },
      { id: 'front_fork', label: 'Front Fork & Mudguard', zoneGroup: 'Front Fork', basePartPriceInr: 6200, baseLaborInr: 1800, estimatedDays: 3, meshKey: 'front_bumper' },
      { id: 'fairing', label: 'Side Fairing & Cowl', zoneGroup: 'Fairing', basePartPriceInr: 5400, baseLaborInr: 1400, estimatedDays: 3, meshKey: 'left_side' },
      { id: 'fuel_tank', label: 'Fuel Tank', zoneGroup: 'Fuel Tank', basePartPriceInr: 8900, baseLaborInr: 2200, estimatedDays: 5, meshKey: 'hood' },
      { id: 'handlebar', label: 'Handlebar & Levers', zoneGroup: 'Handlebar', basePartPriceInr: 2600, baseLaborInr: 750, estimatedDays: 1, meshKey: 'windshield' },
      { id: 'exhaust', label: 'Exhaust Silencer', zoneGroup: 'Exhaust', basePartPriceInr: 6800, baseLaborInr: 1100, estimatedDays: 2, meshKey: 'right_side' },
      { id: 'seat_cowl', label: 'Seat & Rear Cowl', zoneGroup: 'Seat', basePartPriceInr: 3200, baseLaborInr: 700, estimatedDays: 2, meshKey: 'roof' },
      { id: 'mirrors', label: 'Rear-View Mirrors', zoneGroup: 'Mirrors', basePartPriceInr: 950, baseLaborInr: 250, estimatedDays: 1, meshKey: 'mirrors' },
      { id: 'rear_fender', label: 'Tail Lamp & Rear Fender', zoneGroup: 'Back', basePartPriceInr: 2900, baseLaborInr: 800, estimatedDays: 2, meshKey: 'rear_bumper' },
      { id: 'wheels', label: 'Rim, Tyre & Disc Brake', zoneGroup: 'Wheels', basePartPriceInr: 5800, baseLaborInr: 950, estimatedDays: 2, meshKey: 'wheels' },
    ],
  },
  lorry: {
    type: 'lorry',
    label: 'Lorry / Truck',
    shortLabel: 'Lorry',
    tagline: 'Heavy Commercial Trucks, Tippers & Freight Carriers',
    costMultiplier: 2.35,
    laborRatePerHrInr: 950,
    defaultFuel: 'Diesel',
    plateHint: 'MH-12-TR-7742',
    sampleMakes: {
      'Tata Motors': ['Prima 5530.S', 'Signa 2823', 'LPT 1618', 'Ultra T.16'],
      'Ashok Leyland': ['Boss 1415', 'AVTR 2820', 'Ecomet 1615', 'Dost+'],
      Eicher: ['Pro 2095', 'Pro 3015', 'Pro 6028'],
      'BharatBenz': ['1923C', '2823R', '3528CM'],
      Mahindra: ['Blazo X 28', 'Furio 14', 'Jayo'],
    },
    parts: [
      { id: 'heavy_bumper', label: 'Heavy Steel Front Bumper', zoneGroup: 'Front', basePartPriceInr: 24000, baseLaborInr: 6800, estimatedDays: 5, meshKey: 'front_bumper' },
      { id: 'cab', label: 'Driver Cabin Shell', zoneGroup: 'Cabin', basePartPriceInr: 68000, baseLaborInr: 18500, estimatedDays: 12, meshKey: 'hood' },
      { id: 'windshield', label: 'Wide Cabin Windshield', zoneGroup: 'Windshield', basePartPriceInr: 26500, baseLaborInr: 5200, estimatedDays: 3, meshKey: 'windshield' },
      { id: 'headlights', label: 'Heavy Headlamp Assembly', zoneGroup: 'Headlights', basePartPriceInr: 14500, baseLaborInr: 2600, estimatedDays: 2, meshKey: 'headlights' },
      { id: 'left_side', label: 'Left Side Panel & Steps', zoneGroup: 'Left side', basePartPriceInr: 22000, baseLaborInr: 6500, estimatedDays: 6, meshKey: 'left_side' },
      { id: 'right_side', label: 'Right Side Panel & Tank', zoneGroup: 'Right side', basePartPriceInr: 26000, baseLaborInr: 7200, estimatedDays: 6, meshKey: 'right_side' },
      { id: 'cargo_box', label: 'Cargo Container / Body', zoneGroup: 'Cargo Box', basePartPriceInr: 82000, baseLaborInr: 24000, estimatedDays: 14, meshKey: 'roof' },
      { id: 'tailgate', label: 'Rear Tailgate & Lock Bar', zoneGroup: 'Back', basePartPriceInr: 28000, baseLaborInr: 6400, estimatedDays: 6, meshKey: 'rear_bumper' },
      { id: 'mirrors', label: 'Wide-Angle Mirrors', zoneGroup: 'Mirrors', basePartPriceInr: 6800, baseLaborInr: 1400, estimatedDays: 1, meshKey: 'mirrors' },
      { id: 'wheels', label: 'Axle & Dual Heavy Tyres', zoneGroup: 'Axles & Tyres', basePartPriceInr: 42000, baseLaborInr: 5800, estimatedDays: 4, meshKey: 'wheels' },
    ],
  },
  ev: {
    type: 'ev',
    label: 'Electric Vehicle (EV)',
    shortLabel: 'EV',
    tagline: 'Battery Electric Cars with HV Pack Diagnostics',
    costMultiplier: 1.28,
    laborRatePerHrInr: 850,
    defaultFuel: 'Electric',
    plateHint: 'DL-03-EV-2099',
    sampleMakes: {
      'Tata EV': ['Nexon.ev', 'Punch.ev', 'Tiago.ev', 'Curvv.ev'],
      MG: ['ZS EV', 'Windsor EV', 'Comet EV'],
      Mahindra: ['BE 6', 'XEV 9e', 'XUV400'],
      Hyundai: ['Ioniq 5', 'Creta Electric'],
      BYD: ['Atto 3', 'Seal', 'eMAX 7'],
    },
    parts: [
      { id: 'front_bumper', label: 'Front Aero Bumper & Sensors', zoneGroup: 'Front', basePartPriceInr: 16500, baseLaborInr: 4800, estimatedDays: 4, meshKey: 'front_bumper' },
      { id: 'hood', label: 'Frunk / Bonnet Assembly', zoneGroup: 'Hood', basePartPriceInr: 18500, baseLaborInr: 4600, estimatedDays: 4, meshKey: 'hood' },
      { id: 'battery_pack', label: 'Underbody HV Battery Shield', zoneGroup: 'Battery Pack', basePartPriceInr: 48000, baseLaborInr: 11500, estimatedDays: 10, meshKey: 'doors' },
      { id: 'charging_port', label: 'Charging Port Flap & Harness', zoneGroup: 'Charging Port', basePartPriceInr: 11500, baseLaborInr: 3200, estimatedDays: 3, meshKey: 'left_side' },
      { id: 'windshield', label: 'ADAS Camera Windshield', zoneGroup: 'Windows', basePartPriceInr: 19500, baseLaborInr: 4400, estimatedDays: 3, meshKey: 'windshield' },
      { id: 'headlights', label: 'Matrix LED Lightbar', zoneGroup: 'Headlights', basePartPriceInr: 22500, baseLaborInr: 2600, estimatedDays: 3, meshKey: 'headlights' },
      { id: 'right_side', label: 'Right Quarter Panel', zoneGroup: 'Right side', basePartPriceInr: 14200, baseLaborInr: 4400, estimatedDays: 5, meshKey: 'right_side' },
      { id: 'roof', label: 'Panoramic Glass Roof', zoneGroup: 'Roof', basePartPriceInr: 38000, baseLaborInr: 8200, estimatedDays: 9, meshKey: 'roof' },
      { id: 'mirrors', label: '360° Camera ORVM', zoneGroup: 'Mirrors', basePartPriceInr: 11200, baseLaborInr: 2100, estimatedDays: 2, meshKey: 'mirrors' },
      { id: 'rear_bumper', label: 'Rear Diffuser & Radar', zoneGroup: 'Back', basePartPriceInr: 15800, baseLaborInr: 4200, estimatedDays: 4, meshKey: 'rear_bumper' },
      { id: 'wheels', label: 'Aero Alloy & Low-RR Tyre', zoneGroup: 'Wheels', basePartPriceInr: 15600, baseLaborInr: 1500, estimatedDays: 2, meshKey: 'wheels' },
    ],
  },
  auto: {
    type: 'auto',
    label: 'Auto / 3-Wheeler',
    shortLabel: 'Auto',
    tagline: 'Passenger Autos, E-Rickshaws & Cargo 3-Wheelers',
    costMultiplier: 0.48,
    laborRatePerHrInr: 320,
    defaultFuel: 'CNG',
    plateHint: 'TN-01-AU-5518',
    sampleMakes: {
      Bajaj: ['RE Compact', 'Maxima Z', 'Maxima C'],
      Piaggio: ['Ape City+', 'Ape E-City', 'Ape Xtra'],
      TVS: ['King Deluxe', 'King Duramax'],
      Mahindra: ['Treo Zor', 'Alfa DX'],
    },
    parts: [
      { id: 'front_cowl', label: 'Front Cowl & Mudguard', zoneGroup: 'Front', basePartPriceInr: 4200, baseLaborInr: 1400, estimatedDays: 2, meshKey: 'front_bumper' },
      { id: 'windshield', label: 'Front Glass & Frame', zoneGroup: 'Windshield', basePartPriceInr: 3600, baseLaborInr: 1100, estimatedDays: 1, meshKey: 'windshield' },
      { id: 'headlights', label: 'Headlamp & Indicator Set', zoneGroup: 'Headlights', basePartPriceInr: 1650, baseLaborInr: 550, estimatedDays: 1, meshKey: 'headlights' },
      { id: 'canopy', label: 'Rexine Canopy & Pipe Frame', zoneGroup: 'Roof', basePartPriceInr: 5400, baseLaborInr: 1800, estimatedDays: 3, meshKey: 'roof' },
      { id: 'left_side', label: 'Left Body Panel & Gate', zoneGroup: 'Left side', basePartPriceInr: 3900, baseLaborInr: 1300, estimatedDays: 3, meshKey: 'left_side' },
      { id: 'right_side', label: 'Right Body Panel', zoneGroup: 'Right side', basePartPriceInr: 3900, baseLaborInr: 1300, estimatedDays: 3, meshKey: 'right_side' },
      { id: 'rear_engine_hood', label: 'Rear Engine Hood & Bumper', zoneGroup: 'Back', basePartPriceInr: 4800, baseLaborInr: 1600, estimatedDays: 3, meshKey: 'rear_bumper' },
      { id: 'wheels', label: 'Wheel Rim & Tyre', zoneGroup: 'Wheels', basePartPriceInr: 2800, baseLaborInr: 650, estimatedDays: 1, meshKey: 'wheels' },
    ],
  },
};

export function getVehicleMeta(type: VehicleType): VehicleCategoryMeta {
  return VEHICLE_CATALOG[type] ?? VEHICLE_CATALOG.car;
}
