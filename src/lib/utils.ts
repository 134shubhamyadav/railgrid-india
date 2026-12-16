import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const REPO_SLUG = '134shubhamyadav/railgrid-india-2';
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const REPO_ISSUES_URL = `${REPO_URL}/issues/new/choose`;
export const REPO_CONTRIBUTING_URL = `${REPO_URL}/blob/main/CONTRIBUTING.md`;
export const REPO_GIT_CLONE_URL = `${REPO_URL}.git`;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIndianCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `₹${amount.toLocaleString('en-IN')}`;
}
