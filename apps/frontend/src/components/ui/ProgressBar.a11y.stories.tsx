import type { Meta, StoryObj } from '@storybook/react';

import { ProgressBar } from './ProgressBar';

const meta = {
  title: 'UI/ProgressBar/Accessibility',
  component: ProgressBar,
  tags: ['autodocs'],
  parameters: {
    a11y: { config: { rules: [{ id: 'aria-progressbar-name', enabled: true }] } },
  },
} satisfies Meta<typeof ProgressBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithAccessibleName: Story = {
  args: { value: 40, label: 'Course completion' },
};

export const WithoutVisibleLabel: Story = {
  args: { value: 75 },
};
