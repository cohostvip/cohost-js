// src/api/eventInstances.ts

import { Event, PaginatedResponse } from '@cohostvip/cohost-types';
import { CohostEndpoint } from '../endpoint';

/** Query accepted by `GET /events/:id/instances`. */
export type EventInstancesListQuery = {
  /** Page size (server default 20). */
  limit?: number;
  /** Number of instances to skip (server default 0). */
  offset?: number;
  /** Only instances with this status (filtered in memory by the server). */
  status?: string;
};

/** Body for creating one instance: `start` and `end` are required, any other event field overrides the series parent's. */
export type EventInstanceInput = { start: string; end: string } & Partial<Omit<Event, 'start' | 'end'>> & {
  [key: string]: any;
};

/** `GET /events/:id/instances/:instanceId/resolved` response. */
export interface ResolvedEventInstance {
  event: Event;
  meta: {
    /** Fields the instance sets itself. */
    explicitOverrides: string[];
    /** Fields the instance inherits from the series parent. */
    inheritedFields: string[];
  };
}

/** `POST /events/:id/instances/bulk` response. */
export interface BulkCreateInstancesResult {
  created: number;
  ids: string[];
}

/**
 * Instances of a series event (`/events/:seriesId/instances`).
 *
 * Reach it as `client.events.instances`.
 */
export class EventInstancesAPI extends CohostEndpoint {
  /**
   * List the instances of a series. GET /events/:seriesId/instances
   *
   * @returns `{ results, pagination }` where `pagination.page` is derived from `offset / limit`.
   */
  async list(seriesId: string, query?: EventInstancesListQuery) {
    const path = `/events/${seriesId}/instances`;
    return query
      ? this.request<PaginatedResponse<Event>>(path, { query })
      : this.request<PaginatedResponse<Event>>(path);
  }

  /** Get one populated instance (inherited fields filled from the parent). GET /events/:seriesId/instances/:instanceId */
  async get(seriesId: string, instanceId: string) {
    return this.request<Event>(`/events/${seriesId}/instances/${instanceId}`);
  }

  /** Create one instance. POST /events/:seriesId/instances */
  async create(seriesId: string, instance: EventInstanceInput) {
    return this.request<{ id: string }>(`/events/${seriesId}/instances`, {
      method: 'POST',
      data: instance,
    });
  }

  /** Update an instance (only the sent fields become overrides). PATCH /events/:seriesId/instances/:instanceId */
  async update(seriesId: string, instanceId: string, updates: Partial<Event>) {
    return this.request<{ updated: boolean }>(`/events/${seriesId}/instances/${instanceId}`, {
      method: 'PATCH',
      data: updates,
    });
  }

  /** Delete an instance. DELETE /events/:seriesId/instances/:instanceId */
  async delete(seriesId: string, instanceId: string) {
    return this.request<{ deleted: boolean }>(`/events/${seriesId}/instances/${instanceId}`, {
      method: 'DELETE',
    });
  }

  /** Get an instance with its override metadata. GET /events/:seriesId/instances/:instanceId/resolved */
  async resolved(seriesId: string, instanceId: string) {
    return this.request<ResolvedEventInstance>(`/events/${seriesId}/instances/${instanceId}/resolved`);
  }

  /** Revert overridden fields back to the parent's values. POST /events/:seriesId/instances/:instanceId/revert */
  async revert(seriesId: string, instanceId: string, fields: string[]) {
    return this.request<{ success: boolean }>(`/events/${seriesId}/instances/${instanceId}/revert`, {
      method: 'POST',
      data: { fields },
    });
  }

  /** Create several instances at once. POST /events/:seriesId/instances/bulk */
  async bulk(seriesId: string, instances: EventInstanceInput[]) {
    return this.request<BulkCreateInstancesResult>(`/events/${seriesId}/instances/bulk`, {
      method: 'POST',
      data: { instances },
    });
  }
}

/** Recurrence pattern accepted by `POST /events/series/:seriesId/instances` (shape is validated server-side). */
export type SeriesRecurrencePattern = Record<string, any>;

/** Either explicit instances or a recurrence pattern, never both. */
export type CreateSeriesInstancesInput =
  | { instances: EventInstanceInput[]; pattern?: undefined }
  | { pattern: SeriesRecurrencePattern; instances?: undefined };

/**
 * Series parents (`/events/series`).
 *
 * Reach it as `client.events.series`.
 *
 * Create the series itself with `client.events.create({ ...event, isSeries: true })`, then add
 * instances here or through `client.events.instances`. (`POST /events/series` is not exposed: it
 * expects a complete internal event record.)
 */
export class EventSeriesAPI extends CohostEndpoint {
  /** Merge metadata (e.g. recurrence patterns) into a series. PATCH /events/series/:seriesId */
  async update(seriesId: string, series: Record<string, any>) {
    return this.request<{ id: string; updated: boolean }>(`/events/series/${seriesId}`, {
      method: 'PATCH',
      data: { series },
    });
  }

  /** List a series' instances (unpaginated). GET /events/series/:seriesId/instances */
  async instances(seriesId: string) {
    return this.request<{ instances: Event[]; count: number }>(`/events/series/${seriesId}/instances`);
  }

  /**
   * Create instances from explicit data or a recurrence pattern. POST /events/series/:seriesId/instances
   */
  async createInstances(seriesId: string, input: CreateSeriesInstancesInput) {
    return this.request<{ ids: string[]; count: number }>(`/events/series/${seriesId}/instances`, {
      method: 'POST',
      data: input,
    });
  }
}
