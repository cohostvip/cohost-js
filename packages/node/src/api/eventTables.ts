// src/api/eventTables.ts

import { CohostEndpoint } from '../endpoint';

/** A table commitment on a table definition. */
export interface TableCommitment {
  tableCommitmentId: string;
  groupSize: number;
  ticketsPurchased: number;
  completed: boolean;
}

/** A seating/table definition of an event. Full validation happens server-side. */
export interface TableDefinition {
  id: string;
  section: string;
  label?: string;
  capacity: number;
  active: boolean;
  ticketTypeId?: string;
  /** Seat splits the table can be sold in, e.g. `["10", "5-5", "4-6"]`. */
  allowedGroupings: string[];
  /** Remaining permutations of `allowedGroupings` still sellable, e.g. `["10", "5-5"]`. */
  availableGroupings: string[];
  /** Group sizes still sellable, e.g. `[2, 4, 6, 10]`. */
  availableGroupSizes: number[];
  confirmedCommittedSeats: number;
  softCommittedSeats: number;
  tableCommitments?: TableCommitment[];
  [key: string]: any;
}

/**
 * Tables of an event (`/events/:id/tables`).
 *
 * Reach it as `client.events.tables`.
 */
export class EventTablesAPI extends CohostEndpoint {
  /** List an event's tables. GET /events/:id/tables */
  async list(eventId: string) {
    return this.request<TableDefinition[]>(`/events/${eventId}/tables`);
  }

  /** Get one table (`null` when it does not exist). GET /events/:id/tables/:tableId */
  async get(eventId: string, tableId: string) {
    return this.request<TableDefinition | null>(`/events/${eventId}/tables/${tableId}`);
  }

  /**
   * Create (upsert by `table.id`) a table. POST /events/:id/tables
   *
   * Delete an event's tables before deleting the event: as of Dec 2026 the API answers
   * `DELETE /events/:id` with a 500 while the event still has tables.
   */
  async create(eventId: string, table: TableDefinition) {
    return this.request<TableDefinition>(`/events/${eventId}/tables`, {
      method: 'POST',
      data: { table },
    });
  }

  /**
   * Replace a table. PATCH /events/:id/tables/:tableId
   *
   * The server validates the whole table (it is not a partial merge), so send the full
   * definition: `get()` it, change fields, and pass the result back.
   */
  async update(eventId: string, tableId: string, table: TableDefinition) {
    return this.request<TableDefinition>(`/events/${eventId}/tables/${tableId}`, {
      method: 'PATCH',
      data: { table },
    });
  }

  /** Delete a table (204, no content). DELETE /events/:id/tables/:tableId */
  async delete(eventId: string, tableId: string) {
    return this.request<void>(`/events/${eventId}/tables/${tableId}`, {
      method: 'DELETE',
    });
  }
}
