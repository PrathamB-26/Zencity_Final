import React, { useState, useEffect } from 'react';
import { departmentsApi } from '../../services/api';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import Button from '../../components/Button';
import { useToast } from '../../context/ToastContext';
import { HiBuildingOffice2, HiPlusCircle, HiXMark } from 'react-icons/hi2';

export default function DepartmentsManagement() {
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
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Municipal Departments</h1>
          <p className="text-xs text-gray-500 mt-1">Operational divisions handling civic complaints and field operations</p>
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

      {/* Add Department Form */}
      {showAddForm && (
        <div className="bg-white border border-civic/20 rounded-xl p-6 shadow-sm transition">
          <h2 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
            <HiPlusCircle className="w-5 h-5 text-civic" /> Create New Department
          </h2>
          <form onSubmit={handleCreateDepartment} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="dept-name">
                  Department Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="dept-name"
                  type="text"
                  required
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="e.g. Parks & Recreation"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="dept-desc">
                  Description
                </label>
                <input
                  id="dept-desc"
                  type="text"
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
                  placeholder="Responsibilities and civic jurisdiction..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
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
            <div key={d.department_id} className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4 hover:shadow-md transition">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-civic-pale text-civic-dark">
                  <HiBuildingOffice2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-gray-900">{d.department_name}</h3>
                  <span className="text-[11px] text-gray-400">ID #{d.department_id}</span>
                </div>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed min-h-[3rem]">{d.description || 'No description provided.'}</p>
              <div className="pt-4 border-t border-gray-100 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <span className="font-bold text-gray-900 block">{d.total_complaints || 0}</span>
                  <span className="text-gray-400 text-[10px]">Total Cases</span>
                </div>
                <div>
                  <span className="font-bold text-emerald-600 block">{d.resolved_count || 0}</span>
                  <span className="text-gray-400 text-[10px]">Resolved</span>
                </div>
                <div>
                  <span className="font-bold text-civic block">{d.officer_count || 0}</span>
                  <span className="text-gray-400 text-[10px]">Officers</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
