import { Locator, Page } from '@playwright/test';

export interface TestUser {
  email: string;
  password: string;
}

/**
 * Creates a unique test user per invocation.
 */
export function uniqueUser(prefix = 'e2e'): TestUser {
  const ts = Date.now();
  return {
    email: `${prefix}_${ts}@example.com`,
    password: 'Test@1234!',
  };
}

/**
 * `/auth/register` — locators use `data-testid` attributes first, with
 * label-based fallbacks so the page object works even before the front-end
 * team lands the `data-testid` attributes on every element.
 *
 * Required `data-testid` values:
 *   register-email, register-password, register-confirm-password,
 *   register-submit, register-error
 */
export class RegisterPage {
  /** Email input — `data-testid="register-email"` */
  readonly email: Locator;
  /** Password input — `data-testid="register-password"` */
  readonly password: Locator;
  /** Confirm-password input — `data-testid="register-confirm-password"` */
  readonly confirmPassword: Locator;
  /** Submit button — `data-testid="register-submit"` */
  readonly submitButton: Locator;
  /** Inline error message — `data-testid="register-error"` */
  readonly errorMessage: Locator;

  constructor(readonly page: Page) {
    this.email = page
      .getByTestId('register-email')
      .or(page.getByLabel(/email/i));
    this.password = page
      .getByTestId('register-password')
      .or(page.getByLabel(/^password$/i));
    this.confirmPassword = page
      .getByTestId('register-confirm-password')
      .or(page.getByLabel(/confirm password/i));
    this.submitButton = page
      .getByTestId('register-submit')
      .or(page.getByRole('button', { name: /register|sign up|create account/i }));
    this.errorMessage = page
      .getByTestId('register-error')
      .or(page.getByRole('alert'))
      .or(page.getByText(/invalid|already|error/i));
  }

  async goto() {
    await this.page.goto('/auth/register');
  }

  async register(user: TestUser) {
    await this.goto();
    await this.email.fill(user.email);
    await this.password.fill(user.password);
    await this.confirmPassword.fill(user.password);
    await this.submitButton.click();
  }
}

/**
 * `/auth/login` — locators use `data-testid` attributes first.
 *
 * Required `data-testid` values:
 *   login-email, login-password, login-submit, login-error, logout-button
 */
export class LoginPage {
  /** Email input — `data-testid="login-email"` */
  readonly email: Locator;
  /** Password input — `data-testid="login-password"` */
  readonly password: Locator;
  /** Submit button — `data-testid="login-submit"` */
  readonly submitButton: Locator;
  /** Error message element — `data-testid="login-error"` */
  readonly errorMessage: Locator;
  /** Logout button (on dashboard/navbar) — `data-testid="logout-button"` */
  readonly logoutButton: Locator;

  constructor(readonly page: Page) {
    this.email = page
      .getByTestId('login-email')
      .or(page.getByLabel(/email/i));
    this.password = page
      .getByTestId('login-password')
      .or(page.getByLabel(/^password$/i));
    this.submitButton = page
      .getByTestId('login-submit')
      .or(page.getByRole('button', { name: /log in|sign in/i }));
    this.errorMessage = page
      .getByTestId('login-error')
      .or(page.getByRole('alert'))
      .or(page.getByText(/invalid|incorrect|error|failed/i));
    this.logoutButton = page
      .getByTestId('logout-button')
      .or(page.getByRole('button', { name: /logout|sign out|log out/i }));
  }

  async goto() {
    await this.page.goto('/auth/login');
  }

  /** Fills and submits the login form on the current page. */
  async submit(user: TestUser) {
    await this.email.fill(user.email);
    await this.password.fill(user.password);
    await this.submitButton.click();
  }

  async login(user: TestUser) {
    await this.goto();
    await this.submit(user);
  }

  /** Logs in only if registration redirected to the login page; returns whether it did. */
  async loginIfRedirected(user: TestUser): Promise<boolean> {
    if (!this.page.url().includes('login')) return false;
    await this.submit(user);
    return true;
  }

  async logout() {
    await this.logoutButton.click();
  }
}

/** Registers a fresh user, then logs in explicitly via `/auth/login`. */
export async function registerAndLogin(page: Page, user: TestUser) {
  await new RegisterPage(page).register(user);
  await new LoginPage(page).login(user);
}
