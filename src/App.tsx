import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { ThemeProvider } from './contexts/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import { SIGNUP_ALLOWED } from './lib/signup';

// The public site is gone: everything it advertised is either shipped inside
// the app or was never built, so the only unauthenticated screens left are the
// ones the account flow needs. `/` goes straight to the sign-in form. Signup
// exists only when SIGNUP_ALLOWED=true; otherwise /signup is a 404.
const Signup = SIGNUP_ALLOWED ? lazy(() => import('./pages/Signup')) : null;
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));

// The frame of every signed-in page; lazy so the sign-in screens do without it.
const AppShell = lazy(() => import('./components/layout/AppShell'));

// Platform screens that read endpoints the backend actually serves:
// /api/{status,costs,audit,skills,schedules,conversations,integrations,chat}.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const CompanyHome = lazy(() => import('./pages/company/CompanyHome'));
const Chat = lazy(() => import('./pages/Chat'));
const Tasks = lazy(() => import('./pages/Tasks'));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage'));
// Lazy like the page it guards: it brings the voice translations, which the entry does without.
const AdminRoute = lazy(() => import('./components/AdminRoute'));
const AppSettingsPage = lazy(() => import('./pages/settings/AppSettingsPage'));

const TelephonyHome = lazy(() => import('./pages/telephony/TelephonyHome'));

// Voice — live in-call approvals, mounted at root because the owner is rarely
// on the Voice page when the agent asks and the callee is on hold (S11 §6.5).
import VoiceApprovalHost from './components/voice/VoiceApprovalHost';
import { ROUTES as VOICE_ROUTES, TELEPHONY_STATIC_PATHS } from './pages/telephony/_lib/routes';
const OwnerLoginPage = lazy(() => import('./pages/telephony/OwnerLoginPage'));

/** Call reports already sent link to LEGACY_THREAD; they land on the thread's page. */
function OldThreadLink() {
  const { threadId = '' } = useParams();
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: VOICE_ROUTES.THREAD(threadId), search, hash }} replace />;
}

function App() {
  return (
    <ThemeProvider>
      <Router>
        <div className="App">
          <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-gray-400" />}>
          <Routes>
            {/* Auth screens — no layout wrapper; signup (when enabled) is login's twin */}
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<Login />} />
            {Signup && <Route path="/signup" element={<Signup />} />}
            <Route path="/forgot-password" element={<ForgotPassword />} />

            {/* Owner login (FE1): creates the session, so it lives outside ProtectedRoute */}
            <Route path={VOICE_ROUTES.LOGIN} element={<OwnerLoginPage />} />
            {/* The telephony "Assistant" entry used to re-mount Chat here; old links land on Chat itself. */}
            <Route path="/telephony/assistant" element={<Navigate to="/chat" replace />} />
            <Route path={VOICE_ROUTES.LEGACY_THREAD} element={<OldThreadLink />} />

            {/* Signed-in pages: one gate and one frame around all of them */}
            <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
              <Route path="/dashboard" element={<Dashboard />} />
              {/* Company Brain — driven by /api/integrations, /api/chat/message and /api/storage */}
              {(['', '/memory', '/documents', '/sync'] as const).map((sub) => (
                <Route key={sub} path={`/company-brain${sub}`} element={<CompanyHome />} />
              ))}
              <Route path="/chat" element={<Chat />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/integrations" element={<IntegrationsPage />} />
              {/* Application settings: admins only; AdminRoute waits for the admin flag. */}
              <Route path="/settings" element={<AdminRoute><AppSettingsPage /></AdminRoute>} />
              {/* Telephony / owner app — static paths come from _lib/routes.ts (FE0) */}
              {TELEPHONY_STATIC_PATHS.map((path) => (
                <Route key={path} path={path} element={<TelephonyHome />} />
              ))}
              <Route path="/telephony/calls/:callSid" element={<TelephonyHome />} />
              <Route path="/telephony/threads/:threadId" element={<TelephonyHome />} />
            </Route>

            {/* 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          <Toaster />
          <VoiceApprovalHost />
        </div>
      </Router>
    </ThemeProvider>
  );
}

export default App;
