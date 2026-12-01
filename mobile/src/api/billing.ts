// src/api/billing.ts
// Reuses the same backend/routes/billing.py GET /billing/status the web
// TrialExpiryBanner calls. Mobile never sells in-app — Apple/Google both
// require their own in-app purchase systems for any purchase flow inside
// the app, and this app deliberately doesn't have one (see
// src/components/TrialExpiryBanner.tsx's own header comment). Checkout and
// subscription management always happen on the web; mobile only reads
// status and links out to it.

import { apiFetch } from './client';

export interface BillingStatus {
  org_id: string | null;
  org_name?: string;
  license_tier: string;
  license_status: string;
  has_subscription: boolean;
  trial_active: boolean;
  trial_days_left: number | null;
  grace_period: boolean;
  grace_days_left: number | null;
  manage_url: string | null;
  plans_url: string;
}

export async function fetchBillingStatus(): Promise<BillingStatus> {
  return apiFetch<BillingStatus>('/api/v1/billing/status');
}
