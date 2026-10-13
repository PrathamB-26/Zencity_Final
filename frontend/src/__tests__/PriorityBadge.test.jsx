import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import PriorityBadge from '../components/PriorityBadge';

describe('PriorityBadge Component', () => {
  const priorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

  priorities.forEach((priority) => {
    it(`renders without crashing for priority: ${priority}`, () => {
      const { container } = render(<PriorityBadge priority={priority} />);
      expect(container.firstChild).toBeDefined();
    });
  });
});
