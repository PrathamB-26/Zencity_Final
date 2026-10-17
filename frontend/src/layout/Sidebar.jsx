import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  HiChartBar,
  HiClipboardDocumentList,
  HiMapPin,
  HiUsers,
  HiBuildingOffice2,
  HiTag,
  HiMap,
  HiDocumentText,
  HiCog6Tooth,
  HiPlusCircle,
  HiUserCircle,
  HiBell,
  HiBriefcase,
  HiMagnifyingGlass,
} from 'react-icons/hi2';

const citizenNav = [
  {
    items: [
      { label: 'Overview', to: '/citizen/dashboard', icon: HiChartBar },
      { label: 'Report a problem', to: '/citizen/report', icon: HiPlusCircle },
      { label: 'My complaints', to: '/citizen/complaints', icon: HiClipboardDocumentList },
      { label: 'Track by number', to: '/citizen/track', icon: HiMagnifyingGlass },
    ],
  },
  {
    items: [
      { label: 'Notifications', to: '/citizen/notifications', icon: HiBell },
      { label: 'Profile', to: '/citizen/profile', icon: HiUserCircle },
    ],
  },
];

const officerNav = [
  {
    items: [
      { label: 'Overview', to: '/officer/dashboard', icon: HiChartBar },
      { label: 'Assigned complaints', to: '/officer/assigned', icon: HiBriefcase },
      { label: 'Profile', to: '/officer/profile', icon: HiUserCircle },
    ],
  },
];

const adminNav = [
  {
    title: 'Operations',
    items: [
      { label: 'Dashboard', to: '/admin/dashboard', icon: HiChartBar },
      { label: 'Complaints', to: '/admin/complaints', icon: HiClipboardDocumentList },
      { label: 'City map', to: '/admin/map', icon: HiMapPin },
    ],
  },
  {
    title: 'People and places',
    items: [
      { label: 'Users', to: '/admin/users', icon: HiUsers },
      { label: 'Officers', to: '/admin/officers', icon: HiBriefcase },
      { label: 'Departments', to: '/admin/departments', icon: HiBuildingOffice2 },
      { label: 'Categories', to: '/admin/categories', icon: HiTag },
      { label: 'Wards', to: '/admin/wards', icon: HiMap },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Reports', to: '/admin/reports', icon: HiDocumentText },
      { label: 'System Reference', to: '/admin/settings', icon: HiCog6Tooth },
    ],
  },
];

export default function Sidebar({ onClose }) {
  const { role } = useAuth();
  const groups = role === 'ADMIN' ? adminNav : role === 'OFFICER' ? officerNav : citizenNav;

  return (
    <aside className="w-60 bg-rail text-rail-ink flex flex-col h-[calc(100vh-3.5rem)] sticky top-14 select-none border-r border-rail-line shadow-sm">
      <nav className="flex-1 px-3 py-4 overflow-y-auto" aria-label="Main">
        {groups.map((group, gi) => (
          <div key={gi} className={gi > 0 ? 'mt-5 pt-4 border-t border-rail-line' : ''}>
            {group.title && (
              <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-rail-muted/80">
                {group.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `relative flex items-center gap-3 pl-5 pr-3 py-2.5 rounded-control text-sm transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-lane ${
                          isActive
                            ? 'bg-rail-active/15 text-white font-semibold shadow-subtle'
                            : 'text-rail-ink/80 hover:text-white hover:bg-rail-active/10'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-5 rounded-pill bg-lane"
                              style={{ boxShadow: '0 0 10px rgb(var(--c-lane) / 0.65)' }}
                            />
                          )}
                          <Icon className={`w-5 h-5 flex-shrink-0 transition-colors ${isActive ? 'text-lane' : 'text-rail-muted group-hover:text-white'}`} />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
