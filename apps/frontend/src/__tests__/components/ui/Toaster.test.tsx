import { render, screen, within, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { Toaster } from '@/components/ui/Toaster';
import { useToastStore, toast } from '@/lib/toast';

describe('Toaster', () => {
  beforeEach(() => {
    // The toast store schedules an auto-dismiss timer per toast; fake timers keep
    // these tests deterministic and prevent the timers leaking into other tests.
    vi.useFakeTimers();
    useToastStore.setState({ toasts: [] });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('renders nothing when there are no toasts', () => {
    const { container } = render(<Toaster />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders every queued toast message', () => {
    toast.success('Saved');
    toast.info('Heads up');
    render(<Toaster />);

    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('Heads up')).toBeInTheDocument();
  });

  it.each([
    ['error', 'bg-red-600', '✕'],
    ['success', 'bg-green-600', '✓'],
    ['info', 'bg-blue-600', 'ℹ'],
  ] as const)('styles a %s toast with its color and icon', (type, colorClass, icon) => {
    useToastStore.getState().add(`${type} message`, type);
    render(<Toaster />);

    const message = screen.getByText(`${type} message`);
    const card = message.parentElement as HTMLElement;
    expect(card).toHaveClass(colorClass);
    // The icon is the first child; the dismiss button also renders a ✕ glyph, so
    // match by position rather than by text.
    expect(card.firstElementChild).toHaveTextContent(icon);
  });

  it('exposes a labelled dismiss button for each toast', () => {
    toast.error('First');
    toast.error('Second');
    render(<Toaster />);

    const buttons = screen.getAllByRole('button', { name: 'Dismiss notification' });
    expect(buttons).toHaveLength(2);
  });

  it('removes only the toast whose dismiss button was clicked', () => {
    toast.error('Keep me');
    toast.error('Dismiss me');
    render(<Toaster />);

    const dismissTarget = screen.getByText('Dismiss me').parentElement as HTMLElement;
    fireEvent.click(within(dismissTarget).getByRole('button', { name: 'Dismiss notification' }));

    expect(screen.queryByText('Dismiss me')).not.toBeInTheDocument();
    expect(screen.getByText('Keep me')).toBeInTheDocument();
  });

  it('renders nothing again once the last toast is dismissed', () => {
    toast.success('Only one');
    const { container } = render(<Toaster />);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

    expect(container).toBeEmptyDOMElement();
  });
});
