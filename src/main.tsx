import '@fontsource-variable/fira-code/index.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import '@fontsource-variable/source-code-pro/index.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './features/shell/App';
import { Button } from './ui/controls';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { t } from './ui/strings';

const root = document.querySelector('#root');
const crashed = (
  <main className="grid h-full place-content-center justify-items-center gap-3 p-6 text-center">
    <p role="alert" className="max-w-sm">
      {t.crashed}
    </p>
    <Button onClick={() => location.reload()}>{t.reload}</Button>
  </main>
);
if (root) {
  createRoot(root).render(
    <ErrorBoundary fallback={crashed}>
      <App />
    </ErrorBoundary>,
  );
}
