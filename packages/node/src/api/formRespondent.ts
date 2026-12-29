import { apiBaseUrl } from '../apiVersion';
import { CohostEndpoint } from '../endpoint';
import { CohostError } from '../error/CohostError';
import { request } from '../http/request';
import type { CohostClientSettings } from '../settings';
import type { FormDefinition, FormIssue, FormRequirement, FormRequirementStatus } from './forms';

/** A form one respondent is asked, without its questions. */
export interface FormToAnswerSummary {
  formId: string;
  /** The `att_`, `ord_` or `usr_` it is answered for. */
  subject: string;
  kind: FormRequirement['kind'];
  subjectName: string | null;
  eventName: string | null;
  orderNumber: string | null;
  companyName: string | null;
  required: boolean;
  allowMultipleSubmissions: boolean;
  status: Exclude<FormRequirementStatus, 'exempt'>;
  submittedAt: string | null;
  /** What the organizer asked to change. */
  reviewNote: string | null;
  title: string;
}

/** A form that can be answered now, with its questions. */
export interface OpenForm extends FormToAnswerSummary, FormDefinition {
  /** Send it back when you submit. */
  version: number;
}

/** A form that is done or in review has no `version`: use {@link isOpenForm} to tell them apart. */
export type FormToAnswer = OpenForm | (FormToAnswerSummary & { version?: undefined });

/** Whether the form can be answered now. */
export const isOpenForm = (form: FormToAnswer): form is OpenForm => form.version !== undefined;

/** Which field a file is for. */
export interface FormUploadTarget {
  formId: string;
  subject: string;
  field: string;
  /** `video`: the signing video of a signature field. Its `fileId` goes in `videos`. */
  kind?: 'video';
}

/** Result of {@link FormRespondentAPI.uploadFile}. */
export interface FormUpload {
  /** The answer to the field. */
  fileId: string;
  contentType: string;
  size: number;
}

/** Body for {@link FormRespondentAPI.submit}. */
export interface SubmitFormRequest {
  /** Your own id for this submission, up to 64 characters. Sending it again returns the first result. */
  requestId: string;
  formId: string;
  /** The version the respondent saw. */
  version: number;
  subject: string;
  /** By field. Leave out the fields that were hidden. */
  answers: Record<string, unknown>;
  /** The `fileId` of each signing video, by signature field. */
  videos?: Record<string, string>;
  locale?: string;
}

/** Result of {@link FormRespondentAPI.submit}. */
export interface SubmitFormResult {
  submissionId: string;
  status: 'in_review' | 'complete';
}

/** The answers to correct when a submission was refused with `FORM_ANSWERS_INVALID`, otherwise an empty list. */
export function formIssues(error: unknown): FormIssue[] {
  const issues = error instanceof CohostError ? (error.details as { issues?: unknown } | undefined)?.issues : undefined;
  return Array.isArray(issues) ? (issues as FormIssue[]) : [];
}

/**
 * Answer forms from your own page. Create one with {@link createFormRespondent}.
 *
 * Cohost accepts answers sent from your page but does not certify them, because it did not see how they were given.
 * When you need the certificate as evidence, use Cohost's page: open the link, or embed it with `<CohostForm>`.
 */
export class FormRespondentAPI extends CohostEndpoint {
  /** What this respondent is asked. `GET /forms/respond` */
  async list(subject?: string): Promise<FormToAnswer[]> {
    const { forms } = await this.request<{ forms: FormToAnswer[] }>('/forms/respond', { query: { subject } });
    return forms;
  }

  /**
   * Upload a file or a drawn signature. The returned `fileId` is the answer to that field.
   * Files that are not submitted within a day are deleted.
   *
   * `POST /forms/respond/files`
   */
  async uploadFile(target: FormUploadTarget, file: Blob | ArrayBuffer | ArrayBufferView): Promise<FormUpload> {
    return this.request<FormUpload>('/forms/respond/files', { method: 'POST', query: { ...target }, data: file });
  }

  /**
   * Send the answers.
   *
   * `POST /forms/respond/submissions`
   *
   * @throws {CohostError} `FORM_ANSWERS_INVALID` (see {@link formIssues}), `FORM_VERSION_OUTDATED` when the form
   * changed meanwhile (load it again), or `FORM_ALREADY_SUBMITTED`.
   */
  async submit(input: SubmitFormRequest): Promise<SubmitFormResult> {
    return this.request<SubmitFormResult>('/forms/respond/submissions', { method: 'POST', data: input });
  }
}

/**
 * Answer forms as the respondent. The token is theirs, never yours: the `cfl_...` token of a personal link, their own
 * sign-in, or their checkout token. API tokens are refused, so this is safe to use in a browser.
 *
 * @example
 * ```ts
 * const respondent = createFormRespondent({ token: link.token });
 * const [form] = (await respondent.list()).filter(isOpenForm);
 * await respondent.submit({
 *   requestId: crypto.randomUUID(),
 *   formId: form.formId,
 *   version: form.version,
 *   subject: form.subject,
 *   answers: { fullName: 'Ada Example' },
 * });
 * ```
 */
export function createFormRespondent(options: { token: string; settings?: CohostClientSettings }): FormRespondentAPI {
  const { token, settings = {} } = options;
  return new FormRespondentAPI(
    request({ token, baseUrl: settings.apiUrl || apiBaseUrl, debug: settings.debug }),
    settings
  );
}
