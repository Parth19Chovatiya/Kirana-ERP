const IST_TIMEZONE = 'Asia/Kolkata';

export function formatIstDate(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatIstDateTime(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

export type ExpiryAlertLevel =
  | 'NO_EXPIRY'
  | 'EXPIRED'
  | 'CRITICAL_48H'
  | 'WARNING_7D'
  | 'OK';

export interface ExpiryBadgeInfo {
  level: ExpiryAlertLevel;
  daysRemaining: number | null;
  hoursRemaining: number | null;
  label: string;
}

export function getExpiryBadge(
  expiryDate: Date | string | null | undefined,
  now: Date = new Date(),
): ExpiryBadgeInfo {
  if (!expiryDate) {
    return {
      level: 'NO_EXPIRY',
      daysRemaining: null,
      hoursRemaining: null,
      label: 'No Expiry',
    };
  }

  const expiry = typeof expiryDate === 'string' ? new Date(expiryDate) : expiryDate;
  const diffMs = expiry.getTime() - now.getTime();
  const hoursRemaining = Math.ceil(diffMs / (1000 * 60 * 60));
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs <= 0) {
    return {
      level: 'EXPIRED',
      daysRemaining: 0,
      hoursRemaining: 0,
      label: 'Expired',
    };
  }

  if (hoursRemaining <= 48) {
    return {
      level: 'CRITICAL_48H',
      daysRemaining,
      hoursRemaining,
      label: `${hoursRemaining}h left (FEFO First)`,
    };
  }

  if (daysRemaining <= 7) {
    return {
      level: 'WARNING_7D',
      daysRemaining,
      hoursRemaining,
      label: `${daysRemaining}d left`,
    };
  }

  return {
    level: 'OK',
    daysRemaining,
    hoursRemaining,
    label: `${daysRemaining}d left`,
  };
}
