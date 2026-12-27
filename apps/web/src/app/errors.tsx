import { Component, type ReactNode } from 'react';
import { api } from '../shared/api.ts';
import { useI18n } from '../shared/i18n/index.tsx';
import { Empty } from '../shared/ui/feedback.tsx';

let left = 5; // for each time the page is opened, so a loop of errors does not flood the server
export function reportError(error: unknown): void {
  if (left-- <= 0) return;
  const { message, stack } = error instanceof Error ? error : { message: String(error), stack: '' };
  void api.post('/browser-errors', { message: message.slice(0, 500), stack: (stack ?? '').slice(0, 4000), page: location.pathname.slice(0, 200) }).catch(() => {});
}
window.addEventListener('error', (e) => { if (e.error) reportError(e.error); });
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

/** Shows a way back instead of a white page when a screen breaks. */
export class ErrorScreen extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  override componentDidCatch(error: unknown) { reportError(error); }
  override render() { return this.state.broken ? <Broken /> : this.props.children; }
}
function Broken() {
  const { t } = useI18n();
  return <Empty text={t.common.broken}><button className="primary" onClick={() => location.reload()}>{t.common.reload}</button><a className="button" href="/">{t.common.goHome}</a></Empty>;
}
