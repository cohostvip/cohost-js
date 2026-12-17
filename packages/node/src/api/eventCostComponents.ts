// src/api/eventCostComponents.ts

import { CohostEndpoint } from '../endpoint';

// One cost-component shape for the global and per-event routes. Stored units: a `*` op value is a
// decimal rate (0.08875 = 8.875%), a `+` op value is cents.
import type { CostComponent, CostComponentInput } from './costComponents';

/**
 * Fees and taxes of an event (`/events/:id/cost-components`).
 *
 * Reach it as `client.events.costComponents`.
 */
export class EventCostComponentsAPI extends CohostEndpoint {
  /** List an event's cost components. GET /events/:id/cost-components */
  async list(eventId: string) {
    return this.request<CostComponent[]>(`/events/${eventId}/cost-components`);
  }

  /** Get one cost component. GET /events/:id/cost-components/:cid */
  async get(eventId: string, costComponentId: string) {
    return this.request<CostComponent>(`/events/${eventId}/cost-components/${costComponentId}`);
  }

  /** Create a cost component. POST /events/:id/cost-components */
  async create(eventId: string, costComponent: CostComponentInput) {
    return this.request<CostComponent>(`/events/${eventId}/cost-components`, {
      method: 'POST',
      data: { costComponent },
    });
  }

  /** Update a cost component (404 when it is not on the event). PATCH /events/:id/cost-components/:cid */
  async update(eventId: string, costComponentId: string, costComponent: Partial<CostComponentInput>) {
    return this.request<CostComponent>(`/events/${eventId}/cost-components/${costComponentId}`, {
      method: 'PATCH',
      data: { costComponent },
    });
  }

  /**
   * Detach a cost component from the event. DELETE /events/:id/cost-components/:cid
   *
   * The component itself stays in the company (it is shared); remove it for good with
   * `client.costComponents.delete(id)`.
   */
  async delete(eventId: string, costComponentId: string) {
    return this.request<void>(`/events/${eventId}/cost-components/${costComponentId}`, {
      method: 'DELETE',
    });
  }

  /** Attach an existing company fee to this event (idempotent). POST /events/:id/cost-components/:cid/attach */
  async attach(eventId: string, costComponentId: string) {
    return this.request<CostComponent>(`/events/${eventId}/cost-components/${costComponentId}/attach`, {
      method: 'POST',
    });
  }
}
