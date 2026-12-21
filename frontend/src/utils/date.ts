import { format } from 'date-fns';
import type { User } from '../types';

/**
 * Safely parses a date string that may be either "YYYY-MM-DD" or a full
 * ISO timestamp like "2026-12-21T00:00:00.000Z" without producing Invalid Date
 * or shifting the calendar day due to local timezone offsets.
 */
export const parseScheduledDate = (dateStr?: string | Date | null): Date | null => {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;

  const datePart = dateStr.split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const [y, m, d] = datePart.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
};

export const formatScheduledDate = (
  dateStr?: string | Date | null,
  pattern = 'MMM dd, yyyy'
): string => {
  const parsed = parseScheduledDate(dateStr);
  if (!parsed) return '—';
  return format(parsed, pattern);
};

export const getUserDisplayName = (
  user?: Partial<User> | string | null,
  fallback = 'Unknown'
): string => {
  if (!user || typeof user === 'string') return fallback;
  if (user.fullName?.trim()) return user.fullName.trim();
  const combined = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
  return combined || fallback;
};
