import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Modal from '../components/Modal';

function TestModalHarness({ defaultOpen = false }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <div>
      <button data-testid="open-btn" onClick={() => setIsOpen(true)}>
        Open Modal
      </button>
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Test Dialog">
        <div>
          <button data-testid="modal-btn-1">Action 1</button>
          <input data-testid="modal-input" placeholder="Type here" />
          <button data-testid="modal-btn-2">Action 2</button>
        </div>
      </Modal>
    </div>
  );
}

describe('Modal Component', () => {
  it('does not render when isOpen is false', () => {
    render(<Modal isOpen={false} onClose={() => {}} title="Hidden">Content</Modal>);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders dialog with unique title id and accessible semantics', () => {
    render(<Modal isOpen={true} onClose={() => {}} title="Resolution Dialog">Content</Modal>);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByText('Resolution Dialog')).toBeDefined();
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();
  });

  it('calls onClose when Escape key is pressed', () => {
    const onClose = vi.fn();
    render(<Modal isOpen={true} onClose={onClose} title="Escape Test">Content</Modal>);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('locks body scroll when open and restores it when closed', () => {
    const { rerender } = render(<Modal isOpen={true} onClose={() => {}} title="Scroll Test">Content</Modal>);
    expect(document.body.style.overflow).toBe('hidden');

    rerender(<Modal isOpen={false} onClose={() => {}} title="Scroll Test">Content</Modal>);
    expect(document.body.style.overflow).toBe('');
  });

  it('traps focus inside the modal on Tab navigation', async () => {
    const user = userEvent.setup();
    render(<TestModalHarness defaultOpen={true} />);

    const closeBtn = screen.getByRole('button', { name: /close dialog/i });
    const btn1 = screen.getByTestId('modal-btn-1');
    const input = screen.getByTestId('modal-input');
    const btn2 = screen.getByTestId('modal-btn-2');

    // Initial focus enters dialog
    await waitFor(() => {
      expect(document.activeElement).toBe(closeBtn);
    });

    // Tab through focusable elements
    await user.tab();
    expect(document.activeElement).toBe(btn1);

    await user.tab();
    expect(document.activeElement).toBe(input);

    await user.tab();
    expect(document.activeElement).toBe(btn2);

    // Tabbing past the last element wraps back to the first (closeBtn)
    await user.tab();
    expect(document.activeElement).toBe(closeBtn);

    // Shift-tab from first wraps to last
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(btn2);
  });

  it('keeps focus in a controlled field while the parent re-renders on each keystroke', async () => {
    const user = userEvent.setup();
    function ControlledHarness() {
      const [isOpen, setIsOpen] = useState(true);
      const [text, setText] = useState('');
      return (
        <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Dispute">
          <textarea data-testid="reason" value={text} onChange={(e) => setText(e.target.value)} />
        </Modal>
      );
    }
    render(<ControlledHarness />);
    const reason = screen.getByTestId('reason');
    await user.click(reason);
    await user.type(reason, 'still broken');
    await new Promise((r) => setTimeout(r, 50));
    expect(document.activeElement).toBe(reason);
    expect(reason.value).toBe('still broken');
  });

  it('restores focus to the opener element after closing', async () => {
    const user = userEvent.setup();
    render(<TestModalHarness defaultOpen={false} />);

    const openBtn = screen.getByTestId('open-btn');
    await user.click(openBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();

    // Close via close button
    const closeBtn = screen.getByRole('button', { name: /close dialog/i });
    await user.click(closeBtn);

    // Focus restored to openBtn
    await waitFor(() => {
      expect(document.activeElement).toBe(openBtn);
    });
  });
});
