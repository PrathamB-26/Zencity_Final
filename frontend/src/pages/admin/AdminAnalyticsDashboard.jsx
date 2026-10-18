import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ScatterChart, Scatter
} from 'recharts';
import { analyticsApi, complaintsApi } from '../../services/api';
import Button from '../../components/Button';
import { AdminDashboardSkeleton } from '../../components/skeletons/PageSkeletons';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext';
import {
  HiArrowPath,
  HiStar,
  HiExclamationCircle,
} from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

import AnalyticsKpiGrid from './analytics/AnalyticsKpiGrid';
import ChartPanel from './analytics/ChartPanel';
import RecentComplaintsTable from './analytics/RecentComplaintsTable';

// The analytics service sends null when a priority has no resolved complaints yet
const formatHours = (hours) => (hours === null || hours === undefined ? 'no data yet' : `${hours}h`);

export default function AdminAnalyticsDashboard() {
  useDocumentTitle('Dashboard');
  const toast = useToast();
  const { chart } = useTheme();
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
    return <AdminDashboardSkeleton />;
  }

  if (error && !data) {
    return (
      <div className="bg-panel border border-signal-line rounded-panel p-8 text-center space-y-4 max-w-xl mx-auto my-12">
        <HiExclamationCircle className="w-12 h-12 text-signal-ink mx-auto" />
        <h2 className="font-display text-lg font-bold text-ink">Analytics are not available</h2>
        <p className="text-xs text-muted max-w-md mx-auto">{error}</p>
        <div className="pt-2">
          <Button onClick={fetchAnalytics} variant="primary" icon={HiArrowPath}>
            Try again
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
    RESOLVED: chart.series[3],
    CLOSED: chart.axis,
    IN_PROGRESS: chart.series[2],
    ASSIGNED: chart.series[1],
    SUBMITTED: chart.series[5],
    REJECTED: chart.series[4],
  };

  const tooltipStyle = {
    backgroundColor: chart.tooltipBg,
    border: `1px solid ${chart.grid}`,
    borderRadius: 8,
    fontSize: 12,
    color: chart.axis,
  };
  const tooltipItemStyle = {
    color: chart.axis,
    fontSize: 12,
  };
  const tooltipLabelStyle = {
    color: chart.axis,
    fontWeight: 600,
    marginBottom: 4,
  };
  const axisTick = { fill: chart.axis };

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
        <h2 className="font-display text-2xl font-bold text-ink">What residents report</h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ChartPanel
            title="Complaints by category"
            description="How many complaints each problem type has received"
            pythonChartName="complaints_by_category.png"
            isPythonMode={chartMode.cat === 'python'}
            onToggleMode={() => toggleChartMode('cat')}
            className="lg:col-span-2"
          >
            <div className="h-80" style={{ minHeight: 320 }}>
              <div style={{ minHeight: 320 }}>
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={catStats} layout="vertical" margin={{ left: 40, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chart.grid} />
                    <XAxis tick={axisTick} type="number" stroke={chart.axis} fontSize={11} />
                    <YAxis tick={axisTick} dataKey="category_name" type="category" stroke={chart.axis} fontSize={11} width={130} />
                    <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} />
                    <Bar dataKey="count" fill={chart.series[0]} radius={[0, 4, 4, 0]} name="Reported Complaints" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartPanel>

          <ChartPanel
            title="Where complaints stand"
            description="Current status of every complaint"
            pythonChartName="complaint_status.png"
            isPythonMode={chartMode.status === 'python'}
            onToggleMode={() => toggleChartMode('status')}
          >
            <div className="h-72" style={{ minHeight: 288 }}>
              <div style={{ minHeight: 288 }}>
                <ResponsiveContainer width="100%" height={288}>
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
                      stroke="none"
                    >
                      {statusDist.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status] || chart.series[5]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: chart.axis }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartPanel>
        </div>
      </section>

      {/* 3. Temporal Trends & Geographic Distribution */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-ink">Trends and wards</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartPanel
            title="Complaints over time"
            description={`Monthly volume with regression slope: ${data?.time_statistics?.trend_slope || '0.0'} (${data?.time_statistics?.trend_direction || 'neutral'})${partialMonths.length ? `. ${partialMonths.join(', ')} omitted: month incomplete` : ''}`}
            pythonChartName="complaints_over_time.png"
            isPythonMode={chartMode.time === 'python'}
            onToggleMode={() => toggleChartMode('time')}
          >
            <div className="h-72" style={{ minHeight: 288 }}>
              <div style={{ minHeight: 288 }}>
                <ResponsiveContainer width="100%" height={288}>
                  <LineChart data={monthlyStats} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                    <XAxis tick={axisTick} dataKey="created_month" angle={-30} textAnchor="end" stroke={chart.axis} fontSize={10} />
                    <YAxis tick={axisTick} stroke={chart.axis} fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} />
                    <Legend wrapperStyle={{ fontSize: 12, color: chart.axis }} />
                    <Line type="monotone" dataKey="total_complaints" stroke={chart.series[0]} strokeWidth={2.5} name="Reported" />
                    <Line type="monotone" dataKey="resolved_complaints" stroke={chart.series[3]} strokeWidth={2} strokeDasharray="5 4" name="Resolved" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartPanel>

          <ChartPanel
            title="Complaints by ward"
            description={`Most problematic: ${data?.ward_statistics?.most_problematic_ward?.ward_name || 'N/A'}`}
            pythonChartName="complaints_by_ward.png"
            isPythonMode={chartMode.ward === 'python'}
            onToggleMode={() => toggleChartMode('ward')}
          >
            <div className="h-72" style={{ minHeight: 288 }}>
              <div style={{ minHeight: 288 }}>
                <ResponsiveContainer width="100%" height={288}>
                  <BarChart data={wardStats} margin={{ top: 10, right: 10, left: 0, bottom: 35 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                    <XAxis
                      dataKey="ward_name"
                      angle={-35}
                      textAnchor="end"
                      stroke={chart.axis}
                      fontSize={10}
                      tickFormatter={(val) => val.split(' - ')[1] || val}
                    />
                    <YAxis tick={axisTick} stroke={chart.axis} fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} />
                    <Bar dataKey="total_complaints" fill={chart.series[0]} radius={[4, 4, 0, 0]} name="Total Complaints" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartPanel>
        </div>
      </section>

      {/* 4. Department Performance & Workload */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-ink">Departments</h2>
        <ChartPanel
          title="Cases by department"
          description="Resolved, in progress and pending cases"
          pythonChartName="department_performance.png"
          isPythonMode={chartMode.dept === 'python'}
          onToggleMode={() => toggleChartMode('dept')}
        >
          <div className="h-80" style={{ minHeight: 320 }}>
            <div style={{ minHeight: 320 }}>
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={deptStats} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                  <XAxis tick={axisTick} dataKey="department_name" stroke={chart.axis} fontSize={11} tickFormatter={(v) => v.replace(" Department", "")} />
                  <YAxis tick={axisTick} stroke={chart.axis} fontSize={11} />
                  <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} />
                  <Legend wrapperStyle={{ fontSize: 12, color: chart.axis }} />
                  <Bar dataKey="resolved_count" fill={chart.series[3]} name="Resolved" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="in_progress_count" fill={chart.series[2]} name="In Progress" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="pending_count" fill={chart.series[5]} name="Pending" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </ChartPanel>
      </section>

      {/* 5. Statistical Distribution & Spatial Analysis */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-ink">How long fixes take</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartPanel
            title="Days to resolve, by department"
            description="Spread of resolution times; outliers are more than 1.5 IQR beyond the quartiles"
            pythonChartName="resolution_time.png"
            isPythonMode={chartMode.resBox === 'python'}
            onToggleMode={() => toggleChartMode('resBox')}
            footer={
              <div className="overflow-x-auto text-xs">
                <table className="min-w-full divide-y divide-line">
                  <thead className="bg-sunken font-semibold text-ink-soft">
                    <tr>
                      <th className="px-2 py-1 text-left">Dept</th>
                      <th className="px-2 py-1 text-right">Q1 (25%)</th>
                      <th className="px-2 py-1 text-right">Median</th>
                      <th className="px-2 py-1 text-right">Q3 (75%)</th>
                      <th className="px-2 py-1 text-right">Outliers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {(resStats.box_plot_data || []).map((b) => (
                      <tr key={b.department}>
                        <td className="px-2 py-1 font-medium">{b.department}</td>
                        <td className="px-2 py-1 text-right text-muted">{b.q25}d</td>
                        <td className="px-2 py-1 text-right font-bold text-brand-ink">{b.median}d</td>
                        <td className="px-2 py-1 text-right text-muted">{b.q75}d</td>
                        <td className="px-2 py-1 text-right text-signal-ink">{b.outliers_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          >
            <div className="h-72" style={{ minHeight: 288 }}>
              <div style={{ minHeight: 288 }}>
                <ResponsiveContainer width="100%" height={288}>
                  <BarChart data={resStats.box_plot_data || []} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                    <XAxis tick={axisTick} dataKey="department" stroke={chart.axis} fontSize={11} />
                    <YAxis tick={axisTick} stroke={chart.axis} fontSize={11} unit="d" />
                    <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} />
                    <Bar dataKey="median" fill={chart.series[0]} name="Median Resolution Days" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartPanel>

          <ChartPanel
            title="Wards by category"
            description="Where each kind of problem keeps coming back"
            pythonChartName="ward_category_heatmap.png"
            isPythonMode={true}
            footer={
              <div className="p-3 bg-sunken rounded-control border border-line-soft text-xs text-ink-soft flex items-center justify-between">
                <span>Darker cells mean more complaints of that kind in that ward.</span>
                <Link to="/admin/map" className="font-semibold text-brand-ink hover:underline">
                  Open the city map
                </Link>
              </div>
            }
          />
        </div>
      </section>

      {/* 6. SLA Performance & Correlation Analysis */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-ink">Deadlines and workload</h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-panel border border-line rounded-panel p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-ink">Resolved on time</h3>
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold text-ink-soft mb-1">
                  <span>Within 24 hours</span>
                  <span className="text-brand-ink">{resStats.pct_resolved_24h || 0}%</span>
                </div>
                <div className="w-full bg-line rounded-full h-2">
                  <div className="bg-brand h-2 rounded-full" style={{ width: `${resStats.pct_resolved_24h || 0}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between font-semibold text-ink-soft mb-1">
                  <span>Within 48 hours</span>
                  <span className="text-brand-ink">{resStats.pct_resolved_48h || 0}%</span>
                </div>
                <div className="w-full bg-line rounded-full h-2">
                  <div className="bg-brand h-2 rounded-full" style={{ width: `${resStats.pct_resolved_48h || 0}%` }} />
                </div>
              </div>

              <div className="pt-3 border-t border-line-soft">
                <span className="text-muted block mb-1">Average time to resolve:</span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <span className="p-2 bg-signal-soft text-signal-ink rounded border border-signal-line font-semibold">
                    Critical: {formatHours(resStats.priority_resolution_hours?.CRITICAL)}
                  </span>
                  <span className="p-2 bg-warn-soft text-warn-ink rounded border border-warn-line font-semibold">
                    High: {formatHours(resStats.priority_resolution_hours?.HIGH)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <ChartPanel
            title="Ward workload and resolution time"
            description={`NumPy Pearson Correlation: ${resStats.correlation_volume_resolution ?? 'not defined (too few wards or no variation)'}`}
            pythonChartName="complaints_vs_resolution.png"
            isPythonMode={chartMode.scatter === 'python'}
            onToggleMode={() => toggleChartMode('scatter')}
            className="lg:col-span-2"
          >
            <div className="h-72" style={{ minHeight: 288 }}>
              <div style={{ minHeight: 288 }}>
                <ResponsiveContainer width="100%" height={288}>
                  <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                    <XAxis tick={axisTick} type="number" dataKey="volume" name="Complaint Volume" stroke={chart.axis} unit=" cases" fontSize={11} />
                    <YAxis tick={axisTick} type="number" dataKey="avg_res_days" name="Avg Days" stroke={chart.axis} unit="d" fontSize={11} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={tooltipStyle} itemStyle={tooltipItemStyle} labelStyle={tooltipLabelStyle} />
                    <Scatter name="Wards" data={scatterPoints} fill={chart.series[0]} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartPanel>
        </div>
      </section>

      {/* 7. Citizen Feedback Analysis */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-ink">Resident feedback</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-panel border border-line rounded-panel p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-ink">Ratings</h3>
            <div className="flex items-center gap-2 mb-2">
              <span className="font-display text-4xl font-bold text-ink num">{fbStats.average_rating}</span>
              <div className="flex text-warn-ink">
                {[1, 2, 3, 4, 5].map((s) => (
                  <HiStar key={s} className="w-5 h-5 fill-current" />
                ))}
              </div>
              <span className="text-xs text-muted">({fbStats.total_feedbacks} responses)</span>
            </div>
            <div className="space-y-2 text-xs">
              {(fbStats.rating_distribution || []).map((r) => (
                <div key={r.rating} className="flex items-center gap-2">
                  <span className="w-12 font-medium">{r.rating} stars</span>
                  <div className="flex-1 bg-sunken rounded-full h-2">
                    <div className="bg-lane h-2 rounded-full" style={{ width: `${r.percentage}%` }} />
                  </div>
                  <span className="w-10 text-right text-muted">{r.percentage}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-panel border border-line rounded-panel p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-ink">Best-rated departments</h3>
            <div className="space-y-2 text-xs">
              {(fbStats.department_ratings || []).slice(0, 5).map((d) => (
                <div key={d.department_name} className="flex items-center justify-between p-2 rounded bg-sunken">
                  <span className="font-medium text-ink">{d.department_name}</span>
                  <span className="font-bold text-brand-ink">{d.avg_rating} ★ ({d.feedback_count})</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-panel border border-line rounded-panel p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-ink">Best-rated categories</h3>
            <div className="space-y-2 text-xs">
              {(fbStats.category_ratings || []).slice(0, 5).map((c) => (
                <div key={c.category_name} className="flex items-center justify-between p-2 rounded bg-sunken">
                  <span className="font-medium text-ink">{c.category_name}</span>
                  <span className="font-bold text-brand-ink">{c.avg_rating} ★</span>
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
