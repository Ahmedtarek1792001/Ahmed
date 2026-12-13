import { Vehicle } from '../types/fleet';

const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;

export function normalizeDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (ch) =>
      String(ch.charCodeAt(0) - ARABIC_INDIC_ZERO)
    )
    .replace(/[\u06f0-\u06f9]/g, (ch) =>
      String(ch.charCodeAt(0) - EXTENDED_ARABIC_INDIC_ZERO)
    );
}

function normalizeArabicText(value: string): string {
  return value
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

function compactAlnum(value: string): string {
  return normalizeArabicText(normalizeDigits(value))
    .toLowerCase()
    .replace(/[\s\-_./\\|·•,،()[\]]+/g, '');
}

function extractDigitTokens(value: string): string[] {
  return normalizeDigits(value).match(/\d{3,}/g) ?? [];
}

/**
 * Finds fleet vehicles matching a user-entered truck code, shorthand (e.g. m1 / ب5),
 * full plate, or plate number digits (e.g. 2896, ٣٩٧١, 2896 / 3971).
 */
export function findMatchingVehicles(
  rawInput: string,
  vehicles: Vehicle[]
): Vehicle[] {
  const normalized = normalizeDigits(rawInput).trim();
  if (!normalized) return [];

  const upper = normalized.toUpperCase();

  // 1. Exact vehicle code (case-insensitive)
  const exactCode = vehicles.find((v) => v.code.trim().toUpperCase() === upper);
  if (exactCode) return [exactCode];

  // 2. Shorthand fleet code like "m1", "M12", "b5", "م1", "م 12", "ب5"
  const shorthandMatch = /^(m|b|م|ب)\s*[-/]?\s*0*(\d{1,3})$/i.exec(normalized);
  if (shorthandMatch) {
    const rawPrefix = shorthandMatch[1].toLowerCase();
    const prefix = rawPrefix === 'm' || rawPrefix === 'م' ? 'M' : 'B';
    const numStr = shorthandMatch[2];
    const paddedCode = `${prefix}${numStr.padStart(3, '0')}`;
    const byShorthand = vehicles.find(
      (v) => v.code.trim().toUpperCase() === paddedCode
    );
    if (byShorthand) return [byShorthand];
  }

  // 3. Exact full plate or trailer plate (ignoring spaces & punctuation)
  const compactInput = compactAlnum(normalized);
  if (compactInput) {
    const fullPlateMatches = vehicles.filter((v) => {
      const tractor = compactAlnum(v.plate);
      const trailer = compactAlnum(v.trailerPlate ?? '');
      return (
        (tractor && tractor === compactInput) ||
        (trailer && trailer === compactInput)
      );
    });
    if (fullPlateMatches.length > 0) return fullPlateMatches;
  }

  // 4. Exact 3+ digit plate token match (e.g. "2896" or "3971" or "2896 3971")
  const inputDigitTokens = extractDigitTokens(normalized);
  if (inputDigitTokens.length > 0) {
    const vehicleTokenSets = vehicles.map((v) => ({
      vehicle: v,
      tokens: new Set([
        ...extractDigitTokens(v.plate),
        ...extractDigitTokens(v.trailerPlate ?? ''),
      ]),
    }));

    if (inputDigitTokens.length >= 2) {
      const allTokenMatches = vehicleTokenSets
        .filter(({ tokens }) => inputDigitTokens.every((t) => tokens.has(t)))
        .map(({ vehicle }) => vehicle);
      if (allTokenMatches.length > 0) return allTokenMatches;
    }

    const singleTokenMatches = vehicleTokenSets
      .filter(({ tokens }) => inputDigitTokens.some((t) => tokens.has(t)))
      .map(({ vehicle }) => vehicle);
    if (singleTokenMatches.length > 0) return singleTokenMatches;
  }

  // 5. Full plate substring match (4+ compact chars, avoiding premature 3-digit prefix matches)
  if (compactInput.length >= 4 && !/^\d+$/.test(compactInput)) {
    const partialPlateMatches = vehicles.filter((v) => {
      const tractor = compactAlnum(v.plate);
      const trailer = compactAlnum(v.trailerPlate ?? '');
      return (
        (tractor && tractor.includes(compactInput)) ||
        (trailer && trailer.includes(compactInput))
      );
    });
    if (partialPlateMatches.length > 0) return partialPlateMatches;
  }

  return [];
}

/**
 * Resolves a user-entered truck identifier to its canonical fleet vehicle code
 * when a match exists; otherwise returns the trimmed input with normalized digits.
 */
export function resolveVehicleCode(
  rawInput: string,
  vehicles: Vehicle[]
): string {
  const normalized = normalizeDigits(rawInput).trim();
  if (!normalized) return '';
  const matches = findMatchingVehicles(normalized, vehicles);
  if (matches.length > 0) {
    return matches[0].code.trim();
  }
  return normalized;
}
