// src/api/account.ts

import { apiFetch } from './client';

export interface DeletionResponse {
  request_id: string;
  status: string;
  message: string;
  submitted_at: string;
  completion_deadline: string;
}

/** GDPR Art. 17 / Apple Guideline 5.1.1(v): soft-deletes the account
 * immediately (deactivates + anonymises email/name server-side — see
 * backend/routes/dsr.py's submit_deletion_request), with a scheduled hard
 * delete after 30 days. The caller must still clear the local session
 * (AuthContext.logout()) afterward -- this only tells the server to delete. */
export async function requestAccountDeletion(reason?: string): Promise<DeletionResponse> {
  return apiFetch<DeletionResponse>('/api/v1/dsr/deletion-request', {
    method: 'POST',
    body: JSON.stringify({ confirm: true, reason }),
  });
}
