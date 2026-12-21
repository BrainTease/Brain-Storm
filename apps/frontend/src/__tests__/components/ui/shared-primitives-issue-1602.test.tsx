import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Card } from '@/components/ui/Card';

describe('shared UI primitives (#1602)', () => {
  it('forwards native button attributes and handlers', () => {
    const onClick = vi.fn();
    render(
      <Button aria-label="Save item" data-testid="save" onClick={onClick}>
        Save
      </Button>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save item' }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByTestId('save')).toHaveAttribute('type', 'button');
  });

  it('preserves accessible input props', () => {
    render(<Input aria-label="Email address" name="email" placeholder="you@example.com" />);
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveAttribute('name', 'email');
  });

  it('renders a modal dialog with title, content, and close callback', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} title="Confirm action">
        Are you sure?
      </Modal>
    );
    expect(screen.getByRole('dialog', { name: 'Confirm action' })).toHaveTextContent(
      'Are you sure?'
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('renders card children and custom classes', () => {
    const { container } = render(<Card className="issue-card">Card content</Card>);
    expect(screen.getByText('Card content')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('issue-card');
  });
});
