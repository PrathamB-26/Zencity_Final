import React, { useState, useEffect } from 'react';
import { analyticsApi } from '../../services/api';
import Button from '../../components/Button';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';
import { HiPrinter, HiArrowDownTray } from 'react-icons/hi2';

export default function ReportsPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Date range export states
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    analyticsApi.getFull()
      .then((res) => {
        if (res.data.success) setData(res.data.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const handlePrint = () => {
    window.print();
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await analyticsApi.exportComplaintsCSV();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `zencity_complaints_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Municipal complaints CSV export downloaded successfully.');
    } catch (err) {
      toast.error('Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const params = { format: 'csv' };
      if (exportFrom) params.from = exportFrom;
      if (exportTo) params.to = exportTo;

      const res = await analyticsApi.exportData(params);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute('download', `zencity_complaints_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Municipal complaints CSV export downloaded successfully.');
    } catch (err) {
      toast.error('Failed to export CSV dataset. Please check date filters or try again.');
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <LoadingSkeleton count={3} />;

  const kpis = data?.kpis || {};
  const catStats = data?.category_statistics?.category_breakdown || [];
  const deptStats = data?.department_statistics?.department_breakdown || [];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Summary report</h1>
          <p className="text-muted mt-1">Totals for complaints and resolution times, ready to export or print.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={HiArrowDownTray}
            loading={exporting}
            onClick={handleExport}
          >
            Export CSV
          </Button>
          <Button variant="primary" icon={HiPrinter} onClick={handlePrint}>
            Print / Save PDF
          </Button>
        </div>
      </div>

      {/* Dataset CSV Export Card */}
      <div className="bg-panel border border-line rounded-panel p-6 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
              <HiArrowDownTray className="w-4 h-4 text-brand-ink" /> Export Raw Complaints Dataset
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Download comprehensive tabular records including ward, department, priority, and resolution duration.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <label htmlFor="export-from" className="text-muted font-medium">From:</label>
              <input
                id="export-from"
                type="date"
                value={exportFrom}
                onChange={(e) => setExportFrom(e.target.value)}
                className="px-2.5 py-1.5 border border-line-strong rounded-control text-xs bg-panel focus:ring-1 focus:ring-brand-ink"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor="export-to" className="text-muted font-medium">To:</label>
              <input
                id="export-to"
                type="date"
                value={exportTo}
                onChange={(e) => setExportTo(e.target.value)}
                className="px-2.5 py-1.5 border border-line-strong rounded-control text-xs bg-panel focus:ring-1 focus:ring-brand-ink"
              />
            </div>
            <Button
              variant="outline"
              icon={HiArrowDownTray}
              loading={exporting}
              onClick={handleExportCsv}
            >
              Export CSV
            </Button>
          </div>
        </div>
      </div>

      {/* Printable Report Canvas */}
      <div className="bg-panel border border-line rounded-panel p-8 space-y-6 print:border-none print:shadow-none print:p-0">
        <div className="border-b border-line pb-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-black text-ink">ZenCity Municipal Report</h2>
            <span className="text-xs text-muted">Date: {new Date().toLocaleDateString()}</span>
          </div>
          <p className="text-xs text-muted mt-1">Smart City Complaint & DBMS Analytics Platform</p>
        </div>

        {/* Executive KPIs */}
        <div>
          <h3 className="font-display text-sm font-bold text-ink-soft mb-3">1. Executive Overview</h3>
          <div className="grid grid-cols-4 gap-4 text-center border border-line rounded-control p-4 bg-sunken/50">
            <div>
              <span className="text-xl font-bold text-ink block">{kpis.total_complaints}</span>
              <span className="text-xs text-muted">Total Cases</span>
            </div>
            <div>
              <span className="text-xl font-bold text-cleared-ink block">{kpis.resolution_rate}%</span>
              <span className="text-xs text-muted">Resolution Rate</span>
            </div>
            <div>
              <span className="text-xl font-bold text-ink block">{kpis.average_resolution_time_days} days</span>
              <span className="text-xs text-muted">Avg Resolution Speed</span>
            </div>
            <div>
              <span className="text-xl font-bold text-warn-ink block">{kpis.average_citizen_rating} ★</span>
              <span className="text-xs text-muted">Citizen Rating</span>
            </div>
          </div>
        </div>

        {/* Department Table */}
        <div>
          <h3 className="font-display text-sm font-bold text-ink-soft mb-3">2. Department Performance</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-xs border border-line">
              <thead className="bg-sunken text-ink-soft font-semibold">
                <tr>
                  <th className="p-2 text-left">Department</th>
                  <th className="p-2 text-right">Assigned</th>
                  <th className="p-2 text-right">Resolved</th>
                  <th className="p-2 text-right">Pending</th>
                  <th className="p-2 text-right">Rate</th>
                  <th className="p-2 text-right">Avg Days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {deptStats.map((d) => (
                  <tr key={d.department_name}>
                    <td className="p-2 font-medium">{d.department_name}</td>
                    <td className="p-2 text-right">{d.total_assigned}</td>
                    <td className="p-2 text-right text-cleared-ink font-semibold">{d.resolved_count}</td>
                    <td className="p-2 text-right text-warn-ink">{d.pending_count}</td>
                    <td className="p-2 text-right font-bold">{d.resolution_rate}%</td>
                    <td className="p-2 text-right">{d.avg_res_days}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Problem Categories */}
        <div>
          <h3 className="font-display text-sm font-bold text-ink-soft mb-3">3. Major Civic Categories</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-xs border border-line">
              <thead className="bg-sunken text-ink-soft font-semibold">
                <tr>
                  <th className="p-2 text-left">Category</th>
                  <th className="p-2 text-right">Complaint Count</th>
                  <th className="p-2 text-right">Share of Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {catStats.slice(0, 6).map((c) => (
                  <tr key={c.category_name}>
                    <td className="p-2 font-medium">{c.category_name}</td>
                    <td className="p-2 text-right font-bold text-ink">{c.count}</td>
                    <td className="p-2 text-right text-ink-soft">{c.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
