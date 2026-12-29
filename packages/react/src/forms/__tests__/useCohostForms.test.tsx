import { CohostError, type OpenForm } from '@cohostvip/cohost-node';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCohostForms } from '../useCohostForms';

const open = { formId: 'f1', subject: 'att_1', version: 3, status: 'missing', title: 'Waiver' } as unknown as OpenForm;
const fetchMock = vi.fn();
const ok = (data: unknown) => new Response(JSON.stringify({ status: 'ok', data }), { headers: { 'content-type': 'application/json' } });
const submissions = () =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/submissions')).map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('useCohostForms', () => {
  it('waits for a token, then loads', async () => {
    fetchMock.mockImplementation(async () => ok({ forms: [open] }));
    const { result, rerender } = renderHook((props: { token: string | null }) => useCohostForms(props), {
      initialProps: { token: null as string | null },
    });
    expect(result.current.status).toBe('idle');
    expect(fetchMock).not.toHaveBeenCalled();
    rerender({ token: 'cfl_one' });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.forms).toEqual([open]);
  });

  it('does not show the forms of an earlier token', async () => {
    let answerFirst: (value: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)));
    fetchMock.mockImplementationOnce(async () => ok({ forms: [{ ...open, formId: 'second' }] }));
    const { result, rerender } = renderHook((props) => useCohostForms(props), { initialProps: { token: 'cfl_one' } });
    rerender({ token: 'cfl_two' });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => answerFirst(ok({ forms: [open] })));
    expect(result.current.forms.map((form) => form.formId)).toEqual(['second']);
  });

  it('reports an expired link', async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: 'error', code: 'FORM_LINK_INVALID', error: { message: 'Expired' } }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        })
    );
    const { result } = renderHook(() => useCohostForms({ token: 'cfl_one' }));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect((result.current.error as CohostError).errorCode).toBe('FORM_LINK_INVALID');
  });

  it('retries the same answers under the same request id, and other answers under a new one', async () => {
    let lost = true;
    fetchMock.mockImplementation(async (url: string) => {
      if (!url.endsWith('/submissions')) return ok({ forms: [open] });
      if (!lost) return ok({ submissionId: 's1', status: 'complete' });
      lost = false;
      throw new TypeError('Failed to fetch');
    });
    const { result } = renderHook(() => useCohostForms({ token: 'cfl_one' }));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(() => expect(result.current.submit(open, { a: 1 })).rejects.toThrow('Failed to fetch'));
    await act(() => expect(result.current.submit(open, { a: 1 })).resolves.toEqual({ submissionId: 's1', status: 'complete' }));
    await act(async () => void (await result.current.submit(open, { a: 2 })));

    const [first, retry, next] = submissions();
    expect(first).toEqual({ requestId: expect.any(String), formId: 'f1', version: 3, subject: 'att_1', answers: { a: 1 } });
    expect(retry.requestId).toBe(first.requestId);
    expect(next.requestId).not.toBe(first.requestId);
  });
});
