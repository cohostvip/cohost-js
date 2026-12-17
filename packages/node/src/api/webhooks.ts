import { CohostEndpoint } from '../endpoint';

/**
 * Event types a webhook can subscribe to.
 */
export type WebhookEventType =
  | 'order.created'
  | 'order.updated'
  | 'order.placed'
  | 'order.changed'
  | 'order.confirmation-requested'
  | 'order.refunded'
  | 'order.refund-requested'
  | 'order.balance-due'
  | 'order.balance-paid'
  | 'offering.created'
  | 'offering.updated'
  | 'offering.changed'
  | 'offering.deleted'
  | 'event.created'
  | 'event.updated'
  | 'event.changed'
  | 'event.deleted'
  | 'event.published'
  | 'attendee.created'
  | 'attendee.deleted'
  | 'attendee.checked_in'
  | 'attendee.ticket-issued'
  | 'payment.completed'
  | 'payment.failed'
  | 'payment.authnet.notification'
  | 'refund.processed'
  | 'cartSession.abandoned'
  | 'channelEvent.listed'
  | 'channelEvent.changed'
  | 'channelEvent.unlisted';

/** Current status of a webhook subscription. */
export type WebhookStatus = 'active' | 'inactive' | 'failed';

/** Which resources a webhook applies to. */
export interface WebhookScope {
  type: 'company' | 'organizers' | 'events';
  organizerIds?: string[];
  eventIds?: string[];
}

/**
 * Opt-in delivery aggregation: events of the same group arriving within
 * `windowSeconds` of the first one are folded into ONE delivery.
 */
export interface WebhookAggregate {
  /** Group by the event in the URN path (`event`) or by the full URN (`resource`). */
  by: 'event' | 'resource';
  /** Window length in seconds (1-3600), fixed from the first event. */
  windowSeconds: number;
}

/** A webhook subscription as returned by the API. */
export interface Webhook {
  id: string;
  name: string;
  url: string;
  events: WebhookEventType[];
  status: WebhookStatus;
  /** Signing secret, minted by the server on create. */
  secret?: string;
  companyId: string;
  organizerId?: string;
  scope?: WebhookScope;
  metadata?: Record<string, any>;
  aggregate?: WebhookAggregate;
  /** ISO 8601 creation timestamp. */
  created: string;
  /** ISO 8601 last-changed timestamp. */
  changed: string;
}

/**
 * Body for creating a webhook. `status` is always `active` on create, and the
 * `secret`, `companyId` and `organizerId` are set by the server.
 */
export interface CreateWebhookInput {
  /** Human-readable name (1-255 chars). */
  name: string;
  /** URL that receives the POST deliveries (max 2048 chars). */
  url: string;
  /** Event types to subscribe to (at least one). */
  events: WebhookEventType[];
  scope?: WebhookScope;
  metadata?: Record<string, any>;
  aggregate?: WebhookAggregate;
}

/**
 * Body for updating a webhook. Every field is optional; ONLY these fields are
 * applied (the server ignores `id`, `secret`, `companyId`, `organizerId` and dates
 * in the body). `aggregate: null` stops aggregating.
 */
export interface UpdateWebhookInput {
  name?: string;
  url?: string;
  events?: WebhookEventType[];
  status?: WebhookStatus;
  scope?: WebhookScope;
  metadata?: Record<string, any>;
  aggregate?: WebhookAggregate | null;
}

/**
 * Provides methods to manage webhook subscriptions of the authenticated company.
 *
 * Usage:
 * ```ts
 * const client = new CohostClient({ token: 'your-token' });
 * const hook = await client.webhooks.create({
 *   name: 'Order sync',
 *   url: 'https://example.com/hooks/cohost',
 *   events: ['order.placed'],
 * });
 * ```
 */
export class WebhooksAPI extends CohostEndpoint {
  /**
   * List the company's webhooks.
   *
   * `GET /webhooks`
   *
   * @returns A Promise resolving to an array of webhooks.
   */
  async list(): Promise<Webhook[]> {
    return this.request<Webhook[]>('/webhooks');
  }

  /**
   * Fetch a webhook by ID.
   *
   * `GET /webhooks/:id`
   *
   * @param id - The webhook ID.
   * @returns A Promise resolving to the webhook. Rejects with 404 when not found.
   */
  async get(id: string): Promise<Webhook> {
    return this.request<Webhook>(`/webhooks/${id}`);
  }

  /**
   * Create a webhook. The response includes the generated signing `secret`.
   *
   * `POST /webhooks`
   *
   * @param input - Name, target URL and events to subscribe to.
   * @returns A Promise resolving to the created webhook.
   */
  async create(input: CreateWebhookInput): Promise<Webhook> {
    return this.request<Webhook>('/webhooks', { method: 'POST', data: input });
  }

  /**
   * Update a webhook.
   *
   * `PATCH /webhooks/:id`
   *
   * @param id - The webhook ID.
   * @param input - The fields to change.
   * @returns A Promise resolving to the updated webhook. Rejects with 404 when not found.
   */
  async update(id: string, input: UpdateWebhookInput): Promise<Webhook> {
    return this.request<Webhook>(`/webhooks/${id}`, { method: 'PATCH', data: input });
  }

  /**
   * Delete a webhook.
   *
   * `DELETE /webhooks/:id`
   *
   * @param id - The webhook ID.
   * @returns A Promise resolving to the deleted webhook. Rejects with 404 when not found.
   */
  async delete(id: string): Promise<Webhook> {
    return this.request<Webhook>(`/webhooks/${id}`, { method: 'DELETE' });
  }
}
