import React, { useState, useEffect } from 'react';
import { categoriesApi, departmentsApi } from '../../services/api';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';
import { HiPlusCircle, HiPencilSquare, HiCheck, HiXMark } from 'react-icons/hi2';

export default function CategoriesManagement() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Inline editing state
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    category_name: '',
    category_group: 'Infrastructure',
    description: '',
    default_department_id: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Add category modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [deactivatingCategory, setDeactivatingCategory] = useState(null);
  const [catName, setCatName] = useState('');
  const [catGroup, setCatGroup] = useState('Infrastructure');
  const [catDesc, setCatDesc] = useState('');
  const [defaultDept, setDefaultDept] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [addError, setAddError] = useState('');

  const fetchCats = () => {
    setLoading(true);
    categoriesApi.list()
      .then((res) => {
        if (res.data.success) setCategories(res.data.data);
      })
      .catch((err) => {
        setErrorMessage(err.response?.data?.message || 'Error retrieving categories.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCats();
    departmentsApi.list().then((res) => {
      if (res.data.success) {
        setDepartments(res.data.data);
        if (res.data.data.length > 0) setDefaultDept(res.data.data[0].department_id);
      }
    });
  }, []);

  const handleStartEdit = (category) => {
    setEditingId(category.category_id);
    setEditForm({
      category_name: category.category_name,
      category_group: category.category_group,
      description: category.description || '',
      default_department_id: category.default_department_id || '',
    });
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditForm({
      category_name: '',
      category_group: 'Infrastructure',
      description: '',
      default_department_id: '',
    });
  };

  const handleSaveEdit = async (categoryId) => {
    if (!editForm.category_name.trim()) {
      setErrorMessage('Category name cannot be empty.');
      return;
    }

    setSavingEdit(true);
    setErrorMessage('');
    const previousCategories = [...categories];

    // Optimistic UI update
    const selectedDept = departments.find(
      (d) => String(d.department_id) === String(editForm.default_department_id)
    );
    setCategories((prev) =>
      prev.map((c) =>
        c.category_id === categoryId
          ? {
              ...c,
              category_name: editForm.category_name.trim(),
              category_group: editForm.category_group,
              description: editForm.description.trim(),
              default_department_id: editForm.default_department_id || null,
              department_name: selectedDept ? selectedDept.department_name : c.department_name,
            }
          : c
      )
    );

    try {
      const res = await categoriesApi.update(categoryId, {
        category_name: editForm.category_name.trim(),
        category_group: editForm.category_group,
        description: editForm.description.trim(),
        default_department_id: editForm.default_department_id || null,
      });

      if (res.data.success) {
        setSuccessMessage(`Category updated successfully.`);
        toast.success(`Category "${editForm.category_name}" updated successfully.`);
        setEditingId(null);
        if (res.data.data) {
          setCategories((prev) =>
            prev.map((c) => (c.category_id === categoryId ? { ...c, ...res.data.data } : c))
          );
        }
      }
    } catch (err) {
      // Revert optimistic update
      setCategories(previousCategories);
      const msg = err.response?.data?.message || 'Failed to update category.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = (category) => {
    if (category.is_active) {
      setDeactivatingCategory(category);
    } else {
      executeToggleStatus(category);
    }
  };

  const executeToggleStatus = async (category) => {
    const categoryId = category.category_id;
    const previousCategories = [...categories];
    const newStatus = !category.is_active;

    setErrorMessage('');
    setSuccessMessage('');

    // Optimistic UI update
    setCategories((prev) =>
      prev.map((c) =>
        c.category_id === categoryId ? { ...c, is_active: newStatus } : c
      )
    );

    try {
      const res = await categoriesApi.toggleStatus(categoryId);
      if (res.data.success) {
        const msg = res.data.message || `Category status updated successfully.`;
        setSuccessMessage(msg);
        toast.success(msg);
        if (res.data.data) {
          setCategories((prev) =>
            prev.map((c) => (c.category_id === categoryId ? { ...c, ...res.data.data } : c))
          );
        }
      }
    } catch (err) {
      // Revert optimistic update
      setCategories(previousCategories);
      const msg = err.response?.data?.message || 'Failed to toggle category status.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setDeactivatingCategory(null);
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) {
      setAddError('Category name cannot be empty.');
      return;
    }
    setSubmitting(true);
    setAddError('');
    try {
      const res = await categoriesApi.create({
        category_name: catName.trim(),
        category_group: catGroup,
        description: catDesc.trim(),
        default_department_id: defaultDept || null,
      });
      if (res.data.success) {
        setShowAddModal(false);
        setCatName('');
        setCatDesc('');
        const msg = `Category "${res.data.data.category_name}" added successfully.`;
        setSuccessMessage(msg);
        toast.success(msg);
        fetchCats();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Error creating category.';
      setAddError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Complaint Categories</h1>
          <p className="text-xs text-gray-500 mt-1">Manage municipal civic problem categories, groups, and SLAs.</p>
        </div>
        <Button variant="primary" icon={HiPlusCircle} onClick={() => setShowAddModal(true)}>
          Add New Category
        </Button>
      </div>

      {/* Inline Feedback Alerts */}
      {errorMessage && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-sm flex items-center justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage('')} className="text-rose-500 hover:text-rose-800 font-bold ml-2">×</button>
        </div>
      )}
      {successMessage && (
        <div role="alert" className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-sm flex items-center justify-between">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage('')} className="text-emerald-500 hover:text-emerald-900 font-bold ml-2">×</button>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-6"><LoadingSkeleton type="table" count={7} /></div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">ID</th>
                    <th className="px-4 py-3 text-left">Category Name</th>
                    <th className="px-4 py-3 text-left">Group</th>
                    <th className="px-4 py-3 text-left">Default Department</th>
                    <th className="px-4 py-3 text-left">Description</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Filed Cases</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {categories.map((c) => {
                    const isEditing = editingId === c.category_id;
                    return (
                      <tr key={c.category_id} className={`transition ${isEditing ? 'bg-amber-50/40' : 'hover:bg-gray-50/60'}`}>
                        <td className="px-4 py-3 font-semibold text-gray-900">#{c.category_id}</td>
                        
                        {/* Category Name */}
                        <td className="px-4 py-3 font-medium text-gray-800">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editForm.category_name}
                              onChange={(e) => setEditForm({ ...editForm, category_name: e.target.value })}
                              className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-civic focus:outline-none w-full"
                            />
                          ) : (
                            c.category_name
                          )}
                        </td>

                        {/* Group */}
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <select
                              value={editForm.category_group}
                              onChange={(e) => setEditForm({ ...editForm, category_group: e.target.value })}
                              className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-civic focus:outline-none bg-white"
                            >
                              <option value="Infrastructure">Infrastructure</option>
                              <option value="Water and Drainage">Water and Drainage</option>
                              <option value="Waste Management">Waste Management</option>
                              <option value="Electricity and Lighting">Electricity and Lighting</option>
                              <option value="Environment">Environment</option>
                              <option value="Public Safety and Other">Public Safety and Other</option>
                            </select>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold uppercase bg-gray-100 text-gray-700">
                              {c.category_group}
                            </span>
                          )}
                        </td>

                        {/* Department */}
                        <td className="px-4 py-3 text-xs text-civic font-semibold">
                          {isEditing ? (
                            <select
                              value={editForm.default_department_id}
                              onChange={(e) => setEditForm({ ...editForm, default_department_id: e.target.value })}
                              className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-civic focus:outline-none bg-white"
                            >
                              <option value="">None</option>
                              {departments.map((d) => (
                                <option key={d.department_id} value={d.department_id}>
                                  {d.department_name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            c.department_name || 'None'
                          )}
                        </td>

                        {/* Description */}
                        <td className="px-4 py-3 text-xs text-gray-500 max-w-xs">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editForm.description}
                              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                              className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-civic focus:outline-none w-full"
                            />
                          ) : (
                            <span className="truncate block" title={c.description}>{c.description || '—'}</span>
                          )}
                        </td>

                        {/* Status Toggle Switch with StatusBadge styling */}
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(c)}
                            title={`Click to ${c.is_active ? 'deactivate' : 'activate'}`}
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border cursor-pointer transition hover:opacity-80 ${
                              c.is_active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5 opacity-75"></span>
                            {c.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </td>

                        {/* Filed Cases */}
                        <td className="px-4 py-3 text-right font-bold text-gray-900">
                          {c.complaint_count || 0}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleSaveEdit(c.category_id)}
                                disabled={savingEdit}
                                className="px-2.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded flex items-center gap-1 shadow-sm transition disabled:opacity-50"
                              >
                                <HiCheck className="w-3.5 h-3.5" /> Save
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                disabled={savingEdit}
                                className="px-2 py-1 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded flex items-center gap-1 transition"
                              >
                                <HiXMark className="w-3.5 h-3.5" /> Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleStartEdit(c)}
                              className="px-2.5 py-1 text-xs font-medium text-gray-600 hover:text-civic hover:bg-civic-pale rounded border border-gray-200 inline-flex items-center gap-1 transition"
                            >
                              <HiPencilSquare className="w-3.5 h-3.5" /> Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card / List View */}
            <div className="block md:hidden divide-y divide-gray-100">
              {categories.map((c) => {
                const isEditing = editingId === c.category_id;
                return (
                  <div key={c.category_id} className={`p-4 space-y-3 transition ${isEditing ? 'bg-amber-50/30' : 'hover:bg-gray-50/60'}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-500">#{c.category_id}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(c)}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer ${
                            c.is_active
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current mr-1 opacity-75"></span>
                          {c.is_active ? 'Active' : 'Inactive'}
                        </button>
                        <span className="text-xs font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">
                          {c.complaint_count || 0} cases
                        </span>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <div>
                          <label className="text-[10px] uppercase font-bold text-gray-500">Name</label>
                          <input
                            type="text"
                            value={editForm.category_name}
                            onChange={(e) => setEditForm({ ...editForm, category_name: e.target.value })}
                            className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-civic w-full"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] uppercase font-bold text-gray-500">Group</label>
                            <select
                              value={editForm.category_group}
                              onChange={(e) => setEditForm({ ...editForm, category_group: e.target.value })}
                              className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-civic w-full bg-white"
                            >
                              <option value="Infrastructure">Infrastructure</option>
                              <option value="Water and Drainage">Water and Drainage</option>
                              <option value="Waste Management">Waste Management</option>
                              <option value="Electricity and Lighting">Electricity and Lighting</option>
                              <option value="Environment">Environment</option>
                              <option value="Public Safety and Other">Public Safety and Other</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] uppercase font-bold text-gray-500">Department</label>
                            <select
                              value={editForm.default_department_id}
                              onChange={(e) => setEditForm({ ...editForm, default_department_id: e.target.value })}
                              className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-civic w-full bg-white"
                            >
                              <option value="">None</option>
                              {departments.map((d) => (
                                <option key={d.department_id} value={d.department_id}>
                                  {d.department_name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] uppercase font-bold text-gray-500">Description</label>
                          <input
                            type="text"
                            value={editForm.description}
                            onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                            className="px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-civic w-full"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            onClick={() => handleSaveEdit(c.category_id)}
                            disabled={savingEdit}
                            className="px-3 py-1 text-xs font-semibold bg-emerald-600 text-white rounded flex items-center gap-1 shadow-sm"
                          >
                            <HiCheck className="w-3.5 h-3.5" /> Save
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            disabled={savingEdit}
                            className="px-2.5 py-1 text-xs bg-gray-100 text-gray-700 rounded flex items-center gap-1"
                          >
                            <HiXMark className="w-3.5 h-3.5" /> Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-sm text-gray-900">{c.category_name}</h3>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-gray-100 text-gray-700">
                                {c.category_group}
                              </span>
                              <span className="text-xs text-civic font-medium">
                                Dept: {c.department_name || 'None'}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleStartEdit(c)}
                            className="px-2 py-1 text-xs font-medium text-gray-600 hover:text-civic hover:bg-civic-pale rounded border border-gray-200 inline-flex items-center gap-1"
                          >
                            <HiPencilSquare className="w-3.5 h-3.5" /> Edit
                          </button>
                        </div>
                        <p className="text-xs text-gray-500 leading-relaxed">{c.description || 'No description provided.'}</p>
                      </>
                    )}
                  </div>
                );
              })}
              {categories.length === 0 && (
                <div className="p-6 text-center text-xs text-gray-400">No categories found.</div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <Modal isOpen={true} onClose={() => setShowAddModal(false)} title="Add Civic Category">
          <form onSubmit={handleAddCategory} className="space-y-4">
            {addError && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded text-xs">
                {addError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="cat-name">
                Category Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="cat-name"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Broken Road Sign"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="cat-group">
                Category Group
              </label>
              <select
                id="cat-group"
                value={catGroup}
                onChange={(e) => setCatGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic bg-white"
              >
                <option value="Infrastructure">Infrastructure</option>
                <option value="Water and Drainage">Water and Drainage</option>
                <option value="Waste Management">Waste Management</option>
                <option value="Electricity and Lighting">Electricity and Lighting</option>
                <option value="Environment">Environment</option>
                <option value="Public Safety and Other">Public Safety and Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="cat-dept">
                Default Department
              </label>
              <select
                id="cat-dept"
                value={defaultDept}
                onChange={(e) => setDefaultDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic bg-white"
              >
                <option value="">None</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>{d.department_name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="cat-desc">
                Description
              </label>
              <textarea
                id="cat-desc"
                rows={2}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Scope and description of problem..."
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowAddModal(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={submitting}>Save Category</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Category Deactivation Confirmation Modal */}
      {deactivatingCategory && (
        <Modal
          isOpen={true}
          onClose={() => setDeactivatingCategory(null)}
          title="Confirm Category Deactivation"
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs">
              <p className="font-semibold text-sm">
                Deactivate {deactivatingCategory.category_name}? Citizens won't be able to file new complaints in this category.
              </p>
              <p className="mt-1 text-amber-800">
                Existing complaints in this category will remain accessible for resolution and historical analytics.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeactivatingCategory(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => executeToggleStatus(deactivatingCategory)}
              >
                Deactivate
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
