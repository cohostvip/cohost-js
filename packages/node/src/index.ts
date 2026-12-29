import { CohostClient, CohostClientOptions } from './client';
export { type CohostClientSettings } from './settings';

/**
 * Factory method for creating a CohostClient instance.
 * 
 * Example:
 * ```ts
 * const client = createCohostClient({ token: 'your-token' });
 * ```
 */
export function createCohostClient(options: CohostClientOptions): CohostClient {
    return new CohostClient(options);
}


export { CohostClient }
export * from './api/events';
export * from './api/eventInstances';
export * from './api/eventTables';
export * from './api/eventPurchaseGroups';
export * from './api/eventCostComponents';
export * from './api/eventChannels';
export * from './api/orders';
export * from './api/sessions';
export * from './api/transactions';
export * from './api/coupons';
export * from './api/organizers';
export * from './api/users';
export * from './api/webhooks';
export * from './api/search';
export * from './api/media';
export * from './api/pricing';
export * from './api/costComponents';
export * from './api/reports';
export * from './api/forms';
export * from './api/formRespondent';
export { CohostError } from './error/CohostError';
export type { RequestFn } from './http/request';

export * from '@cohostvip/cohost-types';