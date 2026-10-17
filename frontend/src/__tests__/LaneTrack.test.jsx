import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LaneTrack, { laneProgress } from '../components/LaneTrack';

describe('LaneTrack', () => {
  it('maps each status to a progress percentage', () => {
    expect(laneProgress('SUBMITTED')).toBe(25);
    expect(laneProgress('ASSIGNED')).toBe(50);
    expect(laneProgress('IN_PROGRESS')).toBe(75);
    expect(laneProgress('RESOLVED')).toBe(100);
    expect(laneProgress('CLOSED')).toBe(100);
    expect(laneProgress('REJECTED')).toBe(0);
  });

  it('describes the stage for screen readers', () => {
    render(<LaneTrack status="IN_PROGRESS" />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Stage 3 of 4: In progress');
  });

  it('shows stopped complaints without progress', () => {
    render(<LaneTrack status="REJECTED" />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/rejected/i);
  });

  it('colours the line by department and marks reached stations', () => {
    const { container } = render(<LaneTrack status="ASSIGNED" department="Water Department" />);
    expect(container.firstChild.getAttribute('style')).toContain('--dept-water');
    expect(container.querySelectorAll('.line-stop-done')).toHaveLength(1);
    expect(container.querySelectorAll('.line-stop-current')).toHaveLength(1);
    expect(container.querySelectorAll('.line-stop-todo')).toHaveLength(2);
  });
});
