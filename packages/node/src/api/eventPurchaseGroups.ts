// src/api/eventPurchaseGroups.ts

import { CohostEndpoint } from '../endpoint';

/** An order summary inside a purchase group. */
export interface PurchaseGroupOrder {
  id: string;
  tickets: number;
  orderNumber: string;
  created: string;
  customer: Record<string, any>;
}

/** A group purchase that spans one or more orders (tables, parties). */
export interface PurchaseGroup {
  id: string;
  created?: string;
  changed?: string;
  contactPerson: Record<string, any>;
  orderIds: string[];
  orders: PurchaseGroupOrder[];
  offeringId: string;
  offering?: Record<string, any>;
  description: string;
  groupSize: number;
  ticketsPurchased: number;
  completed?: boolean;
  tableId?: string;
  notes?: Array<Record<string, any>>;
  [key: string]: any;
}

/** Fields of a purchase group that can be changed with `update()`. */
export type PurchaseGroupUpdate = Partial<Omit<PurchaseGroup, 'id'>>;

/** Body of `merge()`: `sourceGroupId` is folded into the group in the path. */
export interface MergePurchaseGroupsInput {
  sourceGroupId: string;
  /** Size of the merged group, must fit the tickets both groups hold. */
  combinedSize: number;
  note: string;
}

/** Body of `split()`: at least 2 groups, the first stays as the original group. */
export interface SplitPurchaseGroupInput {
  groups: Array<{ size: number; orderIds: string[] }>;
  note: string;
}

/** Body of `moveOrder()`. */
export interface MovePurchaseGroupOrderInput {
  toGroupId: string;
  note?: string;
}

/**
 * Purchase groups of an event (`/events/:id/purchase-groups`).
 *
 * Reach it as `client.events.purchaseGroups`.
 */
export class EventPurchaseGroupsAPI extends CohostEndpoint {
  /** List an event's purchase groups. GET /events/:id/purchase-groups */
  async list(eventId: string) {
    return this.request<PurchaseGroup[]>(`/events/${eventId}/purchase-groups`);
  }

  /** Get one purchase group. GET /events/:id/purchase-groups/:pgid */
  async get(eventId: string, groupId: string) {
    return this.request<PurchaseGroup>(`/events/${eventId}/purchase-groups/${groupId}`);
  }

  /** Partially update a purchase group. PATCH /events/:id/purchase-groups/:pgid */
  async update(eventId: string, groupId: string, updates: PurchaseGroupUpdate) {
    return this.request<PurchaseGroup>(`/events/${eventId}/purchase-groups/${groupId}`, {
      method: 'PATCH',
      data: updates,
    });
  }

  /** Delete a purchase group. DELETE /events/:id/purchase-groups/:pgid */
  async delete(eventId: string, groupId: string) {
    return this.request<{ deleted: boolean }>(`/events/${eventId}/purchase-groups/${groupId}`, {
      method: 'DELETE',
    });
  }

  /**
   * Merge `input.sourceGroupId` into `targetGroupId` (the source is deleted).
   * POST /events/:id/purchase-groups/:pgid/merge
   *
   * @returns The id of the surviving (target) group
   */
  async merge(eventId: string, targetGroupId: string, input: MergePurchaseGroupsInput) {
    return this.request<string>(`/events/${eventId}/purchase-groups/${targetGroupId}/merge`, {
      method: 'POST',
      data: input,
    });
  }

  /**
   * Split a group into several. POST /events/:id/purchase-groups/:pgid/split
   *
   * @returns All group ids (the original first, then the new ones)
   */
  async split(eventId: string, groupId: string, input: SplitPurchaseGroupInput) {
    return this.request<string[]>(`/events/${eventId}/purchase-groups/${groupId}/split`, {
      method: 'POST',
      data: input,
    });
  }

  /**
   * Move one order's tickets from this group to another group of the event.
   * POST /events/:id/purchase-groups/:pgid/orders/:orderId/move
   */
  async moveOrder(eventId: string, groupId: string, orderId: string, input: MovePurchaseGroupOrderInput) {
    return this.request<{ moved: boolean }>(
      `/events/${eventId}/purchase-groups/${groupId}/orders/${orderId}/move`,
      { method: 'POST', data: input }
    );
  }
}
