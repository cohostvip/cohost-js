import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MediaAPI } from '../src/api/media';
import { CohostError } from '../src/error/CohostError';
import { RequestFn } from '../src/http/request';
import { setSdkOverrides } from '../src/settings';

describe('MediaAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  let api: MediaAPI;

  beforeEach(() => {
    vi.clearAllMocks();
    setSdkOverrides({});
    api = new MediaAPI(mockRequest, {});
  });

  it('GETs /media/upload-types and unwraps { types } for uploadTypes()', async () => {
    const types = [{ type: 'flyers', description: 'Flyers', maxSizeBytes: 10485760, maxSizeMB: '10.0' }];
    (mockRequest as any).mockResolvedValue({ types });

    expect(await api.uploadTypes()).toEqual(types);
    expect(mockRequest).toHaveBeenCalledWith('/media/upload-types');
  });

  it('POSTs /media/upload-url for uploadFromUrl()', async () => {
    const body = { url: 'https://example.com/a.png', uploadType: 'flyers' as const, metadata: { k: 'v' } };
    (mockRequest as any).mockResolvedValue({ url: 'https://cdn/x', sourceUrl: body.url });

    const result = await api.uploadFromUrl(body);

    expect(mockRequest).toHaveBeenCalledWith('/media/upload-url', { method: 'POST', data: body });
    expect(result.url).toBe('https://cdn/x');
  });

  it('POSTs /media/upload/init for initUpload()', async () => {
    const body = { uploadType: 'docs' as const, path: 'a.pdf', contentType: 'application/pdf', fileSize: 5 };
    (mockRequest as any).mockResolvedValue({ sessionUri: 'https://gcs/s', bucket: 'b', path: 'a.pdf', uploadType: 'docs' });

    const result = await api.initUpload(body);

    expect(mockRequest).toHaveBeenCalledWith('/media/upload/init', { method: 'POST', data: body });
    expect(result.sessionUri).toBe('https://gcs/s');
  });

  it('POSTs /media/upload/init-multiple for initMultipleUploads()', async () => {
    const body = {
      uploadType: 'assets' as const,
      files: [{ path: 'a.png', contentType: 'image/png' }],
      makePublic: true,
    };
    (mockRequest as any).mockResolvedValue({ sessions: [] });

    await api.initMultipleUploads(body);

    expect(mockRequest).toHaveBeenCalledWith('/media/upload/init-multiple', { method: 'POST', data: body });
  });

  it('POSTs /media/upload/complete for completeUpload()', async () => {
    const body = { uploadType: 'flyers' as const, bucket: 'b', path: 'a.png', makePublic: true };
    (mockRequest as any).mockResolvedValue({ url: 'https://cdn/a.png' });

    expect(await api.completeUpload(body)).toEqual({ url: 'https://cdn/a.png' });
    expect(mockRequest).toHaveBeenCalledWith('/media/upload/complete', { method: 'POST', data: body });
  });

  it('POSTs /media with the record for createFileRecord()', async () => {
    (mockRequest as any).mockResolvedValue({ id: 'm1', name: 'a' });

    const result = await api.createFileRecord({ name: 'a', url: 'u' });

    expect(mockRequest).toHaveBeenCalledWith('/media', { method: 'POST', data: { name: 'a', url: 'u' } });
    expect(result.id).toBe('m1');
  });

  describe('uploadDirect()', () => {
    it('POSTs multipart FormData to /media/upload/:uploadType', async () => {
      (mockRequest as any).mockResolvedValue({ url: 'https://cdn/x' });
      const file = new Blob(['hello'], { type: 'text/plain' });

      await api.uploadDirect('flyers', file, { path: 'dir/a.txt', filename: 'a.txt', makePublic: true });

      const [path, opts] = (mockRequest as any).mock.calls[0];
      expect(path).toBe('/media/upload/flyers');
      expect(opts.method).toBe('POST');
      const form = opts.data as FormData;
      expect(form).toBeInstanceOf(FormData);
      expect(form.get('path')).toBe('dir/a.txt');
      expect(form.get('makePublic')).toBe('true');
      const sent = form.get('file') as File;
      expect(sent.name).toBe('a.txt');
      expect(sent.size).toBe(5);
    });

    it('omits optional fields when not given', async () => {
      (mockRequest as any).mockResolvedValue({});

      await api.uploadDirect('docs', new Blob(['x']));

      const form = (mockRequest as any).mock.calls[0][1].data as FormData;
      expect(form.has('path')).toBe(false);
      expect(form.has('makePublic')).toBe(false);
      expect((form.get('file') as File).name).toBe('file');
    });
  });

  describe('uploadDirectMultiple()', () => {
    it('POSTs every file under the "files" field to /media/upload-multiple/:uploadType', async () => {
      (mockRequest as any).mockResolvedValue({ uploads: [], totalFiles: 2 });

      await api.uploadDirectMultiple(
        'assets',
        [
          { file: new Blob(['1']), filename: 'one.txt' },
          { file: new Blob(['22']), filename: 'two.txt' },
        ],
        { makePublic: false }
      );

      const [path, opts] = (mockRequest as any).mock.calls[0];
      expect(path).toBe('/media/upload-multiple/assets');
      expect(opts.method).toBe('POST');
      const form = opts.data as FormData;
      const files = form.getAll('files') as File[];
      expect(files.map((f) => f.name)).toEqual(['one.txt', 'two.txt']);
      expect(form.get('makePublic')).toBe('false');
    });
  });

  describe('upload()', () => {
    const originalFetch = global.fetch;
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: 'OK' });
      global.fetch = fetchMock as any;
    });

    afterEach(() => {
      global.fetch = originalFetch;
    });

    const mockSteps = (sessionUri: string) => {
      (mockRequest as any).mockImplementation(async (path: string) => {
        if (path === '/media/upload/init') {
          return { sessionUri, bucket: 'cohost-public-media', path: 'summer/flyer.png', uploadType: 'flyers' };
        }
        if (path === '/media/upload/complete') {
          return { url: 'https://cdn.cohost.vip/p/summer/flyer.png' };
        }
        throw new Error(`unexpected ${path}`);
      });
    };

    it('runs init, PUT to the signed URL, then complete', async () => {
      mockSteps('https://storage.googleapis.com/upload/session-1');
      const file = new Blob(['12345'], { type: 'image/png' });

      const result = await api.upload(file, { uploadType: 'flyers', path: 'summer/flyer.png', makePublic: true });

      expect(mockRequest).toHaveBeenCalledTimes(2);
      expect((mockRequest as any).mock.calls[0]).toEqual([
        '/media/upload/init',
        {
          method: 'POST',
          data: {
            uploadType: 'flyers',
            path: 'summer/flyer.png',
            contentType: 'image/png',
            fileSize: 5,
            makePublic: true,
          },
        },
      ]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith('https://storage.googleapis.com/upload/session-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: file,
      });

      expect((mockRequest as any).mock.calls[1]).toEqual([
        '/media/upload/complete',
        {
          method: 'POST',
          data: { uploadType: 'flyers', bucket: 'cohost-public-media', path: 'summer/flyer.png', makePublic: true },
        },
      ]);

      expect(result).toEqual({
        url: 'https://cdn.cohost.vip/p/summer/flyer.png',
        bucket: 'cohost-public-media',
        path: 'summer/flyer.png',
        uploadType: 'flyers',
      });
    });

    it('does not send the bearer token to the signed URL', async () => {
      mockSteps('https://storage.googleapis.com/upload/session-1');

      await api.upload(new Blob(['x']), { path: 'a.png' });

      const init = fetchMock.mock.calls[0][1];
      expect(Object.keys(init.headers).map((h) => h.toLowerCase())).not.toContain('authorization');
    });

    it('defaults uploadType, contentType and omits makePublic when unset', async () => {
      mockSteps('https://storage.googleapis.com/s');

      await api.upload(new Uint8Array([1, 2, 3]), { path: 'raw.bin' });

      const [, initOpts] = (mockRequest as any).mock.calls[0];
      expect(initOpts.data).toEqual({
        uploadType: 'user-content',
        path: 'raw.bin',
        contentType: 'application/octet-stream',
        fileSize: 3,
      });
      const [, completeOpts] = (mockRequest as any).mock.calls[1];
      expect(completeOpts.data.makePublic).toBeUndefined();
      expect('makePublic' in completeOpts.data).toBe(false);
    });

    it('uses the File name as the default path and the explicit contentType override', async () => {
      mockSteps('https://storage.googleapis.com/s');
      const file = new File(['abc'], 'menu.pdf', { type: 'application/pdf' });

      await api.upload(file, { contentType: 'application/x-custom' });

      const [, initOpts] = (mockRequest as any).mock.calls[0];
      expect(initOpts.data.path).toBe('menu.pdf');
      expect(initOpts.data.contentType).toBe('application/x-custom');
      expect(fetchMock.mock.calls[0][1].headers).toEqual({ 'Content-Type': 'application/x-custom' });
    });

    it('resolves a relative (emulator) session URI against the API base URL', async () => {
      mockSteps('/media/upload/direct/abc');
      api = new MediaAPI(mockRequest, { apiUrl: 'http://localhost:3999/v1/' });

      await api.upload(new Blob(['x']), { path: 'a.png' });

      expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:3999/v1/media/upload/direct/abc');
    });

    it('rejects without a path for non-File input, before any request', async () => {
      await expect(api.upload(new Uint8Array([1]))).rejects.toBeInstanceOf(CohostError);

      expect(mockRequest).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('throws a CohostError and skips complete when the PUT fails', async () => {
      mockSteps('https://storage.googleapis.com/s');
      fetchMock.mockResolvedValue({ ok: false, status: 403, statusText: 'Forbidden' });

      await expect(api.upload(new Blob(['x']), { path: 'a.png' })).rejects.toMatchObject({
        name: 'CohostError',
        statusCode: 403,
      });

      expect(mockRequest).toHaveBeenCalledTimes(1);
    });
  });
});
