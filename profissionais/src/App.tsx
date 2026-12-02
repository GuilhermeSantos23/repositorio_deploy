import { useEffect, useState } from 'react';
import { ConfigProvider, theme } from 'antd';
import AppRoutes from './routes/AppRoutes';

function readStoredDarkMode(): boolean {
  try {
    return window.localStorage.getItem('vacmais:darkMode') === 'true';
  } catch {
    return false;
  }
}

function readStoredBrightness(): number {
  try {
    const raw = window.localStorage.getItem('vacmais:brightness');
    const parsed = raw ? Number(raw) : 100;
    return Number.isFinite(parsed) ? parsed : 100;
  } catch {
    return 100;
  }
}

function App() {
  const [darkMode, setDarkMode] = useState(readStoredDarkMode);

  useEffect(() => {
    function syncTheme() {
      const nextDark = readStoredDarkMode();
      const nextBrightness = readStoredBrightness();
      setDarkMode(nextDark);
      document.documentElement.classList.toggle('dark', nextDark);
      document.body.style.filter = nextBrightness === 100 ? '' : `brightness(${nextBrightness}%)`;
    }

    syncTheme();
    window.addEventListener('vacmais:theme-change', syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('vacmais:theme-change', syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);

  return (
    <ConfigProvider
      theme={{
        algorithm: darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
      }}
    >
      <AppRoutes />
    </ConfigProvider>
  );
}

export default App;
