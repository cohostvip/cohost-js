import { CohostEndpoint } from '../endpoint';

/* ---------------------------------- definition ---------------------------------- */

/** One question. A JSON Schema property (draft-07 subset). */
export interface FormField {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array';
  title: string;
  description?: string;
  /** `true` on a boolean that must be ticked. */
  const?: true;
  enum?: string[];
  minLength?: number;
  [keyword: string]: unknown;
}

/** A value a conditional `required` rule tests for. */
export interface FormConditionValue {
  const?: unknown;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
}

/** What is asked: a JSON Schema (draft-07 subset). */
export interface FormDataSchema {
  type: 'object';
  properties: Record<string, FormField>;
  required?: string[];
  additionalProperties: false;
  /** Fields that become required depending on another answer. */
  allOf?: Array<{
    if: { properties: Record<string, FormConditionValue>; required: string[] };
    then: { required: string[] };
  }>;
}

/** When a UI rule applies. */
export type FormCondition =
  | { type?: undefined; scope: string; schema: unknown; failWhenUndefined?: boolean }
  | { type: 'LEAF'; scope: string; expectedValue: unknown }
  | { type: 'AND' | 'OR'; conditions: FormCondition[] };

/** The Cohost controls a plain input cannot provide. */
export type FormWidget =
  | { type: 'file'; accept?: string[]; maxBytes?: number }
  | { type: 'signature' }
  | { type: 'terms'; documentId: string; version: string | number; requireScroll?: boolean };

/** One element of the layout: a JSON Forms UI schema element. */
export interface FormElement {
  type: string;
  /** JSON pointer to the field, such as `#/properties/legalName`. */
  scope?: string;
  label?: string | boolean;
  text?: string;
  i18n?: string;
  elements?: FormElement[];
  options?: { widget?: FormWidget; [option: string]: unknown };
  rule?: { effect: 'SHOW' | 'HIDE' | 'ENABLE' | 'DISABLE'; condition: FormCondition };
}

/** The text behind a `terms` widget. */
export interface FormDocument {
  version: string | number;
  title: string;
  /** Markdown. */
  body: string;
  translations?: Record<string, { title: string; body: string }>;
}

/** A form as authored. */
export interface FormDefinition {
  specVersion: 1;
  title: string;
  form: FormDataSchema;
  ui: FormElement;
  /** Interface texts by locale, then by i18n key. */
  translations?: Record<string, Record<string, string>>;
  /** The texts behind `terms` widgets, by document id. */
  documents?: Record<string, FormDocument>;
}

/** Something to correct, with the JSON pointer it is about. */
export interface FormIssue {
  path: string;
  message: string;
}

/* ------------------------------------ forms ------------------------------------- */

/** A form without its content. */
export interface FormSummary {
  id: string;
  /** `frm_...` */
  jsonId: string;
  name: string;
  /** A person may send this form again after completing it. */
  allowMultipleSubmissions: boolean;
  publishedVersion: number | null;
  draftVersion: number | null;
  /** Answers to versions before this one no longer count. */
  minVersion: number;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

/** A form with the content of one version. */
export interface FormVersion extends FormSummary, FormDefinition {
  version: number;
  status: 'published' | 'draft';
  publishedAt: string | null;
}

/** A draft, with what still stops it from being published. */
export interface FormDraft extends FormVersion {
  issues: FormIssue[];
}

/** Body for {@link FormsAPI.create}. */
export interface CreateFormRequest {
  /** The organizer's name for the form. */
  name: string;
  /** The heading a respondent sees. */
  title?: string;
  form: FormDataSchema;
  ui: FormElement;
  specVersion?: 1;
  translations?: FormDefinition['translations'];
  documents?: FormDefinition['documents'];
  allowMultipleSubmissions?: boolean;
}

/** Body for {@link FormsAPI.saveDraft}: the whole content of the draft. */
export type SaveFormDraftRequest = Omit<FormDefinition, 'specVersion'> & { specVersion?: 1 };

/** Body for {@link FormsAPI.update}. */
export interface UpdateFormRequest {
  name?: string;
  archived?: boolean;
  allowMultipleSubmissions?: boolean;
}

/** Filters for {@link FormsAPI.list}. */
export interface FormListFilters {
  /** Search by name. */
  q?: string;
  archived?: boolean;
  cursor?: string;
}

/* --------------------------------- attachments ---------------------------------- */

/**
 * Who has to answer:
 * - `self`: the person or order the form is attached to
 * - `attendee`: every attendee under the target
 * - `order`: every order under the target
 * - `manual` (events only): nobody, until you call {@link FormsAPI.ask} or {@link FormsAPI.send}, which use its settings
 */
export type FormAsk = 'self' | 'attendee' | 'order' | 'manual';

/** Where a form is asked, and what waits for it. */
export interface FormAttachment {
  id: string;
  formId: string;
  /** The json_id it is attached to, such as `evt_...`. */
  target: string;
  ask: FormAsk;
  required: boolean;
  /** Answers wait for your review before they count. */
  review: boolean;
  /** Check-in is refused until the form is complete. Needs `required`. */
  holdCheckIn: boolean;
  /** Tickets are held back until the form is complete. Needs `required`. */
  holdTickets: boolean;
  /** Only what is bought from this moment on is asked. */
  appliesFrom: string | null;
  createdAt: string;
}

/** An attachment as listed. */
export interface FormAttachmentListItem extends FormAttachment {
  formName: string;
  targetName: string | null;
  /** Attached above the target you asked about, for example to its company. */
  inherited: boolean;
}

/** Body for {@link FormAttachmentsAPI.create}. */
export interface CreateFormAttachmentRequest {
  target: string;
  ask: FormAsk;
  /** Defaults to `true`. */
  required?: boolean;
  review?: boolean;
  holdCheckIn?: boolean;
  holdTickets?: boolean;
  /** ISO 8601 with an offset. */
  appliesFrom?: string | null;
}

/** Body for {@link FormAttachmentsAPI.update}. */
export type UpdateFormAttachmentRequest = Partial<Omit<CreateFormAttachmentRequest, 'target' | 'ask'>>;

/* ---------------------------- asking and requirements ---------------------------- */

/** Where one respondent stands with one form. */
export type FormRequirementStatus = 'missing' | 'in_review' | 'changes_requested' | 'complete' | 'exempt';

/** Result of {@link FormsAPI.send}. */
export interface SendFormResult {
  formId: string;
  target: string;
  alreadyAsked: boolean;
  status: FormRequirementStatus | null;
  /** The personal link. Its `url` is shown only here. */
  link: CreatedFormLink;
}

/** Result of {@link FormsAPI.ask}. One bad target does not stop the others. */
export interface AskFormResult {
  formId: string;
  asked: Array<{ target: string; alreadyAsked: boolean; status: FormRequirementStatus | null }>;
  failed: Array<{ target: string; code: string; message: string }>;
}

/** One form one respondent owes, or has completed. */
export interface FormRequirement {
  /** The json_id that has to answer: `att_`, `ord_` or `usr_`. */
  subject: string;
  kind: 'attendee' | 'order' | 'person' | 'other';
  name: string | null;
  orderNumber: string | null;
  eventName: string | null;
  formId: string;
  formName: string;
  required: boolean;
  review: boolean;
  holdCheckIn: boolean;
  holdTickets: boolean;
  status: FormRequirementStatus;
  submissionId: string | null;
  submittedAt: string | null;
  exemptionId: string | null;
}

/** Filters for {@link FormsAPI.requirements}: a form, a target (an event, order, attendee or person), or both. */
export type FormRequirementFilters = ({ formId: string; target?: string } | { formId?: string; target: string }) & {
  status?: FormRequirementStatus;
  cursor?: string;
};

/** A page of {@link FormsAPI.requirements}. */
export interface FormRequirementsPage {
  /** Counts of the whole selection, by status. */
  totals: Partial<Record<FormRequirementStatus, number>>;
  requirements: FormRequirement[];
  nextCursor: string | null;
}

/* ------------------------------------- links ------------------------------------- */

/** A personal link. The token itself is never shown again after creation. */
export interface FormLink {
  id: string;
  subject: string;
  /** `null` opens everything the subject owes. */
  formId: string | null;
  createdBy: string | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

/** A link at the moment it is created. */
export interface CreatedFormLink extends FormLink {
  /** Cohost's page for this respondent. */
  url: string;
  /** The `cfl_...` token, for `<CohostForm>` or {@link createFormRespondent}. */
  token: string;
}

/** Body for {@link FormLinksAPI.create}. */
export interface CreateFormLinkRequest {
  subject: string;
  /** Leave out to open every form the subject owes. */
  formId?: string;
  /** ISO 8601 with an offset, at most a year ahead. Defaults to 30 days. */
  expiresAt?: string;
}

/* ---------------------------------- submissions ---------------------------------- */

export type FormSubmissionStatus = 'in_review' | 'changes_requested' | 'complete';

/** A submission without its answers. */
export interface FormSubmissionSummary {
  id: string;
  /** `fsb_...` */
  jsonId: string;
  formId: string;
  formName: string;
  version: number;
  subject: string;
  subjectName: string | null;
  orderNumber: string | null;
  status: FormSubmissionStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  /** The later submission that took its place. */
  replacedBy: string | null;
}

/** A file sent with a submission. */
export interface FormSubmissionFile {
  id: string;
  field: string;
  kind: 'file' | 'signature' | 'signing_video';
  contentType: string;
  size: number;
  sha256: string;
  createdAt: string;
  deletedAt: string | null;
  deleteReason: string | null;
}

/** A submission with its answers, its signing record and the exact form that was shown. */
export interface FormSubmission extends FormSubmissionSummary, FormDefinition {
  answers: Record<string, unknown>;
  signing: {
    signedAt: string;
    ip: string | null;
    userAgent: string | null;
    locale: string | null;
    definitionSha256: string;
  };
  /** Only for what was completed on Cohost's own page, hosted or embedded. */
  certificate: { certifiedAt: string; sha256: string; statement: string } | null;
  files: FormSubmissionFile[];
}

/** Filters for {@link FormSubmissionsAPI.list}. */
export interface FormSubmissionFilters {
  formId?: string;
  target?: string;
  status?: FormSubmissionStatus;
  /** Also list submissions a later one took the place of. */
  includeReplaced?: boolean;
  cursor?: string;
}

/** Body for {@link FormSubmissionsAPI.review}. */
export interface ReviewFormSubmissionRequest {
  decision: 'accept' | 'request_changes';
  /** What needs to change. Required with `request_changes`, and shown to the respondent. */
  note?: string;
}

/** Result of {@link FormSubmissionsAPI.review}. */
export type ReviewFormSubmissionResult = Pick<
  FormSubmissionSummary,
  'id' | 'status' | 'reviewedAt' | 'reviewNote'
>;

/* -------------------------------------- API -------------------------------------- */

const seg = encodeURIComponent;

/** Where forms are asked. Reached as `client.forms.attachments`. */
export class FormAttachmentsAPI extends CohostEndpoint {
  /**
   * Attach a published form, so that it is asked.
   *
   * `POST /forms/:formId/attachments`
   *
   * @example
   * ```ts
   * // Every attendee signs the waiver, and cannot check in without it.
   * await client.forms.attachments.create(formId, { target: 'evt_123', ask: 'attendee', holdCheckIn: true });
   * ```
   */
  async create(formId: string, input: CreateFormAttachmentRequest): Promise<FormAttachment> {
    return this.request<FormAttachment>(`/forms/${seg(formId)}/attachments`, { method: 'POST', data: input });
  }

  /**
   * List attachments of one form, or on one target (with what it inherits).
   *
   * `GET /forms/attachments`
   *
   * @param filter - Either `formId` or `target`. `under` adds what is attached inside an event.
   */
  async list(filter: { formId: string } | { target: string; under?: boolean }): Promise<FormAttachmentListItem[]> {
    return this.request<FormAttachmentListItem[]>('/forms/attachments', { query: { ...filter } });
  }

  /** `PATCH /forms/attachments/:id` */
  async update(attachmentId: string, input: UpdateFormAttachmentRequest): Promise<FormAttachment> {
    return this.request<FormAttachment>(`/forms/attachments/${seg(attachmentId)}`, { method: 'PATCH', data: input });
  }

  /** Stop asking. Submissions stay. `DELETE /forms/attachments/:id` */
  async delete(attachmentId: string): Promise<unknown> {
    return this.request(`/forms/attachments/${seg(attachmentId)}`, { method: 'DELETE' });
  }
}

/** Personal links. Reached as `client.forms.links`. */
export class FormLinksAPI extends CohostEndpoint {
  /**
   * Create a personal link. Its `url` and `token` are returned only now.
   *
   * `POST /forms/links`
   */
  async create(input: CreateFormLinkRequest): Promise<CreatedFormLink> {
    return this.request<CreatedFormLink>('/forms/links', { method: 'POST', data: input });
  }

  /** `GET /forms/links?subject=` */
  async list(subject: string): Promise<FormLink[]> {
    return this.request<FormLink[]>('/forms/links', { query: { subject } });
  }

  /** The link stops working at once. `DELETE /forms/links/:id` */
  async revoke(linkId: string): Promise<unknown> {
    return this.request(`/forms/links/${seg(linkId)}`, { method: 'DELETE' });
  }
}

/** What was sent. Reached as `client.forms.submissions`. */
export class FormSubmissionsAPI extends CohostEndpoint {
  /** `GET /forms/submissions` */
  async list(
    filters: FormSubmissionFilters = {}
  ): Promise<{ submissions: FormSubmissionSummary[]; nextCursor: string | null }> {
    return this.request('/forms/submissions', { query: { ...filters } });
  }

  /** Answers, signing record, certificate and files. `GET /forms/submissions/:id` */
  async get(submissionId: string): Promise<FormSubmission> {
    return this.request<FormSubmission>(`/forms/submissions/${seg(submissionId)}`);
  }

  /** Accept, or ask for changes. `POST /forms/submissions/:id/review` */
  async review(submissionId: string, input: ReviewFormSubmissionRequest): Promise<ReviewFormSubmissionResult> {
    return this.request<ReviewFormSubmissionResult>(`/forms/submissions/${seg(submissionId)}/review`, {
      method: 'POST',
      data: input,
    });
  }

  /**
   * Download one file.
   *
   * `GET /forms/submissions/:id/files/:fileId`
   *
   * @example
   * ```ts
   * const blob = await client.forms.submissions.downloadFile(submission.id, file.id);
   * await writeFile('signature.png', Buffer.from(await blob.arrayBuffer()));
   * ```
   */
  async downloadFile(submissionId: string, fileId: string): Promise<Blob> {
    return this.request<Blob>(`/forms/submissions/${seg(submissionId)}/files/${seg(fileId)}`, {
      responseType: 'blob',
    });
  }

  /**
   * Delete the files of a submission for good, such as an ID photo you no longer need. The answers and the signing
   * record stay, and so do the signature and signing video of a certified submission.
   *
   * `DELETE /forms/submissions/:id/files`
   */
  async deleteFiles(submissionId: string, reason: string): Promise<{ deleted: number }> {
    return this.request<{ deleted: number }>(`/forms/submissions/${seg(submissionId)}/files`, {
      method: 'DELETE',
      data: { reason },
    });
  }
}

/**
 * Forms, waivers and verification: write them, ask for them, and read what came back.
 *
 * These calls are for the organizer. The person who answers uses a personal link: open its `url`, embed it with
 * `<CohostForm>` from `@cohostvip/cohost-react`, or build your own page on {@link createFormRespondent}.
 *
 * ```ts
 * const { link } = await client.forms.send(formId, { target: 'ord_123' });
 * ```
 */
export class FormsAPI extends CohostEndpoint {
  public readonly attachments = new FormAttachmentsAPI(this.request, this.settings);
  public readonly links = new FormLinksAPI(this.request, this.settings);
  public readonly submissions = new FormSubmissionsAPI(this.request, this.settings);

  /** `GET /forms` */
  async list(filters: FormListFilters = {}): Promise<{ forms: FormSummary[]; nextCursor: string | null }> {
    return this.request('/forms', { query: { ...filters } });
  }

  /** The form with its published content, or its draft when it was never published. `GET /forms/:id` */
  async get(formId: string): Promise<FormVersion> {
    return this.request<FormVersion>(`/forms/${seg(formId)}`);
  }

  /** Create a form as a draft. `issues` lists what still stops it from being published. `POST /forms` */
  async create(input: CreateFormRequest): Promise<FormDraft> {
    return this.request<FormDraft>('/forms', { method: 'POST', data: input });
  }

  /** Rename, archive, or allow repeat submissions. `PATCH /forms/:id` */
  async update(formId: string, input: UpdateFormRequest): Promise<FormSummary> {
    return this.request<FormSummary>(`/forms/${seg(formId)}`, { method: 'PATCH', data: input });
  }

  /** `GET /forms/:id/draft` */
  async getDraft(formId: string): Promise<FormDraft> {
    return this.request<FormDraft>(`/forms/${seg(formId)}/draft`);
  }

  /** Replace the draft. What is published stays as it is. `PUT /forms/:id/draft` */
  async saveDraft(formId: string, input: SaveFormDraftRequest): Promise<FormDraft> {
    return this.request<FormDraft>(`/forms/${seg(formId)}/draft`, { method: 'PUT', data: input });
  }

  /**
   * Publish the draft as the next version.
   *
   * `POST /forms/:id/publish`
   *
   * @param options - `requireResubmission`: whoever answered an earlier version has to answer again.
   */
  async publish(formId: string, options: { requireResubmission?: boolean } = {}): Promise<FormVersion> {
    return this.request<FormVersion>(`/forms/${seg(formId)}/publish`, { method: 'POST', data: options });
  }

  /** One version exactly as it was published. `GET /forms/:id/versions/:version` */
  async getVersion(formId: string, version: number): Promise<FormVersion> {
    return this.request<FormVersion>(`/forms/${seg(formId)}/versions/${version}`);
  }

  /**
   * Ask one order, attendee or person, and get their personal link. Cohost emails nobody: deliver the link yourself.
   * Sending again returns another link and does not ask twice.
   *
   * `POST /forms/:id/send`
   */
  async send(formId: string, input: { target: string; expiresAt?: string }): Promise<SendFormResult> {
    return this.request<SendFormResult>(`/forms/${seg(formId)}/send`, { method: 'POST', data: input });
  }

  /** Ask up to 100 orders, attendees or people at once, without links. `POST /forms/:id/ask` */
  async ask(formId: string, targets: string[]): Promise<AskFormResult> {
    return this.request<AskFormResult>(`/forms/${seg(formId)}/ask`, { method: 'POST', data: { targets } });
  }

  /** Who owes what, and who is done. `GET /forms/requirements` */
  async requirements(filters: FormRequirementFilters): Promise<FormRequirementsPage> {
    return this.request<FormRequirementsPage>('/forms/requirements', { query: { ...filters } });
  }

  /** Let one respondent off this form. `PUT /forms/:id/exemptions` */
  async exempt(formId: string, input: { subject: string; reason: string }): Promise<{ id: string }> {
    return this.request<{ id: string }>(`/forms/${seg(formId)}/exemptions`, { method: 'PUT', data: input });
  }

  /** `DELETE /forms/:id/exemptions/:exemptionId` */
  async removeExemption(formId: string, exemptionId: string): Promise<unknown> {
    return this.request(`/forms/${seg(formId)}/exemptions/${seg(exemptionId)}`, { method: 'DELETE' });
  }
}
