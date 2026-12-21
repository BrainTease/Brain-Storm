import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton, CourseCardSkeleton, CourseListSkeleton } from '@/components/ui/Skeleton';

/**
 * Loading and empty-state rendering, asserted with targeted queries instead of
 * snapshots. See SNAPSHOTS.md in this folder for why snapshot matchers are not used.
 */

describe('Skeleton', () => {
  it('announces loading to assistive technology', () => {
    render(<Skeleton animation="none" />);

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('applies the rectangular variant by default and no animation when animation is "none"', () => {
    render(<Skeleton animation="none" />);

    const status = screen.getByRole('status');
    expect(status).toHaveClass('rounded-md', 'w-full', 'h-full');
    expect(status).not.toHaveClass('animate-pulse');
    expect(status).not.toHaveClass('animate-shimmer');
  });

  it('uses the pulse animation class when requested', () => {
    render(<Skeleton animation="pulse" variant="circular" />);

    const status = screen.getByRole('status');
    expect(status).toHaveClass('animate-pulse', 'rounded-full');
  });

  it('sizes numeric width and height in pixels', () => {
    render(<Skeleton animation="none" width={120} height={24} />);

    const status = screen.getByRole('status');
    expect(status).toHaveClass('w-[120px]', 'h-[24px]');
  });
});

describe('CourseCardSkeleton', () => {
  it('renders one busy placeholder per content block', () => {
    const { container } = render(<CourseCardSkeleton />);

    // 1 cover image, 1 title, 3 text lines, 2 footer blocks.
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(7);
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true');
  });
});

describe('CourseListSkeleton', () => {
  it('renders the requested number of course cards', () => {
    const { container } = render(<CourseListSkeleton count={2} />);

    const list = screen.getByRole('status', { name: 'Loading courses' });
    expect(list.children).toHaveLength(2);
    expect(container.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThanOrEqual(2);
  });

  it('defaults to six placeholder cards', () => {
    render(<CourseListSkeleton />);

    const list = screen.getByRole('status', { name: 'Loading courses' });
    expect(list.children).toHaveLength(6);
  });
});

describe('EmptyState', () => {
  it('renders the title as a heading and the description as text', () => {
    render(<EmptyState title="No courses" description="Try another search" />);

    expect(screen.getByRole('heading', { level: 2, name: 'No courses' })).toBeInTheDocument();
    expect(screen.getByText('Try another search')).toBeInTheDocument();
  });

  it('omits the description and action when they are not provided', () => {
    render(<EmptyState title="Nothing here" />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nothing here' }).nextElementSibling).toBeNull();
  });

  it('calls onAction when the action button is clicked', () => {
    const onAction = vi.fn();
    render(<EmptyState title="No courses" actionLabel="Clear filters" onAction={onAction} />);

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('hides the action button when no handler is supplied', () => {
    render(<EmptyState title="No courses" actionLabel="Clear filters" />);

    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });
});
