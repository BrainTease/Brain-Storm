import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Navbar } from '@/components/layout/Navbar';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe('semantic navigation landmarks (#1607)', () => {
  it('exposes the site navigation with an accessible name', () => {
    render(<Navbar />);
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });
});
