import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAdminAuth } from './AdminAuthContext';

const NAV = [
  { to: '/admin',            label: 'Dashboard',  icon: 'speedometer2', end: true },
  { to: '/admin/categories', label: 'Categories', icon: 'tags' },
  { to: '/admin/skills',     label: 'Skills',     icon: 'lightning-charge' },
  { to: '/admin/settings',   label: 'Settings',   icon: 'gear' },
  { to: '/admin/users',      label: 'Users',      icon: 'people' },
  { to: '/admin/orders',     label: 'Orders',     icon: 'receipt' },
];

export default function AdminLayout() {
  const { admin, logout } = useAdminAuth();
  const navigate = useNavigate();

  function onLogout() {
    logout();
    navigate('/admin/login', { replace: true });
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link to="/admin" className="admin-brand">
          <span className="fontInter">HELPO</span>
          <span className="admin-brand-pill">admin</span>
        </Link>
        <nav className="admin-nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `admin-nav-link ${isActive ? 'active' : ''}`}
            >
              <i className={`bi bi-${item.icon}`}></i> {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="admin-sidebar-foot">
          <div className="admin-user">
            <div className="admin-user-name">{admin?.name}</div>
            <div className="admin-user-email">{admin?.email}</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline-light w-100" onClick={onLogout}>
            <i className="bi bi-box-arrow-right"></i> Sign out
          </button>
        </div>
      </aside>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}
