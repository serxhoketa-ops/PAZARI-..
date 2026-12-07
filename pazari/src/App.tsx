import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useApp, useSession } from './store/store';
import Login from './pages/Login';
import Admin from './pages/admin/Admin';
import ShopShell from './pages/shop/ShopShell';
import PublicPage from './pages/Public';

export default function App() {
  const db = useApp();
  const session = useSession();
  void db;

  return (
    <HashRouter>
      <Routes>
        <Route path="/hyr" element={<Login />} />
        <Route path="/faqja/:shopId" element={<PublicPage />} />
        <Route
          path="/admin/*"
          element={session?.role === 'admin' ? <Admin /> : <Navigate to="/hyr" replace />}
        />
        <Route
          path="/*"
          element={session?.role === 'shop' ? <ShopShell /> : session?.role === 'admin' ? <Navigate to="/admin" replace /> : <Navigate to="/hyr" replace />}
        />
      </Routes>
    </HashRouter>
  );
}
