import { Gauge, ListOrdered } from 'lucide-react';
import DriverDashboard from './pages/driver/DriverDashboard';
import DriverStops from './pages/driver/DriverStops';
import DriverTrips from './pages/driver/DriverTrips';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Bus, History, LayoutDashboard, Route as RouteIcon, UserCircle } from 'lucide-react';
import { ROLE_HOME, useAuth } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicRoute from './routes/PublicRoute';
import DashboardLayout from './layouts/DashboardLayout';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Placeholder from './pages/Placeholder';
import StudentDashboard from './pages/student/StudentDashboard';
import StudentRoute from './pages/student/StudentRoute';
import StudentTrips from './pages/student/StudentTrips';
import StudentProfile from './pages/student/StudentProfile';
import { FullPageSpinner } from './components/Spinner';
import AdminOverview from './pages/admin/AdminOverview';
import { LayoutDashboard as Overview } from 'lucide-react';
import { UserSquare2 } from 'lucide-react';
import AdminBuses from './pages/admin/AdminBuses';
import AdminDrivers from './pages/admin/AdminDrivers';
import { MapPin, Users } from 'lucide-react';
import AdminStudents from './pages/admin/AdminStudents';
import AdminStops from './pages/admin/AdminStops';
import { BarChart3, Siren } from 'lucide-react';
import AdminRoutes from './pages/admin/AdminRoutes';
import AdminAlerts from './pages/admin/AdminAlerts';
import AdminReports from './pages/admin/AdminReports';
import AdminTrips from './pages/admin/AdminTrips';
import { Clock } from 'lucide-react';
import ManagerDelayed from './pages/manager/ManagerDelayed';

const STUDENT_NAV = [
  { to: '/student', label: 'Track my bus', icon: LayoutDashboard, end: true },
  { to: '/student/route', label: 'Route and stops', icon: RouteIcon },
  { to: '/student/trips', label: 'Trip history', icon: History },
  { to: '/student/profile', label: 'My profile', icon: UserCircle },
];
const DRIVER_NAV = [
  { to: '/driver', label: 'Driver console', icon: Gauge, end: true },
  { to: '/driver/stops', label: 'Assigned stops', icon: ListOrdered },
  { to: '/driver/trips', label: 'My trips', icon: History },
];
const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/buses', label: 'Buses', icon: Bus },
  { to: '/admin/drivers', label: 'Drivers', icon: UserSquare2 },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/routes', label: 'Routes', icon: RouteIcon },
  { to: '/admin/stops', label: 'Stops', icon: MapPin },
  { to: '/admin/trips', label: 'Trip history', icon: History },
  { to: '/admin/alerts', label: 'Alerts', icon: Siren },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
];
const MANAGER_NAV = [
  { to: '/manager', label: 'Live fleet', icon: LayoutDashboard, end: true },
  { to: '/manager/delayed', label: 'Delay monitor', icon: Clock },
  { to: '/manager/buses', label: 'Buses', icon: Bus },
  { to: '/manager/drivers', label: 'Drivers', icon: UserSquare2 },
  { to: '/manager/routes', label: 'Route performance', icon: RouteIcon },
  { to: '/manager/trips', label: 'Trip history', icon: History },
  { to: '/manager/alerts', label: 'Alerts', icon: Siren },
  { to: '/manager/reports', label: 'Reports', icon: BarChart3 },
];

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  return <Navigate to={user ? ROLE_HOME[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />

        <Route element={<PublicRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute roles={['STUDENT']} />}>
          <Route path="/student" element={<DashboardLayout nav={STUDENT_NAV} />}>
            <Route index element={<StudentDashboard />} />
            <Route path="route" element={<StudentRoute />} />
            <Route path="trips" element={<StudentTrips />} />
            <Route path="profile" element={<StudentProfile />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute roles={['DRIVER']} />}>
          <Route path="/driver" element={<DashboardLayout nav={DRIVER_NAV} />}>
            <Route index element={<DriverDashboard />} />
            <Route path="stops" element={<DriverStops />} />
            <Route path="trips" element={<DriverTrips />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute roles={['ADMIN']} />}>
          <Route path="/admin" element={<DashboardLayout nav={ADMIN_NAV} />}>
            <Route index element={<AdminOverview />} />
            <Route path="buses" element={<AdminBuses />} />
            <Route path="drivers" element={<AdminDrivers />} />
            <Route path="students" element={<AdminStudents />} />
            <Route path="stops" element={<AdminStops />} />
            <Route path="routes" element={<AdminRoutes />} />
            <Route path="trips" element={<AdminTrips />} />
            <Route path="alerts" element={<AdminAlerts />} />
            <Route path="reports" element={<AdminReports />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute roles={['MANAGER']} />}>
          <Route path="/manager" element={<DashboardLayout nav={MANAGER_NAV} />}>
            <Route index element={<AdminOverview base="/manager" title="Live fleet" />} />
            <Route path="delayed" element={<ManagerDelayed />} />
            <Route path="buses" element={<AdminBuses readOnly />} />
            <Route path="drivers" element={<AdminDrivers readOnly />} />
            <Route path="routes" element={<AdminRoutes readOnly />} />
            <Route path="trips" element={<AdminTrips />} />
            <Route path="alerts" element={<AdminAlerts readOnly />} />
            <Route path="reports" element={<AdminReports />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}