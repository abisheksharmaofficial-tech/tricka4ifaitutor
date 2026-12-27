import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installApiFetchInterceptor} from './utils/apiBase.ts';
import {installCodeChangeAutoRefresh} from './utils/autoRefresh.ts';

installApiFetchInterceptor();
installCodeChangeAutoRefresh();

createRoot(document.getElementById('root')!).render(<App />);
