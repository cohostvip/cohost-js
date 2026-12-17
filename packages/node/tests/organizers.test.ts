import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrganizersAPI } from '../src/api/organizers';
import { RequestFn } from '../src/http/request';

describe('OrganizersAPI', () => {
  const mockRequest: RequestFn = vi.fn();
  const settings = { debug: false };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls /organizers and unwraps the organizers array for list()', async () => {
    const organizers = [{ id: 'org-1', name: 'Acme' }, { id: 'org-2', name: 'Globex' }];
    (mockRequest as any).mockResolvedValue({ organizers });

    const api = new OrganizersAPI(mockRequest, settings);
    const result = await api.list();

    expect(mockRequest).toHaveBeenCalledWith('/organizers');
    expect(result).toEqual(organizers);
  });

  it('calls /organizers/:id and unwraps the organizer for fetch()', async () => {
    const organizer = { id: 'org-1', name: 'Acme' };
    (mockRequest as any).mockResolvedValue({ organizer });

    const api = new OrganizersAPI(mockRequest, settings);
    const result = await api.fetch('org-1');

    expect(mockRequest).toHaveBeenCalledWith('/organizers/org-1');
    expect(result).toEqual(organizer);
  });

  it('POSTs /organizers with a wrapped body and unwraps the result for create()', async () => {
    const organizer = { id: 'org-3', name: 'Acme Events' };
    (mockRequest as any).mockResolvedValue({ organizer });

    const api = new OrganizersAPI(mockRequest, settings);
    const result = await api.create({ name: 'Acme Events' });

    expect(mockRequest).toHaveBeenCalledWith('/organizers', {
      method: 'POST',
      data: { organizer: { name: 'Acme Events' } },
    });
    expect(result).toEqual(organizer);
  });

  it('PATCHes /organizers/:id with a wrapped body and unwraps the result for update()', async () => {
    const organizer = { id: 'org-1', name: 'Acme Events' };
    (mockRequest as any).mockResolvedValue({ organizer });

    const api = new OrganizersAPI(mockRequest, settings);
    const result = await api.update('org-1', { name: 'Acme Events', bio: 'Live events.' });

    expect(mockRequest).toHaveBeenCalledWith('/organizers/org-1', {
      method: 'PATCH',
      data: { organizer: { name: 'Acme Events', bio: 'Live events.' } },
    });
    expect(result).toEqual(organizer);
  });

  it('DELETEs /organizers/:id for delete()', async () => {
    (mockRequest as any).mockResolvedValue(null);

    const api = new OrganizersAPI(mockRequest, settings);
    await api.delete('org-1');

    expect(mockRequest).toHaveBeenCalledWith('/organizers/org-1', {
      method: 'DELETE',
    });
  });

  it('forwards the optional creation context for create()', async () => {
    (mockRequest as any).mockResolvedValue({ organizer: { id: 'org-4' } });

    const api = new OrganizersAPI(mockRequest, settings);
    await api.create({ name: 'Acme' }, { urn: 'urn:1:c:svc:/events/e1' });

    expect(mockRequest).toHaveBeenCalledWith('/organizers', {
      method: 'POST',
      data: { organizer: { name: 'Acme' }, context: { urn: 'urn:1:c:svc:/events/e1' } },
    });
  });

  it('accepts a partial body for update()', async () => {
    (mockRequest as any).mockResolvedValue({ organizer: { id: 'org-1', bio: 'x' } });

    const api = new OrganizersAPI(mockRequest, settings);
    await api.update('org-1', { bio: 'x' });

    expect(mockRequest).toHaveBeenCalledWith('/organizers/org-1', {
      method: 'PATCH',
      data: { organizer: { bio: 'x' } },
    });
  });

  it('GETs /organizers?scope=partners with paging for listPartners()', async () => {
    const payload = { organizers: [{ id: 'p1', name: 'Partner' }], total: 1 };
    (mockRequest as any).mockResolvedValue(payload);

    const api = new OrganizersAPI(mockRequest, settings);
    const result = await api.listPartners({ limit: 50, offset: 10 });

    expect(mockRequest).toHaveBeenCalledWith('/organizers', {
      query: { scope: 'partners', limit: 50, offset: 10 },
    });
    expect(result).toEqual(payload);
  });

  it('GETs /organizers?scope=partners without paging by default', async () => {
    (mockRequest as any).mockResolvedValue({ organizers: [], total: 0 });

    const api = new OrganizersAPI(mockRequest, settings);
    await api.listPartners();

    expect(mockRequest).toHaveBeenCalledWith('/organizers', {
      query: { scope: 'partners', limit: undefined, offset: undefined },
    });
  });

  it('returns the full lookup (organizer + relation) for get()', async () => {
    const lookup = { organizer: { id: 'org-1', name: 'Acme' }, relation: 'own' };
    (mockRequest as any).mockResolvedValue(lookup);

    const api = new OrganizersAPI(mockRequest, settings);
    const result = await api.get('org-1');

    expect(mockRequest).toHaveBeenCalledWith('/organizers/org-1');
    expect(result).toEqual(lookup);
  });

  it('passes through a null organizer for get() when not visible', async () => {
    (mockRequest as any).mockResolvedValue({ organizer: null });

    const api = new OrganizersAPI(mockRequest, settings);
    const result = await api.get('missing');

    expect(result.organizer).toBeNull();
  });
});
