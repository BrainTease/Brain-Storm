import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  const createMockContext = (user: any, handler: any, classRef: any) => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
      getHandler: () => handler,
      getClass: () => classRef,
    } as ExecutionContext;
  };

  it('should allow access when no roles are required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const context = createMockContext({ role: 'student' }, jest.fn(), jest.fn());
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows access when an empty role list is declared', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([]);
    const context = createMockContext(undefined, jest.fn(), jest.fn());

    expect(guard.canActivate(context)).toBe(true);
  });

  it('should allow access when user has required role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);
    const context = createMockContext({ role: 'admin' }, jest.fn(), jest.fn());
    expect(guard.canActivate(context)).toBe(true);
  });

  it('should deny access when user does not have required role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);
    const context = createMockContext({ role: 'student' }, jest.fn(), jest.fn());
    expect(guard.canActivate(context)).toBe(false);
  });

  it('should deny access when no user in request', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);
    const context = createMockContext(null, jest.fn(), jest.fn());
    expect(guard.canActivate(context)).toBe(false);
  });

  it('denies access when the authenticated user has no role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);
    const context = createMockContext({}, jest.fn(), jest.fn());

    expect(guard.canActivate(context)).toBe(false);
  });

  it('should allow access when user has one of multiple required roles', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin', 'instructor']);
    const context = createMockContext({ role: 'instructor' }, jest.fn(), jest.fn());
    expect(guard.canActivate(context)).toBe(true);
  });

  it('checks handler and class metadata together for an override', () => {
    const handler = jest.fn();
    const controller = jest.fn();
    const getRoles = jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['instructor']);
    const context = createMockContext({ role: 'instructor' }, handler, controller);

    expect(guard.canActivate(context)).toBe(true);
    expect(getRoles).toHaveBeenCalledWith('roles', [handler, controller]);
  });
});
