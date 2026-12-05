import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cheese,
  Droplets,
  RefreshCw,
  Salad,
  ShoppingCart,
  Wheat,
} from 'lucide-react';
import api from '../api/api';
import { useCart } from '../context/CartContext';

const EMPTY_CATALOG = {
  bases: [],
  sauces: [],
  cheeses: [],
  vegetables: [],
  pizzas: [],
};

const STEPS = [
  {
    key: 'bases',
    title: 'Choose a Base',
    icon: Wheat,
    hint: 'Pick one base for your pizza.',
  },
  {
    key: 'sauces',
    title: 'Pick a Sauce',
    icon: Droplets,
    hint: 'Choose the sauce you love most.',
  },
  {
    key: 'cheeses',
    title: 'Add Cheese',
    icon: Cheese,
    hint: 'Select one cheese to melt on top.',
  },
  {
    key: 'vegetables',
    title: 'Load Vegetables',
    icon: Salad,
    hint: 'Choose as many fresh vegetables as you like.',
  },
];

const formatPrice = (value) => `₹${Number(value).toLocaleString('en-IN')}`;

const BuilderPage = () => {
  const [catalog, setCatalog] = useState(EMPTY_CATALOG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [selection, setSelection] = useState({
    bases: null,
    sauces: null,
    cheeses: null,
    vegetables: [],
  });
  const [added, setAdded] = useState(false);
  const { addItem } = useCart();

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const res = await api.get('/catalog');
        if (active) setCatalog({ ...EMPTY_CATALOG, ...res.data });
      } catch (err) {
        console.error('Catalog fetch error:', err);
        if (active) setError('Could not load the pizza ingredients. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const currentStep = STEPS[step];
  const CurrentStepIcon = currentStep.icon;
  const options = catalog[currentStep.key] || [];
  const isMultiSelect = currentStep.key === 'vegetables';

  const isSelected = (item) => {
    if (isMultiSelect) {
      return selection.vegetables.some((entry) => entry._id === item._id);
    }
    return selection[currentStep.key]?._id === item._id;
  };

  const handleSelect = (item) => {
    if (Number(item.stock) < 1) return;
    setAdded(false);
    setError('');

    if (isMultiSelect) {
      setSelection((prev) => {
        const exists = prev.vegetables.some((entry) => entry._id === item._id);
        return {
          ...prev,
          vegetables: exists
            ? prev.vegetables.filter((entry) => entry._id !== item._id)
            : [...prev.vegetables, item],
        };
      });
      return;
    }

    setSelection((prev) => ({ ...prev, [currentStep.key]: item }));
  };

  const selectedItems = [
    selection.bases,
    selection.sauces,
    selection.cheeses,
    ...selection.vegetables,
  ].filter(Boolean);

  const total = selectedItems.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const requiredComplete = Boolean(selection.bases && selection.sauces && selection.cheeses);
  const canContinue = isMultiSelect ? true : Boolean(selection[currentStep.key]);

  const handleAddToCart = () => {
    if (!requiredComplete) {
      setError('Please choose a base, a sauce and a cheese before adding your pizza.');
      return;
    }
    if (selectedItems.some((item) => Number(item.stock) < 1)) {
      setError('One or more selected ingredients are out of stock. Please change your selection.');
      return;
    }

    for (const item of selectedItems) {
      addItem(
        {
          itemType: 'ingredient',
          itemId: item._id,
          name: item.name,
          price: item.price,
          category: item.category,
          stockUnit: item.stockUnit,
          stock: item.stock,
        },
        1
      );
    }

    setError('');
    setAdded(true);
  };

  const renderSummaryRow = (label, items) => {
    const list = Array.isArray(items) ? items : items ? [items] : [];
    return (
      <div className="flex items-start justify-between gap-3 py-2 border-b border-border last:border-0">
        <span className="text-sm font-medium text-charcoal">{label}</span>
        <span className="text-right text-sm">
          {list.length === 0 ? (
            <span className="text-muted">Not selected</span>
          ) : (
            list.map((item) => (
              <span key={item._id} className="block text-charcoal">
                {item.name}
                <span className="text-muted"> · {formatPrice(item.price)}</span>
              </span>
            ))
          )}
        </span>
      </div>
    );
  };

  return (
    <div className="bg-cream min-h-screen">
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="text-center mb-8">
          <span className="inline-block bg-primary/10 text-primary font-semibold text-sm px-4 py-1.5 rounded-full mb-4">
            Four simple steps
          </span>
          <h1 className="text-3xl md:text-4xl font-extrabold text-charcoal mb-2">
            Build Your Pizza
          </h1>
          <p className="text-muted max-w-xl mx-auto">
            Choose a base, sauce, cheese and fresh vegetables. We will add each selection to your
            cart so you can review everything before checkout.
          </p>
        </div>

        {loading && (
          <div className="flex flex-col items-center py-16">
            <div className="h-16 w-16 rounded-full border-4 border-border border-t-primary animate-spin" />
            <p className="text-muted mt-4">Loading ingredients...</p>
          </div>
        )}

        {error && !loading && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-center max-w-lg mx-auto mb-6">
            {error}
          </div>
        )}

        {!loading && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-8">
              {STEPS.map((entry, index) => {
                const active = index === step;
                const done = index < step;
                const StepIcon = entry.icon;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => setStep(index)}
                    aria-current={active ? 'step' : undefined}
                    className={`rounded-xl border px-3 py-3 text-left transition-colors ${
                      active
                        ? 'border-primary bg-primary text-white shadow-lg shadow-primary/20'
                        : done
                        ? 'border-primary/40 bg-primary/5 text-charcoal'
                        : 'border-border bg-white text-muted hover:border-primary/40'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                      <span
                        className={`h-6 w-6 rounded-full flex items-center justify-center text-xs ${
                          active ? 'bg-white text-primary' : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="hidden sm:inline">Step {index + 1}</span>
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                      <StepIcon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                      {entry.title}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid lg:grid-cols-3 gap-8">
              <section className="lg:col-span-2 bg-white border border-border rounded-2xl p-5 md:p-6">
                <div className="flex items-start justify-between gap-3 mb-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-xl font-bold text-charcoal">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <CurrentStepIcon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      {currentStep.title}
                    </h2>
                    <p className="text-sm text-muted mt-1">{currentStep.hint}</p>
                  </div>
                  <span className="text-xs text-muted whitespace-nowrap">
                    {options.length} option{options.length === 1 ? '' : 's'}
                  </span>
                </div>

                {options.length === 0 ? (
                  <p className="text-sm text-muted py-10 text-center">
                    Nothing is available in this section right now.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {options.map((item) => {
                      const outOfStock = Number(item.stock) < 1;
                      const selected = isSelected(item);
                      return (
                        <button
                          key={item._id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleSelect(item)}
                          className={`text-left rounded-xl border p-4 transition-all ${
                            outOfStock
                              ? 'border-border bg-cream/50 opacity-70 cursor-not-allowed'
                              : selected
                              ? 'border-primary bg-primary/5 ring-2 ring-primary/30'
                              : 'border-border bg-white hover:border-primary/50 hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-charcoal">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                  selected
                                    ? 'bg-primary text-white'
                                    : 'bg-primary/10 text-primary'
                                }`}
                              >
                                <CurrentStepIcon
                                  className="h-4 w-4"
                                  strokeWidth={1.8}
                                  aria-hidden="true"
                                />
                              </span>
                              {item.name}
                            </span>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                selected
                                  ? 'border-primary bg-primary text-white'
                                  : 'border-border text-transparent'
                              }`}
                              aria-hidden="true"
                            >
                              <Check className="h-3 w-3" strokeWidth={2.5} />
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-sm">
                            <span className="text-primary font-bold">
                              {formatPrice(item.price)}
                            </span>
                            <span
                              className={`text-xs ${outOfStock ? 'text-red-600' : 'text-muted'}`}
                            >
                              {outOfStock
                                ? 'Out of stock'
                                : `${item.stock} ${item.stockUnit || 'unit'} available`}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 mt-6 pt-5 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setStep((value) => Math.max(0, value - 1))}
                    disabled={step === 0}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full border border-border text-sm font-semibold text-charcoal disabled:opacity-50"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    Back
                  </button>

                  {step < STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setStep((value) => Math.min(STEPS.length - 1, value + 1))}
                      disabled={!canContinue}
                      className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold text-sm px-6 py-2 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      Next
                      <ArrowRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAddToCart}
                      disabled={!requiredComplete}
                      className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold text-sm px-6 py-2 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      <ShoppingCart className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                      Add Pizza to Cart
                    </button>
                  )}
                </div>
              </section>

              <aside className="bg-white border border-border rounded-2xl p-5 h-fit lg:sticky lg:top-24">
                <h2 className="text-lg font-bold text-charcoal mb-1">Your Pizza</h2>
                <p className="text-xs text-muted mb-3">
                  Each selected ingredient is added as a cart item.
                </p>

                <div className="text-sm">
                  {renderSummaryRow('Base', selection.bases)}
                  {renderSummaryRow('Sauce', selection.sauces)}
                  {renderSummaryRow('Cheese', selection.cheeses)}
                  {renderSummaryRow('Vegetables', selection.vegetables)}
                </div>

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-border">
                  <span className="font-bold text-charcoal">Total</span>
                  <span className="text-xl font-extrabold text-primary">{formatPrice(total)}</span>
                </div>

                {added ? (
                  <div className="mt-4 bg-green-50 border border-green-200 rounded-xl p-4 text-center">
                    <p className="text-sm text-green-800 font-semibold mb-3">
                      Your custom pizza was added to the cart.
                    </p>
                    <div className="flex flex-col gap-2">
                      <Link
                        to="/cart"
                        className="inline-flex items-center justify-center gap-1.5 bg-primary text-white font-semibold text-sm px-4 py-2 rounded-full hover:bg-primary/90 transition-colors"
                      >
                        <ShoppingCart className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                        View Cart
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setSelection({
                            bases: null,
                            sauces: null,
                            cheeses: null,
                            vegetables: [],
                          });
                          setStep(0);
                          setAdded(false);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 text-primary font-semibold text-sm hover:underline"
                      >
                        <RefreshCw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                        Build another pizza
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={!requiredComplete}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 bg-primary text-white font-semibold text-sm py-2.5 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-50"
                  >
                    <ShoppingCart className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    Add Pizza to Cart
                  </button>
                )}

                {!requiredComplete && (
                  <p className="text-xs text-muted mt-3">
                    Base, sauce and cheese are required. Vegetables are optional.
                  </p>
                )}

                <Link
                  to="/menu"
                  className="mt-4 flex items-center justify-center gap-1.5 text-center text-sm text-muted hover:text-primary"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  Back to signature pizzas
                </Link>
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default BuilderPage;
