import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const appDir = path.resolve(__dirname, '../../app/[locale]');
const modules = [
  'profile/SecuritySettings.tsx',
  'profile/ReferralSection.tsx',
  'profile/WalletSection.tsx',
  'profile/LearningStats.tsx',
  'profile/NotificationPreferences.tsx',
];

describe('large page feature module boundaries', () => {
  it('keeps profile page sections in dedicated feature modules', () => {
    for (const module of modules) {
      expect(fs.existsSync(path.join(appDir, module)), `${module} should exist`).toBe(true);
    }
  });

  it('composes extracted sections from the profile route', () => {
    const page = fs.readFileSync(path.join(appDir, 'profile/page.tsx'), 'utf8');
    for (const module of [
      'SecuritySettings',
      'ReferralSection',
      'WalletSection',
      'LearningStats',
      'NotificationPreferences',
    ]) {
      expect(page).toContain(module);
    }
  });
});
