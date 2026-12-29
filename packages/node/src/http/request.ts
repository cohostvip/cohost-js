import { PaginatedRequest } from "@cohostvip/cohost-types";
import { apiBaseUrl } from "../apiVersion";
import { CohostError } from "../error/CohostError";
import { defaultSettings, runtimeOverrides } from "../settings";
import { Pagination } from "../types/pagination";

/**
 * Options for configuring the request handler.
 */
interface RequestProps {
  /** API token for authentication (Bearer token). */
  token: string | null;

  /** Base URL of the API (defaults to versioned `apiBaseUrl`). */
  baseUrl?: string;

  /** Enable debug logging of requests/responses. */
  debug?: boolean;
}

/**
 * Supported HTTP methods.
 */
type RequestMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

type RequestOptions = {
  method?: RequestMethod;
  data?: any;
  query?: Record<string, string | number | boolean | string[] | undefined>;
  headers?: Record<string, string>;
  pagination?: Pagination;
  /** `'blob'` returns a successful body as a `Blob` instead of parsing it. Errors are always parsed. */
  responseType?: 'json' | 'blob';
};

/** A body that is sent as its own bytes instead of as JSON. */
const isBinary = (data: unknown): data is Blob | ArrayBuffer | ArrayBufferView =>
  (typeof Blob !== "undefined" && data instanceof Blob) || data instanceof ArrayBuffer || ArrayBuffer.isView(data);

export const paginatedOptions = (req?: PaginatedRequest<any>, options?: Partial<RequestOptions>): RequestOptions => {
  if (!req) {
    return options ?? {};
  }
  const { pagination, ...rest } = req;
  return {
    query: rest,
    pagination,
    ...options,
  };
};

/**
 * Builds a query string from a flat object, supporting array values via repeated keys.
 */
const buildQueryString = (
  input?: Record<string, string | number | boolean | string[] | undefined>
): string => {
  if (!input) return "";

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      value.forEach((v) => params.append(key, String(v)));
    } else {
      params.set(key, String(value));
    }
  }
  return params.toString() ? `?${params.toString()}` : "";
};

/**
 * A function that performs a request to the Cohost API.
 * The generic <T> allows you to specify the expected response type.
 */
type RequestFn = <T = any>(
  path: string,
  options?: RequestOptions
) => Promise<T>;

/**
 * Creates a request function configured with authentication and client defaults.
 * The returned function supports generic return typing via <T>.
 */
const request = ({ token, baseUrl = apiBaseUrl, debug = false }: RequestProps): RequestFn => {
  return async function <T = any>(
    path: string,
    options: RequestOptions = {}
  ): Promise<T> {
    const { method = "GET", data, query, pagination, headers = {}, responseType = "json" } = options;

    const _query = {
      ...query,
      ...pagination,
    };

    const queryString = buildQueryString(_query);
    const finalBaseUrl = runtimeOverrides.baseUrl ?? baseUrl;
    const url = `${finalBaseUrl}${path}${queryString}`;

    const reqHeaders: Record<string, string> = {
      ...defaultSettings.headers,
      ...runtimeOverrides.headers,
      ...headers,
    };

    if (token) {
      reqHeaders["Authorization"] = `Bearer ${token}`;
    }

    // Multipart uploads: pass FormData through untouched and let fetch set the
    // Content-Type header (with the multipart boundary).
    const isFormData = typeof FormData !== "undefined" && data instanceof FormData;
    if (isFormData) {
      for (const key of Object.keys(reqHeaders)) {
        if (key.toLowerCase() === "content-type") delete reqHeaders[key];
      }
    }

    // A file sent as the body itself: its own bytes, under its own type unless the caller named one.
    const isBinaryBody = isBinary(data);
    if (isBinaryBody && !Object.keys(headers).some((key) => key.toLowerCase() === "content-type")) {
      reqHeaders["Content-Type"] = (data as Blob).type || "application/octet-stream";
    }

    const body = data && method !== "GET" ? (isFormData || isBinaryBody ? (data as BodyInit) : JSON.stringify(data)) : undefined;

    if (debug) {
      console.log(`[Cohost SDK] Request: ${method} ${url}`);
      if (body) console.log(`[Cohost SDK] Body:`, body);

      const cleanHeaders: Record<string, string> = {};
      for (const [key, value] of Object.entries(reqHeaders)) {
        if (key.toLowerCase() === "authorization") {
            const tokenValue = value?.split(" ")[1];
            cleanHeaders[key] = "Bearer <token-" + (tokenValue ? `${tokenValue[0]}...${tokenValue.slice(-4)}>` : "");
        } else {
          cleanHeaders[key] = value;
        }
      }

      console.log(`[Cohost SDK] Headers:`, cleanHeaders);
    }

    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      body,
    });

    if (res.ok && responseType === "blob") {
      return (await res.blob()) as T;
    }

    const isJson = res.headers.get("content-type")?.includes("application/json");
    const responseBody = isJson ? await res.json() : await res.text();

    if (!res.ok) {
      const message = typeof responseBody === "string" ? responseBody : JSON.stringify(responseBody);
      if (debug) {
        console.error(`[Cohost SDK] Error(${res.status}): ${message}`, { url });
      }
      // API errors look like { status: 'error', code: 'NOT_A_SERIES', error: { message, details } }.
      const errorBody = typeof responseBody === "object" && responseBody !== null ? (responseBody as any) : undefined;
      const apiCode = typeof errorBody?.code === "string" ? errorBody.code : undefined;
      throw new CohostError(message || res.statusText, {
        errorCode: apiCode || res.statusText || "API_ERROR",
        statusCode: res.status,
        details: errorBody?.error?.details,
        body: responseBody,
      });
    }

    if (
      typeof responseBody === "object" &&
      responseBody !== null &&
      (responseBody as any).status === "ok" &&
      "data" in responseBody
    ) {
      // Handle paginated responses - return { results, pagination } structure
      if ("pagination" in responseBody) {
        return {
          results: (responseBody as any).data,
          pagination: (responseBody as any).pagination,
        } as T;
      }
      // Regular response - just return data
      return (responseBody as { data: T }).data;
    }

    return responseBody as T;
  };
};

export { type RequestProps, type RequestFn };
export { request };
