import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ScatterChart, Scatter
} from 'recharts';
import { analyticsApi, complaintsApi } from '../../services/api';
import Button from '../../components/Button';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';
import {
  HiArrowPath,
  HiStar,
  HiExclamationCircle,
} from 'react-icons/hi2';

import AnalyticsKpiGrid from './analytics/AnalyticsKpiGrid';
import ChartPanel from './analytics/ChartPanel';
import RecentComplaintsTable from './analytics/RecentComplaintsTable';

export default function AdminAnalyticsDashboard() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [recentComplaints, setRecentComplaints] = useState([]);
  const [dbOverdueCount, setDbOverdueCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [chartMode, setChartMode] = useState({}); // { [chartKey]: 'interactive' | 'python' }

  const toggleChartMode = (key) => {
    setChartMode((prev) => ({
      ...prev,
      [key]: prev[key] === 'python' ? 'interactive' : 'python',
    }));
  };

  const fetchAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const [fullRes, compRes, dbViewsRes] = await Promise.all([
        analyticsApi.getFull(),
        complaintsApi.list({ limit: 8, priority: 'CRITICAL' }),
        analyticsApi.getDbViews().catch(() => ({ data: { success: false } })),
      ]);
      if (fullRes.data.success) {
        setData(fullRes.data.data);
      }
      if (compRes.data.success) {
        setRecentComplaints(compRes.data.data);
      }
      if (dbViewsRes.data && dbViewsRes.data.success && dbViewsRes.data.data && dbViewsRes.data.data.overdue_complaints) {
        setDbOverdueCount(dbViewsRes.data.data.overdue_complaints.length);
      }
    } catch (err) {
      setError('Failed to fetch analytics metrics. Ensure Python analytics API or PostgreSQL server is reachable.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await analyticsApi.refresh();
      if (res.data.success) {
        toast.success('Analytics pipeline executed successfully. All 8 charts refreshed.');
        await fetchAnalytics();
      }
    } catch (err) {
      toast.error('Failed to trigger analytics refresh.');
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton type="card" count={4} />
        <LoadingSkeleton type="table" count={4} />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-8 text-center space-y-4 max-w-xl mx-auto my-12 shadow-sm">
        <HiExclamationCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-gray-900">Analytics Data Unavailable</h2>
        <p className="text-xs text-gray-500 max-w-md mx-auto">{error}</p>
        <div className="pt-2">
          <Button onClick={fetchAnalytics} variant="primary" icon={HiArrowPath}>
            Retry Loading Analytics
          </Button>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const catStats = data?.category_statistics?.category_breakdown || [];
  const allMonthlyStats = data?.time_statistics?.monthly_series || [];
  // The newest month is hidden while it is still in progress, so the line does not show a false collapse.
  const monthlyStats = allMonthlyStats.filter((m) => !m.partial);
  const partialMonths = data?.time_statistics?.partial_months || [];
  const wardStats = data?.ward_statistics?.ward_breakdown || [];
  const deptStats = data?.department_statistics?.department_breakdown || [];
  const resStats = data?.resolution_statistics || {};
  const statusDist = resStats.status_distribution || [];
  const fbStats = data?.feedback_statistics || {};
  const scatterPoints = resStats.scatter_points || [];

  const overdueCount = dbOverdueCount !== null
    ? dbOverdueCount
    : (kpis.overdue_complaints !== undefined
        ? Number(kpis.overdue_complaints)
        : recentComplaints.filter((c) => {
            const isClosed = ['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status);
            return !isClosed && c.due_date && new Date(c.due_date) < new Date();
          }).length);

  const STATUS_COLORS = {
    RESOLVED: '#2d6a4f',
    CLOSED: '#1b4332',
    IN_PROGRESS: '#d97706',
    ASSIGNED: '#3b82f6',
    SUBMITTED: '#9ca3af',
    REJECTED: '#dc2626',
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Sub-Component: KPI Grid and Alert Banner */}
      <AnalyticsKpiGrid
        kpis={kpis}
        overdueCount={overdueCount}
        generatedAt={data?.generated_at}
        onRefresh={handleRefresh}
        refreshing={refreshing}
      />

      {/* 2. Complaint Distribution (Category Bar + Status Donut) */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          2. Complaint Distribution
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ChartPanel
            title="Complaints by Category"
            description="Total volume grouped across civic problem types"
            pythonChartName="complaints_by_category.png"
            isPythonMode={chartMode.cat === 'python'}
            onToggleMode={() => toggleChartMode('cat')}
            className="lg:col-span-2"
          >
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={catStats} layout="vertical" margin={{ left: 40, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e7eb" />
                  <XAxis type="number" stroke="#6b7280" fontSize={11} />
                  <YAxis dataKey="category_name" type="category" stroke="#374151" fontSize={11} width={130} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e5e7eb', borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" fill="#2d6a4f" radius={[0, 4, 4, 0]} name="Reported Complaints" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>

          <ChartPanel
            title="Lifecycle Status"
            description="Current case distribution"
            pythonChartName="complaint_status.png"
            isPythonMode={chartMode.status === 'python'}
            onToggleMode={() => toggleChartMode('status')}
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusDist}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={2}
                  >
                    {statusDist.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status] || '#6b7280'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, fontSize: 12 }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>
        </div>
      </section>

      {/* 3. Temporal Trends & Geographic Distribution */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          3. Temporal Trends & Geographic Distribution
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartPanel
            title="Complaints Over Time"
            description={`Monthly volume with regression slope: ${data?.time_statistics?.trend_slope || '0.0'} (${data?.time_statistics?.trend_direction || 'neutral'})${partialMonths.length ? `. ${partialMonths.join(', ')} omitted: month incomplete` : ''}`}
            pythonChartName="complaints_over_time.png"
            isPythonMode={chartMode.time === 'python'}
            onToggleMode={() => toggleChartMode('time')}
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyStats} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="created_month" angle={-30} textAnchor="end" stroke="#6b7280" fontSize={10} />
                  <YAxis stroke="#6b7280" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="total_complaints" stroke="#1b4332" strokeWidth={2.5} name="Total Reported" />
                  <Line type="monotone" dataKey="resolved_complaints" stroke="#52b788" strokeWidth={2} strokeDasharray="3 3" name="Resolved" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>

          <ChartPanel
            title="Complaints by Ward"
            description={`Most problematic: ${data?.ward_statistics?.most_problematic_ward?.ward_name || 'N/A'}`}
            pythonChartName="complaints_by_ward.png"
            isPythonMode={chartMode.ward === 'python'}
            onToggleMode={() => toggleChartMode('ward')}
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={wardStats} margin={{ top: 10, right: 10, left: 0, bottom: 35 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis
                    dataKey="ward_name"
                    angle={-35}
                    textAnchor="end"
                    stroke="#6b7280"
                    fontSize={10}
                    tickFormatter={(val) => val.split(' - ')[1] || val}
                  />
                  <YAxis stroke="#6b7280" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="total_complaints" fill="#2d6a4f" radius={[4, 4, 0, 0]} name="Total Complaints" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>
        </div>
      </section>

      {/* 4. Department Performance & Workload */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          4. Department Performance & Workload
        </h2>
        <ChartPanel
          title="Department Casework Breakdown"
          description="Comparison of resolved, in progress, and pending cases"
          pythonChartName="department_performance.png"
          isPythonMode={chartMode.dept === 'python'}
          onToggleMode={() => toggleChartMode('dept')}
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptStats} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="department_name" stroke="#6b7280" fontSize={11} />
                <YAxis stroke="#6b7280" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="resolved" fill="#2d6a4f" name="Resolved" radius={[3, 3, 0, 0]} />
                <Bar dataKey="in_progress" fill="#d97706" name="In Progress" radius={[3, 3, 0, 0]} />
                <Bar dataKey="pending" fill="#9ca3af" name="Pending" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartPanel>
      </section>

      {/* 5. Statistical Distribution & Spatial Analysis */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          5. Statistical Distribution & Spatial Clustering
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartPanel
            title="Resolution Duration Distribution (Box Plot)"
            description="Statistical dispersion across municipal departments (Outliers: > 1.5 IQR)"
            pythonChartName="resolution_time.png"
            isPythonMode={chartMode.resBox === 'python'}
            onToggleMode={() => toggleChartMode('resBox')}
            footer={
              <div className="overflow-x-auto text-xs">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50 font-semibold text-gray-600">
                    <tr>
                      <th className="px-2 py-1 text-left">Dept</th>
                      <th className="px-2 py-1 text-right">Q1 (25%)</th>
                      <th className="px-2 py-1 text-right">Median</th>
                      <th className="px-2 py-1 text-right">Q3 (75%)</th>
                      <th className="px-2 py-1 text-right">Outliers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(resStats.box_plot_data || []).map((b) => (
                      <tr key={b.department}>
                        <td className="px-2 py-1 font-medium">{b.department}</td>
                        <td className="px-2 py-1 text-right text-gray-500">{b.q25}d</td>
                        <td className="px-2 py-1 text-right font-bold text-civic">{b.median}d</td>
                        <td className="px-2 py-1 text-right text-gray-500">{b.q75}d</td>
                        <td className="px-2 py-1 text-right text-rose-600">{b.outliers_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resStats.box_plot_data || []} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="department" stroke="#6b7280" fontSize={11} />
                  <YAxis stroke="#6b7280" fontSize={11} unit="d" />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="median" fill="#2d6a4f" name="Median Resolution Days" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>

          <ChartPanel
            title="Ward by Category Heatmap"
            description="Cross-tabulation density of recurring neighborhood problems"
            pythonChartName="ward_category_heatmap.png"
            isPythonMode={true}
            footer={
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 text-xs text-gray-600 flex items-center justify-between">
                <span>Darker green cells represent high-density recurring problem clusters.</span>
                <Link to="/admin/map" className="font-semibold text-civic hover:underline">
                  View on Map &rarr;
                </Link>
              </div>
            }
          />
        </div>
      </section>

      {/* 6. SLA Performance & Correlation Analysis */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          6. SLA Performance & Correlation Analysis
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-gray-900">SLA Adherence Rates</h3>
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold text-gray-700 mb-1">
                  <span>Resolved within 24 Hours</span>
                  <span className="text-civic">{resStats.pct_resolved_24h || 0}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-civic h-2 rounded-full" style={{ width: `${resStats.pct_resolved_24h || 0}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between font-semibold text-gray-700 mb-1">
                  <span>Resolved within 48 Hours</span>
                  <span className="text-civic">{resStats.pct_resolved_48h || 0}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-civic-light h-2 rounded-full" style={{ width: `${resStats.pct_resolved_48h || 0}%` }} />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100">
                <span className="text-gray-500 block mb-1">Priority Average Resolution:</span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <span className="p-2 bg-red-50 text-red-700 rounded border border-red-100 font-semibold">
                    CRITICAL: {resStats.priority_resolution_hours?.CRITICAL || 0}h
                  </span>
                  <span className="p-2 bg-orange-50 text-orange-700 rounded border border-orange-100 font-semibold">
                    HIGH: {resStats.priority_resolution_hours?.HIGH || 0}h
                  </span>
                </div>
              </div>
            </div>
          </div>

          <ChartPanel
            title="Complaints Volume vs Resolution Duration"
            description={`NumPy Pearson Correlation: ${resStats.correlation_volume_resolution || '0.00'}`}
            pythonChartName="complaints_vs_resolution.png"
            isPythonMode={chartMode.scatter === 'python'}
            onToggleMode={() => toggleChartMode('scatter')}
            className="lg:col-span-2"
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis type="number" dataKey="volume" name="Complaint Volume" stroke="#6b7280" unit=" cases" fontSize={11} />
                  <YAxis type="number" dataKey="avg_res_days" name="Avg Days" stroke="#6b7280" unit="d" fontSize={11} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ backgroundColor: '#ffffff', borderRadius: 8, fontSize: 12 }} />
                  <Scatter name="Wards" data={scatterPoints} fill="#2d6a4f" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>
        </div>
      </section>

      {/* 7. Citizen Feedback Analysis */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          7. Citizen Feedback & Satisfaction Metrics
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-gray-900">Rating Breakdown</h3>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-3xl font-extrabold text-gray-900">{fbStats.average_rating}</span>
              <div className="flex text-amber-400">
                {[1, 2, 3, 4, 5].map((s) => (
                  <HiStar key={s} className="w-5 h-5 fill-current" />
                ))}
              </div>
              <span className="text-xs text-gray-500">({fbStats.total_feedbacks} responses)</span>
            </div>
            <div className="space-y-2 text-xs">
              {(fbStats.rating_distribution || []).map((r) => (
                <div key={r.rating} className="flex items-center gap-2">
                  <span className="w-12 font-medium">{r.rating} Stars</span>
                  <div className="flex-1 bg-gray-100 rounded-full h-2">
                    <div className="bg-amber-400 h-2 rounded-full" style={{ width: `${r.percentage}%` }} />
                  </div>
                  <span className="w-10 text-right text-gray-500">{r.percentage}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-gray-900">Top Rated Departments</h3>
            <div className="space-y-2 text-xs">
              {(fbStats.department_ratings || []).slice(0, 5).map((d) => (
                <div key={d.department_name} className="flex items-center justify-between p-2 rounded bg-gray-50">
                  <span className="font-medium text-gray-800">{d.department_name}</span>
                  <span className="font-bold text-civic">{d.avg_rating} ★ ({d.feedback_count})</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-gray-900">Top Rated Categories</h3>
            <div className="space-y-2 text-xs">
              {(fbStats.category_ratings || []).slice(0, 5).map((c) => (
                <div key={c.category_name} className="flex items-center justify-between p-2 rounded bg-gray-50">
                  <span className="font-medium text-gray-800">{c.category_name}</span>
                  <span className="font-bold text-civic">{c.avg_rating} ★</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 8. Sub-Component: Recent Critical / Action Queue */}
      <RecentComplaintsTable complaints={recentComplaints} />
    </div>
  );
}
