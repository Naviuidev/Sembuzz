import type { CSSProperties } from 'react';
import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';

export function dataFetchPanelStyle(): CSSProperties {
  return { '--admin-accent': ADMIN_PORTAL_ACCENTS.dataFetch } as CSSProperties;
}

export function formatDataFetchWhen(iso: string | null | undefined): string {
  if (!iso) return '—';
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? '—' : t.toLocaleString();
}

export function dataFetchStatusPillClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'completed') return 'admin-pill admin-pill--status-done';
  if (s === 'running' || s === 'syncing') return 'admin-pill admin-pill--status-progress';
  if (s === 'failed') return 'admin-pill admin-pill--warning';
  return 'admin-pill admin-pill--neutral';
}

export function isOpenAiBillingSyncError(error: string | null | undefined): boolean {
  if (!error) return false;
  const lower = error.toLowerCase();
  return (
    lower.includes('no credits') ||
    lower.includes('insufficient_quota') ||
    lower.includes('organization/billing')
  );
}

export function formatDataFetchSyncError(error: string | null | undefined): string {
  if (!error) return '';
  if (isOpenAiBillingSyncError(error)) {
    return 'OpenAI billing: no credits on the API key in backend .env (OPENAI_API_KEY). Add credits at platform.openai.com, then run sync again.';
  }
  return error;
}