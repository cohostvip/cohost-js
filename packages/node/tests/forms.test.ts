import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFormRespondent, formIssues, isOpenForm } from '../src/api/formRespondent';
import { FormsAPI } from '../src/api/forms';
import { CohostClient } from '../src/client';
import { CohostError } from '../src/error/CohostError';
import { setSdkOverrides } from '../src/settings';

const calls: Array<[string, (api: FormsAPI) => Promise<unknown>, string, Record<string, unknown>?]> = [
  ['list', (f) => f.list({ q: 'waiver', archived: true }), '/forms', { query: { q: 'waiver', archived: true } }],
  ['get', (f) => f.get('f1'), '/forms/f1'],
  ['update', (f) => f.update('f1', { archived: true }), '/forms/f1', { method: 'PATCH', data: { archived: true } }],
  ['getDraft', (f) => f.getDraft('f1'), '/forms/f1/draft'],
  ['publish', (f) => f.publish('f1'), '/forms/f1/publish', { method: 'POST', data: {} }],
  [
    'publish with resubmission',
    (f) => f.publish('f1', { requireResubmission: true }),
    '/forms/f1/publish',
    { method: 'POST', data: { requireResubmission: true } },
  ],
  ['getVersion', (f) => f.getVersion('f1', 2), '/forms/f1/versions/2'],
  ['send', (f) => f.send('f1', { target: 'ord_1' }), '/forms/f1/send', { method: 'POST', data: { target: 'ord_1' } }],
  ['ask', (f) => f.ask('f1', ['ord_1']), '/forms/f1/ask', { method: 'POST', data: { targets: ['ord_1'] } }],
  [
    'requirements',
    (f) => f.requirements({ target: 'evt_1', status: 'missing' }),
    '/forms/requirements',
    { query: { target: 'evt_1', status: 'missing' } },
  ],
  [
    'exempt',
    (f) => f.exempt('f1', { subject: 'att_1', reason: 'Signed on paper' }),
    '/forms/f1/exemptions',
    { method: 'PUT', data: { subject: 'att_1', reason: 'Signed on paper' } },
  ],
  ['removeExemption', (f) => f.removeExemption('f1', 'x1'), '/forms/f1/exemptions/x1', { method: 'DELETE' }],
  [
    'attachments.create',
    (f) => f.attachments.create('f1', { target: 'evt_1', ask: 'attendee', holdCheckIn: true }),
    '/forms/f1/attachments',
    { method: 'POST', data: { target: 'evt_1', ask: 'attendee', holdCheckIn: true } },
  ],
  [
    'attachments.list',
    (f) => f.attachments.list({ target: 'evt_1', under: true }),
    '/forms/attachments',
    { query: { target: 'evt_1', under: true } },
  ],
  [
    'attachments.update',
    (f) => f.attachments.update('a1', { review: true }),
    '/forms/attachments/a1',
    { method: 'PATCH', data: { review: true } },
  ],
  ['attachments.delete', (f) => f.attachments.delete('a1'), '/forms/attachments/a1', { method: 'DELETE' }],
  ['links.create', (f) => f.links.create({ subject: 'att_1' }), '/forms/links', { method: 'POST', data: { subject: 'att_1' } }],
  ['links.list', (f) => f.links.list('att_1'), '/forms/links', { query: { subject: 'att_1' } }],
  ['links.revoke', (f) => f.links.revoke('l1'), '/forms/links/l1', { method: 'DELETE' }],
  ['submissions.list', (f) => f.submissions.list({ formId: 'f1' }), '/forms/submissions', { query: { formId: 'f1' } }],
  ['submissions.get', (f) => f.submissions.get('s1'), '/forms/submissions/s1'],
  [
    'submissions.review',
    (f) => f.submissions.review('s1', { decision: 'accept' }),
    '/forms/submissions/s1/review',
    { method: 'POST', data: { decision: 'accept' } },
  ],
  [
    'submissions.downloadFile',
    (f) => f.submissions.downloadFile('s1', 'x/1'),
    '/forms/submissions/s1/files/x%2F1',
    { responseType: 'blob' },
  ],
  [
    'submissions.deleteFiles',
    (f) => f.submissions.deleteFiles('s1', 'No longer needed'),
    '/forms/submissions/s1/files',
    { method: 'DELETE', data: { reason: 'No longer needed' } },
  ],
];

describe('FormsAPI', () => {
  it.each(calls)('%s', async (_name, run, path, options) => {
    const requestFn = vi.fn().mockResolvedValue('result');
    expect(await run(new FormsAPI(requestFn as any, {}))).toBe('result');
    expect(requestFn.mock.calls).toEqual([options ? [path, options] : [path]]);
  });

  it('is on the client, with its groups', () => {
    const client = new CohostClient({ token: 't' }, vi.fn() as any);
    expect(client.forms.attachments && client.forms.links && client.forms.submissions).toBeTruthy();
  });
});

describe('over HTTP', () => {
  const fetchMock = vi.fn();
  const sent = () => fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    setSdkOverrides({});
  });

  it('downloads a file as the bytes that were stored', async () => {
    const bytes = new Uint8Array([137, 80, 78, 71, 0, 255]);
    fetchMock.mockResolvedValue(new Response(bytes, { headers: { 'content-type': 'image/png' } }));
    const blob = await new CohostClient({ token: 't' }).forms.submissions.downloadFile('s1', 'x1');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);
    expect(blob.type).toBe('image/png');
  });

  it('still reports the API error of a refused download', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ status: 'error', code: 'FORM_FILE_NOT_FOUND', error: { message: 'File not found' } }, { status: 404 })
    );
    await expect(new CohostClient({ token: 't' }).forms.submissions.downloadFile('s1', 'x1')).rejects.toMatchObject({
      errorCode: 'FORM_FILE_NOT_FOUND',
      statusCode: 404,
    });
  });

  it('uploads the file itself, with the respondent token and not JSON', async () => {
    fetchMock.mockResolvedValue(Response.json({ status: 'ok', data: { fileId: 'x1', contentType: 'image/png', size: 3 } }));
    const file = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    const respondent = createFormRespondent({ token: 'cfl_link', settings: { apiUrl: 'https://api.test/v1' } });

    expect(await respondent.uploadFile({ formId: 'f1', subject: 'att_1', field: 'idPhoto' }, file)).toMatchObject({ fileId: 'x1' });

    const [url, init] = sent();
    expect(url).toBe('https://api.test/v1/forms/respond/files?formId=f1&subject=att_1&field=idPhoto');
    expect(init.body).toBe(file);
    expect(init.headers).toMatchObject({ Authorization: 'Bearer cfl_link', 'Content-Type': 'image/png' });
  });

  it('sends raw bytes without a type as octet-stream', async () => {
    fetchMock.mockResolvedValue(Response.json({ status: 'ok', data: {} }));
    const bytes = new Uint8Array([1, 2]);
    await createFormRespondent({ token: 'cfl_link' }).uploadFile({ formId: 'f1', subject: 'att_1', field: 'a' }, bytes);
    expect(sent()[1].body).toBe(bytes);
    expect(sent()[1].headers['Content-Type']).toBe('application/octet-stream');
  });

  it('lists the forms and tells the open ones apart', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ status: 'ok', data: { forms: [{ formId: 'f1', status: 'missing', version: 1 }, { formId: 'f2', status: 'complete' }] } })
    );
    const forms = await createFormRespondent({ token: 'cfl_link' }).list();
    expect(sent()[0]).toMatch(/\/forms\/respond$/);
    expect(forms.filter(isOpenForm).map((form) => form.formId)).toEqual(['f1']);
  });

  it('gives the answers to correct', async () => {
    const issues = [{ path: '/fullName', message: 'is required' }];
    fetchMock.mockResolvedValue(
      Response.json(
        { status: 'error', code: 'FORM_ANSWERS_INVALID', error: { message: 'Some answers need to be corrected', details: { issues } } },
        { status: 422 }
      )
    );
    const error = await createFormRespondent({ token: 'cfl_link' })
      .submit({ requestId: 'r1', formId: 'f1', version: 1, subject: 'att_1', answers: {} })
      .catch((reason) => reason);
    expect(error).toBeInstanceOf(CohostError);
    expect(error.errorCode).toBe('FORM_ANSWERS_INVALID');
    expect(formIssues(error)).toEqual(issues);
    expect(formIssues(new Error('offline'))).toEqual([]);
  });
});
