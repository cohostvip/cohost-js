import { CohostEndpoint } from '../endpoint';
import { MultipartText, Photo } from '@cohostvip/cohost-types';

/**
 * A social/website link on an organizer profile.
 */
export interface OrganizerLink {
  /** Social media platform/category (e.g. facebook, instagram) or a custom string. */
  category: 'facebook' | 'twitter' | 'instagram' | 'linkedin' | 'youtube' | 'tiktok' | 'website' | string;
  /** URL to the social media profile or page. */
  url: string;
  /** Priority for ordering links (lower sorts first). */
  priority: number;
  /** Whether this is the primary link. */
  isPrimary: boolean;
}

/**
 * An event organizer / organization profile that belongs to a company.
 */
export interface Organizer {
  /** Unique identifier for the organizer. */
  id: string;
  /** URL-friendly slug for the organizer profile. */
  slug?: string;
  /** ID of the company this organizer belongs to. */
  companyId: string;
  /** Short biography or description of the organizer. */
  bio?: string;
  /** Detailed description in multiple formats. */
  description?: MultipartText;
  /** Brief summary in multiple formats. */
  summary?: MultipartText;
  /** Number of followers. */
  followers: number;
  /** Headline or tagline for the organizer. */
  headline?: string;
  /** Logo photo with multiple resolutions. */
  logo?: Photo;
  /** Display name of the organizer. */
  name: string;
  /** Social media and website links. */
  links: OrganizerLink[];
  /** Custom appearance configuration for branding. */
  appearance?: Record<string, any> | null;
  /** Additional configuration data. */
  config?: any;
  /** Organizer-specific settings. */
  settings?: {
    /** Asset ID used for order confirmation emails/pages. */
    confirmationAssetId?: string;
  };
}

/**
 * Fields accepted when creating or updating an organizer.
 *
 * `id` is taken from the path on update, and `companyId` is always forced from
 * the authenticated token's context, so neither is accepted in the body.
 */
export type OrganizerInput = Omit<Partial<Organizer>, 'id' | 'companyId'> & { name: string };

/**
 * Public view of another company's organizer (what a partner organizer looks like
 * to a channel owner). Contains no private fields.
 */
export interface PartnerOrganizer {
  id: string;
  name: string;
  slug: string | null;
  /** Logo URL. */
  image: string | null;
  headline: string | null;
  bio: string | null;
  summary: { html: string | null; text: string | null; md: string | null } | null;
  description: { html: string | null; text: string | null; md: string | null } | null;
  links: Array<{ category: string; url: string; priority: number | null; isPrimary: boolean }>;
}

/**
 * Result of `GET /organizers/:id`: the caller's own organizer, another company's
 * organizer (public view), or `null` when it does not exist / is not visible.
 */
export type OrganizerLookup =
  | { organizer: Organizer; relation: 'own' }
  | { organizer: PartnerOrganizer; relation: 'partner' }
  | { organizer: null; relation?: undefined };

/**
 * Provides methods to interact with the Cohost Organizers API.
 *
 * Usage:
 * ```ts
 * const client = new CohostClient({ token: 'your-token' });
 * const organizers = await client.organizers.list();
 * const organizer = await client.organizers.create({ name: 'Acme Events' });
 * ```
 */
export class OrganizersAPI extends CohostEndpoint {

  /**
   * List all organizers for the authenticated company.
   *
   * `GET /organizers`
   *
   * @returns A Promise resolving to an array of organizer objects (empty if the token has no company).
   * @throws Will throw an error if the request fails.
   *
   * @example
   * ```ts
   * const organizers = await client.organizers.list();
   * ```
   */
  async list(): Promise<Organizer[]> {
    const { organizers } = await this.request<{ organizers: Organizer[] }>('/organizers');
    return organizers;
  }

  /**
   * Fetch a single organizer by ID.
   *
   * `GET /organizers/:id`
   *
   * Note: the server answers 200 with `organizer: null` when the organizer does
   * not exist or is not visible to the caller, so the resolved value can be
   * `null` at runtime. Use {@link OrganizersAPI.get} for a typed lookup that also
   * tells you whether it is your own or a partner organizer.
   *
   * @param id - The unique identifier of the organizer.
   * @returns A Promise resolving to the organizer object.
   * @throws Will throw an error if the request fails.
   *
   * @example
   * ```ts
   * const organizer = await client.organizers.fetch('org_abc123');
   * ```
   */
  async fetch(id: string): Promise<Organizer> {
    const { organizer } = await this.request<{ organizer: Organizer }>(`/organizers/${id}`);
    return organizer;
  }

  /**
   * List organizers of partner companies (those listed on channels you own).
   *
   * `GET /organizers?scope=partners`
   *
   * @param options - Optional paging: `limit` (1-100, default 20) and `offset` (default 0).
   * @returns A Promise resolving to `{ organizers, total }` with the public view of each organizer.
   *
   * @example
   * ```ts
   * const { organizers, total } = await client.organizers.listPartners({ limit: 50 });
   * ```
   */
  async listPartners(options?: { limit?: number; offset?: number }): Promise<{ organizers: PartnerOrganizer[]; total: number }> {
    return this.request<{ organizers: PartnerOrganizer[]; total: number }>('/organizers', {
      query: { scope: 'partners', limit: options?.limit, offset: options?.offset },
    });
  }

  /**
   * Look up an organizer and learn whether it is yours or a partner's.
   *
   * `GET /organizers/:id`
   *
   * @param id - The unique identifier of the organizer.
   * @returns A Promise resolving to `{ organizer, relation }`; `organizer` is `null` when not found / not visible.
   *
   * @example
   * ```ts
   * const { organizer, relation } = await client.organizers.get('org_abc123');
   * ```
   */
  async get(id: string): Promise<OrganizerLookup> {
    return this.request<OrganizerLookup>(`/organizers/${id}`);
  }

  /**
   * Create a new organizer for the authenticated company.
   *
   * `POST /organizers` with body `{ organizer, context? }`
   *
   * @param organizer - The organizer data to create (`companyId` is forced from the token).
   * @param context - Optional creation context (`urn` of the resource the organizer is created from).
   * @returns A Promise resolving to the created organizer object.
   * @throws Will throw an error if the request fails or validation fails.
   *
   * @example
   * ```ts
   * const organizer = await client.organizers.create({
   *   name: 'Acme Events',
   *   headline: 'Your favourite event producers',
   * });
   * ```
   */
  async create(organizer: OrganizerInput, context?: { urn?: string }): Promise<Organizer> {
    const { organizer: created } = await this.request<{ organizer: Organizer }>('/organizers', {
      method: 'POST',
      data: context ? { organizer, context } : { organizer },
    });
    return created;
  }

  /**
   * Update an existing organizer.
   *
   * `PATCH /organizers/:id` with body `{ organizer }`
   *
   * @param id - The unique identifier of the organizer to update.
   * @param organizer - Partial organizer data to update.
   * @returns A Promise resolving to the updated organizer object.
   * @throws Will throw an error if the request fails or the organizer is not found.
   *
   * @example
   * ```ts
   * const updated = await client.organizers.update('org_abc123', {
   *   name: 'Acme Events',
   *   bio: 'We produce world-class live events.',
   * });
   * ```
   */
  async update(id: string, organizer: Partial<OrganizerInput>): Promise<Organizer> {
    const { organizer: updated } = await this.request<{ organizer: Organizer }>(`/organizers/${id}`, {
      method: 'PATCH',
      data: { organizer },
    });
    return updated;
  }

  /**
   * Delete an organizer by ID.
   *
   * `DELETE /organizers/:id`
   *
   * @param id - The unique identifier of the organizer to delete.
   * @returns A Promise resolving when the organizer is deleted.
   * @throws Will throw an error if the request fails.
   *
   * @example
   * ```ts
   * await client.organizers.delete('org_abc123');
   * ```
   */
  async delete(id: string): Promise<void> {
    await this.request<null>(`/organizers/${id}`, {
      method: 'DELETE',
    });
  }
}
