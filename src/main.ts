/** Точка входа: шрифты локально, стили, монтирование. */

import '@fontsource-variable/mulish/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';

import './styles/base.css';
import './styles/components.css';
import './styles/title.css';
import './styles/acts.css';
import './styles/print.css';
import './styles/resume.css';

import { mount } from './app/shell';

const root = document.getElementById('app');
if (!root) throw new Error('Не найден #app');

mount(root);
