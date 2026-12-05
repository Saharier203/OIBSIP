import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ChefHat,
  House,
  LogIn,
  LogOut,
  Pizza,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  User,
  UserPlus,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

const navClass = ({ isActive }) =>
  `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors ${
    isActive ? 'bg-white/15 text-white' : 'text-white/90 hover:bg-white/10'
  }`;

const Header = () => {
  const { user, loading, logout } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className="bg-primary text-white shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5 text-xl font-bold">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15">
            <Pizza className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className="leading-tight">Pizza Delivery</span>
        </Link>

        <nav aria-label="Main navigation">
          <ul className="flex flex-wrap items-center justify-center gap-1 text-sm font-medium">
            <li>
              <NavLink to="/" className={navClass} end>
                <House className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Home
              </NavLink>
            </li>
            <li>
              <NavLink to="/menu" className={navClass}>
                <UtensilsCrossed className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Menu
              </NavLink>
            </li>
            <li>
              <NavLink to="/build" className={navClass}>
                <ChefHat className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Build
              </NavLink>
            </li>
            <li>
              <NavLink to="/cart" className={navClass}>
                <ShoppingCart className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Cart
                {count > 0 && (
                  <span
                    className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-accent text-charcoal text-xs font-bold"
                    aria-label={`${count} item${count === 1 ? '' : 's'} in cart`}
                  >
                    {count}
                  </span>
                )}
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          {loading ? null : user ? (
            <>
              <span className="inline-flex max-w-45 items-center gap-1.5 font-medium">
                <User className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">Hi, {user.name || user.email}</span>
              </span>
              {user.role === 'admin' ? (
                <Link
                  to="/admin/orders"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-white/10 transition-colors"
                >
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  Admin Panel
                </Link>
              ) : (
                <Link
                  to="/orders/my"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-white/10 transition-colors"
                >
                  <Receipt className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  My Orders
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 bg-white/20 px-3 py-1.5 rounded-full hover:bg-white/30 transition-colors"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full hover:bg-white/20 transition-colors"
              >
                <LogIn className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Login
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 bg-white text-primary font-semibold px-4 py-1.5 rounded-full hover:bg-white/90 transition-colors"
              >
                <UserPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
