import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { CareDirectory } from './care-directory.jsx';
import { PublicFooter, ServicePage, ServicesPage } from './care-services.jsx';
import { AdminDashboard, ProviderDashboard } from './dashboards.jsx';
import { Home } from './home.jsx';
import { FavoritesProvider } from './favorites.jsx';
import { BookingForm, PatientBookings, PublicProfile } from './patient.jsx';
import { SavedProviders } from './provider-cards.jsx';
import { ProviderIntro } from './provider-intro.jsx';
import { AuthPage, Header, RequireRole, SessionProvider } from './session.jsx';
import { Back } from './ui.jsx';
import './styles.css';
import './discovery.css';
import './workflows.css';

function App() {
  const location = useLocation();
  const publicPage = /^\/(?:find-care|for-providers|services(?:\/[^/]+)?|providers\/[^/]+)?\/?$/.test(location.pathname);
  useEffect(() => {
    if (location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);
  return <SessionProvider><FavoritesProvider>
    <a className="skip-link" href="#content">Skip to content</a>
    {!/^\/providers\/[^/]+\/book$/.test(location.pathname) && <Header />}
    <div id="content" tabIndex="-1">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/find-care" element={<CareDirectory />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/services/:serviceId" element={<ServicePage />} />
        <Route path="/for-providers" element={<ProviderIntro />} />
        <Route path="/providers/:id" element={<PublicProfile />} />
        <Route path="/providers/:id/book" element={<RequireRole role="patient"><BookingForm /></RequireRole>} />
        <Route path="/login" element={<AuthPage key="login" />} />
        <Route path="/signup" element={<AuthPage key="signup" register />} />
        <Route path="/bookings" element={<RequireRole role="patient"><PatientBookings created={location.state?.created} /></RequireRole>} />
        <Route path="/saved" element={<RequireRole role="patient"><SavedProviders /></RequireRole>} />
        <Route path="/provider" element={<RequireRole role="provider"><ProviderDashboard /></RequireRole>} />
        <Route path="/admin" element={<RequireRole role="admin"><AdminDashboard /></RequireRole>} />
        <Route path="*" element={<main className="container page"><h1>Page unavailable</h1><Back /></main>} />
      </Routes>
      {publicPage && <PublicFooter />}
    </div>
  </FavoritesProvider></SessionProvider>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
