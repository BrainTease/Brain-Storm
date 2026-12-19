import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, it, expect, vi } from 'vitest';

import { Field, FieldFeedback, useFieldA11y, slugifyLabel } from '@/components/ui/form';
import { TextArea } from '@/components/ui/form/TextArea';

describe('form/Field layout shell', () => {
  it('associates the label with the control via htmlFor', () => {
    render(
      <Field fieldId="bio" label="Bio">
        <textarea id="bio" />
      </Field>
    );

    expect(screen.getByLabelText('Bio')).toBe(screen.getByRole('textbox'));
  });

  it('renders no label element when label is omitted', () => {
    const { container } = render(
      <Field fieldId="x">
        <input id="x" />
      </Field>
    );

    expect(container.querySelector('label')).toBeNull();
  });

  it('shows the error as an alert and suppresses helper text', () => {
    render(
      <Field fieldId="email" error="Required" helperText="We never share it">
        <input id="email" />
      </Field>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Required');
    expect(screen.queryByText('We never share it')).not.toBeInTheDocument();
  });

  it('shows helper text when there is no error', () => {
    render(
      <Field fieldId="email" helperText="We never share it">
        <input id="email" />
      </Field>
    );

    expect(screen.getByText('We never share it')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders nothing for feedback when neither error nor helper text is given', () => {
    const { container } = render(<FieldFeedback fieldId="f" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('useFieldA11y', () => {
  function Probe(props: { id?: string; label?: string; error?: string; helperText?: string }) {
    const { fieldId, a11yProps } = useFieldA11y(props);
    return <input data-field-id={fieldId} {...a11yProps} />;
  }

  it('derives the id from the label when no id is given', () => {
    render(<Probe label="First Name" />);
    expect(screen.getByRole('textbox')).toHaveAttribute('id', 'first-name');
  });

  it('prefers an explicit id over the label', () => {
    render(<Probe id="custom" label="First Name" />);
    expect(screen.getByRole('textbox')).toHaveAttribute('id', 'custom');
  });

  it('points aria-describedby at the error message when invalid', () => {
    render(<Probe id="pw" error="Too short" helperText="Min 8" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'pw-error');
  });

  it('points aria-describedby at the helper text when valid', () => {
    render(<Probe id="pw" helperText="Min 8" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(input).toHaveAttribute('aria-describedby', 'pw-helper');
  });

  it('omits aria-describedby when there is no error or helper text', () => {
    render(<Probe id="plain" />);
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-describedby');
  });

  it('generates a stable id when neither id nor label is provided', () => {
    render(<Probe />);
    expect(screen.getByRole('textbox').getAttribute('id')).toBeTruthy();
  });
});

describe('slugifyLabel', () => {
  it('returns undefined for a missing or empty label', () => {
    expect(slugifyLabel(undefined)).toBeUndefined();
    expect(slugifyLabel('')).toBeUndefined();
  });

  it('lowercases and hyphenates whitespace runs', () => {
    expect(slugifyLabel('Email  Address')).toBe('email-address');
  });
});

describe('TextArea', () => {
  it('renders a labelled textarea that is found by role', () => {
    render(<TextArea label="Description" />);
    expect(screen.getByRole('textbox', { name: 'Description' }).tagName).toBe('TEXTAREA');
  });

  it('defaults to four rows', () => {
    render(<TextArea label="Notes" />);
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveAttribute('rows', '4');
  });

  it('honours a custom row count', () => {
    render(<TextArea label="Notes" rows={9} />);
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveAttribute('rows', '9');
  });

  it('marks the control invalid and links the error message', () => {
    render(<TextArea label="Notes" error="Cannot be empty" />);
    const area = screen.getByRole('textbox', { name: 'Notes' });

    expect(area).toHaveAttribute('aria-invalid', 'true');
    expect(area).toHaveAccessibleDescription('Cannot be empty');
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot be empty');
  });

  it('exposes helper text as the accessible description when valid', () => {
    render(<TextArea label="Notes" helperText="Markdown is supported" />);
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveAccessibleDescription(
      'Markdown is supported'
    );
  });

  it('forwards the ref to the underlying textarea element', () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(<TextArea label="Notes" ref={ref} />);
    expect(ref.current).toBe(screen.getByRole('textbox', { name: 'Notes' }));
  });

  it('calls onChange as the user types', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TextArea label="Notes" onChange={onChange} />);

    await user.type(screen.getByRole('textbox', { name: 'Notes' }), 'hi');

    expect(onChange).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('hi');
  });

  it('does not accept typing when disabled', async () => {
    const user = userEvent.setup();
    render(<TextArea label="Notes" disabled />);

    const area = screen.getByRole('textbox', { name: 'Notes' });
    await user.type(area, 'blocked');

    expect(area).toBeDisabled();
    expect(area).toHaveValue('');
  });
});
