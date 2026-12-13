import {
  InternalStorageRecord,
  Language,
  ShiftType,
  Trip,
  Vehicle,
} from '../types/fleet';
import { buildDistributionCommodityBreakdown } from './cargoClassification';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export interface WhatsAppSummaryParams {
  lang: Language;
  date: string;
  shiftFilter?: 'all' | ShiftType;
  cargoFilter?: string;
  trips: Trip[];
  vehicles: Vehicle[];
  internalStorage: InternalStorageRecord[];
  brandTitle?: string;
  managedByName?: string;
}

export function buildWhatsAppDailySummary({
  lang,
  date,
  shiftFilter = 'all',
  cargoFilter = 'all',
  trips,
  vehicles,
  internalStorage,
  brandTitle,
  managedByName,
}: WhatsAppSummaryParams): string {
  const isAr = lang === 'ar';
  const cleanBrand = brandTitle?.trim() || '';
  const cleanManager = managedByName?.trim() || '';

  const dateTrips = trips.filter((tr) => {
    if (tr.date !== date) return false;
    if (shiftFilter !== 'all' && tr.shift !== shiftFilter) return false;
    if (cargoFilter !== 'all' && tr.cargo.trim() !== cargoFilter) return false;
    return true;
  });

  const dateInternal = internalStorage.filter((rec) => rec.date === date);

  let totalTons = 0;
  let morningCount = 0;
  let nightCount = 0;

  const byVehicle = new Map<
    string,
    { code: string; plate: string; trips: number; tons: number }
  >();
  const byCargo = new Map<
    string,
    { cargo: string; item: string; trips: number; tons: number }
  >();

  for (const tr of dateTrips) {
    totalTons += tr.tons;
    if (tr.shift === 'morning') morningCount += 1;
    else nightCount += 1;

    const vehObj = vehicles.find((v) => v.id === tr.truckId);
    const curVeh = byVehicle.get(tr.truckId) ?? {
      code: vehObj?.code ?? tr.truck,
      plate: vehObj?.plate ?? '',
      trips: 0,
      tons: 0,
    };
    curVeh.trips += 1;
    curVeh.tons += tr.tons;
    byVehicle.set(tr.truckId, curVeh);

    const cargoName = tr.cargo.trim() || (isAr ? 'غير محدد' : 'Unspecified');
    const itemName = tr.item.trim() || (isAr ? 'عام' : 'General');
    const cargoKey = `${cargoName}__${itemName}`;
    const curCargo = byCargo.get(cargoKey) ?? {
      cargo: cargoName,
      item: itemName,
      trips: 0,
      tons: 0,
    };
    curCargo.trips += 1;
    curCargo.tons += tr.tons;
    byCargo.set(cargoKey, curCargo);
  }

  const totalInternalTrips = dateInternal.reduce(
    (sum, rec) => sum + rec.tripsCount,
    0
  );

  const lines: string[] = [];

  if (isAr) {
    lines.push(
      `📋 *تقرير الحركة اليومي*${cleanBrand ? ` — *${cleanBrand}*` : ''} — ${date}`
    );
    if (shiftFilter !== 'all' || cargoFilter !== 'all') {
      const shiftText =
        shiftFilter === 'morning'
          ? 'صباحي'
          : shiftFilter === 'night'
            ? 'ليلي'
            : 'كل الورديات';
      const cargoText = cargoFilter === 'all' ? 'كل المراكب' : cargoFilter;
      lines.push(`🔎 التصفية: ${shiftText} | ${cargoText}`);
    }
    lines.push('');
    lines.push(
      `🚛 *نقلات التشغيل:* ${dateTrips.length} نقلة (صباحي ${morningCount} / ليلي ${nightCount})`
    );
    lines.push(`⚖️ *إجمالي الأطنان:* ${totalTons.toFixed(2)} طن`);
    lines.push(`🏭 *نقلات التخزين الداخلي:* ${totalInternalTrips} نقلة`);

    if (dateInternal.length > 0) {
      lines.push('');
      lines.push('📦 *تفاصيل التخزين الداخلي:*');
      for (const rec of dateInternal) {
        const vesselPart = [rec.vesselName, rec.cargoType]
          .filter(Boolean)
          .join(' — ');
        const driverPart = rec.driverName ? ` (${rec.driverName})` : '';
        lines.push(
          `• ${rec.truckNumber}${driverPart}: *${rec.tripsCount} نقلة*${
            vesselPart ? ` — ${vesselPart}` : ''
          }`
        );
      }
    }

    if (byVehicle.size > 0) {
      lines.push('');
      lines.push(`🚚 *نقلات السيارات (${byVehicle.size}):*`);
      const sortedVehicles = Array.from(byVehicle.values()).sort(
        (a, b) => b.trips - a.trips || b.tons - a.tons
      );
      for (const v of sortedVehicles) {
        const platePart = v.plate ? ` (${v.plate})` : '';
        lines.push(
          `• ${v.code}${platePart}: *${v.trips}* نقلة (${v.tons.toFixed(1)} طن)`
        );
      }
    }

    if (byCargo.size > 0) {
      lines.push('');
      lines.push('⚓ *ملخص المراكب والأصناف:*');
      const sortedCargo = Array.from(byCargo.values()).sort(
        (a, b) => b.tons - a.tons || b.trips - a.trips
      );
      for (const c of sortedCargo) {
        lines.push(
          `• ${c.cargo} (${c.item}): ${c.trips} نقلة — ${c.tons.toFixed(2)} طن`
        );
      }
    }

    const distBreakdown = buildDistributionCommodityBreakdown(
      dateTrips,
      vehicles,
      'بدون جهة محددة',
      'نوع غير محدد'
    );
    const hasDist =
      distBreakdown.corn.totalTrips > 0 ||
      distBreakdown.seed.totalTrips > 0 ||
      distBreakdown.wheat.totalTrips > 0 ||
      distBreakdown.other.totalTrips > 0;

    if (hasDist) {
      lines.push('');
      lines.push('🚚 *توازيع اليوم والأوزان:*');
      const cats = [
        {
          sec: distBreakdown.corn,
          icon: '🌽',
          title: 'الذرة',
          alwaysType: false,
        },
        {
          sec: distBreakdown.seed,
          icon: '🌱',
          title: 'البذرة',
          alwaysType: true,
        },
        {
          sec: distBreakdown.wheat,
          icon: '🌾',
          title: 'القمح',
          alwaysType: true,
        },
        {
          sec: distBreakdown.other,
          icon: '📦',
          title: 'أصناف أخرى',
          alwaysType: false,
        },
      ];
      for (const c of cats) {
        if (c.sec.totalTrips === 0) continue;
        lines.push(
          `${c.icon} *${c.title}* (${c.sec.totalTrips} عربية — ${c.sec.totalTons.toFixed(2)} طن):`
        );
        for (const sub of c.sec.subtypes) {
          if (c.alwaysType || sub.subtype !== '') {
            lines.push(
              `  ▫ النوع: *${sub.displayName}* (${sub.totalTons.toFixed(2)} طن)`
            );
          }
          for (const dest of sub.destinations) {
            const trucksList = dest.trips
              .map((tr) => `${tr.truck} (${tr.tons.toFixed(2)})`)
              .join('، ');
            lines.push(
              `    • ${dest.destination} (${dest.trips.length} عربية — ${dest.totalTons.toFixed(2)} طن): ${trucksList}`
            );
          }
        }
      }
    }

    lines.push('');
    lines.push(`— تحت إدارة: *${cleanManager || 'أحمد طارق'}*`);
  } else {
    lines.push(
      `📋 *Daily Fleet Summary*${cleanBrand ? ` — *${cleanBrand}*` : ''} — ${date}`
    );
    if (shiftFilter !== 'all' || cargoFilter !== 'all') {
      const shiftText =
        shiftFilter === 'morning'
          ? 'Morning'
          : shiftFilter === 'night'
            ? 'Night'
            : 'All Shifts';
      const cargoText = cargoFilter === 'all' ? 'All Vessels' : cargoFilter;
      lines.push(`🔎 Filter: ${shiftText} | ${cargoText}`);
    }
    lines.push('');
    lines.push(
      `🚛 *Operating Trips:* ${dateTrips.length} (Morning ${morningCount} / Night ${nightCount})`
    );
    lines.push(`⚖️ *Total Load:* ${totalTons.toFixed(2)} t`);
    lines.push(`🏭 *Internal Storage Trips:* ${totalInternalTrips}`);

    if (dateInternal.length > 0) {
      lines.push('');
      lines.push('📦 *Internal Storage:*');
      for (const rec of dateInternal) {
        const vesselPart = [rec.vesselName, rec.cargoType]
          .filter(Boolean)
          .join(' — ');
        const driverPart = rec.driverName ? ` (${rec.driverName})` : '';
        lines.push(
          `• ${rec.truckNumber}${driverPart}: *${rec.tripsCount} trips*${
            vesselPart ? ` — ${vesselPart}` : ''
          }`
        );
      }
    }

    if (byVehicle.size > 0) {
      lines.push('');
      lines.push(`🚚 *Trips per Vehicle (${byVehicle.size}):*`);
      const sortedVehicles = Array.from(byVehicle.values()).sort(
        (a, b) => b.trips - a.trips || b.tons - a.tons
      );
      for (const v of sortedVehicles) {
        const platePart = v.plate ? ` (${v.plate})` : '';
        lines.push(
          `• ${v.code}${platePart}: *${v.trips}* trips (${v.tons.toFixed(1)} t)`
        );
      }
    }

    if (byCargo.size > 0) {
      lines.push('');
      lines.push('⚓ *Vessels & Cargo Summary:*');
      const sortedCargo = Array.from(byCargo.values()).sort(
        (a, b) => b.tons - a.tons || b.trips - a.trips
      );
      for (const c of sortedCargo) {
        lines.push(
          `• ${c.cargo} (${c.item}): ${c.trips} trips — ${c.tons.toFixed(2)} t`
        );
      }
    }

    const distBreakdownEn = buildDistributionCommodityBreakdown(
      dateTrips,
      vehicles,
      'Unspecified Destination',
      'Unspecified type'
    );
    const hasDistEn =
      distBreakdownEn.corn.totalTrips > 0 ||
      distBreakdownEn.seed.totalTrips > 0 ||
      distBreakdownEn.wheat.totalTrips > 0 ||
      distBreakdownEn.other.totalTrips > 0;

    if (hasDistEn) {
      lines.push('');
      lines.push('🚚 *Daily Distributions & Weights:*');
      const catsEn = [
        {
          sec: distBreakdownEn.corn,
          icon: '🌽',
          title: 'Corn',
          alwaysType: false,
        },
        {
          sec: distBreakdownEn.seed,
          icon: '🌱',
          title: 'Seeds',
          alwaysType: true,
        },
        {
          sec: distBreakdownEn.wheat,
          icon: '🌾',
          title: 'Wheat',
          alwaysType: true,
        },
        {
          sec: distBreakdownEn.other,
          icon: '📦',
          title: 'Other Commodities',
          alwaysType: false,
        },
      ];
      for (const c of catsEn) {
        if (c.sec.totalTrips === 0) continue;
        lines.push(
          `${c.icon} *${c.title}* (${c.sec.totalTrips} trucks — ${c.sec.totalTons.toFixed(2)} t):`
        );
        for (const sub of c.sec.subtypes) {
          if (c.alwaysType || sub.subtype !== '') {
            lines.push(
              `  ▫ Type: *${sub.displayName}* (${sub.totalTons.toFixed(2)} t)`
            );
          }
          for (const dest of sub.destinations) {
            const trucksList = dest.trips
              .map((tr) => `${tr.truck} (${tr.tons.toFixed(2)})`)
              .join(', ');
            lines.push(
              `    • ${dest.destination} (${dest.trips.length} trucks — ${dest.totalTons.toFixed(2)} t): ${trucksList}`
            );
          }
        }
      }
    }

    lines.push('');
    lines.push(`— Managed by: *${cleanManager || 'Ahmed Tarek'}*`);
  }

  return lines.join('\n');
}
