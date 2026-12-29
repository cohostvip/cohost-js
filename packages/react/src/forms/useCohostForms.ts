'use client';
import {
  createFormRespondent,
  type FormToAnswer,
  type FormUpload,
  type OpenForm,
  type SubmitFormRequest,
  type SubmitFormResult,
} from '@cohostvip/cohost-node';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface UseCohostFormsOptions {
  /** The respondent's own token: of a personal link (`cfl_...`), their sign-in or their checkout. Never an API token. */
  token: string | null | undefined;
  /** Only the forms of this ticket, order or person. */
  subject?: string;
  /** Defaults to the SDK's API address. */
  apiUrl?: string;
}

export interface UseCohostFormsResult {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** Everything asked. `isOpenForm` tells which can be answered now. */
  forms: FormToAnswer[];
  /** Why loading failed, such as `FORM_LINK_INVALID`. */
  error: unknown;
  reload: () => Promise<void>;
  /** Upload the file or drawn signature of one field. Its `fileId` is the answer. */
  upload: (form: OpenForm, field: string, file: Blob, kind?: 'video') => Promise<FormUpload>;
  /** Send the answers, then load the list again. Rejects with a `CohostError`; `formIssues(error)` has the fields. */
  submit: (
    form: OpenForm,
    answers: Record<string, unknown>,
    options?: Pick<SubmitFormRequest, 'videos' | 'locale'>
  ) => Promise<SubmitFormResult>;
}

/**
 * Forms for a page you design yourself. Answers sent this way are accepted but not certified by Cohost; use
 * `<CohostForm>` when you need the certificate.
 */
export function useCohostForms({ token, subject, apiUrl }: UseCohostFormsOptions): UseCohostFormsResult {
  const respondent = useMemo(
    () => (token ? createFormRespondent({ token, settings: { apiUrl } }) : null),
    [token, apiUrl]
  );
  const [state, setState] = useState<Pick<UseCohostFormsResult, 'status' | 'forms' | 'error'>>({
    status: token ? 'loading' : 'idle',
    forms: [],
    error: null,
  });
  // Only the last load may answer: an earlier one can be for another token.
  const latest = useRef(0);
  // Kept until these answers were sent, so that a retry after a lost connection is not a second submission.
  const requestIds = useRef(new Map<string, string>());

  const reload = useCallback(async () => {
    const load = ++latest.current;
    if (!respondent) return;
    try {
      const forms = await respondent.list(subject);
      if (load === latest.current) setState({ status: 'ready', forms, error: null });
    } catch (error) {
      if (load === latest.current) setState({ status: 'error', forms: [], error });
    }
  }, [respondent, subject]);

  useEffect(() => {
    requestIds.current.clear();
    setState({ status: respondent ? 'loading' : 'idle', forms: [], error: null });
    void reload();
    return () => {
      latest.current++;
    };
  }, [respondent, reload]);

  const upload = useCallback<UseCohostFormsResult['upload']>(
    async ({ formId, subject: answeredFor }, field, file, kind) => {
      if (!respondent) throw new Error('useCohostForms has no token yet');
      return respondent.uploadFile({ formId, subject: answeredFor, field, ...(kind ? { kind } : {}) }, file);
    },
    [respondent]
  );

  const submit = useCallback<UseCohostFormsResult['submit']>(
    async (form, answers, options = {}) => {
      if (!respondent) throw new Error('useCohostForms has no token yet');
      const key = JSON.stringify([form.formId, form.subject, answers]);
      const requestId = requestIds.current.get(key) ?? crypto.randomUUID();
      requestIds.current.set(key, requestId);
      const result = await respondent.submit({
        ...options,
        requestId,
        formId: form.formId,
        version: form.version,
        subject: form.subject,
        answers,
      });
      requestIds.current.delete(key);
      await reload();
      return result;
    },
    [respondent, reload]
  );

  return { ...state, reload, upload, submit };
}
