import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Button from '../components/Button';

describe('Button Component', () => {
  it('renders children text correctly', () => {
    render(<Button>Click Me</Button>);
    expect(screen.getByText('Click Me')).toBeDefined();
  });

  it('calls onClick handler when clicked', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Click</Button>);
    fireEvent.click(screen.getByText('Click'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not call onClick when disabled', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick} disabled>Click</Button>);
    fireEvent.click(screen.getByText('Click'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('shows loading spinner when loading=true', () => {
    const { container } = render(<Button loading>Submit</Button>);
    expect(container.querySelector('svg.animate-spin')).toBeDefined();
  });

  it('is disabled when loading=true', () => {
    render(<Button loading>Submit</Button>);
    expect(screen.getByRole('button')).toHaveProperty('disabled', true);
  });

  it('applies danger variant classes', () => {
    render(<Button variant="danger">Delete</Button>);
    expect(screen.getByRole('button').className).toContain('bg-signal');
  });

  it('applies inverse and inverse-solid variant classes', () => {
    const { rerender } = render(<Button variant="inverse">Inverse</Button>);
    expect(screen.getByRole('button').className).toContain('border-white/35');

    rerender(<Button variant="inverse-solid">Solid Inverse</Button>);
    expect(screen.getByRole('button').className).toContain('bg-white');
  });

  it('renders as a Router Link when to prop is provided', () => {
    render(
      <MemoryRouter>
        <Button to="/citizen/report" variant="primary">Report</Button>
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Report' });
    expect(link).toBeDefined();
    expect(link.getAttribute('href')).toBe('/citizen/report');
    expect(link.tagName.toLowerCase()).toBe('a');
  });

  it('renders as an anchor tag when href prop is provided', () => {
    render(<Button href="https://example.com" variant="secondary">External</Button>);
    const link = screen.getByRole('link', { name: 'External' });
    expect(link).toBeDefined();
    expect(link.getAttribute('href')).toBe('https://example.com');
  });
});

