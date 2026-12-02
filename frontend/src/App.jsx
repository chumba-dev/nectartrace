import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import ScrollToTop from './components/ScrollToTop';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import RegisterRoleSelector from './pages/RegisterRoleSelector';
import Marketplace from './pages/Marketplace';
import Verify from './pages/Verify';
import Dashboard from './pages/Dashboard';
import ProtectedRoute from './components/ProtectedRoute';
import ListingDetail from './pages/ListingDetail';
import Orders from './pages/Orders';
import NotFound from './pages/NotFound';
import Admin from './pages/Admin';
import VerifyEmail from './pages/VerifyEmail';
import Notifications from './pages/Notifications';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/register" element={<RegisterRoleSelector />} />
          <Route
            path="/register/buyer"
            element={<Register accountType="BUYER" />}
          />
          <Route
            path="/register/cooperative"
            element={<Register accountType="COOPERATIVE_STAFF" />}
          />
          <Route
            path="/register/farmer"
            element={<Register accountType="FARMER" />}
          />
          <Route
            path="/register/consumer"
            element={<Register accountType="CONSUMER" />}
          />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/listings/:id" element={<ListingDetail />} />
          <Route path="*" element={<NotFound />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['COOPERATIVE_STAFF']}>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute
                allowedRoles={['BUYER', 'COOPERATIVE_STAFF', 'ADMIN']}
              >
                <Orders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <Admin />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <Notifications />
              </ProtectedRoute>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
