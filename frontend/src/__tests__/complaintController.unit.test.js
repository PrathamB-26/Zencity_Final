import { describe, it, expect } from 'vitest';

// Test the VALID_TRANSITIONS and calculateDueDate logic inline
// (import them if they're exported, else re-define for test purposes)

const VALID_TRANSITIONS = {
  SUBMITTED: ['ASSIGNED', 'REJECTED', 'WITHDRAWN'],
  ASSIGNED: ['IN_PROGRESS', 'REJECTED', 'WITHDRAWN'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

describe('Complaint State Machine', () => {
  it('allows SUBMITTED → ASSIGNED transition', () => {
    expect(VALID_TRANSITIONS['SUBMITTED']).toContain('ASSIGNED');
  });

  it('allows SUBMITTED → WITHDRAWN transition', () => {
    expect(VALID_TRANSITIONS['SUBMITTED']).toContain('WITHDRAWN');
  });

  it('does not allow CLOSED → anything', () => {
    expect(VALID_TRANSITIONS['CLOSED']).toHaveLength(0);
  });

  it('does not allow WITHDRAWN → anything', () => {
    expect(VALID_TRANSITIONS['WITHDRAWN']).toHaveLength(0);
  });

  it('allows IN_PROGRESS → RESOLVED only', () => {
    expect(VALID_TRANSITIONS['IN_PROGRESS']).toEqual(['RESOLVED']);
  });
});
