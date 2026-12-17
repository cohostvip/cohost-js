import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TransactionsAPI } from '../src/api/transactions';
import { RequestFn } from '../src/http/request';

describe('TransactionsAPI', () => {
  const mockRequest = vi.fn() as unknown as RequestFn & ReturnType<typeof vi.fn>;
  const settings = { debug: false };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls /transactions for list()', async () => {
    const mockResponse = { results: [{ transId: 'txn-1', status: 'approved' }], pagination: { total: 1 } };
    mockRequest.mockResolvedValue(mockResponse);

    const result = await new TransactionsAPI(mockRequest, settings).list();

    expect(mockRequest).toHaveBeenCalledWith('/transactions', {});
    expect(result).toEqual(mockResponse);
  });

  it('passes filters and pagination through to the request', async () => {
    mockRequest.mockResolvedValue({ results: [], pagination: { total: 0 } });

    await new TransactionsAPI(mockRequest, settings).list({
      status: 'approved',
      customerName: 'Jane Doe',
      context: 'evt_1',
      amountMin: 100,
      amountMax: 900,
      startDate: '2026-01-01',
      endDate: '2026-02-01',
      pagination: { page: 2, size: 10 },
    });

    expect(mockRequest).toHaveBeenCalledWith('/transactions', {
      query: {
        status: 'approved',
        customerName: 'Jane Doe',
        context: 'evt_1',
        amountMin: 100,
        amountMax: 900,
        startDate: '2026-01-01',
        endDate: '2026-02-01',
      },
      pagination: { page: 2, size: 10 },
    });
  });

  it('joins a status list with commas', async () => {
    mockRequest.mockResolvedValue({ results: [], pagination: { total: 0 } });
    await new TransactionsAPI(mockRequest, settings).list({ status: ['declined', 'failed'] });
    expect(mockRequest).toHaveBeenCalledWith('/transactions', {
      query: { status: 'declined,failed' },
      pagination: undefined,
    });
  });
});
