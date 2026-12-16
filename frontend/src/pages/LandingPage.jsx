import React from 'react';
import Button from '../components/Button';
import LaneTrack from '../components/LaneTrack';
import PriorityBadge from '../components/PriorityBadge';
import { departmentColor } from '../utils/department';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const LINES = [
  { department: 'Roads', name: 'Roads and footpaths', examples: 'Potholes, worn tar, broken pavers, dead traffic signals' },
  { department: 'Water', name: 'Water supply', examples: 'Pipe leaks, no water, low pressure' },
  { department: 'Drainage', name: 'Drains and sewers', examples: 'Blocked gutters, waterlogging, open manholes' },
  { department: 'Waste', name: 'Waste and sanitation', examples: 'Missed pickups, overflowing bins, stray cattle' },
  { department: 'Electricity', name: 'Street lighting', examples: 'Dark lamps, flickering poles, loose wires' },
  { department: 'Environment', name: 'Trees and gardens', examples: 'Fallen trees, broken branches, park damage' },
];

const STEPS = [
  {
    title: 'You report it',
    desc: 'Drop a pin on the map, pick a category and attach a photo. It takes about a minute.',
  },
  {
    title: 'A department takes it',
    desc: 'The complaint is routed to the right department and a field officer, with a due date based on its priority.',
  },
  {
    title: 'A crew fixes it',
    desc: 'The officer inspects, does the work and records what was done. You get a notification at each change.',
  },
  {
    title: 'You confirm',
    desc: 'Rate the repair or reopen the complaint if the problem is still there.',
  },
];

function SampleDocket() {
  return (
    <figure className="bg-panel border border-line rounded-panel p-6 sm:p-7 w-full max-w-md shadow-panel card-tactile relative overflow-hidden">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-line-soft">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-lane animate-pulse" aria-hidden="true" />
          <figcaption className="text-xs font-bold uppercase tracking-wider text-muted">Active Docket</figcaption>
        </div>
        <span className="text-[11px] font-semibold text-muted bg-sunken px-2 py-0.5 rounded border border-line-soft">Ward 2</span>
      </div>

      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-display text-4xl sm:text-5xl font-bold text-ink num leading-none">#280</p>
          <p className="mt-3 text-base font-bold text-ink leading-snug">Broken pavers on pedestrian pathway</p>
          <p className="mt-1 text-sm text-muted">Chinchwad Gaon, near Chaphekar Chowk</p>
        </div>
        <PriorityBadge priority="HIGH" />
      </div>

      <LaneTrack status="IN_PROGRESS" department="Road Department" labels draw className="mt-6" />

      <dl className="mt-6 pt-4 border-t border-line-soft grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted font-medium">Department</dt>
          <dd className="font-semibold text-ink mt-0.5">Roads</dd>
        </div>
        <div>
          <dt className="text-xs text-muted font-medium">Field Officer</dt>
          <dd className="font-semibold text-ink mt-0.5">R. Shinde</dd>
        </div>
        <div>
          <dt className="text-xs text-muted font-medium">Target SLA</dt>
          <dd className="font-semibold text-cleared-ink mt-0.5">In 2 days</dd>
        </div>
      </dl>
    </figure>
  );
}

export default function LandingPage() {
  useDocumentTitle('Smart City Complaint Tracking');

  return (
    <div className="space-y-20 sm:space-y-28 py-4 sm:py-10">
      {/* Hero Section */}
      <section className="grid lg:grid-cols-[1.15fr_1fr] gap-10 lg:gap-14 items-center">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-pill bg-brand-soft border border-brand-line/50 text-brand-ink text-xs font-semibold mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden="true" />
            <span>Ward Grievance Register · Official Public Works Service</span>
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-bold text-ink leading-[1.02]">
            Report it once. Follow it until it&rsquo;s fixed.
          </h1>
          <p className="mt-6 text-lg text-ink-soft max-w-xl leading-relaxed">
            Pin the problem on the map, add a photo, and see which ward office has it, who is working on it and when it is due.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button to="/register" size="lg" variant="primary">Report a problem</Button>
            <Button to="/track" size="lg" variant="outline">Track a complaint</Button>
            <Button to="/login" size="lg" variant="ghost">Sign in</Button>
          </div>
          <p className="mt-5 text-xs text-muted flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-line-strong" aria-hidden="true" />
            Demo accounts available on the sign-in page for resident, field officer, and administrator roles.
          </p>
        </div>
        <div className="lg:justify-self-end w-full flex lg:block justify-center">
          <SampleDocket />
        </div>
      </section>

      {/* How a complaint moves */}
      <section className="grid lg:grid-cols-[1fr_1.4fr] gap-8 lg:gap-14 bg-panel border border-line rounded-panel p-6 sm:p-10 shadow-panel">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Lifecycle Process</span>
          <h2 className="font-display text-3xl font-bold text-ink mt-1">How a complaint moves</h2>
          <p className="mt-3 text-muted max-w-sm leading-relaxed">
            Every complaint travels the same road with verifiable milestone timestamps, and you can see where it is at any time.
          </p>
        </div>
        <ol className="relative pl-10 space-y-7">
          <div className="lane lane-vertical absolute left-1.5 top-1.5 bottom-1.5" style={{ '--progress': '100%' }} aria-hidden="true">
            <div className="lane-fill" />
          </div>
          {STEPS.map((s, idx) => (
            <li key={s.title} className="relative">
              <span className="absolute -left-10 top-0.5 flex items-center justify-center w-6 h-6 rounded-full bg-sunken border border-line-strong text-[11px] font-bold text-ink num">
                {idx + 1}
              </span>
              <h3 className="font-display text-lg font-bold text-ink">{s.title}</h3>
              <p className="mt-1 text-ink-soft max-w-prose leading-relaxed text-sm sm:text-base">{s.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Six departments, six lines */}
      <section>
        <div className="max-w-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Municipal Grid</span>
          <h2 className="font-display text-3xl font-bold text-ink mt-1">Six departments, six lines</h2>
          <p className="mt-2 text-muted leading-relaxed">
            Each department has its own distinct line color, so you always know whose job it is when tracking a complaint.
          </p>
        </div>

        <ul className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {LINES.map((c) => (
            <li
              key={c.name}
              className="p-5 rounded-panel bg-panel border border-line shadow-panel card-tactile flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <span
                    className="flex items-center flex-none"
                    aria-hidden="true"
                    style={{ color: departmentColor(c.department) }}
                  >
                    <span className="block w-6 h-1 rounded-full bg-current" />
                    <span className="block w-3 h-3 -ml-0.5 rounded-full bg-current ring-2 ring-page" />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">{c.department}</span>
                </div>
                <h3 className="font-bold text-ink text-base">{c.name}</h3>
                <p className="text-xs text-muted mt-2 leading-relaxed">{c.examples}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Call to Action Rail */}
      <section className="rounded-panel bg-rail text-rail-ink p-8 sm:p-12 border border-rail-line shadow-panel relative overflow-hidden">
        <div className="lane mb-8 max-w-xs" style={{ '--progress': '100%' }} aria-hidden="true">
          <div className="lane-fill" />
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-white max-w-xl leading-tight">
          Something broken on your street?
        </h2>
        <p className="mt-3 text-rail-ink/80 max-w-lg leading-relaxed">
          Create an account to report issues, upload photos, and follow them to verified resolution. Field officers and municipal administrators sign in with their issued station credentials.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button
            to="/register"
            size="lg"
            variant="inverse-solid"
          >
            Create an account
          </Button>
          <Button
            to="/track"
            size="lg"
            variant="inverse"
          >
            Track a complaint
          </Button>
          <Button
            to="/login"
            size="lg"
            variant="inverse"
          >
            Sign in
          </Button>
        </div>
      </section>
    </div>
  );
}
