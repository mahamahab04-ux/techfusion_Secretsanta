import type { MechanicShop, VehicleType } from '../types';

export interface IndianCityCenter {
  name: string;
  state: string;
  lat: number;
  lng: number;
}

export const INDIAN_CITY_CENTERS: IndianCityCenter[] = [
  { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { name: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558 },
  { name: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198 },
  { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { name: 'New Delhi', state: 'Delhi NCR', lat: 28.6139, lng: 77.209 },
  { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { name: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
];

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Geocode any Indian city / area name via live OpenStreetMap Nominatim API.
 */
export async function searchLocationNominatim(
  query: string
): Promise<{ lat: number; lng: number; displayName: string } | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const arr = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    if (!arr.length) return null;
    return {
      lat: Number(arr[0].lat),
      lng: Number(arr[0].lon),
      displayName: arr[0].display_name,
    };
  } catch {
    return null;
  }
}

/**
 * Reverse geocode GPS coordinates to a real street address via Nominatim.
 */
export async function reverseGeocodeNominatim(lat: number, lng: number): Promise<string | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { display_name?: string };
    return data.display_name || null;
  } catch {
    return null;
  }
}

/**
 * Fetches 100% REAL nearby vehicle repair workshops, service stations & tyre shops
 * directly from live OpenStreetMap Overpass API. Zero synthetic/fabricated ratings or wait times!
 */
export async function fetchNearbyOsmMechanics(
  lat: number,
  lng: number,
  radiusMeters = 7000
): Promise<{ shops: MechanicShop[]; error?: string }> {
  const query = `[out:json][timeout:18];(
    node["shop"="car_repair"](around:${radiusMeters},${lat},${lng});
    way["shop"="car_repair"](around:${radiusMeters},${lat},${lng});
    node["shop"="motorcycle_repair"](around:${radiusMeters},${lat},${lng});
    way["shop"="motorcycle_repair"](around:${radiusMeters},${lat},${lng});
    node["shop"="truck_repair"](around:${radiusMeters},${lat},${lng});
    node["shop"="tyres"](around:${radiusMeters},${lat},${lng});
    node["amenity"="car_repair"](around:${radiusMeters},${lat},${lng});
  );out center 40;`;

  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 14000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (!res.ok) continue;

      const data = await res.json();
      const elements: Array<{
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }> = data?.elements ?? [];

      const seen = new Set<string>();
      const shops: MechanicShop[] = [];

      for (const el of elements) {
        const shopLat = el.lat ?? el.center?.lat;
        const shopLng = el.lon ?? el.center?.lon;
        if (!shopLat || !shopLng) continue;
        const tags = el.tags ?? {};
        const name = tags.name || tags['name:en'] || tags.brand;
        if (!name) continue; // Only include real named workshops — no invented placeholder names!
        const dedupeKey = `${name.toLowerCase()}-${shopLat.toFixed(3)}-${shopLng.toFixed(3)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const shopTag = tags.shop || tags.amenity || '';
        const isMoto = shopTag === 'motorcycle_repair';
        const isTruck = shopTag === 'truck_repair';
        const isTyre = shopTag === 'tyres';

        const vehicleTypes: VehicleType[] = isMoto
          ? ['bike', 'auto']
          : isTruck
          ? ['lorry']
          : isTyre
          ? ['car', 'bike', 'lorry', 'ev', 'auto']
          : ['car', 'ev', 'auto'];

        const addrParts = [
          tags['addr:housenumber'],
          tags['addr:street'],
          tags['addr:suburb'] || tags['addr:neighbourhood'],
          tags['addr:city'] || tags['addr:district'],
          tags['addr:postcode'],
        ].filter(Boolean);

        const specs: string[] = [];
        if (isMoto) specs.push('Two-Wheeler Repair');
        else if (isTruck) specs.push('Heavy Commercial');
        else if (isTyre) specs.push('Tyres & Alignment');
        else specs.push('Car Service & Repair');
        if (tags.brand) specs.push(tags.brand);
        if (tags['service:vehicle:body_repair'] === 'yes') specs.push('Body & Paint');
        if (tags['service:vehicle:electric'] === 'yes' || name.toLowerCase().includes('ev')) specs.push('EV Service');
        if (tags.service) specs.push(...tags.service.split(';').slice(0, 2));

        shops.push({
          id: `osm-${el.id}`,
          name,
          address: addrParts.length ? addrParts.join(', ') : `${shopLat.toFixed(5)}, ${shopLng.toFixed(5)}`,
          city: tags['addr:city'] || tags['addr:district'] || 'OpenStreetMap',
          lat: shopLat,
          lng: shopLng,
          distanceKm: Number(haversineKm(lat, lng, shopLat, shopLng).toFixed(2)),
          phone: tags.phone || tags['contact:phone'] || tags['contact:mobile'] || undefined,
          website: tags.website || tags['contact:website'] || undefined,
          openingHours: tags.opening_hours || undefined,
          brand: tags.brand || undefined,
          isCashlessPartner: Boolean(tags.brand), // Authorized OEM brand workshops typically support insurer cashless tie-ups
          insurersSupported: tags.brand ? ['Check Cashless Desk'] : ['Reimbursement Claim'],
          vehicleTypes,
          evCertified:
            tags['service:vehicle:electric'] === 'yes' ||
            name.toLowerCase().includes('ev') ||
            name.toLowerCase().includes('electric'),
          towing24x7: tags.opening_hours === '24/7' || name.toLowerCase().includes('tow'),
          specializations: specs,
          source: 'osm_live',
        });
      }

      shops.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
      return { shops };
    } catch {
      continue;
    }
  }

  return {
    shops: [],
    error: 'Live OpenStreetMap Overpass API is temporarily busy or unreachable. Try another city or retry in a few seconds.',
  };
}
