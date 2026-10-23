import { useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate, Link, Outlet, useLocation } from 'react-router-dom'
import { Loader2, LogOut, KeyRound } from 'lucide-react'
import { OnboardingScreen } from './pages/OnboardingScreen'
import { EvaluationStepper } from './pages/EvaluationStepper'
import { SubmissionScreen } from './pages/SubmissionScreen'
import { AdminDashboard } from './pages/AdminDashboard'
import { CandidateDetail } from './pages/CandidateDetail'
import { LoginPage } from './pages/LoginPage'
import { ChangePasswordPage } from './pages/ChangePasswordPage'
import { UsersPage } from './pages/UsersPage'
import { CandidatesPage } from './pages/CandidatesPage'
import { InterviewersPage } from './pages/InterviewersPage'
import { SchedulesPage } from './pages/SchedulesPage'
import { Button } from '@/components/ui/button'
import { ROLE_LABEL, useAuthStore, type Role } from './store/useAuthStore'

const Spinner = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="w-8 h-8 animate-spin text-primary" />
  </div>
)

function AppBar() {
  const { user, logout } = useAuthStore()
  if (!user) return null
  const isStaff = user.role !== 'interviewer'
  return (
    <header className="sticky top-0 z-40 bg-white/70 backdrop-blur-md border-b border-white/80">
      <div className="max-w-7xl mx-auto px-4 h-12 flex items-center justify-between gap-4 text-sm">
        <nav className="flex items-center gap-4 font-medium text-slate-600 overflow-x-auto">
          {!isStaff && <Link to="/" className="hover:text-primary">Form Wawancara</Link>}
          {isStaff && <Link to="/admin" className="hover:text-primary">Dashboard</Link>}
          {isStaff && <Link to="/admin/schedules" className="hover:text-primary">Jadwal</Link>}
          {user.role === 'super_admin' && (
            <>
              <Link to="/admin/candidates" className="hover:text-primary">Kandidat</Link>
              <Link to="/admin/interviewers" className="hover:text-primary">Interviewer</Link>
              <Link to="/admin/users" className="hover:text-primary">Akun</Link>
            </>
          )}
        </nav>
        <div className="flex items-center gap-3">
          <span className="text-slate-600 hidden sm:inline">
            {user.name} <span className="text-xs text-slate-400">· {ROLE_LABEL[user.role]}</span>
          </span>
          <Button asChild variant="ghost" size="sm" aria-label="Ganti password">
            <Link to="/account/password"><KeyRound className="w-4 h-4" /></Link>
          </Button>
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOut className="w-4 h-4 mr-1" /> Keluar
          </Button>
        </div>
      </div>
    </header>
  )
}

// Wajib login; user yang belum mengganti password sementara diarahkan ke halaman ganti password.
function RequireAuth({ roles }: { roles?: Role[] }) {
  const { status, user } = useAuthStore()
  const location = useLocation()

  if (status === 'loading') return <Spinner />
  if (!user) return <Navigate to="/login" replace />
  if (user.mustChangePassword && location.pathname !== '/account/password') return <Navigate to="/account/password" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />

  return (
    <>
      <AppBar />
      <Outlet />
    </>
  )
}

function Home() {
  const role = useAuthStore((s) => s.user?.role)
  return role === 'interviewer' ? <OnboardingScreen /> : <Navigate to="/admin" replace />
}

function App() {
  const fetchMe = useAuthStore((s) => s.fetchMe)
  useEffect(() => {
    fetchMe()
  }, [fetchMe])

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/" element={<Home />} />
          <Route path="/evaluate" element={<EvaluationStepper />} />
          <Route path="/submission" element={<SubmissionScreen />} />
          <Route path="/account/password" element={<ChangePasswordPage />} />
        </Route>

        <Route element={<RequireAuth roles={['admin', 'super_admin']} />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/detail/:id" element={<CandidateDetail />} />
          <Route path="/admin/schedules" element={<SchedulesPage />} />
        </Route>

        <Route element={<RequireAuth roles={['super_admin']} />}>
          <Route path="/admin/users" element={<UsersPage />} />
          <Route path="/admin/candidates" element={<CandidatesPage />} />
          <Route path="/admin/interviewers" element={<InterviewersPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  )
}

export default App
