import { CohostEndpoint } from '../endpoint';
import type { CostOp, CostComponentCap, CostComponentRuleCondition } from './costComponents';

// ---------------------------------------------------------------------------
// Price adjustments  (/pricing/adjustments)
// ---------------------------------------------------------------------------

/** Currency amount encoded as `"<CCY>,<minor units>"`, e.g. `"USD,1000"`. */
export type CurrencyAmount = string;

/** What an adjustment (or exclusion) points at. */
export interface PriceAdjustmentTarget {
  urn: string;
  eventId?: string;
  offeringId?: string;
  channelId?: string;
  planId?: string;
  companyId?: string;
}

/** When an adjustment applies. Unknown keys are allowed. */
export interface PriceAdjustmentConditions {
  /** Redemption code (upper-cased by the server). Required for coupons. */
  code?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  minQuantity?: number;
  maxQuantity?: number;
  minOrderTotal?: number;
  customerSegment?: string;
  maxRedemptions?: number;
  maxRedemptionsPerCustomer?: number;
  decrementOnRefund?: boolean;
  [key: string]: unknown;
}

/** The pricing effect of an adjustment. */
export type PriceAdjustmentEffect =
  | { kind: 'percentage_off'; percent: number }
  | { kind: 'fixed_off'; amount: CurrencyAmount }
  | { kind: 'percentage_add'; percent: number }
  | { kind: 'fixed_add'; amount: CurrencyAmount }
  | {
      kind: 'tiered';
      dimension: 'cart-quantity' | 'offering-quantity' | 'order-total';
      tiers: Array<{ minQuantity: number; maxQuantity?: number; amount: CurrencyAmount }>;
    }
  | {
      kind: 'quantity_bundle';
      steps: Array<{ buyQuantity: number; rewardQuantity: number; rewardAmount?: CurrencyAmount }>;
    }
  | { kind: 'override_price'; amount: CurrencyAmount }
  | { kind: 'formula'; formula: string; params?: Record<string, unknown> }
  | { kind: 'ops'; ops: CostOp[]; cap?: CostComponentCap };

/** A price adjustment (coupon, promotion, calculated fee, dynamic price). */
export interface PriceAdjustment {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  type: 'coupon' | 'promotion' | 'calculated' | 'dynamic';
  category: string;
  origin: 'company' | 'plan' | 'promotion' | 'coupon' | 'system';
  application: 'at-display' | 'at-checkout' | 'baked-in';
  stacking: 'replace-within-category' | 'stack';
  effectBase: 'list-price' | 'running-total' | 'subtotal';
  targets: PriceAdjustmentTarget[];
  exclusions: PriceAdjustmentTarget[];
  conditions: PriceAdjustmentConditions;
  effect: PriceAdjustmentEffect;
  priority: number;
  status: 'active' | 'inactive' | 'scheduled' | 'expired';
  redemptionCount: number;
  meta?: { chain?: { nextAdjustmentId?: string }; [key: string]: unknown };
  created?: string;
  changed?: string;
}

/**
 * Body for creating a price adjustment. `companyId`, `id`, `created` and `changed`
 * are set by the server (any value sent is stripped).
 *
 * Constraints: coupons need `conditions.code`; `dynamic` adjustments must use
 * `application: 'baked-in'`; `baked-in` adjustments need a target with an
 * `offeringId` or `eventId`.
 */
export type PriceAdjustmentInput = Pick<
  PriceAdjustment,
  'name' | 'type' | 'category' | 'origin' | 'application' | 'targets' | 'effect'
> &
  Partial<
    Omit<
      PriceAdjustment,
      'id' | 'companyId' | 'created' | 'changed' | 'name' | 'type' | 'category' | 'origin' | 'application' | 'targets' | 'effect'
    >
  >;

/** Body for updating a price adjustment (partial). */
export type PriceAdjustmentUpdate = Partial<PriceAdjustmentInput>;

/** Filters for {@link PricingAPI.listAdjustments}. */
export interface ListAdjustmentsFilters {
  type?: PriceAdjustment['type'];
  category?: string;
  application?: PriceAdjustment['application'];
  status?: PriceAdjustment['status'];
  targetUrn?: string;
  eventId?: string;
  offeringId?: string;
}

/** Offering to price in {@link PricingAPI.evaluateAdjustments}. */
export interface EvaluateOffering {
  id: string;
  eventId?: string;
  /** Optional; when sent it MUST equal the token's company. */
  companyId?: string;
  price: { amount: number; currency: string };
  tags?: string[];
}

/** Cart context for {@link PricingAPI.evaluateAdjustments}. */
export interface EvaluateCartContext {
  channelId?: string;
  quantity: number;
  orderQuantity?: number;
  orderTotal?: { amount: number; currency: string };
  customerSegment?: string;
  customerId?: string;
  planId?: string;
  /** ISO timestamp to evaluate at (default: now). */
  now?: string;
  /** Coupon / promo codes the customer entered. */
  codes?: string[];
}

/** A modifier applied while evaluating. */
export interface AppliedModifier {
  adjustmentId: string;
  category: string;
  application: 'at-display' | 'at-checkout' | 'baked-in';
  basis: 'per-unit' | 'per-order';
  deltaAmount: number;
  currency: string;
  effectKind: string;
}

/** An adjustment that was considered but not applied. */
export interface DroppedAdjustment {
  adjustmentId: string;
  reason:
    | 'currency-mismatch'
    | 'expired'
    | 'redemption-limit'
    | 'conditions-unmet'
    | 'specificity-loser'
    | 'code-not-provided'
    | 'excluded';
}

/** Result of {@link PricingAPI.evaluateAdjustments}. */
export interface EvaluateResult {
  basePrice: { amount: number; currency: string };
  effectivePrice: { amount: number; currency: string };
  perUnitModifiers: AppliedModifier[];
  perOrderModifiers: AppliedModifier[];
  summary: {
    subtotal: number;
    modifiers: number;
    total: number;
    currency: string;
    clampedAtZero: boolean;
  };
  droppedAdjustments: DroppedAdjustment[];
}

/** Result of {@link PricingAPI.effectiveFees}. */
export interface EffectiveFees {
  appliedIds: string[];
  fees: Array<Partial<PriceAdjustment>>;
}

// ---------------------------------------------------------------------------
// Pricing configs  (/pricing)
// ---------------------------------------------------------------------------

/** A pricing-config formula step (adds `=` to the cost-component operators). */
export interface PricingConfigOp {
  op: '+' | '-' | '*' | '/' | '=';
  value: number;
}

/** An integration pricing rule (price sync / markup / tier). */
export interface PricingConfig {
  id: string;
  created: string;
  changed: string;
  /** URN this config belongs to. */
  urn: string;
  role: 'integration-sync' | 'integration-markup' | 'tier' | 'markup' | null;
  targetUrns: string[];
  companyId: string;
  ops: PricingConfigOp[];
  cap?: CostComponentCap;
  conditions: CostComponentRuleCondition[];
  trigger: 'price-change' | 'ticket-sold' | 'capacity-change' | 'schedule';
  priority: number;
  nextCheckpoint?: string;
  enabled: boolean;
  changedBy?: string;
}

/**
 * Body for creating or updating a pricing config. `companyId` is forced from the
 * token. Omit `id` to derive it from `urn`; sending an existing `id` upserts it.
 */
export type PricingConfigInput = Pick<PricingConfig, 'urn' | 'ops' | 'trigger'> &
  Partial<Omit<PricingConfig, 'created' | 'changed' | 'companyId' | 'urn' | 'ops' | 'trigger'>>;

/** Filters for {@link PricingAPI.searchConfigs}. At least one of `urn` / `urns` is needed or the result is empty. */
export interface PricingConfigFilters {
  urn?: string;
  urns?: string[];
  role?: PricingConfig['role'];
}

/**
 * Price adjustments (coupons, promotions, fees, dynamic prices) and integration
 * pricing configs.
 *
 * Usage:
 * ```ts
 * const adjustments = await client.pricing.listAdjustments({ eventId: 'evt_abc123' });
 * const quote = await client.pricing.evaluateAdjustments({ offering, cartContext });
 * ```
 *
 * Note: the pricing-config routes (`/pricing`, `/pricing/:id`, `/pricing/search`,
 * `/pricing/batch`) are marked `@cohost private` in the server source (not part of
 * the published OpenAPI document).
 */
export class PricingAPI extends CohostEndpoint {
  // ---- price adjustments ---------------------------------------------------

  /**
   * List the company's price adjustments.
   *
   * `GET /pricing/adjustments` (query: `type`, `category`, `application`, `status`, `targetUrn`, `eventId`, `offeringId`)
   *
   * @param filters - Optional filters.
   */
  async listAdjustments(filters?: ListAdjustmentsFilters): Promise<PriceAdjustment[]> {
    if (filters && Object.keys(filters).length > 0) {
      return this.request<PriceAdjustment[]>('/pricing/adjustments', { query: { ...filters } });
    }
    return this.request<PriceAdjustment[]>('/pricing/adjustments');
  }

  /**
   * Fetch a price adjustment.
   *
   * `GET /pricing/adjustments/:id`
   *
   * @param id - The adjustment ID.
   */
  async getAdjustment(id: string): Promise<PriceAdjustment> {
    return this.request<PriceAdjustment>(`/pricing/adjustments/${id}`);
  }

  /**
   * Create a price adjustment.
   *
   * `POST /pricing/adjustments` (201)
   *
   * @param input - The adjustment definition.
   */
  async createAdjustment(input: PriceAdjustmentInput): Promise<PriceAdjustment> {
    return this.request<PriceAdjustment>('/pricing/adjustments', { method: 'POST', data: input });
  }

  /**
   * Update a price adjustment.
   *
   * `PATCH /pricing/adjustments/:id`
   *
   * @param id - The adjustment ID.
   * @param input - The fields to change.
   */
  async updateAdjustment(id: string, input: PriceAdjustmentUpdate): Promise<PriceAdjustment> {
    return this.request<PriceAdjustment>(`/pricing/adjustments/${id}`, { method: 'PATCH', data: input });
  }

  /**
   * Delete a price adjustment.
   *
   * `DELETE /pricing/adjustments/:id`
   *
   * Known server issue (Dec 2026): a record deleted within ~15s of being created or updated can be
   * re-inserted by the API's async storage mirror. If you create and delete in quick succession,
   * check with a `get` after ~20s and delete again if it is back.
   *
   * @param id - The adjustment ID.
   */
  async deleteAdjustment(id: string): Promise<void> {
    await this.request<unknown>(`/pricing/adjustments/${id}`, { method: 'DELETE' });
  }

  /**
   * Evaluate which adjustments apply to an offering for a cart context.
   *
   * `POST /pricing/adjustments/evaluate` with body `{ offering, cartContext }`
   *
   * @param input - The offering and cart context.
   */
  async evaluateAdjustments(input: { offering: EvaluateOffering; cartContext: EvaluateCartContext }): Promise<EvaluateResult> {
    return this.request<EvaluateResult>('/pricing/adjustments/evaluate', { method: 'POST', data: input });
  }

  /**
   * Resolve the fees effective for an event (the same resolver checkout uses).
   *
   * `GET /pricing/adjustments/effective-fees?eventId=`
   *
   * @param eventId - The event ID (required).
   */
  async effectiveFees(eventId: string): Promise<EffectiveFees> {
    return this.request<EffectiveFees>('/pricing/adjustments/effective-fees', { query: { eventId } });
  }

  /**
   * List the formula IDs usable in `effect: { kind: 'formula' }`.
   *
   * `GET /pricing/adjustments/formulas`
   *
   * @returns A Promise resolving to `{ formulas }`.
   */
  async listFormulas(): Promise<{ formulas: string[] }> {
    return this.request<{ formulas: string[] }>('/pricing/adjustments/formulas');
  }

  /**
   * Record a redemption of an adjustment (increments its redemption count).
   *
   * `POST /pricing/adjustments/:id/redemptions` with body `{ customerId? }`
   *
   * @param id - The adjustment ID.
   * @param body - Optionally the redeeming customer, for per-customer limits.
   * @returns A Promise resolving to the updated adjustment. Rejects with 409 when the limit is reached.
   */
  async recordRedemption(id: string, body: { customerId?: string } = {}): Promise<PriceAdjustment> {
    return this.request<PriceAdjustment>(`/pricing/adjustments/${id}/redemptions`, { method: 'POST', data: body });
  }

  // ---- pricing configs -----------------------------------------------------

  /**
   * Search pricing configs by URN(s) and optional role.
   *
   * `POST /pricing/search`
   *
   * @param filters - `urn` or `urns` (an empty filter returns `[]`) and optional `role`.
   */
  async searchConfigs(filters: PricingConfigFilters): Promise<PricingConfig[]> {
    return this.request<PricingConfig[]>('/pricing/search', { method: 'POST', data: filters });
  }

  /**
   * Fetch a pricing config.
   *
   * `GET /pricing/:id`
   *
   * @param id - The pricing config ID.
   */
  async getConfig(id: string): Promise<PricingConfig> {
    return this.request<PricingConfig>(`/pricing/${id}`);
  }

  /**
   * Create (upsert) a pricing config.
   *
   * `POST /pricing` (201)
   *
   * @param input - The config.
   */
  async createConfig(input: PricingConfigInput): Promise<PricingConfig> {
    return this.request<PricingConfig>('/pricing', { method: 'POST', data: input });
  }

  /**
   * Update (upsert) a pricing config. The body is merged over the stored config,
   * but the stored config is validated as a whole, so send the fields you change.
   *
   * `PATCH /pricing/:id`
   *
   * @param id - The pricing config ID.
   * @param input - The fields to save.
   */
  async updateConfig(id: string, input: Partial<PricingConfigInput>): Promise<PricingConfig> {
    return this.request<PricingConfig>(`/pricing/${id}`, { method: 'PATCH', data: input });
  }

  /**
   * Upsert many pricing configs at once.
   *
   * `PUT /pricing/batch` with body `{ items }`
   *
   * @param items - The configs (any `companyId` is stripped).
   */
  async batchUpsertConfigs(items: PricingConfigInput[]): Promise<PricingConfig[]> {
    return this.request<PricingConfig[]>('/pricing/batch', { method: 'PUT', data: { items } });
  }

  /**
   * Delete a pricing config.
   *
   * `DELETE /pricing/:id`
   *
   * @param id - The pricing config ID.
   */
  async deleteConfig(id: string): Promise<void> {
    await this.request<unknown>(`/pricing/${id}`, { method: 'DELETE' });
  }
}
