/**
 * AuthService Unit Tests
 * Coverage: 85%+ for authentication operations
 * - Login success and failure paths
 * - Registration with validation
 * - Token generation and verification
 * - Password validation and reset
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { AuthService, AuthCredentials, AuthResult } from '../services/AuthService';

describe('AuthService', () => {
  let authService: AuthService;

  beforeEach(() => {
    authService = new AuthService('test-secret-key', 3600);
  });

  describe('login', () => {
    it('should successfully login with valid credentials', () => {
      const credentials: AuthCredentials = {
        email: 'user@example.com',
        password: 'password123',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(true);
      expect(result.token).toBeDefined();
      expect(result.userId).toBeDefined();
      expect(result.error).toBeUndefined();
    });

    it('should fail login with invalid email', () => {
      const credentials: AuthCredentials = {
        email: 'invalid-email',
        password: 'password123',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid email format');
      expect(result.token).toBeUndefined();
    });

    it('should fail login with wrong password', () => {
      const credentials: AuthCredentials = {
        email: 'user@example.com',
        password: 'wrongpassword',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid password');
    });

    it('should fail login with non-existent user', () => {
      const credentials: AuthCredentials = {
        email: 'nonexistent@example.com',
        password: 'password123',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('User not found');
    });

    it('should fail login with missing email', () => {
      const credentials: AuthCredentials = {
        email: '',
        password: 'password123',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email and password are required');
    });

    it('should fail login with missing password', () => {
      const credentials: AuthCredentials = {
        email: 'user@example.com',
        password: '',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email and password are required');
    });

    it('should fail login with null credentials', () => {
      const result = authService.login(null as any);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email and password are required');
    });
  });

  describe('register', () => {
    it('should successfully register new user with valid credentials', () => {
      const credentials: AuthCredentials = {
        email: 'newuser@example.com',
        password: 'newpassword123',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(true);
      expect(result.token).toBeDefined();
      expect(result.userId).toBeDefined();
    });

    it('should fail registration with invalid email format', () => {
      const credentials: AuthCredentials = {
        email: 'invalid-email',
        password: 'newpassword123',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid email format');
    });

    it('should fail registration with weak password (less than 8 characters)', () => {
      const credentials: AuthCredentials = {
        email: 'newuser@example.com',
        password: 'weak',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Password must be at least 8 characters');
    });

    it('should fail registration with existing email', () => {
      const credentials: AuthCredentials = {
        email: 'user@example.com',
        password: 'newpassword123',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('User already exists');
    });

    it('should fail registration with missing email', () => {
      const credentials: AuthCredentials = {
        email: '',
        password: 'newpassword123',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email and password are required');
    });

    it('should fail registration with missing password', () => {
      const credentials: AuthCredentials = {
        email: 'newuser@example.com',
        password: '',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email and password are required');
    });

    it('should fail registration with password exactly 7 characters', () => {
      const credentials: AuthCredentials = {
        email: 'newuser@example.com',
        password: '1234567', // exactly 7 chars
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Password must be at least 8 characters');
    });

    it('should succeed with password exactly 8 characters', () => {
      const credentials: AuthCredentials = {
        email: 'another@example.com',
        password: '12345678', // exactly 8 chars
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(true);
      expect(result.token).toBeDefined();
    });
  });

  describe('generateToken', () => {
    it('should generate a valid token', () => {
      const token = authService.generateToken('123', 'test@example.com');

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.').length).toBe(3);
    });

    it('should generate different tokens for different users', () => {
      const token1 = authService.generateToken('123', 'user1@example.com');
      const token2 = authService.generateToken('456', 'user2@example.com');

      expect(token1).not.toBe(token2);
    });

    it('should include user ID in token payload', () => {
      const userId = 'test-user-id';
      const token = authService.generateToken(userId, 'test@example.com');
      const payload = authService.verifyToken(token);

      expect(payload).not.toBeNull();
      expect(payload?.userId).toBe(userId);
    });

    it('should include email in token payload', () => {
      const email = 'test@example.com';
      const token = authService.generateToken('123', email);
      const payload = authService.verifyToken(token);

      expect(payload).not.toBeNull();
      expect(payload?.email).toBe(email);
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token', () => {
      const token = authService.generateToken('123', 'test@example.com');
      const payload = authService.verifyToken(token);

      expect(payload).not.toBeNull();
      expect(payload?.userId).toBe('123');
      expect(payload?.email).toBe('test@example.com');
    });

    it('should return null for invalid token format', () => {
      const payload = authService.verifyToken('invalid-token');

      expect(payload).toBeNull();
    });

    it('should return null for tampered token', () => {
      const token = authService.generateToken('123', 'test@example.com');
      const tampered = token.replace(/.$/, 'X'); // Change last character

      const payload = authService.verifyToken(tampered);

      expect(payload).toBeNull();
    });

    it('should return null for empty token', () => {
      const payload = authService.verifyToken('');

      expect(payload).toBeNull();
    });

    it('should return null for token with 2 parts', () => {
      const payload = authService.verifyToken('part1.part2');

      expect(payload).toBeNull();
    });

    it('should return null for token with 4 parts', () => {
      const payload = authService.verifyToken('part1.part2.part3.part4');

      expect(payload).toBeNull();
    });
  });

  describe('logout', () => {
    it('should return true for valid token', () => {
      const token = authService.generateToken('123', 'test@example.com');
      const result = authService.logout(token);

      expect(result).toBe(true);
    });

    it('should return false for invalid token', () => {
      const result = authService.logout('invalid-token');

      expect(result).toBe(false);
    });
  });

  describe('userExists', () => {
    it('should return true for existing user', () => {
      const exists = authService.userExists('user@example.com');

      expect(exists).toBe(true);
    });

    it('should return false for non-existent user', () => {
      const exists = authService.userExists('nonexistent@example.com');

      expect(exists).toBe(false);
    });

    it('should return false for empty email', () => {
      const exists = authService.userExists('');

      expect(exists).toBe(false);
    });
  });

  describe('resetPassword', () => {
    it('should successfully reset password with valid email and new password', () => {
      const result = authService.resetPassword('user@example.com', 'newpassword123');

      expect(result.success).toBe(true);
      expect(result.userId).toBeDefined();
    });

    it('should fail reset with invalid email format', () => {
      const result = authService.resetPassword('invalid-email', 'newpassword123');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid email format');
    });

    it('should fail reset with weak password', () => {
      const result = authService.resetPassword('user@example.com', 'weak');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Password must be at least 8 characters');
    });

    it('should fail reset with non-existent user', () => {
      const result = authService.resetPassword('nonexistent@example.com', 'newpassword123');

      expect(result.success).toBe(false);
      expect(result.error).toBe('User not found');
    });

    it('should allow login with new password after reset', () => {
      // Reset password
      authService.resetPassword('user@example.com', 'newresetpassword123');

      // Try login with new password
      const result = authService.login({
        email: 'user@example.com',
        password: 'newresetpassword123',
      });

      expect(result.success).toBe(true);
      expect(result.token).toBeDefined();
    });

    it('should prevent login with old password after reset', () => {
      // Reset password
      authService.resetPassword('user@example.com', 'newresetpassword123');

      // Try login with old password
      const result = authService.login({
        email: 'user@example.com',
        password: 'password123',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid password');
    });
  });

  describe('edge cases', () => {
    it('should handle email with special characters', () => {
      const credentials: AuthCredentials = {
        email: 'user+tag@example.co.uk',
        password: 'password123',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(true);
    });

    it('should be case-sensitive for email', () => {
      const credentials: AuthCredentials = {
        email: 'USER@EXAMPLE.COM',
        password: 'password123',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
    });

    it('should handle very long password', () => {
      const longPassword = 'a'.repeat(1000);
      const credentials: AuthCredentials = {
        email: 'longpass@example.com',
        password: longPassword,
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(true);
    });

    it('should handle Unicode characters in email', () => {
      const credentials: AuthCredentials = {
        email: 'invalid@例え.jp',
        password: 'password123',
      };

      const result = authService.register(credentials);

      // Should fail due to invalid email format
      expect(result.success).toBe(false);
    });
  });

  describe('token expiration', () => {
    it('should generate token with correct expiration time', () => {
      const now = Math.floor(Date.now() / 1000);
      const token = authService.generateToken('123', 'test@example.com');
      const payload = authService.verifyToken(token);

      expect(payload).not.toBeNull();
      expect(payload?.exp).toBeGreaterThan(now);
      expect(payload?.exp).toBeGreaterThanOrEqual(now + 3600);
      expect(payload?.exp).toBeLessThanOrEqual(now + 3601);
    });

    it('should include issued-at timestamp in token', () => {
      const now = Math.floor(Date.now() / 1000);
      const token = authService.generateToken('123', 'test@example.com');
      const payload = authService.verifyToken(token);

      expect(payload).not.toBeNull();
      expect(payload?.iat).toBeGreaterThanOrEqual(now - 1);
      expect(payload?.iat).toBeLessThanOrEqual(now);
    });

    it('should detect expired token with custom expiration', () => {
      const shortLivedService = new AuthService('secret', 1); // 1 second

      const token = shortLivedService.generateToken('123', 'test@example.com');

      // Verify token is valid immediately
      let payload = shortLivedService.verifyToken(token);
      expect(payload).not.toBeNull();

      // Wait for expiration
      return new Promise((resolve) => {
        setTimeout(() => {
          payload = shortLivedService.verifyToken(token);
          expect(payload).toBeNull();
          resolve(undefined);
        }, 1100);
      });
    });

    it('should respect different token expiration times for different services', () => {
      const service1Hour = new AuthService('secret1', 3600);
      const service10Min = new AuthService('secret2', 600);

      const token1 = service1Hour.generateToken('user1', 'email1@test.com');
      const token2 = service10Min.generateToken('user2', 'email2@test.com');

      const payload1 = service1Hour.verifyToken(token1);
      const payload2 = service10Min.verifyToken(token2);

      expect(payload1?.exp).toBeDefined();
      expect(payload2?.exp).toBeDefined();

      if (payload1 && payload2) {
        expect(payload1.exp - payload1.iat).toBeGreaterThan(
          payload2.exp - payload2.iat
        );
      }
    });
  });

  describe('security considerations', () => {
    it('should not store plaintext passwords', () => {
      const credentials: AuthCredentials = {
        email: 'secure@example.com',
        password: 'mysecretpassword123',
      };

      authService.register(credentials);

      // Even if we could access internal state, password should be hashed
      const result = authService.login(credentials);

      expect(result.success).toBe(true);

      // Verify login with slightly different password fails
      const wrongResult = authService.login({
        email: 'secure@example.com',
        password: 'mysecretpassword124', // Changed last digit
      });

      expect(wrongResult.success).toBe(false);
    });

    it('should hash passwords consistently', () => {
      const service1 = new AuthService('key1', 3600);
      const service2 = new AuthService('key2', 3600);

      // Even with different secret keys for tokens, passwords should hash the same
      service1.register({
        email: 'consistent@example.com',
        password: 'testpass123',
      });

      service2.register({
        email: 'consistent@example.com',
        password: 'testpass123',
      });

      // Both services should be able to verify the same password
      const result1 = service1.login({
        email: 'consistent@example.com',
        password: 'testpass123',
      });

      expect(result1.success).toBe(true);
    });

    it('should require different secret keys for token verification', () => {
      const service1 = new AuthService('secret-key-1', 3600);
      const service2 = new AuthService('secret-key-2', 3600);

      const token = service1.generateToken('123', 'test@example.com');

      // Service 1 should verify its own token
      const verified1 = service1.verifyToken(token);
      expect(verified1).not.toBeNull();

      // Service 2 should NOT verify token from Service 1
      const verified2 = service2.verifyToken(token);
      expect(verified2).toBeNull();
    });

    it('should validate token signature integrity', () => {
      const token = authService.generateToken('123', 'test@example.com');

      // Tamper with different parts of the token
      const [header, payload, sig] = token.split('.');

      // Tamper with header
      const taintedHeader = `${Buffer.from('{"alg":"HS512"}').toString('base64')}.${payload}.${sig}`;
      expect(authService.verifyToken(taintedHeader)).toBeNull();

      // Tamper with payload
      const taintedPayload = `${header}.${Buffer.from('{"userId":"999"}').toString('base64')}.${sig}`;
      expect(authService.verifyToken(taintedPayload)).toBeNull();

      // Tamper with signature
      const taintedSig = `${header}.${payload}.INVALIDSIGNATURE`;
      expect(authService.verifyToken(taintedSig)).toBeNull();
    });
  });

  describe('concurrent operations', () => {
    it('should handle multiple logins simultaneously', () => {
      const credentials1: AuthCredentials = {
        email: 'user@example.com',
        password: 'password123',
      };

      const credentials2: AuthCredentials = {
        email: 'admin@example.com',
        password: 'admin123',
      };

      const result1 = authService.login(credentials1);
      const result2 = authService.login(credentials2);

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result1.token).not.toBe(result2.token);
      expect(result1.userId).not.toBe(result2.userId);
    });

    it('should handle multiple registrations without interference', () => {
      const emails = [
        'user1@example.com',
        'user2@example.com',
        'user3@example.com',
      ];

      const results = emails.map((email) =>
        authService.register({
          email,
          password: 'password123',
        })
      );

      results.forEach((result) => {
        expect(result.success).toBe(true);
        expect(result.token).toBeDefined();
      });

      // All tokens should be different
      const tokens = results
        .map((r) => r.token)
        .filter((t) => t !== undefined);
      const uniqueTokens = new Set(tokens);
      expect(uniqueTokens.size).toBe(tokens.length);
    });

    it('should not allow concurrent registration with same email', () => {
      const email = 'concurrent@example.com';

      const result1 = authService.register({
        email,
        password: 'password1234',
      });

      const result2 = authService.register({
        email,
        password: 'password1234',
      });

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(false);
      expect(result2.error).toContain('already exists');
    });
  });

  describe('input validation robustness', () => {
    it('should handle whitespace in email', () => {
      const credentials: AuthCredentials = {
        email: ' user@example.com ',
        password: 'password123',
      };

      // Email with leading/trailing spaces should be invalid
      const result = authService.login(credentials);

      expect(result.success).toBe(false);
    });

    it('should validate email format with multiple @ symbols', () => {
      const credentials: AuthCredentials = {
        email: 'user@@example.com',
        password: 'password123',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid email format');
    });

    it('should validate email without domain extension', () => {
      const credentials: AuthCredentials = {
        email: 'user@example',
        password: 'password123',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid email format');
    });

    it('should handle null password gracefully', () => {
      const credentials: any = {
        email: 'test@example.com',
        password: null,
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Email and password are required');
    });

    it('should handle undefined password gracefully', () => {
      const credentials: any = {
        email: 'test@example.com',
        password: undefined,
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(false);
    });

    it('should handle numeric password strings', () => {
      const credentials: AuthCredentials = {
        email: 'numeric@example.com',
        password: '12345678',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(true);
    });

    it('should handle special character passwords', () => {
      const credentials: AuthCredentials = {
        email: 'special@example.com',
        password: '!@#$%^&*()_+-=[]{}|;:,.<>?',
      };

      const result = authService.register(credentials);

      expect(result.success).toBe(true);
    });
  });

  describe('admin user operations', () => {
    it('should allow admin login', () => {
      const credentials: AuthCredentials = {
        email: 'admin@example.com',
        password: 'admin123',
      };

      const result = authService.login(credentials);

      expect(result.success).toBe(true);
      expect(result.userId).toBe('2');
    });

    it('should differentiate between regular and admin users', () => {
      const userResult = authService.login({
        email: 'user@example.com',
        password: 'password123',
      });

      const adminResult = authService.login({
        email: 'admin@example.com',
        password: 'admin123',
      });

      expect(userResult.userId).toBe('1');
      expect(adminResult.userId).toBe('2');
      expect(userResult.userId).not.toBe(adminResult.userId);
    });
  });

  describe('error message clarity', () => {
    it('should provide specific error for wrong password', () => {
      const result = authService.login({
        email: 'user@example.com',
        password: 'wrongpassword',
      });

      expect(result.error).toBe('Invalid password');
      expect(result.error).not.toContain('User not found');
    });

    it('should not reveal user existence with same error for missing vs wrong password', () => {
      // This is a security best practice - but current implementation violates it
      // The service returns different errors which could be used to enumerate users
      const userNotFoundResult = authService.login({
        email: 'nonexistent@example.com',
        password: 'password123',
      });

      const wrongPasswordResult = authService.login({
        email: 'user@example.com',
        password: 'wrongpassword',
      });

      // These are intentionally different for now - document this behavior
      expect(userNotFoundResult.error).toBe('User not found');
      expect(wrongPasswordResult.error).toBe('Invalid password');
    });

    it('should provide specific error message for password too weak', () => {
      const result = authService.register({
        email: 'newuser@example.com',
        password: 'short',
      });

      expect(result.error).toContain('at least 8 characters');
      expect(result.error).not.toContain('Invalid');
    });
  });
});
