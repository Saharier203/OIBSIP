import { Link } from 'react-router-dom';
import { Pizza } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="bg-border text-sm text-muted py-6 border-t border-border">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <strong className="inline-flex items-center gap-2 text-charcoal">
              <Pizza className="h-5 w-5 text-primary" strokeWidth={1.8} aria-hidden="true" />
              Pizza Delivery
            </strong>
            <p className="mt-1">
              Premium pizzeria since 2026
            </p>
          </div>

          <nav className="flex flex-wrap gap-4">
            <Link to="/">Home</Link>
            <Link to="/menu">Menu</Link>
            <Link to="/build">Build a Pizza</Link>
            <Link to="/cart">Cart</Link>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </nav>
        </div>

        <div className="mt-4 text-center md:text-left">
          <p className="text-xs opacity-60">
            © 2026 Pizza Delivery. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;