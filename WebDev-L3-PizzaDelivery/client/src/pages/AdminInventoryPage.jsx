import { useCallback, useEffect, useState } from 'react';
import {
  Boxes,
  Cheese,
  Droplets,
  Pencil,
  Plus,
  Salad,
  Save,
  TriangleAlert,
  Wheat,
  X,
} from 'lucide-react';
import api from '../api/api';

const CATEGORIES = [
  { value: 'base', label: 'Base', unit: 'piece', icon: Wheat },
  { value: 'sauce', label: 'Sauce', unit: 'ml', icon: Droplets },
  { value: 'cheese', label: 'Cheese', unit: 'gram', icon: Cheese },
  { value: 'vegetable', label: 'Vegetable', unit: 'piece', icon: Salad },
];

const categoryIcon = (category) =>
  CATEGORIES.find((entry) => entry.value === category)?.icon || Boxes;

const UNITS = ['piece', 'gram', 'ml'];

const defaultUnitFor = (category) =>
  CATEGORIES.find((entry) => entry.value === category)?.unit || 'piece';

const emptyForm = {
  category: 'base',
  name: '',
  price: '',
  stock: '',
  stockUnit: 'piece',
  lowStockThreshold: '10',
};

const formatPrice = (value) => `₹${Number(value).toLocaleString('en-IN')}`;

const AdminInventoryPage = () => {
  const [items, setItems] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deltas, setDeltas] = useState({});
  const [adjustingId, setAdjustingId] = useState('');

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const params = categoryFilter ? { category: categoryFilter } : {};
      const res = await api.get('/admin/inventory', { params });
      setItems(Array.isArray(res.data) ? res.data : []);
      setError('');
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not load inventory.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');
    try {
      await api.post('/admin/inventory', {
        category: form.category,
        name: form.name,
        price: form.price,
        stock: form.stock,
        stockUnit: form.stockUnit,
        lowStockThreshold: form.lowStockThreshold,
      });
      setNotice(`Added "${form.name}" to inventory.`);
      setForm(emptyForm);
      setShowCreate(false);
      await fetchItems();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not create the inventory item.');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setError('');
    setNotice('');
    try {
      await api.patch(`/admin/inventory/${editing._id}`, {
        category: editing.category,
        name: editing.name,
        price: editing.price,
        stock: editing.stock,
        stockUnit: editing.stockUnit,
        lowStockThreshold: editing.lowStockThreshold,
      });
      setNotice(`Updated "${editing.name}".`);
      setEditing(null);
      await fetchItems();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not update the inventory item.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAdjust = async (item) => {
    const delta = Number(deltas[item._id]);
    if (!Number.isFinite(delta) || delta === 0) {
      setError('Enter a non-zero stock adjustment.');
      return;
    }

    setAdjustingId(item._id);
    setError('');
    setNotice('');
    try {
      await api.patch(`/admin/inventory/${item._id}/stock`, { delta });
      setNotice(`Adjusted "${item.name}" stock by ${delta > 0 ? '+' : ''}${delta}.`);
      setDeltas((prev) => ({ ...prev, [item._id]: '' }));
      await fetchItems();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not adjust stock.');
    } finally {
      setAdjustingId('');
    }
  };

  const startEdit = (item) => {
    setEditing({
      _id: item._id,
      category: item.category,
      name: item.name,
      price: String(item.price),
      stock: String(item.stock),
      stockUnit: item.stockUnit,
      lowStockThreshold: String(item.lowStockThreshold ?? 10),
    });
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-extrabold text-charcoal">
            <Boxes className="h-7 w-7 text-primary" strokeWidth={1.8} aria-hidden="true" />
            Inventory
          </h1>
          <p className="text-muted mt-1">Manage ingredient stock, prices and low-stock thresholds.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="border border-border rounded-lg px-3 py-2 text-sm bg-white"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowCreate((value) => !value)}
            className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold text-sm px-5 py-2 rounded-full hover:bg-primary/90 transition-colors"
          >
            {showCreate ? (
              <>
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Close
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Add Item
              </>
            )}
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-4 mb-4">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-4">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-border rounded-2xl p-5 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-muted mb-1">Name</label>
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
              className="w-full border border-border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Category</label>
            <select
              value={form.category}
              onChange={(event) =>
                setForm({
                  ...form,
                  category: event.target.value,
                  stockUnit: defaultUnitFor(event.target.value),
                })
              }
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white"
            >
              {CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Price</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.price}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
              required
              className="w-full border border-border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Stock</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.stock}
              onChange={(event) => setForm({ ...form, stock: event.target.value })}
              required
              className="w-full border border-border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Unit</label>
            <select
              value={form.stockUnit}
              onChange={(event) => setForm({ ...form, stockUnit: event.target.value })}
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white"
            >
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Low stock at</label>
            <input
              type="number"
              min="0"
              step="1"
              value={form.lowStockThreshold}
              onChange={(event) => setForm({ ...form, lowStockThreshold: event.target.value })}
              className="w-full border border-border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="lg:col-span-2 bg-primary text-white font-semibold text-sm px-5 py-2 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-60"
          >
            {creating ? 'Adding...' : 'Add Item'}
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex flex-col items-center py-16">
          <div className="h-16 w-16 rounded-full border-4 border-border border-t-primary animate-spin" />
          <p className="text-muted mt-4">Loading inventory...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center bg-white border border-border rounded-2xl p-10 text-muted">
          No inventory items found.
        </div>
      ) : (
        <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-cream/60 text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Low at</th>
                  <th className="px-4 py-3">Adjust stock</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => {
                  const low = Number(item.stock) <= Number(item.lowStockThreshold);
                  const CategoryIcon = categoryIcon(item.category);
                  return (
                    <tr key={item._id} className="align-middle">
                      <td className="px-4 py-3 font-semibold text-charcoal">{item.name}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 capitalize text-muted">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                            <CategoryIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                          </span>
                          {item.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">{formatPrice(item.price)}</td>
                      <td className={`px-4 py-3 font-medium ${low ? 'text-red-600' : 'text-charcoal'}`}>
                        {item.stock} {item.stockUnit}
                        {low && (
                          <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold">
                            <TriangleAlert className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                            LOW
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted">{item.lowStockThreshold}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="1"
                            value={deltas[item._id] ?? ''}
                            onChange={(event) =>
                              setDeltas((prev) => ({ ...prev, [item._id]: event.target.value }))
                            }
                            placeholder="±"
                            className="w-20 border border-border rounded-lg px-2 py-1 text-sm"
                          />
                          <button
                            type="button"
                            disabled={adjustingId === item._id}
                            onClick={() => handleAdjust(item)}
                            className="bg-primary/10 text-primary text-xs font-semibold px-3 py-1.5 rounded-full hover:bg-primary hover:text-white transition-colors disabled:opacity-60"
                          >
                            Apply
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="inline-flex items-center gap-1 text-primary font-semibold text-xs hover:underline"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-charcoal">Edit {editing.name}</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-muted hover:text-charcoal"
                aria-label="Close"
              >
                <X className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-muted mb-1">Name</label>
                <input
                  value={editing.name}
                  onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                  required
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Category</label>
                <select
                  value={editing.category}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      category: event.target.value,
                      stockUnit: defaultUnitFor(event.target.value),
                    })
                  }
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {CATEGORIES.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Unit</label>
                <select
                  value={editing.stockUnit}
                  onChange={(event) => setEditing({ ...editing, stockUnit: event.target.value })}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Price</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editing.price}
                  onChange={(event) => setEditing({ ...editing, price: event.target.value })}
                  required
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Stock</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editing.stock}
                  onChange={(event) => setEditing({ ...editing, stock: event.target.value })}
                  required
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Low stock at</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={editing.lowStockThreshold}
                  onChange={(event) =>
                    setEditing({ ...editing, lowStockThreshold: event.target.value })
                  }
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-full border border-border text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 bg-primary text-white px-5 py-2 rounded-full text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                <Save className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminInventoryPage;
