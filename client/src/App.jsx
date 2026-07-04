import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import { useAuth } from './auth/AuthContext';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import OrderNew from './pages/OrderNew';
import OrdersBrowse from './pages/OrdersBrowse';
import OrdersMine from './pages/OrdersMine';
import OrderDetail from './pages/OrderDetail';
import BidsMine from './pages/BidsMine';
import Wallet from './pages/Wallet';
import Profile from './pages/Profile';
import ProfileEdit from './pages/ProfileEdit';
import HelpersBrowse from './pages/HelpersBrowse';
import NearbyHelpers from './pages/NearbyHelpers';
import Search from './pages/Search';
import Notifications from './pages/Notifications';
import NotificationsBell from './components/NotificationsBell';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import ChatBell from './components/ChatBell';
import ChatInbox from './pages/ChatInbox';
import ChatThread from './pages/ChatThread';
import { AdminAuthProvider } from './admin/AdminAuthContext';
import AdminRequireAuth from './admin/AdminRequireAuth';
import AdminLayout from './admin/AdminLayout';
import AdminLogin from './pages/admin/AdminLogin';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminCategories from './pages/admin/AdminCategories';
import AdminSkills from './pages/admin/AdminSkills';
import AdminSettings from './pages/admin/AdminSettings';
import AdminUsers from './pages/admin/AdminUsers';
import AdminOrders from './pages/admin/AdminOrders';

function NavBar() {
  const { user, logout, loading } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);

  // Admin pages render their own sidebar/shell — suppress the consumer nav.
  if (location.pathname.startsWith('/admin')) return null;

  // On non-Home pages, the nav is always solid. On Home, it goes solid after scroll.
  const isHome = location.pathname === '/';
  useEffect(() => {
    if (!isHome) { setScrolled(true); return; }
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  return (
    <nav className={`navbar navbar-expand-lg navbar-dark fixed-top mainNav ${scrolled ? 'scrolled' : 'bg-transparent'}`}>
      <div className="container-fluid">
        <Link to="/" className="navbar-brand text-light companyName fontInter">HELPO</Link>

        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#navbarTogglerDemo"
          aria-controls="navbarTogglerDemo"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>

        <div className="collapse navbar-collapse" id="navbarTogglerDemo">
          <ul className="navbar-nav me-auto mb-2 mb-lg-0"></ul>

          <ul className="navbar-nav ml-auto d-flex menuBar align-items-lg-center">
            <li className="nav-item">
              <Link to="/" className="nav-link menuBarLink fontInter">Home</Link>
            </li>
            <li className="nav-item">
              <Link to="/orders" className="nav-link menuBarLink fontInter">Browse</Link>
            </li>
            <li className="nav-item">
              <Link to="/helpers" className="nav-link menuBarLink fontInter">Helpers</Link>
            </li>
            <li className="nav-item">
              <Link to="/nearby" className="nav-link menuBarLink fontInter">Nearby</Link>
            </li>
            <li className="nav-item">
              <a href="/#about" className="nav-link menuBarLink fontInter">About</a>
            </li>

            {!loading && user ? (
              <li className="nav-item">
                <ul className="afterLoginItemCont">
                  <li className="nav-item">
                    <Link to="/wallet" className="nav-link fontInter" title="Wallet">
                      <i className="bi bi-wallet2"></i>
                    </Link>
                  </li>
                  <li className="nav-item">
                    <ChatBell />
                  </li>
                  <li className="nav-item">
                    <NotificationsBell />
                  </li>
                  <li className="nav-item userProfileIcon">
                    <Dropdown align="end">
                      <Dropdown.Toggle as="a" className="nav-link fontInter" style={{ cursor: 'pointer' }} bsPrefix="x">
                        <i className="bi bi-person-circle text-light"></i>
                      </Dropdown.Toggle>
                      <Dropdown.Menu className="p-2">
                        <Dropdown.Header>{user.name}</Dropdown.Header>
                        <Dropdown.Divider />
                        <Dropdown.Item as={Link} to="/orders/mine" className="userProfileDropdownItem">
                          <i className="bi bi-window-sidebar"></i> Dashboard
                        </Dropdown.Item>
                        <Dropdown.Item as={Link} to="/orders" className="userProfileDropdownItem">
                          <i className="bi bi-search"></i> Browse orders
                        </Dropdown.Item>
                        <Dropdown.Item as={Link} to="/helpers" className="userProfileDropdownItem">
                          <i className="bi bi-people"></i> Find helpers
                        </Dropdown.Item>
                        <Dropdown.Item as={Link} to="/nearby" className="userProfileDropdownItem">
                          <i className="bi bi-geo-alt"></i> Helpers near me
                        </Dropdown.Item>
                        <Dropdown.Item as={Link} to="/orders/new" className="userProfileDropdownItem">
                          <i className="bi bi-plus-square"></i> Post a request
                        </Dropdown.Item>
                        <Dropdown.Item as={Link} to="/bids/mine" className="userProfileDropdownItem">
                          <i className="bi bi-list-check"></i> My bids
                        </Dropdown.Item>
                        <Dropdown.Item as={Link} to="/wallet" className="userProfileDropdownItem">
                          <i className="bi bi-wallet2"></i> Wallet
                        </Dropdown.Item>
                        <Dropdown.Divider />
                        <Dropdown.Item as={Link} to={`/users/${user.id}`} className="userProfileDropdownItem">
                          <i className="bi bi-person"></i> View profile
                        </Dropdown.Item>
                        <Dropdown.Item as={Link} to="/profile/edit" className="userProfileDropdownItem">
                          <i className="bi bi-pencil-square"></i> Edit profile
                        </Dropdown.Item>
                        <Dropdown.Divider />
                        <Dropdown.Item onClick={logout} className="userProfileDropdownItem">
                          <i className="bi bi-box-arrow-right"></i> Logout
                        </Dropdown.Item>
                      </Dropdown.Menu>
                    </Dropdown>
                  </li>
                </ul>
              </li>
            ) : !loading ? (
              <>
                <li className="nav-item">
                  <Link to="/login" className="nav-link menuBarLink fontInter">Login</Link>
                </li>
                <li className="nav-item">
                  <Link to="/register" className="btn menuBarLink fontInter signUpBtnNav blackBtn">
                    Sign Up
                  </Link>
                </li>
              </>
            ) : null}
          </ul>
        </div>
      </div>
    </nav>
  );
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="page-container"><p className="text-muted">Loading…</p></div>;
  if (!user) {
    return (
      <div className="page-container">
        <div className="empty-card">
          <h3>Login required</h3>
          <p>Please <Link to="/login">log in</Link> to view this page.</p>
        </div>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <AdminAuthProvider>
      <div className="container-fluid p-0 mainDiv">
        <NavBar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Public browsing — anyone can search */}
          <Route path="/orders" element={<OrdersBrowse />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/helpers" element={<HelpersBrowse />} />
          <Route path="/nearby" element={<NearbyHelpers />} />
          <Route path="/search" element={<Search />} />
          <Route path="/users/:id" element={<Profile />} />
          {/* Auth required */}
          <Route path="/orders/new" element={<RequireAuth><OrderNew /></RequireAuth>} />
          <Route path="/orders/mine" element={<RequireAuth><OrdersMine /></RequireAuth>} />
          <Route path="/bids/mine" element={<RequireAuth><BidsMine /></RequireAuth>} />
          <Route path="/wallet" element={<RequireAuth><Wallet /></RequireAuth>} />
          <Route path="/profile/edit" element={<RequireAuth><ProfileEdit /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
          <Route path="/messages" element={<RequireAuth><ChatInbox /></RequireAuth>} />
          <Route path="/messages/:id" element={<RequireAuth><ChatThread /></RequireAuth>} />

          {/* Admin — totally separate auth, no consumer navbar */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminRequireAuth><AdminLayout /></AdminRequireAuth>}>
            <Route index element={<AdminDashboard />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="skills" element={<AdminSkills />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="orders" element={<AdminOrders />} />
          </Route>
        </Routes>
      </div>
    </AdminAuthProvider>
  );
}
