import { CohostEndpoint } from '../endpoint';
import { apiBaseUrl } from '../apiVersion';
import { CohostError } from '../error/CohostError';
import { runtimeOverrides } from '../settings';

/** Upload types (destination buckets). */
export type UploadType = 'docs' | 'assets' | 'user-content' | 'flyers';

/** One entry of {@link MediaAPI.uploadTypes}. */
export interface UploadTypeInfo {
  type: UploadType | string;
  description: string;
  /** Maximum file size in bytes. */
  maxSizeBytes?: number;
  /** Maximum file size in MB, formatted with one decimal (e.g. `"10.0"`). */
  maxSizeMB?: string;
}

/** Body for {@link MediaAPI.initUpload}. */
export interface InitUploadRequest {
  uploadType: UploadType;
  /** Destination path inside the bucket (no `..`, not starting with `/`). */
  path: string;
  contentType: string;
  fileSize?: number;
  makePublic?: boolean;
}

/** Result of {@link MediaAPI.initUpload}. */
export interface InitUploadResponse {
  /** Resumable-upload session URI. PUT the file bytes to it. */
  sessionUri: string;
  bucket: string;
  path: string;
  uploadType: UploadType;
  maxSizeBytes?: number;
}

/** One file of {@link MediaAPI.initMultipleUploads}. */
export interface InitMultipleUploadFile {
  path: string;
  contentType: string;
  fileSize?: number;
}

/** Body for {@link MediaAPI.initMultipleUploads} (1-20 files). */
export interface InitMultipleUploadRequest {
  uploadType: UploadType;
  files: InitMultipleUploadFile[];
  makePublic?: boolean;
}

/** One session of {@link InitMultipleUploadResponse}; `error` is set when that file was rejected. */
export interface InitMultipleUploadSession {
  sessionUri?: string;
  bucket?: string;
  path: string;
  uploadType?: UploadType;
  maxSizeBytes?: number;
  error?: string;
}

/** Result of {@link MediaAPI.initMultipleUploads}. */
export interface InitMultipleUploadResponse {
  sessions: InitMultipleUploadSession[];
}

/** Body for {@link MediaAPI.completeUpload}. */
export interface CompleteUploadRequest {
  uploadType: UploadType;
  /** The `bucket` returned by init. */
  bucket: string;
  path: string;
  /** Defaults to the upload type's default (public for `assets`, `user-content`, `flyers`). */
  makePublic?: boolean;
}

/** Result of {@link MediaAPI.completeUpload}. */
export interface CompleteUploadResponse {
  /** CDN-routed URL of the uploaded file. */
  url: string;
}

/** Body for {@link MediaAPI.uploadFromUrl}. */
export interface UploadFromUrlRequest {
  /** Public http(s) URL of the file to fetch (private/loopback hosts are rejected). */
  url: string;
  /** Defaults to `user-content`. */
  uploadType?: UploadType;
  /** Destination path (defaults to the URL's filename). */
  path?: string;
  makePublic?: boolean;
  /** Extra string metadata saved on the stored object. */
  metadata?: Record<string, string>;
}

/** A stored file. */
export interface UploadedFile {
  url: string;
  bucket: string;
  path: string;
  size: number;
  contentType: string;
}

/** Result of {@link MediaAPI.uploadFromUrl}. */
export interface UploadFromUrlResponse extends UploadedFile {
  uploadType: UploadType;
  sourceUrl: string;
}

/** Result of {@link MediaAPI.uploadDirect}. */
export interface UploadDirectResponse extends UploadedFile {
  uploadType: UploadType;
}

/** Result of {@link MediaAPI.uploadDirectMultiple}. */
export interface UploadDirectMultipleResponse {
  uploads: Array<UploadedFile & { originalName: string }>;
  uploadType: UploadType;
  totalFiles: number;
  /** Set when some, but not all, files failed. */
  partialSuccess?: boolean;
  failedFiles?: number;
  errors?: Array<{ filename: string; error: string }>;
}

/** Binary content accepted by the upload helpers. A `File` is a `Blob`. */
export type UploadBody = Blob | ArrayBuffer | ArrayBufferView;

/** Options for {@link MediaAPI.upload}. */
export interface UploadOptions {
  /** Destination bucket type. Defaults to `user-content`. */
  uploadType?: UploadType;
  /** Destination path in the bucket. Defaults to the `File` name; required for other inputs. */
  path?: string;
  /** MIME type. Defaults to the `Blob`/`File` type, else `application/octet-stream`. */
  contentType?: string;
  /** Overrides the upload type's default visibility. */
  makePublic?: boolean;
}

/** Result of {@link MediaAPI.upload}. */
export interface UploadResult {
  /** CDN-routed URL of the uploaded file. */
  url: string;
  bucket: string;
  path: string;
  uploadType: UploadType;
}

const DEFAULT_UPLOAD_TYPE: UploadType = 'user-content';

const isBlob = (value: unknown): value is Blob => typeof Blob !== 'undefined' && value instanceof Blob;

const byteLength = (body: UploadBody): number =>
  isBlob(body) ? body.size : (body as ArrayBuffer | ArrayBufferView).byteLength;

/**
 * Upload files and manage upload sessions.
 *
 * The simplest path is {@link MediaAPI.upload}, which runs the 3-step flow
 * (init, PUT bytes to the signed session URL, complete) and works in Node 18+
 * and browsers.
 *
 * ```ts
 * const { url } = await client.media.upload(file, { uploadType: 'flyers' });
 * ```
 *
 * Note: every `/v1/media*` route is marked `@cohost private` in the server
 * source (not part of the published OpenAPI document), though all accept a
 * regular bearer token.
 */
export class MediaAPI extends CohostEndpoint {
  /**
   * List the available upload types with their size limits.
   *
   * `GET /media/upload-types`
   */
  async uploadTypes(): Promise<UploadTypeInfo[]> {
    const { types } = await this.request<{ types: UploadTypeInfo[] }>('/media/upload-types');
    return types;
  }

  /**
   * Fetch a remote http(s) file and store it.
   *
   * `POST /media/upload-url`
   *
   * @param input - The source URL and destination options.
   */
  async uploadFromUrl(input: UploadFromUrlRequest): Promise<UploadFromUrlResponse> {
    return this.request<UploadFromUrlResponse>('/media/upload-url', { method: 'POST', data: input });
  }

  /**
   * Start a resumable upload; returns a signed session URI to PUT the bytes to.
   *
   * `POST /media/upload/init`
   *
   * @param input - Upload type, path and content type.
   */
  async initUpload(input: InitUploadRequest): Promise<InitUploadResponse> {
    return this.request<InitUploadResponse>('/media/upload/init', { method: 'POST', data: input });
  }

  /**
   * Start up to 20 resumable uploads in one call. Check each session's `error`.
   *
   * `POST /media/upload/init-multiple`
   *
   * @param input - Upload type and the files.
   */
  async initMultipleUploads(input: InitMultipleUploadRequest): Promise<InitMultipleUploadResponse> {
    return this.request<InitMultipleUploadResponse>('/media/upload/init-multiple', { method: 'POST', data: input });
  }

  /**
   * Confirm that the bytes were uploaded, optionally publishing the file.
   *
   * `POST /media/upload/complete`
   *
   * @param input - The `uploadType`, `bucket` and `path` returned by init.
   */
  async completeUpload(input: CompleteUploadRequest): Promise<CompleteUploadResponse> {
    return this.request<CompleteUploadResponse>('/media/upload/complete', { method: 'POST', data: input });
  }

  /**
   * Upload one file through the API as `multipart/form-data` (no signed URL).
   * Limited by the upload type's size cap (10-20 MB).
   *
   * `POST /media/upload/:uploadType`
   *
   * @param uploadType - Destination bucket type.
   * @param file - The file content.
   * @param options - `path` (defaults to the file name), `filename` (form file name) and `makePublic`.
   */
  async uploadDirect(
    uploadType: UploadType,
    file: Blob,
    options: { path?: string; filename?: string; makePublic?: boolean } = {}
  ): Promise<UploadDirectResponse> {
    const form = new FormData();
    if (options.path) form.append('path', options.path);
    if (options.makePublic !== undefined) form.append('makePublic', String(options.makePublic));
    const filename = options.filename ?? (file as File).name ?? 'file';
    form.append('file', file, filename);

    return this.request<UploadDirectResponse>(`/media/upload/${uploadType}`, { method: 'POST', data: form });
  }

  /**
   * Upload up to 20 files through the API as `multipart/form-data`. Each file is
   * stored under its file name.
   *
   * `POST /media/upload-multiple/:uploadType`
   *
   * @param uploadType - Destination bucket type.
   * @param files - The files, each with the `filename` to store it under.
   * @param options - `makePublic`.
   */
  async uploadDirectMultiple(
    uploadType: UploadType,
    files: Array<{ file: Blob; filename: string }>,
    options: { makePublic?: boolean } = {}
  ): Promise<UploadDirectMultipleResponse> {
    const form = new FormData();
    if (options.makePublic !== undefined) form.append('makePublic', String(options.makePublic));
    for (const { file, filename } of files) {
      form.append('files', file, filename);
    }

    return this.request<UploadDirectMultipleResponse>(`/media/upload-multiple/${uploadType}`, {
      method: 'POST',
      data: form,
    });
  }

  /**
   * Save a media-file metadata record. `companyId`, `uid`, `provider` and `bucket`
   * are set by the server.
   *
   * `POST /media`
   *
   * @param record - Metadata such as `url`, `name`, `path`, `uploadType`, `size`, `type`.
   * @returns The stored record, including its generated `id`.
   */
  async createFileRecord(record: Record<string, any>): Promise<Record<string, any> & { id: string }> {
    return this.request<Record<string, any> & { id: string }>('/media', { method: 'POST', data: record });
  }

  /**
   * Upload a file in three steps: `initUpload`, PUT the bytes to the signed
   * session URI, then `completeUpload`. Uses the global `fetch`, so it runs on
   * Node 18+ and in browsers.
   *
   * @param file - A `File`/`Blob`, `ArrayBuffer` or typed array.
   * @param options - Upload type, destination path, content type, visibility.
   * @returns The CDN URL plus bucket, path and upload type.
   * @throws {CohostError} when the bytes upload fails, or when `path` is missing for a non-`File` input.
   *
   * @example
   * ```ts
   * const { url } = await client.media.upload(fileInput.files[0], { uploadType: 'flyers', path: 'summer/flyer.png' });
   * ```
   */
  async upload(file: UploadBody, options: UploadOptions = {}): Promise<UploadResult> {
    const uploadType = options.uploadType ?? DEFAULT_UPLOAD_TYPE;
    const path = options.path ?? (file as File).name;
    if (!path) {
      throw new CohostError('upload() needs options.path when the input is not a File', { errorCode: 'MISSING_PATH' });
    }
    const contentType =
      options.contentType || (isBlob(file) && file.type ? file.type : 'application/octet-stream');

    // 1. init
    const init = await this.initUpload({
      uploadType,
      path,
      contentType,
      fileSize: byteLength(file) || undefined,
      ...(options.makePublic !== undefined ? { makePublic: options.makePublic } : {}),
    });

    // 2. PUT the bytes straight to the session URI (signed; no bearer token).
    const res = await fetch(this.resolveSessionUri(init.sessionUri), {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file as unknown as BodyInit,
    });
    if (!res.ok) {
      throw new CohostError(`Upload of "${path}" failed with status ${res.status}`, {
        errorCode: res.statusText || 'UPLOAD_FAILED',
        statusCode: res.status,
      });
    }

    // 3. complete
    const done = await this.completeUpload({
      uploadType,
      bucket: init.bucket,
      path: init.path,
      ...(options.makePublic !== undefined ? { makePublic: options.makePublic } : {}),
    });

    return { url: done.url, bucket: init.bucket, path: init.path, uploadType };
  }

  /**
   * Local-emulator sessions come back as a relative path (`/media/upload/direct/:id`);
   * resolve it against the API base URL. Real GCS session URIs are absolute.
   */
  private resolveSessionUri(sessionUri: string): string {
    if (/^https?:\/\//i.test(sessionUri)) return sessionUri;
    const base = runtimeOverrides.baseUrl ?? this.settings.apiUrl ?? apiBaseUrl;
    return `${base.replace(/\/$/, '')}${sessionUri}`;
  }
}
