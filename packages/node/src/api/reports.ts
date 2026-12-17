import { CohostEndpoint } from '../endpoint';

/** A saved report configuration. */
export interface SavedReport {
  id: string;
  companyId: string;
  /** Report name (1-200 chars). */
  name: string;
  description?: string | null;
  /** Free-form report type, e.g. `attendees`, `sales-trends`, `campaign-comparison`. */
  type: string;
  /** Opaque JSON configuration (max 64KB serialized). */
  filters: Record<string, unknown>;
  /** UID of the creator. */
  createdBy?: string | null;
  created: string;
  changed: string;
}

/** Body for creating a saved report. `companyId` and `createdBy` come from the token. */
export interface CreateReportInput {
  name: string;
  type: string;
  filters: Record<string, unknown>;
  description?: string | null;
}

/** Body for updating a saved report. `type` is immutable. */
export interface UpdateReportInput {
  name?: string;
  description?: string | null;
  filters?: Record<string, unknown>;
}

/**
 * Manage saved report configurations of the authenticated company.
 *
 * The API stores and returns report configurations only; there is no server-side
 * "run report" endpoint.
 *
 * Usage:
 * ```ts
 * const report = await client.reports.create({ name: 'Weekly sales', type: 'sales-trends', filters: { period: 'weekly' } });
 * ```
 */
export class ReportsAPI extends CohostEndpoint {
  /**
   * List saved reports.
   *
   * `GET /reports` (optional `?type=`)
   *
   * @param filters - Optionally restrict to one report `type`.
   */
  async list(filters?: { type?: string }): Promise<SavedReport[]> {
    if (filters?.type) {
      return this.request<SavedReport[]>('/reports', { query: { type: filters.type } });
    }
    return this.request<SavedReport[]>('/reports');
  }

  /**
   * Fetch a saved report.
   *
   * `GET /reports/:id`
   *
   * @param id - The report ID.
   */
  async get(id: string): Promise<SavedReport> {
    return this.request<SavedReport>(`/reports/${id}`);
  }

  /**
   * Create a saved report.
   *
   * `POST /reports`
   *
   * @param input - Name, type and filters.
   */
  async create(input: CreateReportInput): Promise<SavedReport> {
    return this.request<SavedReport>('/reports', { method: 'POST', data: input });
  }

  /**
   * Update a saved report (`type` cannot be changed).
   *
   * `PATCH /reports/:id`
   *
   * @param id - The report ID.
   * @param input - The fields to change.
   */
  async update(id: string, input: UpdateReportInput): Promise<SavedReport> {
    return this.request<SavedReport>(`/reports/${id}`, { method: 'PATCH', data: input });
  }

  /**
   * Delete a saved report.
   *
   * `DELETE /reports/:id`
   *
   * @param id - The report ID.
   * @returns A Promise resolving to `{ id }` of the deleted report.
   */
  async delete(id: string): Promise<{ id: string }> {
    return this.request<{ id: string }>(`/reports/${id}`, { method: 'DELETE' });
  }
}
