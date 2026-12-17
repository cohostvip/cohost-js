import { PaginatedRequest, PaginatedResponse } from '@cohostvip/cohost-types';
import { CohostEndpoint } from '../endpoint';
import { paginatedOptions } from '../http/request';

/**
 * A payment transaction as the API returns it. The gateway `raw` payload is never included.
 */
export interface PaymentTransactionSummary {
  contextId: string;
  provider: 'authnet' | 'stripe' | (string & {});
  status: 'approved' | 'succeeded' | 'pending' | 'declined' | 'error' | 'failed' | (string & {});
  transId: string;
  amount: number;
  currency: string;
  /** ISO 8601 timestamp. */
  created: string;
  paymentMethod?: {
    card: {
      brand: string | null;
      country: string | null;
      exp_month: number | null;
      exp_year: number | null;
      last4: string | null;
      network: string | null;
    } | null;
    type?: string;
  };
  description?: string;
  companyId?: string;
  errorCode?: string;
  processorCode?: string;
  reason?: string;
  customerId?: string;
  method?: string;
  [key: string]: unknown;
}

/**
 * Transaction list filters (`GET /transactions`).
 */
export interface TransactionListFilters {
  /** Filter by contextId (e.g. an order's context id). */
  context?: string;
  customerName?: string;
  amountMin?: number;
  amountMax?: number;
  /** One status or several (sent comma-separated). */
  status?: string | string[];
  startDate?: string;
  endDate?: string;
}

/**
 * Provides methods to interact with the Cohost Transactions API.
 *
 * ```ts
 * const client = new CohostClient({ token: 'your-token' });
 * const { results, pagination } = await client.transactions.list({ status: 'approved' });
 * ```
 */
export class TransactionsAPI extends CohostEndpoint {
  /**
   * List transactions with optional filters.
   *
   * @param filters - Optional pagination and filter parameters
   * @returns A paginated `{ results, pagination }` response
   */
  async list(filters?: PaginatedRequest<TransactionListFilters>) {
    if (!filters) {
      return this.request<PaginatedResponse<PaymentTransactionSummary>>('/transactions', {});
    }
    const { status, ...rest } = filters;
    return this.request<PaginatedResponse<PaymentTransactionSummary>>(
      '/transactions',
      paginatedOptions({ ...rest, ...(status !== undefined ? { status: csv(status) } : {}) })
    );
  }
}

const csv = (value: string | string[]) => (Array.isArray(value) ? value.join(',') : value);
