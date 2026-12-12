export type StorageZoneTypeValue =
  | 'AMBIENT_RACK'
  | 'COLD_COOLER'
  | 'FREEZER'
  | 'GODOWN_FLOOR';

export type CapacityStatus = 'OK' | 'WARNING' | 'BLOCKED';

export interface ZoneCapacityInput {
  maxVolumeCc: number;
  maxWeightGrams: number;
  currentVolumeCc: number;
  currentWeightGrams: number;
  addVolumeCc?: number;
  addWeightGrams?: number;
}

export interface ZoneCapacityResult {
  nextVolumeCc: number;
  nextWeightGrams: number;
  volumePercent: number;
  weightPercent: number;
  maxUtilizationPercent: number;
  remainingVolumeCc: number;
  remainingWeightGrams: number;
  exceededVolume: boolean;
  exceededWeight: boolean;
  status: CapacityStatus;
  warningMessage: string | null;
  blockReason: string | null;
}

export function isColdStorageZone(zoneType: StorageZoneTypeValue): boolean {
  return zoneType === 'COLD_COOLER' || zoneType === 'FREEZER';
}

export function validateColdChainCompatibility(
  requiresColdChain: boolean,
  zoneType: StorageZoneTypeValue,
): { valid: boolean; reason: string | null } {
  if (requiresColdChain && !isColdStorageZone(zoneType)) {
    return {
      valid: false,
      reason: `Cold-chain SKU cannot be stored in ${zoneType}. Select a COLD_COOLER or FREEZER zone.`,
    };
  }
  return { valid: true, reason: null };
}

export function evaluateZoneCapacity(input: ZoneCapacityInput): ZoneCapacityResult {
  const addVolumeCc = input.addVolumeCc ?? 0;
  const addWeightGrams = input.addWeightGrams ?? 0;

  const nextVolumeCc = Math.max(0, input.currentVolumeCc + addVolumeCc);
  const nextWeightGrams = Math.max(0, input.currentWeightGrams + addWeightGrams);

  const volumePercent =
    input.maxVolumeCc > 0
      ? Math.round((nextVolumeCc / input.maxVolumeCc) * 1000) / 10
      : 100;
  const weightPercent =
    input.maxWeightGrams > 0
      ? Math.round((nextWeightGrams / input.maxWeightGrams) * 1000) / 10
      : 100;

  const maxUtilizationPercent = Math.max(volumePercent, weightPercent);
  const remainingVolumeCc = input.maxVolumeCc - nextVolumeCc;
  const remainingWeightGrams = input.maxWeightGrams - nextWeightGrams;
  const exceededVolume = nextVolumeCc > input.maxVolumeCc;
  const exceededWeight = nextWeightGrams > input.maxWeightGrams;

  let status: CapacityStatus = 'OK';
  let warningMessage: string | null = null;
  let blockReason: string | null = null;

  if (exceededVolume || exceededWeight) {
    status = 'BLOCKED';
    const reasons: string[] = [];
    if (exceededVolume) {
      reasons.push(
        `volume exceeds limit (${(nextVolumeCc / 1000).toFixed(1)} L > ${(input.maxVolumeCc / 1000).toFixed(1)} L)`,
      );
    }
    if (exceededWeight) {
      reasons.push(
        `weight exceeds structural load (${(nextWeightGrams / 1000).toFixed(2)} kg > ${(input.maxWeightGrams / 1000).toFixed(2)} kg)`,
      );
    }
    blockReason = `Storage zone capacity exceeded: ${reasons.join(' and ')}.`;
  } else if (maxUtilizationPercent > 85) {
    status = 'WARNING';
    warningMessage = `High zone utilization (${maxUtilizationPercent}%). Consider clearing stock or allocating another zone.`;
  }

  return {
    nextVolumeCc,
    nextWeightGrams,
    volumePercent,
    weightPercent,
    maxUtilizationPercent,
    remainingVolumeCc,
    remainingWeightGrams,
    exceededVolume,
    exceededWeight,
    status,
    warningMessage,
    blockReason,
  };
}
