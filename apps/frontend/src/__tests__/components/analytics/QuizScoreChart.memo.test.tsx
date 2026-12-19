import { cleanup, render } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const chartRenders = vi.hoisted(() => ({ count: 0 }));

vi.mock('recharts', () => {
  const Chart = ({ children, data }: { children?: ReactNode; data?: unknown[] }) => {
    chartRenders.count += 1;
    return createElement('div', { 'data-testid': 'chart', 'data-points': data?.length }, children);
  };
  return {
    BarChart: Chart,
    Bar: ({ children }: { children?: ReactNode }) => createElement('div', null, children),
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
    ResponsiveContainer: ({ children }: { children?: ReactNode }) => children,
    Cell: () => null,
  };
});

import { QuizScoreChart } from '@/components/analytics/QuizScoreChart';

afterEach(() => {
  cleanup();
  chartRenders.count = 0;
});

describe('QuizScoreChart memoized rendering - Issue #1610', () => {
  it('skips rendering when the chart receives the same props', () => {
    const data = [{ date: '2026-12-01', score: 8, maxScore: 10 }];
    const props = { data, title: 'Weekly scores' };
    const { rerender } = render(<QuizScoreChart {...props} />);
    const initialRenders = chartRenders.count;

    rerender(<QuizScoreChart {...props} />);

    expect(chartRenders.count).toBe(initialRenders);
  });

  it('recomputes chart output when the data reference changes', () => {
    const data = [{ date: '2026-12-01', score: 8, maxScore: 10 }];
    const { rerender } = render(<QuizScoreChart data={data} />);
    const initialRenders = chartRenders.count;

    rerender(<QuizScoreChart data={[...data, { date: '2026-12-02', score: 9, maxScore: 10 }]} />);

    expect(chartRenders.count).toBeGreaterThan(initialRenders);
  });
});
