import { render, screen, act } from '@testing-library/react';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const getMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api', () => ({
  default: { get: getMock },
}));

import NetworkStatus from '@/components/ui/NetworkStatus';

const healthy = {
  network: 'testnet',
  timestamp: '2026-01-01T00:00:00.000Z',
  horizon: {
    status: 'healthy',
    url: 'https://horizon-testnet.stellar.org',
    latencyMs: 120,
    lastChecked: '2026-01-01T00:00:00.000Z',
  },
  soroban: {
    status: 'unstable',
    url: 'https://soroban-testnet.stellar.org',
    latencyMs: 480,
    lastChecked: '2026-01-01T00:00:00.000Z',
  },
};

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('NetworkStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('fetches the network status endpoint on mount', async () => {
    getMock.mockResolvedValue({ data: healthy });
    render(<NetworkStatus />);
    await flush();

    expect(getMock).toHaveBeenCalledWith('/stellar/network-status');
  });

  it('renders nothing while the first request is pending', () => {
    getMock.mockReturnValue(new Promise(() => undefined));
    const { container } = render(<NetworkStatus />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the network name and the Horizon and Soroban latencies', async () => {
    getMock.mockResolvedValue({ data: healthy });
    render(<NetworkStatus />);
    await flush();

    expect(screen.getByText('Stellar testnet')).toBeInTheDocument();
    expect(screen.getByText('Horizon')).toBeInTheDocument();
    expect(screen.getByText('120ms')).toBeInTheDocument();
    expect(screen.getByText('Soroban')).toBeInTheDocument();
    expect(screen.getByText('480ms')).toBeInTheDocument();
  });

  it('colours the indicator by Horizon health', async () => {
    getMock.mockResolvedValue({
      data: { ...healthy, horizon: { ...healthy.horizon, status: 'down' } },
    });
    const { container } = render(<NetworkStatus />);
    await flush();

    const indicator = container.querySelector('.animate-pulse');
    expect(indicator).toHaveClass('bg-red-500');
  });

  it('renders nothing when the request fails', async () => {
    getMock.mockRejectedValue(new Error('offline'));
    const { container } = render(<NetworkStatus />);
    await flush();

    expect(container).toBeEmptyDOMElement();
  });

  it('polls again every 30 seconds', async () => {
    getMock.mockResolvedValue({ data: healthy });
    render(<NetworkStatus />);
    await flush();
    expect(getMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('stops polling after unmount', async () => {
    getMock.mockResolvedValue({ data: healthy });
    const { unmount } = render(<NetworkStatus />);
    await flush();

    unmount();
    await act(async () => {
      vi.advanceTimersByTime(90_000);
    });

    expect(getMock).toHaveBeenCalledTimes(1);
  });
});
