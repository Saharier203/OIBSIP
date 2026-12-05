import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChefHat, ShoppingCart, Zap } from 'lucide-react';
import api from '../api/api';
import { useCart } from '../context/CartContext';
import ProductImage from '../components/ProductImage';
import { getPizzaImage } from '../utils/productImages';

const EMPTY_CATALOG = {
  bases: [],
  sauces: [],
  cheeses: [],
  vegetables: [],
  pizzas: [],
};

const FILTERS = [
  { value: 'all', label: 'All Pizzas' },
  { value: 'veg', label: 'Veg' },
  { value: 'non-veg', label: 'Non-Veg' },
];

const formatPrice = (value) => `₹${Number(value).toLocaleString('en-IN')}`;

const MenuPage = () => {
  const [catalog, setCatalog] = useState(EMPTY_CATALOG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [addedKey, setAddedKey] = useState('');
  const { count, subtotal, addItem } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const res = await api.get('/catalog');
        if (active) setCatalog({ ...EMPTY_CATALOG, ...res.data });
      } catch (err) {
        console.error('Catalog fetch error:', err);
        if (active) setError('Could not load the menu. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const pizzas = useMemo(() => {
    const allPizzas = catalog.pizzas || [];
    if (filter === 'all') return allPizzas;
    return allPizzas.filter((pizza) => pizza.category === filter);
  }, [catalog.pizzas, filter]);

  const hasVeg = (catalog.pizzas || []).some((pizza) => pizza.category === 'veg');
  const hasNonVeg = (catalog.pizzas || []).some((pizza) => pizza.category === 'non-veg');

  const toCartItem = (pizza) => ({
    itemType: 'pizza',
    itemId: pizza._id,
    name: pizza.name,
    price: pizza.price,
    category: pizza.category,
  });

  const handleAdd = (pizza) => {
    addItem(toCartItem(pizza));
    setAddedKey(`pizza:${pizza._id}`);
    window.setTimeout(() => setAddedKey(''), 1200);
  };

  const handleBuy = (pizza) => {
    addItem(toCartItem(pizza));
    navigate('/cart');
  };

  return (
    <div className="bg-cream min-h-screen pb-24">
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-extrabold text-charcoal mb-2">Our Menu</h1>
          <p className="text-muted max-w-xl mx-auto">
            Hot, freshly baked pizzas made to order. Pick a favourite or create your own from
            scratch.
          </p>
        </div>

        <div className="bg-charcoal text-white rounded-2xl p-6 md:p-8 mb-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <span className="inline-block bg-accent/20 text-accent font-semibold text-xs px-3 py-1 rounded-full mb-2">
              Make it yours
            </span>
            <h2 className="text-2xl font-extrabold">Build Your Own Pizza</h2>
            <p className="text-sm text-white/70 mt-1 max-w-xl">
              Choose a base, sauce, cheese and fresh vegetables in four simple steps.
            </p>
          </div>
          <Link
            to="/build"
            className="inline-flex shrink-0 items-center justify-center gap-2 bg-accent text-charcoal font-bold px-6 py-2.5 rounded-full hover:bg-accent/90 transition-colors text-center"
          >
            <ChefHat className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            Start Building
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
          {FILTERS.map((entry) => {
            if (entry.value === 'veg' && !hasVeg) return null;
            if (entry.value === 'non-veg' && !hasNonVeg) return null;
            return (
              <button
                key={entry.value}
                type="button"
                onClick={() => setFilter(entry.value)}
                className={`px-5 py-2 rounded-full text-sm font-semibold transition-colors ${
                  filter === entry.value
                    ? 'bg-primary text-white shadow-lg shadow-primary/30'
                    : 'bg-white text-charcoal border border-border hover:border-primary'
                }`}
              >
                {entry.label}
              </button>
            );
          })}
        </div>

        {loading && (
          <div className="flex flex-col items-center py-16">
            <div className="h-16 w-16 rounded-full border-4 border-border border-t-primary animate-spin" />
            <p className="text-muted mt-4">Loading menu...</p>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-center max-w-lg mx-auto">
            {error}
          </div>
        )}

        {!loading && !error && pizzas.length === 0 && (
          <div className="text-center bg-white border border-border rounded-2xl p-10 text-muted">
            {filter === 'all'
              ? 'No pizzas are available right now.'
              : `No ${filter === 'veg' ? 'veg' : 'non-veg'} pizzas are available right now.`}
          </div>
        )}

        {!loading && !error && pizzas.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {pizzas.map((pizza) => {
              const isVeg = pizza.category === 'veg';
              const key = `pizza:${pizza._id}`;
              return (
                <article
                  key={pizza._id}
                  className="group bg-white rounded-2xl overflow-hidden border border-border shadow-sm hover:shadow-lg transition-shadow flex flex-col"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-cream">
                    <ProductImage
                      src={getPizzaImage(pizza)}
                      alt={`${pizza.name} pizza`}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                      iconClassName="h-12 w-12"
                    />
                    <span
                      className={`absolute top-3 left-3 text-xs font-semibold px-3 py-1 rounded-full ${
                        isVeg ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {isVeg ? 'Veg' : 'Non-Veg'}
                    </span>
                  </div>
                  <div className="p-5 flex flex-col flex-1">
                    <h3 className="text-lg font-bold text-charcoal">{pizza.name}</h3>
                    <p className="text-sm text-muted mt-1 flex-1">
                      {pizza.description || 'Freshly baked signature recipe.'}
                    </p>
                    <p className="text-xs text-green-700 mt-2">Made fresh to order</p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xl font-extrabold text-primary">
                        {formatPrice(pizza.price)}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAdd(pizza)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold px-4 py-2 rounded-full transition-colors ${
                            addedKey === key
                              ? 'bg-green-600 text-white'
                              : 'bg-primary text-white hover:bg-primary/90'
                          }`}
                        >
                          {addedKey === key ? (
                            <>
                              <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                              Added
                            </>
                          ) : (
                            <>
                              <ShoppingCart className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                              Add to Cart
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBuy(pizza)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap bg-accent text-charcoal text-sm font-semibold px-4 py-2 rounded-full hover:bg-accent/90 transition-colors"
                        >
                          <Zap className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                          Buy
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {count > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-charcoal text-white shadow-2xl">
          <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm">
              <ShoppingCart className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
              <span className="font-semibold">
                {count} item{count === 1 ? '' : 's'}
              </span>
              <span className="mx-1 opacity-60">•</span>
              <span className="font-bold text-accent">{formatPrice(subtotal)}</span>
            </div>
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 bg-primary text-white font-semibold text-sm px-5 py-2 rounded-full hover:bg-primary/90 transition-colors"
            >
              View Cart
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default MenuPage;
