import React, { useState, useEffect } from 'react';
import { departmentsApi } from '../../services/api';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import Button from '../../components/Button';
import { useToast } from '../../context/ToastContext';
import { HiBuildingOffice2, HiPlusCircle, HiXMark } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function DepartmentsManagement() {
  useDocumentTitle('Departments');
  const toast = useToast();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const fetchDepts = () => {
    setLoading(true);
    departmentsApi.list()
      .then((res) => {
        if (res.data.success) setDepartments(res.data.data);
      })
      .catch((err) => {
        setErrorMessage(err.response?.data?.message || 'Error loading departments.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDepts();
  }, []);

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    if (!deptName.trim()) {
      setErrorMessage('Department name cannot be empty.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const res = await departmentsApi.create({
        department_name: deptName.trim(),
        description: deptDesc.trim(),
      });

      if (res.data.success) {
        const msg = res.data.message || `Department "${deptName.trim()}" created successfully.`;
        setSuccessMessage(msg);
        toast.success(msg);
        setDeptName('');
        setDeptDesc('');
        setShowAddForm(false);
        fetchDepts();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to create department.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Departments</h1>
          <p className="text-muted mt-1">The divisions that handle complaints and field work.</p>
        </div>
        <Button
          variant="primary"
          icon={showAddForm ? HiXMark : HiPlusCircle}
          onClick={() => {
            setShowAddForm(!showAddForm);
            setErrorMessage('');
          }}
        >
          {showAddForm ? 'Close Form' : 'Add Department'}
        </Button>
      </div>

      {/* Inline Feedback Alerts */}
      {errorMessage && (
        <div role="alert" className="p-4 bg-signal-soft border border-signal-line rounded-control text-signal-ink text-sm flex items-center justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage('')} className="text-signal-ink hover:text-signal-ink font-bold ml-2">×</button>
        </div>
      )}
      {successMessage && (
        <div role="alert" className="p-4 bg-cleared-soft border border-cleared-line rounded-control text-cleared-ink text-sm flex items-center justify-between">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage('')} className="text-cleared-ink hover:text-cleared-ink font-bold ml-2">×</button>
        </div>
      )}

      {/* Add Department Form */}
      {showAddForm && (
        <div className="bg-panel border border-brand/20 rounded-panel p-6 transition">
          <h2 className="font-display text-base font-bold text-ink mb-4 flex items-center gap-2">
            <HiPlusCircle className="w-5 h-5 text-brand-ink" /> Create New Department
          </h2>
          <form onSubmit={handleCreateDepartment} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="dept-name">
                  Department Name <span className="text-signal-ink">*</span>
                </label>
                <input
                  id="dept-name"
                  type="text"
                  required
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="e.g. Parks & Recreation"
                  className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="dept-desc">
                  Description
                </label>
                <input
                  id="dept-desc"
                  type="text"
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
                  placeholder="Responsibilities and civic jurisdiction..."
                  className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowAddForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                Save Department
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Department Cards Grid */}
      {loading ? (
        <LoadingSkeleton count={3} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {departments.map((d) => (
            <div key={d.department_id} className="bg-panel border border-line rounded-panel p-6 space-y-4 hover:shadow-md transition">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-control bg-brand-soft text-brand-ink">
                  <HiBuildingOffice2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-ink">{d.department_name}</h3>
                  <span className="text-[11px] text-faint">ID #{d.department_id}</span>
                </div>
              </div>
              <p className="text-xs text-ink-soft leading-relaxed min-h-[3rem]">{d.description || 'No description provided.'}</p>
              <div className="pt-4 border-t border-line-soft grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <span className="font-bold text-ink block">{d.total_complaints || 0}</span>
                  <span className="text-faint text-[10px]">Total Cases</span>
                </div>
                <div>
                  <span className="font-bold text-cleared-ink block">{d.resolved_count || 0}</span>
                  <span className="text-faint text-[10px]">Resolved</span>
                </div>
                <div>
                  <span className="font-bold text-brand-ink block">{d.officer_count || 0}</span>
                  <span className="text-faint text-[10px]">Officers</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
