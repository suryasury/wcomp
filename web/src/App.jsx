import React, { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";

import Dashboard from "./pages/Dashboard.jsx";
import Templates from "./pages/Templates.jsx";
import Settings from "./pages/Settings.jsx";
import Customers from "./pages/Customers.jsx";
import MessageLog from "./pages/MessageLog.jsx";

function NavigationMenu() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleNavigate = (event) => {
      const href = event.detail?.href || event.target?.getAttribute("href");
      if (href) {
        event.preventDefault();
        navigate(href);
      }
    };

    document.addEventListener("shopify:navigate", handleNavigate);
    return () => {
      document.removeEventListener("shopify:navigate", handleNavigate);
    };
  }, [navigate]);

  return (
    <ui-nav-menu>
      <a href="/" rel="home">Dashboard</a>
      <a href="/templates">Templates</a>
      <a href="/customers">Customers</a>
      <a href="/messages">Message Log</a>
      <a href="/settings">Settings</a>
    </ui-nav-menu>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <NavigationMenu />
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/templates" element={<Templates />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/messages" element={<MessageLog />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
