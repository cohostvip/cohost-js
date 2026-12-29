import { Attendee, CartSession, Order, PaginatedRequest, PaginatedResponse } from '@cohostvip/cohost-types';
import { CohostEndpoint } from '../endpoint';
import { RequestFn, paginatedOptions } from '../http/request';
import { CohostClientSettings } from '../settings';
import { OrderRefundRequestsAPI } from './orderRefundRequests';
import { PaymentTransactionSummary } from './transactions';

export * from './orderRefundRequests';

type Query = Record<string, string | number | boolean | string[] | undefined>;

const csv = (value: string | string[]): string => (Array.isArray(value) ? value.join(',') : value);

/** Drops `undefined` entries so queries stay minimal. */
const compact = <T extends Query>(input: T): T =>
  Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as T;

// ---------------------------------------------------------------------------
// List filters
// ---------------------------------------------------------------------------

/** How `GET /orders` treats linked (balance-settlement) orders. */
export type OrderLinkedFilter = 'include' | 'exclude' | 'only';

/**
 * Order list filters (`GET /orders`).
 */
export interface OrderListFilters {
  /** Free-text search. */
  search?: string;
  /** One status or several (sent comma-separated), e.g. `['placed', 'refunded']`. */
  status?: string | string[];
  /** Only orders of this context (event id such as `evt_abc`). */
  contextId?: string;
  /** One offering (ticket type) id or several; only orders with an item for one of them. */
  offeringId?: string | string[];
  /** Linked (fees-only settlement) orders: `include` (default), `exclude`, or `only`. */
  linked?: OrderLinkedFilter;
  /** Only orders created at or after this instant (ISO 8601, inclusive). */
  createdFrom?: string;
  /** Only orders created before this instant (ISO 8601, exclusive). */
  createdTo?: string;
  /**
   * Only orders with a total of at least this. Inclusive. A number is in major units: `1000` is 1,000.00 in any
   * currency. `'USD,100000'` is the currency and its cents, and leaves out other currencies.
   */
  totalMin?: number | string;
  /** Only orders with a total of at most this. Inclusive. Same formats as `totalMin`. */
  totalMax?: number | string;
  /** Sort field. */
  orderBy?: 'created' | 'total' | 'orderNumber';
  /** Sort direction. */
  order?: 'asc' | 'desc';
  /** @deprecated The server never read `startDate`; it is sent as `createdFrom` (unless `createdFrom` is set). */
  startDate?: string;
  /** @deprecated The server never read `endDate`; it is sent as `createdTo` (unless `createdTo` is set). */
  endDate?: string;
}

/** Filters for `GET /orders/attendees` (attendees across all of the company's orders). */
export interface AttendeeListFilters {
  search?: string;
  /** One status or several (comma-separated on the wire). */
  status?: string | string[];
  /** A single event id. Ignored when `eventIds` is given. */
  eventId?: string;
  /** Only attendees of these events. */
  eventIds?: string | string[];
  /** Skip attendees of these events. */
  excludeEventIds?: string | string[];
  orderBy?: 'created' | 'name' | 'status';
  order?: 'asc' | 'desc';
}

/** A row of `GET /orders/attendees`: attendee plus joined event, ticket and order fields. */
export interface OrderAttendeeListItem {
  id: string;
  eventId: string;
  orderId: string;
  offeringId: string | null;
  orderNumber: string;
  status: string;
  checkedIn: boolean;
  /** ISO 8601 timestamp once serialized. */
  checkedInAt: string | null;
  index: number;
  profile: any;
  createdAt: string;
  eventName: string | null;
  ticketName: string | null;
  barcode: string | null;
}

/** Filters for `GET /orders/carts`. */
export interface CartListFilters {
  search?: string;
  /** One status or several (comma-separated on the wire). */
  status?: string | string[];
  orderBy?: 'updated' | 'created' | 'cartValue' | 'orderNumber';
  order?: 'asc' | 'desc';
}

// ---------------------------------------------------------------------------
// Read shapes
// ---------------------------------------------------------------------------

/** An internal note on an order (returned by `fetch` with `expand: ['notes']`). */
export interface OrderNote {
  id?: string;
  uid?: string;
  content: string;
  timestamp?: number;
  visibility?: 'internal';
  [key: string]: unknown;
}

/** What `GET /orders/:id` returns. */
export interface OrderDetails {
  order: Order;
  organizer: Record<string, unknown> | null;
  transaction: Partial<PaymentTransactionSummary> | null;
  transactions: Partial<PaymentTransactionSummary>[];
  /** Present with `mode: 'full'`. */
  attendees?: Partial<Attendee>[];
  /** Present with `expand: ['notes']`. */
  notes?: OrderNote[];
  /** Present with `expand: ['provenance']` (owning company only). */
  provenance?: Record<string, unknown>;
}

/** Query options of `GET /orders/:id`. */
export interface OrderFetchOptions {
  /** `full` also returns the order's attendees (first 100). Default `summary`. */
  mode?: 'summary' | 'full';
  /** Extra data to include: `notes`, `provenance`. */
  expand?: Array<'notes' | 'provenance'>;
}

/** An entry of the order audit trail (`GET /orders/:id/audit`). */
export interface OrderAuditEntry {
  id: string;
  /** ISO 8601 timestamp. */
  timestamp: string;
  eventType: string;
  actor: {
    type: 'customer' | 'user' | 'admin' | 'api_key' | 'app' | 'workflow' | 'device' | 'system';
    uid?: string;
    name?: string;
    email?: string;
  };
  message?: string;
  title?: string;
  category?: string;
  source?: { type: string; id?: string; label?: string };
  subject?: { type: string; id: string; label?: string };
  links?: Array<{ type: string; id: string; label?: string }>;
  changes?: Array<{ field: string; before?: unknown; after?: unknown }>;
  meta?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

/** One ticket holder sent next to an order, bound to its item by `orderItemId`. */
export interface CreateOrderAttendeeInput {
  /** The caller's order item id this holder belongs to. */
  orderItemId: string;
  /** Position within the item's quantity; defaults to the next free slot. */
  index?: number;
  /** The attendee's source URN. */
  urn?: string;
  /** Ticket holder profile; absent/null means the order's customer. */
  profile?: Record<string, unknown> | null;
  barcodes?: string[];
  checkedIn?: boolean;
  status?: string;
  [key: string]: unknown;
}

/** Body of `POST /orders`. */
export interface CreateOrderInput {
  /** The order. `contextId` and `items` (each with `offeringId` and `quantity`) are required; the rest follows the Order shape. */
  order?: Partial<Order> & { contextId: string; [key: string]: unknown };
  /** Companion data: `urn` of the order in its source system, `companyId`, `transaction`. */
  context?: {
    urn?: string;
    companyId?: string;
    transaction?: Record<string, unknown> | null;
    [key: string]: unknown;
  };
  /** The external system of record for this order. */
  source?: unknown;
  /** Ticket holders, one entry per attendee (max 10,000). */
  attendees?: CreateOrderAttendeeInput[];
}

/** Options of `POST /orders`. */
export interface CreateOrderOptions {
  /** Include `meta` (create/update + changed fields) in the response. */
  meta?: boolean;
}

/** Response of `POST /orders`. */
export interface CreateOrderResult {
  order: Order;
  /** Write metadata, present when requested via `meta`. */
  meta?: Record<string, unknown>;
}

/**
 * Body of `PATCH /orders/:id`. A partial order; the server ignores `companyId`,
 * `organizerId` and `customer.uid`.
 */
export type UpdateOrderInput = Partial<Order> & Record<string, unknown>;

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Order actions accepted by `POST /orders/:id/actions`. */
export type OrderActionInput =
  | { action: 'add_note'; data: { note: string; visibility?: 'internal' } }
  | {
      action: 'change_tickets';
      data: { changes: Array<{ fromUrn: string; toUrn: string; quantity: number }>; reason?: string };
    }
  | {
      action: 'issue_refund';
      /** `partial` requires `amount`; `full` must not send one. */
      data: { mode: 'full' | 'partial'; amount?: number; reason?: string };
    }
  | {
      action: 'transfer_event';
      data: { targetContextId: string; mappings: Array<{ fromUrn: string; toUrn: string }>; reason: string };
    }
  | { action: 'add_comp'; data: { offeringUrn: string; quantity: number; reason: string } }
  | {
      /** Legacy URN-based transfer; prefer {@link OrdersAPI.transfer}. */
      action: 'transfer';
      data: {
        targetContextId?: string;
        transfers: Array<{ fromUrn: string; toUrn: string; quantity: number; attendeeIds?: string[] }>;
        reason: string;
      };
    }
  | { action: 'void'; data: { reason: string } };

/** The `action` discriminator of {@link OrderActionInput}. */
export type OrderActionName = OrderActionInput['action'];

/** Optional scoping sent with an action. */
export interface OrderActionContext {
  organizerId?: string;
  companyId?: string;
  localityId?: string;
  ticketTypeId?: string;
}

/** Response of `POST /orders/:id/actions`. */
export interface OrderActionResult {
  orderId: string;
  source: 'core' | 'override';
  /** ISO 8601 timestamp. */
  processedAt: string;
  /** Action-specific result; `payload.action` echoes the action name. */
  payload: { action: OrderActionName; [key: string]: unknown };
}

// ---------------------------------------------------------------------------
// Balance
// ---------------------------------------------------------------------------

/** Body of `POST /orders/:id/balance`. */
export interface CreateOrderBalanceInput {
  /** Cost component ids to leave out of the balance (max 100). */
  excludeComponentIds?: string[];
  /** Extra custom lines (max 20). `amount` is a positive integer in minor currency units. */
  items?: Array<{ name: string; bucket: 'fee' | 'tax' | 'delivery'; amount: number }>;
  note?: string;
}

/** A balance (fees owed on top of an order) and its payment state. */
export interface OrderBalance {
  id: string;
  status: 'pending' | 'paid' | 'cancelled' | 'refunded';
  cartSessionId: string;
  currency: string;
  lines: Array<Record<string, unknown>>;
  components: Array<{ componentId: string; name: string; bucket: string; amount: number }>;
  costs: { fee: string; tax: string; delivery: string; total: string };
  note?: string;
  created: string;
  createdBy?: string;
  paidAt?: string;
  settledByOrderId?: string;
  settledByOrderNumber?: string;
  transactionId?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  refundedAt?: string;
}

/** Response of `GET /orders/:id/balance`. */
export interface OrderBalanceState {
  balance: OrderBalance | null;
  history: OrderBalance[];
  /** Unbilled fee gap of the order, when one exists. */
  gap: {
    orderId: string;
    orderNumber?: string;
    currency: string;
    lines: Array<Record<string, unknown>>;
    components: Array<{ componentId: string; name: string; bucket: string; amount: number }>;
    fee: number;
    tax: number;
    delivery: number;
    total: number;
  } | null;
  cart: { id: string; status: string; manual: boolean; created?: string; total: string; orderId?: string } | null;
  /** Set when this order itself settles another order's balance. */
  settles: { orderId: string; orderNumber?: string; balanceId: string } | null;
}

/** Response of `POST /orders/:id/balance`. */
export interface CreateOrderBalanceResult {
  balance: OrderBalance;
  cartSessionId: string;
  /** `false` when an existing pending balance was returned. */
  created: boolean;
}

// ---------------------------------------------------------------------------
// Transfers
// ---------------------------------------------------------------------------

/** Body of `POST /orders/:id/transfers` (linked ticket replacement). */
export interface OrderTransferInput {
  /** Idempotency key (UUID). Reuse it for an unchanged retry. */
  requestId: string;
  /** Destination event (`evt_...`); omit to stay in the source event. Must belong to the same company. */
  targetContextId?: string;
  /** Why the tickets are moved (1-1000 chars). */
  reason: string;
  /** Confirm selling the destination ticket past its capacity (otherwise 409 `TRANSFER_OVER_CAPACITY`). */
  allowOversell?: boolean;
  /** 1-200 mappings; each moves the chosen attendees onto one destination ticket. */
  transfers: Array<{ toOfferingId: string; attendeeIds: string[] }>;
}

/** The record linking source and replacement orders. */
export interface OrderTransferLink {
  requestId: string;
  fingerprint: string;
  sourceOrderId: string;
  sourceOrderNumber: string;
  destinationOrderId: string;
  destinationOrderNumber: string;
  sourceContextId: string;
  targetContextId: string;
  reason: string;
  created: string;
  createdBy: string;
  financialTreatment: 'no_additional_charge';
  oversold?: Array<{ offeringId: string; name: string; capacity: number; sold: number; requested: number }>;
  items: Array<{
    destinationItemId: string;
    toOfferingId: string;
    toName: string;
    quantity: number;
    attendees: Array<{ sourceAttendeeId: string; sourceItemId: string; slot: number; name: string | null }>;
  }>;
  cancelled: Array<{ sourceItemId: string; name: string; slots: number[] }>;
}

/** Response of `POST /orders/:id/transfers`. */
export interface OrderTransferResult {
  action: 'transfer';
  /** The new order holding the replacement tickets. */
  orderId: string;
  orderNumber: string;
  link: OrderTransferLink;
  /** `true` when the same `requestId` was already processed. */
  replayed: boolean;
}

/** Body of the legacy `POST /orders/:id/transfer`. */
export interface LegacyOrderTransferInput {
  /** Destination event id. */
  contextId: string;
  /** Source offering id -> destination offering id. */
  offeringIds?: Record<string, string>;
  /** Not supported any more (400 when non-empty). */
  tableIds?: Record<string, string>;
}

/** Response of the legacy `POST /orders/:id/transfer`. */
export interface LegacyOrderTransferResult {
  /** The replacement order. */
  orderId: string;
  orderNumber: string;
  sourceOrderId: string;
  /** Destination event. */
  contextId: string;
}

// ---------------------------------------------------------------------------
// Channel orders and carts
// ---------------------------------------------------------------------------

/** Body of `POST /orders/channel`. */
export interface ChannelOrderInput {
  eventId: string;
  /** Which of the event's listings on the channel; absent = the primary listing. */
  listingId?: string;
  /** Tickets bought, each ticket at most once. */
  items: Array<{ ticketId: string; quantity: number }>;
  customer: { firstName: string; lastName: string; email: string; phone?: string };
  /** Total the channel charged, e.g. `"USD,11500"`; a mismatch with the computed total rejects the order. */
  expectedTotal?: string;
  /** The channel's own id for the sale (max 200 chars). */
  reference?: string;
}

/** Body of `POST /orders/carts/:id/promote`. */
export interface PromoteCartInput {
  /** Required, non-empty. */
  note: string;
  transactionId?: string;
  reason?: string;
}

/**
 * Provides methods to interact with the Cohost Orders API.
 *
 * ```ts
 * const client = new CohostClient({ token: 'your-token' });
 * const { order } = await client.orders.fetch('order-id');
 * const list = await client.orders.list({ status: 'placed', pagination: { page: 1, size: 20 } });
 * ```
 */
export class OrdersAPI extends CohostEndpoint {
  /** Refund requests of an order. */
  readonly refundRequests: OrderRefundRequestsAPI;

  constructor(request: RequestFn, settings: CohostClientSettings) {
    super(request, settings);
    this.refundRequests = new OrderRefundRequestsAPI(request, settings);
  }

  /**
   * Fetch a single order by ID.
   *
   * The server answers with an {@link OrderDetails} envelope (`{ order, transactions, ... }`), not a bare order.
   *
   * @param id - The unique identifier of the order
   * @param uid - @deprecated Ignored by the server (the caller comes from the token).
   * @param options - `mode` / `expand` query options
   * @throws Will throw an error if the request fails or the order is not found
   */
  async fetch(id: string, uid?: string, options?: OrderFetchOptions) {
    if (!options) {
      const query = uid ? `?uid=${uid}` : '';
      return this.request<OrderDetails>(`/orders/${id}${query}`);
    }
    return this.request<OrderDetails>(`/orders/${id}`, {
      query: compact({
        uid,
        mode: options.mode,
        expand: options.expand?.join(','),
      }),
    });
  }

  /**
   * List attendees for an order (first 100).
   *
   * @param id - The unique identifier of the order
   * @param uid - @deprecated Ignored by the server.
   * @throws Will throw an error if the request fails or the order is not found
   */
  async attendees(id: string, uid?: string) {
    const query = uid ? `?uid=${uid}` : '';
    return this.request<Attendee[]>(`/orders/${id}/attendees${query}`);
  }

  /**
   * List attendees across all of the company's orders (`GET /orders/attendees`).
   * For the attendees of one order use {@link OrdersAPI.attendees}.
   */
  async listAttendees(filters?: PaginatedRequest<AttendeeListFilters>) {
    if (!filters) {
      return this.request<PaginatedResponse<OrderAttendeeListItem>>('/orders/attendees', {});
    }
    const { status, eventIds, excludeEventIds, pagination, ...rest } = filters;
    return this.request<PaginatedResponse<OrderAttendeeListItem>>(
      '/orders/attendees',
      paginatedOptions({
        ...compact({
          ...rest,
          status: status !== undefined ? csv(status) : undefined,
          eventIds: eventIds !== undefined ? csv(eventIds) : undefined,
          excludeEventIds: excludeEventIds !== undefined ? csv(excludeEventIds) : undefined,
        }),
        pagination,
      })
    );
  }

  /**
   * List orders with optional filters.
   *
   * @param filters - Optional pagination and filter parameters
   * @returns A paginated `{ results, pagination }` response
   */
  async list(filters?: PaginatedRequest<OrderListFilters>) {
    if (!filters) {
      return this.request<PaginatedResponse<Partial<Order>>>('/orders', {});
    }
    const { status, offeringId, startDate, endDate, createdFrom, createdTo, pagination, ...rest } = filters;
    return this.request<PaginatedResponse<Partial<Order>>>(
      '/orders',
      paginatedOptions({
        ...compact({
          ...rest,
          status: status !== undefined ? csv(status) : undefined,
          offeringId: offeringId !== undefined ? csv(offeringId) : undefined,
          createdFrom: createdFrom ?? startDate,
          createdTo: createdTo ?? endDate,
        }),
        pagination,
      })
    );
  }

  /**
   * Create (or update, when `context.urn` matches an existing order) an order.
   *
   * @param input - Order, optional source context, and attendees
   * @param options - `meta: true` returns write metadata next to the order
   */
  async create(input: CreateOrderInput, options?: CreateOrderOptions) {
    return this.request<CreateOrderResult>('/orders', {
      method: 'POST',
      data: input,
      ...(options?.meta !== undefined ? { query: { meta: options.meta } } : {}),
    });
  }

  /**
   * Update an order (`PATCH /orders/:id`).
   * Resolves to `null`: the API returns no body data.
   */
  async update(id: string, input: UpdateOrderInput) {
    return this.request<null>(`/orders/${id}`, { method: 'PATCH', data: input });
  }

  /**
   * Run an order action: add a note, change tickets, refund, comp, void, or transfer.
   *
   * @param id - The order id
   * @param input - `{ action, data }`
   * @param context - Optional organizer/company scoping
   */
  async action(id: string, input: OrderActionInput, context?: OrderActionContext) {
    return this.request<OrderActionResult>(`/orders/${id}/actions`, {
      method: 'POST',
      data: { ...input, ...(context ? { context } : {}) },
    });
  }

  /** Get the order audit trail. */
  async audit(id: string) {
    return this.request<OrderAuditEntry[]>(`/orders/${id}/audit`);
  }

  /** List the payment transactions of an order. */
  async transactions(id: string) {
    return this.request<Partial<PaymentTransactionSummary>[]>(`/orders/${id}/transactions`);
  }

  /** Get the balance state (current balance, history, unbilled gap) of an order. */
  async getBalance(id: string) {
    return this.request<OrderBalanceState>(`/orders/${id}/balance`);
  }

  /** Create (or return the pending) balance for an order. */
  async createBalance(id: string, input: CreateOrderBalanceInput = {}) {
    return this.request<CreateOrderBalanceResult>(`/orders/${id}/balance`, { method: 'POST', data: input });
  }

  /** Cancel the pending balance of an order (`DELETE /orders/:id/balance`). */
  async deleteBalance(id: string) {
    return this.request<{ balance: OrderBalance }>(`/orders/${id}/balance`, { method: 'DELETE' });
  }

  /**
   * Replace tickets with a linked, zero-charge order, optionally on another event
   * (`POST /orders/:id/transfers`).
   *
   * The server requires an interactive company owner/admin; API tokens, channel keys,
   * connection credentials and app principals receive 403. Reusing a `requestId` with the
   * same content returns the same order with `replayed: true`; different content is a 409.
   */
  async transfer(id: string, input: OrderTransferInput) {
    return this.request<OrderTransferResult>(`/orders/${id}/transfers`, { method: 'POST', data: input });
  }

  /**
   * Whole-order transfer to another event (`POST /orders/:id/transfer`).
   *
   * @deprecated Adapter over the linked-replacement flow; use {@link OrdersAPI.transfer}, which lets you pick attendees.
   */
  async transferLegacy(id: string, input: LegacyOrderTransferInput) {
    return this.request<LegacyOrderTransferResult>(`/orders/${id}/transfer`, { method: 'POST', data: input });
  }

  /**
   * Report an order a sales channel made (`POST /orders/channel`).
   * Requires a channel key with write access; the channel comes from the key.
   */
  async createChannelOrder(input: ChannelOrderInput) {
    return this.request<Order>('/orders/channel', { method: 'POST', data: input });
  }

  /** List cart sessions across the company's events (`GET /orders/carts`). */
  async listCarts(filters?: PaginatedRequest<CartListFilters>) {
    if (!filters) {
      return this.request<PaginatedResponse<CartSession>>('/orders/carts', {});
    }
    const { status, pagination, ...rest } = filters;
    return this.request<PaginatedResponse<CartSession>>(
      '/orders/carts',
      paginatedOptions({
        ...compact({ ...rest, status: status !== undefined ? csv(status) : undefined }),
        pagination,
      })
    );
  }

  /** Turn an abandoned or manual cart into an order. A non-empty `note` is required. */
  async promoteCart(cartId: string, input: PromoteCartInput) {
    return this.request<{ order: Order }>(`/orders/carts/${cartId}/promote`, { method: 'POST', data: input });
  }

  /**
   * Queue the order confirmation email to the customer.
   *
   * @returns `{ queued: true }` once the message is queued
   */
  async sendConfirmation(id: string) {
    return this.request<{ queued: boolean }>(`/orders/${id}/send-confirmation`, {
      method: 'POST',
    });
  }
}
