import React from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import LaneTrack from '../components/LaneTrack';
import PriorityBadge from '../components/PriorityBadge';

const CATEGORIES = [
  { name: 'Roads and footpaths', examples: 'Potholes, worn tar, broken pavers' },
  { name: 'Water and drainage', examples: 'Pipe leaks, waterlogging, blocked gutters' },
  { name: 'Solid waste', examples: 'Missed pickups, overflowing bins' },
  { name: 'Street lighting', examples: 'Dark lamps, flickering poles' },
  { name: 'Trees and gardens', examples: 'Fallen trees, broken branches' },
  { name: 'Public safety', examples: 'Stray cattle, hazardous obstructions' },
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
    <figure className="bg-panel border border-line rounded-panel p-5 sm:p-6 w-full max-w-md">
      <figcaption className="text-xs text-muted mb-4">Sample complaint</figcaption>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-display text-4xl font-bold text-ink num leading-none">#280</p>
          <p className="mt-3 text-base font-semibold text-ink leading-snug">Broken pavers on pedestrian pathway</p>
          <p className="mt-1 text-sm text-muted">Ward 2, Riverside North</p>
        </div>
        <PriorityBadge priority="HIGH" />
      </div>

      <LaneTrack status="IN_PROGRESS" labels draw className="mt-6" />

      <dl className="mt-6 pt-4 border-t border-line-soft grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-muted">Department</dt>
          <dd className="font-semibold text-ink mt-0.5">Roads</dd>
        </div>
        <div>
          <dt className="text-muted">Officer</dt>
          <dd className="font-semibold text-ink mt-0.5">R. Shinde</dd>
        </div>
        <div>
          <dt className="text-muted">Due</dt>
          <dd className="font-semibold text-ink mt-0.5">In 2 days</dd>
        </div>
      </dl>
    </figure>
  );
}

export default function LandingPage() {
  return (
    <div className="space-y-20 sm:space-y-24 py-4 sm:py-10">
      <section className="grid lg:grid-cols-[1.15fr_1fr] gap-10 lg:gap-14 items-center">
        <div>
          <h1 className="font-display text-4xl sm:text-6xl font-bold text-ink leading-[1.02]">
            Report it once. Follow it until it&rsquo;s fixed.
          </h1>
          <p className="mt-6 text-lg text-ink-soft max-w-xl leading-relaxed">
            Pin the problem on the map, add a photo, and see which ward office has it, who is working on it and when it is due.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to="/register">
              <Button size="lg" variant="primary">Report a problem</Button>
            </Link>
            <Link to="/login">
              <Button size="lg" variant="outline">Sign in</Button>
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted">
            Just looking around? The sign-in page has demo accounts for a resident, an officer and an administrator.
          </p>
        </div>
        <div className="lg:justify-self-end w-full flex lg:block justify-center">
          <SampleDocket />
        </div>
      </section>

      <section className="grid lg:grid-cols-[1fr_1.4fr] gap-8 lg:gap-14">
        <div>
          <h2 className="font-display text-3xl font-bold text-ink">How a complaint moves</h2>
          <p className="mt-3 text-muted max-w-sm">
            Every complaint travels the same road, and you can see where it is at any time.
          </p>
        </div>
        <ol className="relative pl-10 space-y-8">
          <div className="lane lane-vertical absolute left-1.5 top-1.5 bottom-1.5" style={{ '--progress': '100%' }} aria-hidden="true">
            <div className="lane-fill" />
          </div>
          {STEPS.map((s) => (
            <li key={s.title}>
              <h3 className="font-display text-lg font-semibold text-ink">{s.title}</h3>
              <p className="mt-1 text-ink-soft max-w-prose">{s.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="font-display text-3xl font-bold text-ink">What you can report</h2>
        <ul className="mt-6 grid sm:grid-cols-2 gap-x-12 border-t border-line">
          {CATEGORIES.map((c) => (
            <li key={c.name} className="py-4 border-b border-line">
              <p className="font-semibold text-ink">{c.name}</p>
              <p className="text-sm text-muted mt-0.5">{c.examples}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-panel bg-rail text-rail-ink p-8 sm:p-12 border border-rail-line">
        <div className="lane mb-8 max-w-xs" style={{ '--progress': '100%' }} aria-hidden="true">
          <div className="lane-fill" />
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-white max-w-xl leading-tight">
          Something broken on your street?
        </h2>
        <p className="mt-3 text-rail-ink/80 max-w-lg">
          Create a free account and file your first complaint in a minute. Officers and administrators sign in with the accounts their department issues.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/register">
            <button className="bg-white text-brand-strong font-semibold text-sm px-5 py-2.5 rounded-control hover:bg-white/90 transition">
              Create an account
            </button>
          </Link>
          <Link to="/login">
            <button className="border border-white/35 text-white font-semibold text-sm px-5 py-2.5 rounded-control hover:bg-white/10 transition">
              Sign in
            </button>
          </Link>
        </div>
      </section>

      <p className="text-sm text-muted max-w-2xl">
        Under the hood, PostgreSQL stores every complaint and each change of status. A Python service (Pandas, NumPy, Seaborn) turns that history into the analytics administrators see on their dashboard.
      </p>
    </div>
  );
}
