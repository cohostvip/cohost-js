import { CohostEndpoint } from '../endpoint';

/** An arithmetic step applied to a base amount. */
export interface CostOp {
  op: '+' | '-' | '*' | '/';
  value: number;
}

/** Upper bound for a computed cost. */
export interface CostComponentCap {
  op: 'cap';
  type: 'percentage' | 'absolute';
  value: number;
}

/** A single condition of a cost component rule. */
export interface CostComponentRuleCondition {
  field: string;
  operator: '==' | '!=' | '<' | '<=' | '>' | '>=';
  value: any;
  eval?: string;
}

/** A named set of conditions; the component applies when a rule matches. */
export interface CostComponentRule {
  name: string;
  conditions: CostComponentRuleCondition[];
}

/** A global (company-level) cost component: a fee, tax, or delivery charge. */
export interface CostComponent {
  id: string;
  created: string;
  changed: string;
  /** Schema version of the record. */
  version: string;
  name: string;
  details?: any;
  companyId?: string;
  /** ISO currency code, or `*` for any. */
  currency: string;
  /** What the ops apply to: `order`, `item` or another base. */
  base: 'order' | 'item' | string;
  bucket: 'item' | 'fee' | 'tax' | 'delivery';
  recipient: 'organizer' | 'platform' | 'tax' | string;
  payer: 'attendee' | 'organizer';
  ops: CostOp[];
  cap?: CostComponentCap;
  rules: CostComponentRule[];
  enabled?: boolean;
  contentHash?: string;
}

/**
 * Fields accepted when creating or updating a cost component. `companyId` and
 * `organizerId` are forced from the token (any value sent is stripped); on update
 * `id` comes from the path.
 */
export type CostComponentInput = Partial<Omit<CostComponent, 'companyId' | 'created' | 'changed'>>;

/**
 * Manage global (company-level) cost components.
 *
 * Event-level cost components (`/events/:id/cost-components`) belong to the events API.
 *
 * Usage:
 * ```ts
 * const components = await client.costComponents.list({ enabled: true });
 * ```
 */
export class CostComponentsAPI extends CohostEndpoint {
  /**
   * List the company's global cost components.
   *
   * `GET /cost-components` (optional `?enabled=true|false`). The company is taken
   * from the token; the `companyId` query parameter is ignored by the server.
   *
   * @param filters - Optionally filter by enabled status.
   */
  async list(filters?: { enabled?: boolean }): Promise<CostComponent[]> {
    if (filters?.enabled !== undefined) {
      return this.request<CostComponent[]>('/cost-components', { query: { enabled: filters.enabled } });
    }
    return this.request<CostComponent[]>('/cost-components');
  }

  /**
   * Fetch a global cost component.
   *
   * `GET /cost-components/:id`
   *
   * @param id - The cost component ID.
   */
  async get(id: string): Promise<CostComponent> {
    return this.request<CostComponent>(`/cost-components/${id}`);
  }

  /**
   * Create a global cost component.
   *
   * `POST /cost-components` with body `{ costComponent }`
   *
   * @param costComponent - The component definition.
   */
  async create(costComponent: CostComponentInput): Promise<CostComponent> {
    return this.request<CostComponent>('/cost-components', {
      method: 'POST',
      data: { costComponent },
    });
  }

  /**
   * Update a global cost component.
   *
   * `PATCH /cost-components/:id` with body `{ costComponent }`
   *
   * @param id - The cost component ID.
   * @param costComponent - The fields to save.
   */
  async update(id: string, costComponent: CostComponentInput): Promise<CostComponent> {
    return this.request<CostComponent>(`/cost-components/${id}`, {
      method: 'PATCH',
      data: { costComponent },
    });
  }

  /**
   * Delete a global cost component.
   *
   * `DELETE /cost-components/:id`
   *
   * Known server issue (Dec 2026): a record deleted within ~15s of being created or updated can be
   * re-inserted by the API's async storage mirror. If you create and delete in quick succession,
   * check with a `get` after ~20s and delete again if it is back.
   *
   * @param id - The cost component ID.
   */
  async delete(id: string): Promise<void> {
    await this.request<unknown>(`/cost-components/${id}`, { method: 'DELETE' });
  }
}
