'use client';

/**
 * `<CohostForm>`: a Cohost form on your own page.
 *
 * It embeds Cohost's own form page for one personal link, so files, signatures and signing videos go straight to Cohost
 * and what is completed here is certified. Answers never reach your page. It needs no provider and no API token.
 *
 *   <CohostForm token={link.token} onSubmitted={({ status }) => setDone(status === 'complete')} />
 */
import * as React from 'react';
import { useEffect, useRef, useState } from 'react';

const DEFAULT_ORIGIN = 'https://cohost.vip';
const TOKEN = /^cfl_[\w-]{20,100}$/;
const MAX_HEIGHT = 20_000;

/** What {@link CohostFormProps.onSubmitted} receives. */
export interface CohostFormSubmitted {
  formId: string;
  submissionId: string;
  /** `in_review` when you review answers before they count. */
  status: 'in_review' | 'complete';
}

export interface CohostFormProps {
  /** The `cfl_...` token of a personal link. Nothing is shown until there is one. */
  token: string | null | undefined;
  /** One form was sent. A link can open several, so this can be called more than once. */
  onSubmitted?: (submission: CohostFormSubmitted) => void;
  /** Language, such as `es`. Defaults to the respondent's own. */
  locale?: string;
  /** Read out by screen readers. Defaults to `Form`. */
  title?: string;
  /** Cohost's address. Change it only for development. Defaults to `https://cohost.vip`. */
  baseUrl?: string;
  className?: string;
  /** Applied to the frame. Its height follows the form unless you set one. */
  style?: React.CSSProperties;
}

export function CohostForm(props: CohostFormProps) {
  const { token, locale, baseUrl = DEFAULT_ORIGIN } = props;
  const valid = !!token && TOKEN.test(token);

  useEffect(() => {
    if (token && !valid) console.error('<CohostForm> needs the token of a form link, which starts with cfl_');
  }, [token, valid]);

  if (!valid) return null;
  const origin = new URL(baseUrl).origin;
  const query = locale ? `?locale=${encodeURIComponent(locale)}` : '';
  // In the fragment, so the token is not sent to a server or kept in its logs.
  const src = `${origin}/respond${query}#${token}`;
  // Changing only the fragment would not load the frame again, so each address gets its own frame.
  return <FormFrame key={src} src={src} origin={origin} {...props} />;
}

function FormFrame({ src, origin, title = 'Form', className, style, onSubmitted }: CohostFormProps & { src: string; origin: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(320);
  const submitted = useRef(onSubmitted);
  submitted.current = onSubmitted;

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const frame = frameRef.current;
      const data = event.data;
      if (!frame || event.origin !== origin || event.source !== frame.contentWindow) return;
      if (data?.source !== 'cohost-forms') return;
      if (data.type === 'resize' && data.height > 0) {
        setHeight(Math.min(Math.ceil(data.height), MAX_HEIGHT));
      } else if (data.type === 'focus') {
        // The frame is as tall as the form, so only this page can scroll to the field.
        const top = frame.getBoundingClientRect().top + Number(data.top);
        if (top < 0 || top > window.innerHeight - 80) window.scrollBy({ top: top - 80, behavior: 'smooth' });
      } else if (data.type === 'submitted') {
        submitted.current?.({ formId: data.formId, submissionId: data.submissionId, status: data.status });
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [origin]);

  return (
    <iframe
      ref={frameRef}
      src={src}
      title={title}
      // For a signing video. The browser still asks the person, and only when they start it.
      allow="camera"
      className={className}
      style={{ display: 'block', width: '100%', height, border: 0, background: 'transparent', colorScheme: 'normal', ...style }}
    />
  );
}
