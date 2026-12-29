import { act, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CohostForm } from '../CohostForm';

const TOKEN = `cfl_${'a'.repeat(43)}`;
const OTHER = `cfl_${'b'.repeat(43)}`;
const frameOf = (container: HTMLElement) => container.querySelector('iframe') as HTMLIFrameElement;
const post = (frame: HTMLIFrameElement, data: unknown, overrides: Partial<MessageEventInit> = {}) =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', { data, origin: 'https://cohost.vip', source: frame.contentWindow, ...overrides })
    );
  });

describe('<CohostForm>', () => {
  it('opens the respondent page with the token in the fragment', () => {
    const { container } = render(<CohostForm token={TOKEN} locale="es" />);
    expect(frameOf(container).src).toBe(`https://cohost.vip/respond?locale=es#${TOKEN}`);
    expect(frameOf(container).getAttribute('allow')).toBe('camera');
  });

  it('shows nothing without a token, and explains a wrong one', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, rerender } = render(<CohostForm token={null} />);
    expect(frameOf(container)).toBeNull();
    expect(log).not.toHaveBeenCalled();
    rerender(<CohostForm token="my-api-token" />);
    expect(frameOf(container)).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  it('loads again when the token changes', () => {
    const { container, rerender } = render(<CohostForm token={TOKEN} />);
    const first = frameOf(container);
    rerender(<CohostForm token={OTHER} />);
    expect(frameOf(container)).not.toBe(first);
    expect(frameOf(container).src).toContain(OTHER);
  });

  it('follows the height of the form, up to a limit', () => {
    const { container } = render(<CohostForm token={TOKEN} />);
    post(frameOf(container), { source: 'cohost-forms', type: 'resize', height: 812.4 });
    expect(frameOf(container).style.height).toBe('813px');
    post(frameOf(container), { source: 'cohost-forms', type: 'resize', height: 1e9 });
    expect(frameOf(container).style.height).toBe('20000px');
  });

  it('reports a submission to the latest callback', () => {
    const [stale, latest] = [vi.fn(), vi.fn()];
    const { container, rerender } = render(<CohostForm token={TOKEN} onSubmitted={stale} />);
    rerender(<CohostForm token={TOKEN} onSubmitted={latest} />);
    post(frameOf(container), { source: 'cohost-forms', type: 'submitted', formId: 'f1', submissionId: 's1', status: 'complete' });
    expect(latest).toHaveBeenCalledWith({ formId: 'f1', submissionId: 's1', status: 'complete' });
    expect(stale).not.toHaveBeenCalled();
  });

  it('ignores messages from anywhere else', () => {
    const onSubmitted = vi.fn();
    const { container } = render(<CohostForm token={TOKEN} onSubmitted={onSubmitted} />);
    const data = { source: 'cohost-forms', type: 'submitted', formId: 'f1', submissionId: 's1', status: 'complete' };
    post(frameOf(container), data, { origin: 'https://evil.example' });
    post(frameOf(container), data, { source: window });
    post(frameOf(container), { ...data, source: 'something-else' });
    expect(onSubmitted).not.toHaveBeenCalled();
  });
});
