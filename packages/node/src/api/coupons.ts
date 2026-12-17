import { CohostEndpoint } from '../endpoint';

/**
 * Coupon type — how it is distributed or applied.
 */
export type CouponType = 'access' | 'coded' | 'public' | 'hold';

/**
 * Coupon status for administrative purposes.
 */
export type CouponStatus = 'active' | 'expired' | 'disabled' | 'sold_out';

/**
 * Time-based validity constraints. `start` / `end` are absolute dates or offsets
 * relative to the event start (e.g. `{ date: '2025-04-01T00:00:00' }` or
 * `{ secondsBefore: 3600 }`).
 */
export interface CouponConstraints {
  start?: unknown;
  end?: unknown;
}

/**
 * Coupon as returned by the Cohost API (`CouponRecord`).
 */
export interface Coupon {
  /** Unique identifier of the coupon. */
  id: string;
  /** ID of the company that issued the coupon. */
  companyId: string;
  /** Internal description for the coupon (not necessarily visible to users). */
  description: string;
  /** The code redeemed at checkout. */
  code: string;
  /** How the coupon is distributed or applied. */
  type: CouponType;
  /** Fixed amount (currency-less) deducted from the total. `0` = none. */
  amountOff: number;
  /** Percentage (0-100) deducted from the total. `0` = none. */
  percentOff: number;
  /** Total redemptions allowed. `0` means unlimited. */
  limit: number;
  /** Number of times the coupon has been redeemed (read-only). */
  quantitySold: number;
  /** Offering IDs the coupon applies to. Empty = every eligible offering in its context. */
  offeringIds: string[];
  /** Context IDs the coupon is valid for, e.g. `evt_abc123`. At least one `evt_` entry is required on create. */
  contextIds: string[];
  /** Time-based constraints controlling when the coupon is active. */
  constraints?: CouponConstraints;
  /** Administrative status. */
  status: CouponStatus;
  /** ISO 8601 creation timestamp. */
  created?: string;
  /** ISO 8601 last-changed timestamp. */
  changed?: string;
  /** Schema version of the record. */
  version?: string;

  /** @deprecated Not part of the API. Use `percentOff` / `amountOff`. */
  discountType?: 'percentage' | 'fixed';
  /** @deprecated Not part of the API. Use `percentOff` / `amountOff`. */
  discountValue?: number;
  /** @deprecated Not part of the API. Use `limit`. */
  maxUses?: number;
  /** @deprecated Not part of the API. Use `quantitySold`. */
  usedCount?: number;
  /** @deprecated Not part of the API. Use `constraints.end`. */
  expiresAt?: string;
  /** @deprecated Not part of the API. Use `contextIds: ['evt_<id>']`. */
  eventId?: string;
  /** @deprecated Not part of the API; the former `updated` field is `changed`. */
  updated?: string;
}

/**
 * Fields accepted when creating or updating a coupon.
 *
 * The server validates the full coupon on BOTH create and update (PATCH is not a
 * partial merge), so `code`, `description`, `offeringIds` and `contextIds` are
 * always required; send the whole coupon when updating. `companyId` is taken from
 * the authenticated token (any value sent is stripped) and `quantitySold` is
 * read-only. On create, `contextIds` must include at least one `evt_<eventId>`.
 */
export type CouponInput = Pick<Coupon, 'code' | 'description' | 'offeringIds' | 'contextIds'> &
  Partial<Omit<Coupon, 'id' | 'companyId' | 'quantitySold' | 'created' | 'changed' | 'updated' | 'version'>>;

/**
 * Provides methods to interact with the Cohost Coupons API.
 *
 * Usage:
 * ```ts
 * const client = new CohostClient({ token: 'your-token' });
 * const coupons = await client.coupons.list();
 * const coupon = await client.coupons.create({
 *   code: 'SUMMER2025',
 *   description: 'Summer sale',
 *   percentOff: 20,
 *   offeringIds: [],
 *   contextIds: ['evt_abc123'],
 * });
 * ```
 *
 * Note: the server has no `GET /coupons/:id`; use `list()` and filter.
 */
export class CouponsAPI extends CohostEndpoint {

  /**
   * List coupons for the authenticated company.
   *
   * `GET /coupons` (optional `?eventId=`). Without `eventId`, global coupons are included.
   *
   * @param filters - Optional filters to apply when retrieving coupons
   * @returns A Promise resolving to an array of coupon objects
   * @throws Will throw an error if the request fails
   *
   * @example
   * ```ts
   * const allCoupons = await client.coupons.list();
   * const eventCoupons = await client.coupons.list({ eventId: 'evt_abc123' });
   * ```
   */
  async list(filters?: { eventId?: string }): Promise<Coupon[]> {
    if (filters?.eventId) {
      return this.request<Coupon[]>('/coupons', { query: { eventId: filters.eventId } });
    }
    return this.request<Coupon[]>('/coupons');
  }

  /**
   * Create a new coupon.
   *
   * `POST /coupons`
   *
   * @param coupon - The coupon data to create
   * @returns A Promise resolving to the created coupon object
   * @throws Will throw an error if the request fails or validation fails (400), or the code is already in use (409)
   *
   * @example
   * ```ts
   * const coupon = await client.coupons.create({
   *   code: 'SUMMER2025',
   *   description: 'Summer sale',
   *   percentOff: 20,
   *   limit: 100,
   *   offeringIds: [],
   *   contextIds: ['evt_abc123'],
   * });
   * ```
   */
  async create(coupon: CouponInput): Promise<Coupon> {
    return this.request<Coupon>('/coupons', {
      method: 'POST',
      data: coupon
    });
  }

  /**
   * Update an existing coupon.
   *
   * `PATCH /coupons/:id`
   *
   * @param id - The unique identifier of the coupon to update
   * @param coupon - The full coupon to save (the server validates the whole coupon, not a partial patch)
   * @returns A Promise resolving to the updated coupon object
   * @throws Will throw an error if the request fails or coupon is not found
   *
   * @example
   * ```ts
   * const updated = await client.coupons.update('cpn_xyz789', {
   *   code: 'SUMMER2025',
   *   description: 'Summer sale',
   *   percentOff: 25,
   *   limit: 150,
   *   offeringIds: [],
   *   contextIds: ['evt_abc123'],
   * });
   * ```
   */
  async update(id: string, coupon: CouponInput): Promise<Coupon> {
    return this.request<Coupon>(`/coupons/${id}`, {
      method: 'PATCH',
      data: coupon
    });
  }

  /**
   * Delete a coupon.
   *
   * `DELETE /coupons/:id`
   *
   * @param id - The unique identifier of the coupon to delete
   * @returns A Promise resolving when the coupon is deleted
   * @throws Will throw an error if the request fails or coupon is not found
   *
   * @example
   * ```ts
   * await client.coupons.delete('cpn_xyz789');
   * ```
   */
  async delete(id: string) {
    return this.request<void>(`/coupons/${id}`, {
      method: 'DELETE'
    });
  }
}
