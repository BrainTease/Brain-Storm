import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton, CourseCardSkeleton, CourseListSkeleton } from '@/components/ui/Skeleton';

describe('loading and empty state snapshots', () => {
  it('renders the default skeleton accessibly', () => {
    const { container } = render(<Skeleton animation="none" />);
    expect(container.firstChild).toMatchSnapshot();
  });

  it('renders a course card skeleton', () => {
    const { container } = render(<CourseCardSkeleton />);
    expect(container.firstChild).toMatchSnapshot();
  });

  it('renders a list of course skeletons', () => {
    const { container } = render(<CourseListSkeleton count={2} />);
    expect(container.firstChild).toMatchSnapshot();
  });

  it('renders an empty state with an action', () => {
    const { container } = render(
      <EmptyState
        title="No courses"
        description="Try another search"
        actionLabel="Clear filters"
        onAction={() => undefined}
      />
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});
