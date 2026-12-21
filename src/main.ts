import './ui/style.css';
import { App, setApp } from './app';
import { watchForUpdates } from './ui/update';

const root = document.getElementById('app')!;
const app = new App(root);
setApp(app);
(window as unknown as { __its: unknown }).__its = app.devHandle();
document.getElementById('boot')?.remove();
watchForUpdates();
