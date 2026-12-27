import '@fontsource-variable/fira-code/index.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import '@fontsource-variable/source-code-pro/index.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './features/shell/App';

const root = document.querySelector('#root');
if (root) createRoot(root).render(<App />);
