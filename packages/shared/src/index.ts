/** Same origin readiness endpoint. Its response is independent of stored records. */
export const healthPath = '/health';

export interface HealthResponse {
  status: 'ok';
}
