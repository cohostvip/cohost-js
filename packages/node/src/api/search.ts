import { CohostEndpoint } from '../endpoint';

/** Entity types the search index covers. */
export type SearchEntityType = 'event' | 'order' | 'cart_session' | 'offering';

/** Query for {@link SearchAPI.query}. */
export interface SearchQuery {
  /** The search text. Required and non-empty. */
  q: string;
  /**
   * Entity types to search. Omitted = `event`, `order` and `offering`;
   * `cart_session` is opt-in and must be named explicitly.
   */
  types?: SearchEntityType[];
  /** Page size, 1-100 (default 20; larger values are clamped). */
  limit?: number;
  /** Page offset (default 0). */
  offset?: number;
}

/** One search hit. */
export interface SearchHit {
  id: string;
  entityType: SearchEntityType | string;
  entityId: string;
  companyId: string;
  title: string | null;
  subtitle: string | null;
  tertiary: string | null;
  display: unknown;
  structured: unknown;
  status: string | null;
  sourceUpdatedAt: string | null;
  indexedAt: string | null;
  /** Relevance score. */
  rank: number;
  /**
   * Highlighted fragments. Matches are delimited by the control characters
   * U+0002 (start) and U+0003 (stop). This is plain text, never HTML: escape it
   * before rendering.
   */
  highlights: {
    title: string | null;
    subtitle: string | null;
    tertiary: string | null;
  };
}

/** Response of {@link SearchAPI.query}. */
export interface SearchResponse {
  results: SearchHit[];
  /** Total hits for the requested `types`. */
  total: number;
  /** Hit counts per entity type, ignoring the `types` filter (for facets). */
  countsByEntityType: Record<string, number>;
  limit: number;
  offset: number;
}

/**
 * Full-text search across the authenticated company's indexed records.
 *
 * Usage:
 * ```ts
 * const { results, total } = await client.search.query({ q: 'summer fest', types: ['event'] });
 * ```
 */
export class SearchAPI extends CohostEndpoint {
  /**
   * Search the company's events, orders, offerings (and optionally carts).
   *
   * `GET /search?q=&types=&limit=&offset=` (`types` is sent comma-separated).
   * The search is always scoped to the company of the token.
   *
   * @param params - The query.
   * @returns A Promise resolving to the ranked page of hits plus counts.
   */
  async query(params: SearchQuery): Promise<SearchResponse> {
    const { q, types, limit, offset } = params;
    return this.request<SearchResponse>('/search', {
      query: {
        q,
        types: types && types.length > 0 ? types.join(',') : undefined,
        limit,
        offset,
      },
    });
  }
}
