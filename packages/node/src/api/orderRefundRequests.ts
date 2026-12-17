import { CohostEndpoint } from '../endpoint';

/** Lifecycle status of a refund request. */
export type RefundRequestStatus = 'pending' | 'approved' | 'processing' | 'completed' | 'failed' | 'rejected';

/** How a refund was paid out. */
export type RefundMethod = 'gateway' | 'offline';

/** One offering line of a refund request. */
export interface RefundLineItem {
  offeringId: string;
  offeringName: string;
  /** Positive integer. */
  quantity: number;
  /** Amount to refund for this line, in minor currency units. `null` until approved. */
  refundAmount?: number | null;
  /** Attendee ids whose tickets are cancelled by this refund. */
  attendeesToCancel?: string[];
}

/** Internal note attached to a refund request. */
export interface RefundRequestNote {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  /** Epoch milliseconds. */
  createdAt: number;
}

/** A refund request as returned by the API. */
export interface RefundRequest {
  id: string;
  /** ISO 8601 creation timestamp. */
  created?: string;
  /** ISO 8601 last-change timestamp. */
  changed?: string;
  status: RefundRequestStatus;
  reason: string;
  requestedBy: string;
  lineItems: RefundLineItem[];
  totalRefundAmount: number | null;
  /** Epoch milliseconds. */
  processedAt: number | null;
  gatewayResponse?: unknown;
  rejectionReason?: string;
  rejectedBy?: string;
  rejectedAt?: number;
  notes: RefundRequestNote[];
  customerNotification?: { enabled: boolean; message: string };
  refundMethod?: RefundMethod;
  offlineMethod?: string;
  offlineReason?: string;
  offlineReference?: string;
  processedBy?: string;
  [key: string]: unknown;
}

/** Optional message sent to the customer when a request is approved or rejected. */
export interface RefundCustomerNotification {
  enabled: boolean;
  message: string;
}

/** Body of `POST /orders/:id/refund-requests`. */
export interface CreateRefundRequestInput {
  reason: string;
  lineItems: Array<Pick<RefundLineItem, 'offeringId' | 'offeringName' | 'quantity'>>;
}

/** Body of `PATCH /orders/:id/refund-requests/:reqId`. */
export interface UpdateRefundRequestInput {
  reason?: string;
  lineItems?: RefundLineItem[];
}

/** Body of `POST /orders/:id/refund-requests/:reqId/approve`. */
export interface ApproveRefundRequestInput {
  lineItems: RefundLineItem[];
  customerNotification?: RefundCustomerNotification;
}

/** Body of `POST /orders/:id/refund-requests/:reqId/reject`. */
export interface RejectRefundRequestInput {
  rejectionReason: string;
  customerNotification?: RefundCustomerNotification;
}

/** Body of `POST /orders/:id/refund-requests/:reqId/record-offline`. */
export interface RecordOfflineRefundInput {
  lineItems: RefundLineItem[];
  /** e.g. `cash`, `check`, `bank_transfer`, `venmo`, `zelle`, `paypal`, `other` (any string accepted). */
  offlineMethod: string;
  offlineReason: string;
  offlineReference?: string;
}

/** Body of `POST /orders/:id/refund-requests/:reqId/notes`. */
export interface AddRefundRequestNoteInput {
  content: string;
  authorName: string;
}

/**
 * Refund requests of an order. Available as `client.orders.refundRequests`.
 *
 * ```ts
 * const reqs = await client.orders.refundRequests.list('ord_1');
 * await client.orders.refundRequests.approve('ord_1', reqs[0].id, { lineItems });
 * ```
 */
export class OrderRefundRequestsAPI extends CohostEndpoint {
  private base(orderId: string, requestId?: string) {
    return `/orders/${orderId}/refund-requests${requestId ? `/${requestId}` : ''}`;
  }

  /** List the refund requests of an order. */
  async list(orderId: string) {
    return this.request<RefundRequest[]>(this.base(orderId));
  }

  /** Get a single refund request. */
  async get(orderId: string, requestId: string) {
    return this.request<RefundRequest>(this.base(orderId, requestId));
  }

  /** Create a pending refund request. */
  async create(orderId: string, input: CreateRefundRequestInput) {
    return this.request<RefundRequest>(this.base(orderId), { method: 'POST', data: input });
  }

  /** Update the reason or line items of a refund request. */
  async update(orderId: string, requestId: string, input: UpdateRefundRequestInput) {
    return this.request<RefundRequest>(this.base(orderId, requestId), { method: 'PATCH', data: input });
  }

  /**
   * Approve a refund request and process the refund through the payment gateway.
   * The server rejects (400) a refund total above the order total.
   */
  async approve(orderId: string, requestId: string, input: ApproveRefundRequestInput) {
    return this.request<RefundRequest>(`${this.base(orderId, requestId)}/approve`, { method: 'POST', data: input });
  }

  /** Reject a refund request. */
  async reject(orderId: string, requestId: string, input: RejectRefundRequestInput) {
    return this.request<RefundRequest>(`${this.base(orderId, requestId)}/reject`, { method: 'POST', data: input });
  }

  /** Record a refund that was paid outside the gateway (cash, check, bank transfer, ...). */
  async recordOffline(orderId: string, requestId: string, input: RecordOfflineRefundInput) {
    return this.request<RefundRequest>(`${this.base(orderId, requestId)}/record-offline`, {
      method: 'POST',
      data: input,
    });
  }

  /** Add an internal note to a refund request. */
  async addNote(orderId: string, requestId: string, input: AddRefundRequestNoteInput) {
    return this.request<RefundRequest>(`${this.base(orderId, requestId)}/notes`, { method: 'POST', data: input });
  }
}
