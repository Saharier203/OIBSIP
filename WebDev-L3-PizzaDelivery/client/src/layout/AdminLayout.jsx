import { NavLink, Outlet } from 'react-router-dom';
import { Boxes, ClipboardList, ShieldCheck } from 'lucide-react';
import Header from '../components/Header';

const navClass = ({ isActive }) =>
  `inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
    isActive ? 'bg-primary text-white' : 'text-charcoal hover:bg-primary/10'
  }`;

const AdminLayout = () => {
  return (
    <div className="bg-cream min-h-screen">
      <Header />
      <div className="bg-white border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" strokeWidth={1.8} aria-hidden="true" />
            <span className="text-sm font-bold text-charcoal uppercase tracking-wide">
              Admin Panel
            </span>
          </div>
          <nav className="flex items-center gap-2" aria-label="Admin navigation">
            <NavLink to="/admin/orders" className={navClass}>
              <ClipboardList className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Orders
            </NavLink>
            <NavLink to="/admin/inventory" className={navClass}>
              <Boxes className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Inventory
            </NavLink>
          </nav>
        </div>
      </div>
      <main className="py-8 max-w-7xl mx-auto px-4">
        <Outlet />
      </main>
    </div>
  );
};

export default AdminLayout;
