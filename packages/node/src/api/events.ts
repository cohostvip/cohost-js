// src/api/EventsAPI.ts

import { CohostEndpoint } from '../endpoint';
import { Attendee, ContentBlock, Event, EventProfile, Location, PaginatedRequest, PaginatedResponse, Ticket } from '@cohostvip/cohost-types';
import { RequestFn, paginatedOptions } from '../http/request';
import { CohostClientSettings } from '../settings';
import { EventChannelsAPI } from './eventChannels';
import { EventCostComponentsAPI } from './eventCostComponents';
import { EventInstancesAPI, EventSeriesAPI } from './eventInstances';
import { EventPurchaseGroupsAPI } from './eventPurchaseGroups';
import { EventTablesAPI } from './eventTables';

/** Query accepted by `GET /events`. Unknown keys are forwarded as-is. */
export interface EventListQuery {
  /** Only events running on this ISO date. */
  activeAt?: string;
  /** Comma-separated expansions. */
  expand?: string;
  /** Only events with this form attached, to the event or one of its ticket types. Needs permission to read forms. */
  formId?: string;
  /** `friendly` swaps amounts/timestamps for display-ready fields. */
  format?: 'friendly' | (string & {});
  managedBy?: 'own' | 'partners' | 'all';
  /** Requires `near`. */
  maxDistance?: number;
  /** Requires `near`. */
  minDistance?: number;
  /** `edit` returns full Event objects, `profile` returns EventProfile objects. */
  mode?: 'profile' | 'edit';
  /** `latitude,longitude`, latitude first. */
  near?: string;
  order?: 'asc' | 'desc';
  orderBy?: 'start' | 'end' | 'name' | 'distance';
  /** Only this organizer's events. Without it, every event of the company the token may read. */
  organizerId?: string;
  /** Only events with an active listing on this sales channel (edit mode). */
  salesChannelId?: string;
  /** Only events that start on or after this ISO date or time. */
  startFrom?: string;
  /** Only events that start before this ISO date or time. */
  startTo?: string;
  /** Comma-separated statuses, e.g. `live,started`. */
  status?: string;
  tags?: string | string[];
  /** Distance unit for geo filters. */
  unit?: 'm' | 'km' | 'mi';
  [key: string]: any;
}

/** Query accepted by `GET /events/:id`. */
export type EventFetchQuery = {
  /** `edit` returns the owner-only edit document and requires an owner token. */
  mode?: 'profile' | 'preview' | 'edit';
  /** Include a series' instances. */
  includeInstances?: boolean;
  /** With a channel, show this listing of the event (`primary` or an extra listing id). */
  listingId?: string;
  format?: 'friendly' | (string & {});
};

/** Query accepted by `GET /events/:id/tickets`. */
export type EventTicketsQuery = {
  /** `live` by default; a status, a list of statuses (`live`, `draft`, `hidden`, `sold-out`, `archived`), or `all`. */
  status?: string | string[];
  format?: 'friendly' | (string & {});
  listingId?: string;
};

/** Query accepted by `GET /events/:id/tickets/:ticketId`. */
export type EventTicketQuery = {
  format?: 'friendly' | (string & {});
  listingId?: string;
};

/** Ticket update body: `capacity` and `costs` accept `null` to clear them. */
export type TicketPatch = Partial<Omit<Ticket, 'capacity' | 'costs'>> & {
  capacity?: number | null;
  costs?: unknown;
  [key: string]: any;
};

/** Options of `create()`. */
export interface CreateEventOptions {
  /** Include `meta` (create/update + changed fields) in the response. */
  meta?: boolean;
}

/** `POST /events` response. */
export interface CreateEventResult {
  id: string;
  /** Present with `meta: true`. */
  meta?: { action: 'create' | 'update'; changed: string[] };
}

/** `POST /events/:id/tickets` response. */
export interface CreateTicketsResult {
  /** Reference id (or ticket id) mapped to the ticket id. */
  ids: Record<string, string>;
  /** The saved tickets. */
  tickets?: Ticket[];
  /** Per-ticket write meta, present with `meta: true`. */
  meta?: Record<string, { action: 'create' | 'update'; changed: string[] }>;
}

/** `PATCH /events/:id?propagate=true` response. */
export interface PropagateEventResult {
  updated: number;
  skipped: number;
  errors: Array<{ instanceId: string; error: string }>;
}

/** `DELETE /events/:id` response (`cascade`/`orphan` return the series counters instead). */
export type DeleteEventResult =
  | { deleted: boolean; id: string }
  | { instancesDeleted: number; parentDeleted: boolean }
  | { instancesOrphaned: number; parentDeleted: boolean };

/** Options of `delete()`; `cascade` and `orphan` are mutually exclusive series modes. */
export interface DeleteEventOptions {
  /** Delete the series parent and all its instances. */
  cascade?: boolean;
  /** Delete the series parent and detach its instances. */
  orphan?: boolean;
}

/**
 * A ticket to create. Like `Partial<Ticket>`, except `costs` may be partial (e.g. `{ cost: 'USD,5000' }`);
 * the server fills the rest. `priceCategory` is required by the server. Set `minimumQuantity` and
 * `maximumQuantity` too: as of Dec 2026 a ticket created without them makes checkout (`cart.start`) fail.
 */
export type TicketInput = Omit<Partial<Ticket>, 'costs'> & { costs?: Partial<Ticket['costs']> };

/** Body of `clone()`. */
export interface CloneEventInput {
  start: string;
  end: string;
  config?: {
    includeTickets?: boolean;
    includeProxyTickets?: boolean;
    includePricing?: boolean;
    includeCostComponents?: boolean;
    includeDescription?: boolean;
    includeSettings?: boolean;
    includeLocation?: boolean;
  };
}

/** `GET /events/:id/barcodes` response. `data` is the file content (CSV text or a JSON string). */
export interface EventBarcodesExport {
  data: string;
  filename: string;
  contentType: string;
}

/** Series aggregate statistics (`GET /events/:id/stats`). */
export interface SeriesStatistics {
  totalInstances: number;
  upcomingInstances: number;
  pastInstances: number;
  totalRevenue: number;
  totalTicketsSold: number;
  averageRevenue: number;
  averageAttendance: number;
  averageFillRate: number;
  statusBreakdown: Record<string, number>;
  topPerforming?: { id: string; date: string; revenue: number; fillRate: number };
  lowestPerforming?: { id: string; date: string; revenue: number; fillRate: number };
}

/** One instance in a series comparison (`GET /events/:id/analytics/comparison`). */
export interface InstanceComparison {
  id: string;
  name: string;
  start: string;
  revenue: number;
  ticketsSold: number;
  capacity: number;
  fillRate: number;
  status: string;
}

/** Query of `analyticsTrends()`. */
export interface AnalyticsTrendsQuery {
  /** Default `revenue`. */
  metric?: 'revenue' | 'attendance';
  /** Default `weekly`. */
  period?: 'weekly' | 'monthly';
}

/** One point of a trend series. */
export interface TrendDataPoint {
  date: string;
  value: number;
}

/** Health status of one series instance (`GET /events/:id/analytics/health`). */
export interface InstanceHealth {
  instanceId: string;
  healthy: boolean;
  warnings: Array<{ type: 'low-sales' | 'no-sales' | 'past-event-unsold'; message: string; severity: 'warning' | 'error' }>;
  fillRate: number;
}

/** Filters of `attendees()`. `orderId` narrows to one order; omit `pagination` to get every attendee. */
export type EventAttendeesFilters = PaginatedRequest<{ orderId?: string; [key: string]: any }>;

/** Options of `addAttendees()`. */
export interface AddAttendeesOptions {
  allowOverwrite?: boolean;
  generateBarcodeIfMissing?: boolean;
}

/** An attendee to create; upserted by `urn` when given. */
export type AttendeeInput = Omit<Attendee, 'id'> & { id?: string };

/** Selector of `removeAttendees()`; send at least one. */
export interface RemoveAttendeesInput {
  ids?: string[];
  orderId?: string;
  offeringId?: string;
}

/** Result of removing attendees. */
export interface RemoveAttendeesResult {
  deleted: number;
  barcodes: number;
}

/** One entry of `reorderTickets()`. */
export interface TicketSorting {
  id: string;
  sorting: number;
}

/** `GET /events/:id/tickets/:ticketId/current-price` response. */
export interface TicketCurrentPrice {
  /** Computed price offset in minor units, `null` when the ticket has no dynamic pricing. */
  price: number | null;
  model: string | null;
  offset: number;
}

/** Dynamic pricing configuration and state of a ticket (`null` when none is assigned). */
export interface OfferingPricing {
  model: string;
  config: Record<string, any>;
  state?: Record<string, any>;
  [key: string]: any;
}

/** Body of `setTicketPricing()`: a template (`sourceUrn`) or an inline `model` + `config`. */
export type SetTicketPricingInput =
  | { sourceUrn: string; model?: undefined; config?: undefined }
  | { model: string; config: Record<string, any>; sourceUrn?: undefined };

/** `POST /events/:id/tickets/:ticketId/bump` response. */
export interface TicketPriceUpdateResult {
  previousPrice?: number;
  newPrice?: number;
  previousOffset?: number;
  newOffset?: number;
  [key: string]: any;
}

/**
 * Provides methods to interact with the Cohost Events API.
 * 
 * Usage:
 * ```ts
 * const client = new CohostClient({ token: 'your-token' });
 * const list = await client.events.list();
 * const event = await client.events.fetch('event-id');
 * const tickets = await client.events.tickets('event-id');
 * ```
 */
export class EventsAPI extends CohostEndpoint {
  /** Instances of a series: `/events/:seriesId/instances`. */
  readonly instances: EventInstancesAPI;
  /** Series parents: `/events/series`. */
  readonly series: EventSeriesAPI;
  /** Tables: `/events/:id/tables`. */
  readonly tables: EventTablesAPI;
  /** Purchase groups: `/events/:id/purchase-groups`. */
  readonly purchaseGroups: EventPurchaseGroupsAPI;
  /** Fees and taxes: `/events/:id/cost-components`. */
  readonly costComponents: EventCostComponentsAPI;
  /** Channel publication and listings: `/events/:id/channels`. */
  readonly channels: EventChannelsAPI;

  constructor(request: RequestFn, settings: CohostClientSettings) {
    super(request, settings);
    this.instances = new EventInstancesAPI(request, settings);
    this.series = new EventSeriesAPI(request, settings);
    this.tables = new EventTablesAPI(request, settings);
    this.purchaseGroups = new EventPurchaseGroupsAPI(request, settings);
    this.costComponents = new EventCostComponentsAPI(request, settings);
    this.channels = new EventChannelsAPI(request, settings);
  }

  /**
   * Fetch a paginated list of events. GET /events
   *
   * @param filters - Optional pagination and filter parameters
   * @returns A Promise resolving to a paginated response with event profiles
   * @throws Will throw an error if the request fails
   */
  async list(filters?: PaginatedRequest<EventListQuery>) {
    return this.request<PaginatedResponse<EventProfile>>('/events', paginatedOptions(filters));
  }


  /**
   * Fetch a single event by ID or slug. GET /events/:id
   * 
   * @param id - The unique identifier (or slug) of the event
   * @param query - Optional `mode`, `includeInstances`, `listingId`, `format`
   * @returns A Promise resolving to the event object
   * @throws Will throw an error if the request fails or the event is not found
   */
  async fetch(id: string, query?: EventFetchQuery) {
    return query
      ? this.request<EventProfile>(`/events/${id}`, { query })
      : this.request<EventProfile>(`/events/${id}`);
  }



  /**
   * List the tickets of a specific event. GET /events/:id/tickets
   *
   * The server returns only `live` tickets unless `query.status` says otherwise.
   * 
   * @param id - The unique identifier of the event
   * @param query - Optional `status`, `format`, `listingId`
   * @returns A Promise resolving to an array of ticket objects
   * @throws Will throw an error if the request fails or the event does not exist
   */
  async tickets(id: string, query?: EventTicketsQuery) {
    return query
      ? this.request<Ticket[]>(`/events/${id}/tickets`, { query })
      : this.request<Ticket[]>(`/events/${id}/tickets`);
  }

  /**
   * List attendees in the event. GET /events/:id/attendees
   *
   * Requires: valid authentication token. This endpoint is not public.
   * Without `pagination.size` the server returns every attendee in one response.
   * 
   * @param id - The ID of the event.
   * @param filters - Optional `orderId` and pagination.
   * @returns List of tickets (attendees) for the event.
   */
  async attendees(id: string, filters?: EventAttendeesFilters) {
    return this.request<PaginatedResponse<Attendee>>(`/events/${id}/attendees`, paginatedOptions(filters));
  }

  /**
   * Fetch the live content blocks of a specific event. GET /events/:id/blocks
   *
   * Content blocks are reusable, composable units of content such as rich text,
   * galleries, location lists, FAQs, etc. Blocks are returned in display order.
   *
   * @param id - The unique identifier of the event
   * @returns A Promise resolving to an array of content blocks
   * @throws Will throw an error if the request fails or the event does not exist
   *
   * @example
   * ```ts
   * const blocks = await client.events.blocks('event-id');
   * console.log(blocks); // [{ id: 'block-1', type: 'richtext', ... }]
   * ```
   */
  async blocks(id: string) {
    const response = await this.request<{ blocks: ContentBlock[] }>(`/events/${id}/blocks`);
    return response.blocks;
  }



  /**
   * @deprecated `GET /events/search` is not a registered route (it resolves as event id `search`).
   * Use {@link EventsAPI.list} with its filters (`status`, `tags`, `near`, ...) instead.
   */
  async search(filters?: PaginatedRequest<any>) {
    return this.request<PaginatedResponse<EventProfile>>('/events/search', paginatedOptions(filters));
  }

  /**
   * Create (upsert by `event.urn`) an event. POST /events
   *
   * @param event - The event data to create (without id)
   * @param context - Optional context information for event creation
   * @param options - `meta: true` adds write meta (create/update + changed fields) to the response
   * @returns A Promise resolving to an object with the created event ID
   * @throws Will throw an error if the request fails or authentication is missing
   *
   * @example
   * ```ts
   * const result = await client.events.create({
   *   name: 'Summer Concert',
   *   start: '2025-07-15T19:00:00Z',
   *   end: '2025-07-15T23:00:00Z',
   *   tz: 'America/New_York',
   *   status: 'draft',
   * });
   * console.log(result.id); // the new event id
   * ```
   */
  async create(event: Omit<Partial<EventProfile>, 'id'>, context?: any, options?: CreateEventOptions) {
    return this.request<CreateEventResult>('/events', {
      method: 'POST',
      data: { event, context },
      ...(options?.meta ? { query: { meta: true } } : {})
    });
  }

  /**
   * Update an existing event. PATCH /events/:id
   *
   * @param id - The unique identifier of the event to update
   * @param event - Partial event data to update
   * @param context - Optional context information for event update
   * @returns A Promise resolving to an object with the updated event ID
   * @throws Will throw an error if the request fails or event is not found
   *
   * @example
   * ```ts
   * const result = await client.events.update('evt_abc123', {
   *   name: 'Summer Concert - Updated',
   *   summary: 'Doors at 7pm',
   * });
   * ```
   */
  async update(id: string, event: Partial<EventProfile>, context?: any) {
    return this.request<{ id: string }>(`/events/${id}`, {
      method: 'PATCH',
      data: { event, context }
    });
  }

  /**
   * Create (upsert by `ticket.urn`) one or more tickets for an event. POST /events/:id/tickets
   *
   * @param eventId - The unique identifier of the event
   * @param tickets - Single ticket or array of tickets to create
   * @param context - Optional context information for ticket creation
   * @param options - `meta: true` adds per-ticket write meta to the response
   * @returns A Promise resolving to `{ ids, tickets, meta? }`; `ids` maps reference IDs to created ticket IDs
   * @throws Will throw an error if the request fails or validation fails
   *
   * @example
   * ```ts
   * // Create single ticket
   * const result = await client.events.createTickets('evt_abc123', {
   *   refId: 'ga',
   *   name: 'General Admission',
   *   priceCategory: 'paid',            // required: 'paid' | 'free' | 'donation' | 'other'
   *   costs: { cost: 'USD,5000' },      // money is 'CUR,minor-units'
   *   capacity: 100,
   *   minimumQuantity: 1,
   *   maximumQuantity: 10,
   *   status: 'live',
   * });
   *
   * // Create multiple tickets; result.ids maps each refId to the new ticket id
   * const result = await client.events.createTickets('evt_abc123', [
   *   { refId: 'vip', name: 'VIP', priceCategory: 'paid', costs: { cost: 'USD,15000' }, capacity: 20 },
   *   { refId: 'free', name: 'RSVP', priceCategory: 'free', capacity: 50 },
   * ]);
   * ```
   */
  async createTickets(eventId: string, tickets: TicketInput | TicketInput[], context?: any, options?: CreateEventOptions) {
    const data = Array.isArray(tickets)
      ? { tickets, context }
      : { ticket: tickets, context };

    return this.request<CreateTicketsResult>(`/events/${eventId}/tickets`, {
      method: 'POST',
      data,
      ...(options?.meta ? { query: { meta: true } } : {})
    });
  }

  /**
   * Update an existing ticket. PATCH /events/:id/tickets/:ticketId
   *
   * Only the sent fields change; `capacity` and `costs` accept `null` to clear them.
   *
   * @param eventId - The unique identifier of the event
   * @param ticketId - The unique identifier of the ticket to update
   * @param ticket - Partial ticket data to update
   * @param context - Optional context information for ticket update
   * @returns A Promise resolving to the updated ticket
   * @throws Will throw an error if the request fails or ticket is not found
   *
   * @example
   * ```ts
   * const result = await client.events.updateTicket('evt_abc123', 'tkt_xyz789', {
   *   costs: { cost: 'USD,5500' },  // money is 'CUR,minor-units'
   *   capacity: 120,
   * });
   * ```
   */
  async updateTicket(eventId: string, ticketId: string, ticket: TicketPatch, context?: any) {
    return this.request<Ticket>(`/events/${eventId}/tickets/${ticketId}`, {
      method: 'PATCH',
      data: { ticket, context }
    });
  }

  /**
   * Delete a ticket from an event (rejected when tickets were sold or it is part of a package). DELETE /events/:id/tickets/:ticketId
   *
   * @param eventId - The unique identifier of the event
   * @param ticketId - The unique identifier of the ticket to delete
   * @returns A Promise resolving when the ticket is deleted (no content)
   * @throws Will throw an error if the request fails or ticket is not found
   *
   * @example
   * ```ts
   * await client.events.deleteTicket('evt_abc123', 'tkt_xyz789');
   * ```
   */
  async deleteTicket(eventId: string, ticketId: string) {
    return this.request<void>(`/events/${eventId}/tickets/${ticketId}`, {
      method: 'DELETE'
    });
  }

  /**
   * Propagate fields from a series parent to every instance that still inherits them.
   * PATCH /events/:id?propagate=true
   *
   * @param id - The series parent id
   * @param event - Fields to propagate (`id` and `seriesMetadata` are ignored by the server)
   */
  async propagate(id: string, event: Partial<EventProfile>) {
    return this.request<PropagateEventResult>(`/events/${id}`, {
      method: 'PATCH',
      data: { event },
      query: { propagate: true }
    });
  }

  /**
   * Delete an event. DELETE /events/:id
   *
   * A series parent with instances needs `cascade` (delete instances too) or `orphan` (detach them).
   */
  async delete(id: string, options?: DeleteEventOptions) {
    const query: Record<string, boolean> = {};
    if (options?.cascade) query.cascade = true;
    if (options?.orphan) query.orphan = true;
    return this.request<DeleteEventResult>(`/events/${id}`, {
      method: 'DELETE',
      ...(Object.keys(query).length ? { query } : {})
    });
  }

  /**
   * Clone an event onto new dates. POST /events/:id/clone
   *
   * @returns The id of the new event
   */
  async clone(id: string, input: CloneEventInput) {
    return this.request<{ id: string }>(`/events/${id}/clone`, {
      method: 'POST',
      data: input
    });
  }

  /**
   * Export a series' instances. GET /events/:id/export
   * Series only; any other event throws `CohostError` with `errorCode: 'NOT_A_SERIES'`.
   *
   * With `format: 'csv'` the CSV text is returned; otherwise (default) the instances as JSON.
   */
  async export(id: string, format: 'json'): Promise<Event[]>;
  async export(id: string, format: 'csv'): Promise<string>;
  async export(id: string): Promise<Event[]>;
  async export(id: string, format?: 'json' | 'csv'): Promise<Event[] | string> {
    return this.request<Event[] | string>(`/events/${id}/export`, format ? { query: { format } } : undefined);
  }

  /**
   * Set an event's location from a Google Place id. POST /events/:id/set-location
   *
   * @returns The resolved location
   */
  async setLocation(id: string, placeId: string) {
    return this.request<{ location: Location }>(`/events/${id}/set-location`, {
      method: 'POST',
      data: { placeId }
    });
  }

  /**
   * Resolve a Google Place id to a location (address, geometry, timezone). GET /events/locations
   */
  async locations(placeId: string) {
    return this.request<Location>('/events/locations', { query: { placeId } });
  }

  /** Series-wide statistics (revenue, attendance, status breakdown). GET /events/:id/stats — series only; any other event throws `CohostError` with `errorCode: 'NOT_A_SERIES'`. */
  async stats(id: string) {
    return this.request<SeriesStatistics>(`/events/${id}/stats`);
  }

  /** Side-by-side comparison of a series' instances. GET /events/:id/analytics/comparison — series only; any other event throws `CohostError` with `errorCode: 'NOT_A_SERIES'`. */
  async analyticsComparison(id: string) {
    return this.request<InstanceComparison[]>(`/events/${id}/analytics/comparison`);
  }

  /** Revenue or attendance over time for a series. GET /events/:id/analytics/trends — series only; any other event throws `CohostError` with `errorCode: 'NOT_A_SERIES'`. */
  async analyticsTrends(id: string, query?: AnalyticsTrendsQuery) {
    return query
      ? this.request<TrendDataPoint[]>(`/events/${id}/analytics/trends`, { query: { ...query } })
      : this.request<TrendDataPoint[]>(`/events/${id}/analytics/trends`);
  }

  /** Health warnings (low or no sales, unsold past events) for a series' instances. GET /events/:id/analytics/health — series only.
   *
   * Known server issue (Dec 2026): the API's generic `/health` probe answers this path first, so it
   * currently returns the service health body instead of instance warnings.
   */
  async analyticsHealth(id: string) {
    return this.request<InstanceHealth[]>(`/events/${id}/analytics/health`);
  }

  /**
   * Export every barcode of an event as a file payload. GET /events/:id/barcodes
   *
   * @param format - `csv` (server default) or `json`; `data` holds the file content
   */
  async barcodes(id: string, format?: 'csv' | 'json') {
    return this.request<EventBarcodesExport>(`/events/${id}/barcodes`, format ? { query: { format } } : undefined);
  }

  /** Get one attendee of an event. GET /events/:id/attendees/:attendeeId */
  async attendee(id: string, attendeeId: string) {
    return this.request<Attendee>(`/events/${id}/attendees/${attendeeId}`);
  }

  /**
   * Create (upsert by `urn`) one or more attendees. POST /events/:id/attendees
   *
   * @returns The created attendees
   */
  async addAttendees(id: string, attendees: AttendeeInput | AttendeeInput[], options?: AddAttendeesOptions) {
    const data = Array.isArray(attendees)
      ? { attendees, options }
      : { attendee: attendees, options };
    return this.request<Attendee[]>(`/events/${id}/attendees`, {
      method: 'POST',
      data
    });
  }

  /** Delete one attendee and their barcodes. DELETE /events/:id/attendees/:attendeeId */
  async removeAttendee(id: string, attendeeId: string) {
    return this.request<RemoveAttendeesResult>(`/events/${id}/attendees/${attendeeId}`, {
      method: 'DELETE'
    });
  }

  /** Delete attendees by ids, order or ticket. DELETE /events/:id/attendees */
  async removeAttendees(id: string, selector: RemoveAttendeesInput) {
    return this.request<RemoveAttendeesResult>(`/events/${id}/attendees`, {
      method: 'DELETE',
      data: selector
    });
  }

  /** Send an invitation message to an attendee. POST /events/:id/attendees/:attendeeId/invite */
  async inviteAttendee(id: string, attendeeId: string) {
    return this.request<void>(`/events/${id}/attendees/${attendeeId}/invite`, {
      method: 'POST'
    });
  }

  /**
   * Get one ticket of an event. GET /events/:id/tickets/:ticketId
   *
   * @param ticketId - The ticket id (or URN)
   */
  async ticket(eventId: string, ticketId: string, query?: EventTicketQuery) {
    return query
      ? this.request<Ticket>(`/events/${eventId}/tickets/${ticketId}`, { query })
      : this.request<Ticket>(`/events/${eventId}/tickets/${ticketId}`);
  }

  /** Set the display order of tickets. PATCH /events/:id/tickets/reorder */
  async reorderTickets(eventId: string, tickets: TicketSorting[]) {
    return this.request<void>(`/events/${eventId}/tickets/reorder`, {
      method: 'PATCH',
      data: { tickets }
    });
  }

  /** List the tickets of one series instance. GET /events/:id/tickets/instances/:instanceId/tickets */
  async instanceTickets(seriesId: string, instanceId: string) {
    return this.request<Ticket[]>(`/events/${seriesId}/tickets/instances/${instanceId}/tickets`);
  }

  /** Current dynamic-price offset of a ticket. GET /events/:id/tickets/:ticketId/current-price */
  async ticketCurrentPrice(eventId: string, ticketId: string) {
    return this.request<TicketCurrentPrice>(`/events/${eventId}/tickets/${ticketId}/current-price`);
  }

  /** Dynamic pricing config and state of a ticket (`null` when none). GET /events/:id/tickets/:ticketId/pricing */
  async ticketPricing(eventId: string, ticketId: string) {
    return this.request<OfferingPricing | null>(`/events/${eventId}/tickets/${ticketId}/pricing`);
  }

  /** Assign dynamic pricing to a ticket from a template or inline. POST /events/:id/tickets/:ticketId/pricing */
  async setTicketPricing(eventId: string, ticketId: string, pricing: SetTicketPricingInput) {
    return this.request<OfferingPricing>(`/events/${eventId}/tickets/${ticketId}/pricing`, {
      method: 'POST',
      data: pricing
    });
  }

  /** Remove dynamic pricing from a ticket. DELETE /events/:id/tickets/:ticketId/pricing */
  async clearTicketPricing(eventId: string, ticketId: string) {
    return this.request<{ success: boolean }>(`/events/${eventId}/tickets/${ticketId}/pricing`, {
      method: 'DELETE'
    });
  }

  /** Manually set a ticket's price offset. POST /events/:id/tickets/:ticketId/bump */
  async bumpTicketPrice(eventId: string, ticketId: string, amount: number, note?: string) {
    return this.request<TicketPriceUpdateResult>(`/events/${eventId}/tickets/${ticketId}/bump`, {
      method: 'POST',
      data: { amount, note }
    });
  }

}
