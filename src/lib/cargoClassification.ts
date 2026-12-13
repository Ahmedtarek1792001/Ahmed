import { Trip, Vehicle } from '../types/fleet';

export type CommodityCategory = 'corn' | 'seed' | 'wheat' | 'other';

export const COMMON_GRAIN_ITEMS = [
  'ذرة',
  'ذرة صفراء',
  'ذرة بيضاء',
  'ذرة أرجنتيني',
  'ذرة برازيلي',
  'ذرة أوكراني',
  'بذرة صويا',
  'بذرة عباد',
  'بذرة كتان',
  'بذرة قطن',
  'قمح روسي',
  'قمح أوكراني',
  'قمح فرنسي',
  'قمح محلي',
  'قمح روماني',
];

export function normalizeArabicText(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanSubtypeText(raw: string, category: CommodityCategory): string {
  let cleaned = raw.trim();
  if (!cleaned) return '';

  const patternsByCategory: Record<CommodityCategory, RegExp[]> = {
    corn: [
      /(?:^|\s)(?:ال)?[ذد]ر[ةه](?=\s|$)/gi,
      /(?:^|\s)(?:yellow|white)?\s*(?:corn|maize)(?=\s|$)/gi,
    ],
    seed: [
      /(?:^|\s)(?:ال)?بذ(?:ر[ةه]|ور)(?=\s|$)/gi,
      /(?:^|\s)seeds?(?=\s|$)/gi,
    ],
    wheat: [
      /(?:^|\s)(?:ال)?قمح(?=\s|$)/gi,
      /(?:^|\s)(?:ال)?غل[ةه](?=\s|$)/gi,
      /(?:^|\s)wheat(?=\s|$)/gi,
    ],
    other: [],
  };

  for (const re of patternsByCategory[category]) {
    cleaned = cleaned.replace(re, ' ');
  }

  cleaned = cleaned
    .replace(/^[\s\-–—/:،,]+|[\s\-–—/:،,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}

function detectCategoryFromNormalized(norm: string): CommodityCategory | null {
  if (!norm) return null;

  if (
    /(?:^|\s)(?:ال)?بذ(?:ر[ةه]|ور)(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:فول\s+)?(?:ال)?صويا(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:ال)?عباد(?:\s+الشمس)?(?=\s|$)/.test(norm) ||
    /(?:^|\s)دوار\s+الشمس(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:ال)?كتان(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:ال)?كانولا(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:ال)?سلجم(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:ال)?سمسم(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:ال)?قرطم(?=\s|$)/.test(norm) ||
    /\b(?:seeds?|soy(?:bean|a)?|sunflower|canola|flax|cottonseed)\b/.test(norm)
  ) {
    return 'seed';
  }

  if (
    /(?:^|\s)(?:ال)?قمح(?=\s|$)/.test(norm) ||
    /(?:^|\s)(?:ال)?غله(?=\s|$)/.test(norm) ||
    /\bwheat\b/.test(norm)
  ) {
    return 'wheat';
  }

  if (
    /(?:^|\s)(?:ال)?[ذد]ره(?=\s|$)/.test(norm) ||
    /\b(?:corn|maize)\b/.test(norm)
  ) {
    return 'corn';
  }

  return null;
}

export function classifyTripCommodity(
  cargo: string,
  item: string
): { category: CommodityCategory; subtype: string } {
  const rawItem = item.trim();
  const rawCargo = cargo.trim();
  const normItem = normalizeArabicText(rawItem);
  const normCargo = normalizeArabicText(rawCargo);

  const itemCategory = detectCategoryFromNormalized(normItem);
  if (itemCategory) {
    return {
      category: itemCategory,
      subtype: cleanSubtypeText(rawItem, itemCategory),
    };
  }

  const cargoCategory = detectCategoryFromNormalized(normCargo);
  if (cargoCategory) {
    const subtypeFromItem = rawItem
      ? cleanSubtypeText(rawItem, cargoCategory)
      : '';
    const subtypeFromCargo = cleanSubtypeText(rawCargo, cargoCategory);
    return {
      category: cargoCategory,
      subtype: subtypeFromItem || subtypeFromCargo,
    };
  }

  return {
    category: 'other',
    subtype: rawItem || rawCargo || '',
  };
}

export interface DistributionTripEntry {
  id: string;
  truck: string;
  plate: string;
  tons: number;
  item: string;
}

export interface DistributionCardGroup {
  key: string;
  destination: string;
  trips: DistributionTripEntry[];
  totalTons: number;
}

export interface DistributionSubtypeBand {
  subtypeKey: string;
  subtype: string;
  displayName: string;
  totalTrips: number;
  totalTons: number;
  destinations: DistributionCardGroup[];
}

export interface DistributionCommoditySection {
  category: CommodityCategory;
  totalTrips: number;
  totalTons: number;
  subtypes: DistributionSubtypeBand[];
}

export interface DistributionCommodityBreakdown {
  corn: DistributionCommoditySection;
  seed: DistributionCommoditySection;
  wheat: DistributionCommoditySection;
  other: DistributionCommoditySection;
  totalDestinations: number;
}

export function buildDistributionCommodityBreakdown(
  trips: Trip[],
  vehicles: Vehicle[],
  unspecifiedDestinationLabel: string,
  unspecifiedSubtypeLabel: string
): DistributionCommodityBreakdown {
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));

  interface InternalSub {
    subtypeKey: string;
    subtype: string;
    displayName: string;
    totalTrips: number;
    totalTons: number;
    destinations: Map<string, DistributionCardGroup>;
  }

  interface InternalSection {
    totalTrips: number;
    totalTons: number;
    subtypes: Map<string, InternalSub>;
  }

  const makeSection = (): InternalSection => ({
    totalTrips: 0,
    totalTons: 0,
    subtypes: new Map(),
  });

  const sections: Record<CommodityCategory, InternalSection> = {
    corn: makeSection(),
    seed: makeSection(),
    wheat: makeSection(),
    other: makeSection(),
  };

  let totalDestinations = 0;

  for (const tr of trips) {
    const { category, subtype } = classifyTripCommodity(tr.cargo, tr.item);
    const sec = sections[category];
    const veh = vehicleById.get(tr.truckId);
    const destName = tr.destination.trim() || unspecifiedDestinationLabel;

    sec.totalTrips += 1;
    sec.totalTons += tr.tons;

    const subtypeKey = subtype ? normalizeArabicText(subtype) : '__unspecified__';
    const displayName = subtype || unspecifiedSubtypeLabel;

    let subBand = sec.subtypes.get(subtypeKey);
    if (!subBand) {
      subBand = {
        subtypeKey,
        subtype,
        displayName,
        totalTrips: 0,
        totalTons: 0,
        destinations: new Map(),
      };
      sec.subtypes.set(subtypeKey, subBand);
    }

    subBand.totalTrips += 1;
    subBand.totalTons += tr.tons;

    const destKey = normalizeArabicText(destName) || '__unspecified_dest__';
    let destGroup = subBand.destinations.get(destKey);
    if (!destGroup) {
      destGroup = {
        key: `${category}__${subtypeKey}__${destKey}`,
        destination: destName,
        trips: [],
        totalTons: 0,
      };
      subBand.destinations.set(destKey, destGroup);
      totalDestinations += 1;
    }

    destGroup.trips.push({
      id: tr.id,
      truck: veh?.code ?? tr.truck,
      plate: veh?.plate ?? '',
      tons: tr.tons,
      item: tr.item.trim(),
    });
    destGroup.totalTons += tr.tons;
  }

  const finalizeSection = (
    category: CommodityCategory
  ): DistributionCommoditySection => {
    const sec = sections[category];
    const subtypes: DistributionSubtypeBand[] = Array.from(
      sec.subtypes.values()
    )
      .map((sub) => {
        const destinations = Array.from(sub.destinations.values()).sort(
          (a, b) =>
            b.totalTons - a.totalTons ||
            b.trips.length - a.trips.length ||
            a.destination.localeCompare(b.destination)
        );
        return {
          subtypeKey: sub.subtypeKey,
          subtype: sub.subtype,
          displayName: sub.displayName,
          totalTrips: sub.totalTrips,
          totalTons: sub.totalTons,
          destinations,
        };
      })
      .sort(
        (a, b) =>
          b.totalTons - a.totalTons ||
          b.totalTrips - a.totalTrips ||
          a.displayName.localeCompare(b.displayName)
      );

    return {
      category,
      totalTrips: sec.totalTrips,
      totalTons: sec.totalTons,
      subtypes,
    };
  };

  return {
    corn: finalizeSection('corn'),
    seed: finalizeSection('seed'),
    wheat: finalizeSection('wheat'),
    other: finalizeSection('other'),
    totalDestinations,
  };
}
