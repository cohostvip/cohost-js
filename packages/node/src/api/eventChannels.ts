// src/api/eventChannels.ts

import { CohostEndpoint } from '../endpoint';

/** One listing of an event on a sales channel. */
export interface EventChannelListing {
  channelId: string;
  /** `primary` for the channel's first listing, otherwise the extra listing's id. */
  listingId: string;
  slug: string;
  name?: string;
}

/**
 * How an event is presented and priced on one channel. See the API docs for the exact shape:
 * `{ name?, description?: { format, content }, pricing?: { markupPercent?, prices, formulaId?, formulas }, fees }`.
 */
export type EventChannelCustomization = Record<string, any>;

/** `GET /events/:id/channels/:channelId/customization` response. */
export interface EventChannelCustomizationView {
  channelId: string;
  listingId: string;
  customization: EventChannelCustomization;
  listingOptions: Record<string, any>;
  updatedAt?: string | null;
  [key: string]: any;
}

/**
 * Channel publication of an event (`/events/:id/channels`).
 *
 * Reach it as `client.events.channels`. All routes accept the event id or its slug.
 */
export class EventChannelsAPI extends CohostEndpoint {
  /** List the ids of the channels the event is published to. GET /events/:id/channels */
  async list(eventId: string) {
    return this.request<{ channelIds: string[] }>(`/events/${eventId}/channels`);
  }

  /** List every active listing of the event on every channel. GET /events/:id/channels/listings */
  async listings(eventId: string) {
    return this.request<{ listings: EventChannelListing[] }>(`/events/${eventId}/channels/listings`);
  }

  /** Add the event to a company-owned channel. PUT /events/:id/channels/:channelId */
  async add(eventId: string, channelId: string) {
    return this.request<{ success: boolean }>(`/events/${eventId}/channels/${channelId}`, {
      method: 'PUT',
    });
  }

  /** Remove the event (every listing) from a channel. DELETE /events/:id/channels/:channelId */
  async remove(eventId: string, channelId: string) {
    return this.request<{ success: boolean }>(`/events/${eventId}/channels/${channelId}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get the event's customization on a channel.
   * GET /events/:id/channels/:channelId/customization
   *
   * @param listingId - One of the event's extra listings; omit for the first listing
   */
  async customization(eventId: string, channelId: string, listingId?: string) {
    const path = `/events/${eventId}/channels/${channelId}/customization`;
    return listingId
      ? this.request<EventChannelCustomizationView>(path, { query: { listingId } })
      : this.request<EventChannelCustomizationView>(path);
  }

  /**
   * Replace the event's customization on a channel.
   * PUT /events/:id/channels/:channelId/customization
   *
   * @param listingId - One of the event's extra listings; omit for the first listing
   */
  async saveCustomization(
    eventId: string,
    channelId: string,
    customization: EventChannelCustomization,
    listingId?: string
  ) {
    const path = `/events/${eventId}/channels/${channelId}/customization`;
    return this.request<EventChannelCustomizationView>(path, {
      method: 'PUT',
      data: { customization },
      ...(listingId ? { query: { listingId } } : {}),
    });
  }

  /**
   * List the event once more on a channel that allows multiple listings.
   * POST /events/:id/channels/:channelId/listings
   */
  async addListing(eventId: string, channelId: string, customization?: EventChannelCustomization) {
    return this.request<EventChannelListing>(`/events/${eventId}/channels/${channelId}/listings`, {
      method: 'POST',
      data: { customization },
    });
  }

  /**
   * Remove an extra listing (the first listing is removed with `remove()`).
   * DELETE /events/:id/channels/:channelId/listings/:listingId
   */
  async removeListing(eventId: string, channelId: string, listingId: string) {
    return this.request<{ success: boolean }>(`/events/${eventId}/channels/${channelId}/listings/${listingId}`, {
      method: 'DELETE',
    });
  }
}
