import { UnauthorizedException } from '@nestjs/common';
import { FirebaseAuthGuard, OptionalAuthGuard } from './firebase-auth.guard';

const executionContext = (authorization?: string) => {
  const request: { headers: { authorization?: string }; user?: unknown } = {
    headers: authorization ? { authorization } : {},
  };
  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
    },
  };
};

describe('FirebaseAuthGuard', () => {
  it('rejects missing or malformed bearer headers', async () => {
    const authService = { verifyAndProvision: jest.fn() };
    const guard = new FirebaseAuthGuard(authService as never, {} as never);

    await expect(guard.canActivate(executionContext().context as never)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      guard.canActivate(executionContext('Basic abc').context as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches a verified user to the request', async () => {
    const user = { id: 'user-1', roles: ['GUEST'] };
    const authService = { verifyAndProvision: jest.fn().mockResolvedValue(user), isAuthConfigured: () => true };
    const guard = new FirebaseAuthGuard(authService as never, {} as never);
    const execution = executionContext('Bearer firebase-token');

    await expect(guard.canActivate(execution.context as never)).resolves.toBe(true);
    expect(authService.verifyAndProvision).toHaveBeenCalledWith('firebase-token');
    expect(execution.request.user).toBe(user);
  });

  it('rejects invalid or suspended users', async () => {
    const authService = { verifyAndProvision: jest.fn().mockResolvedValue(null), isAuthConfigured: () => true };
    const guard = new FirebaseAuthGuard(authService as never, {} as never);

    await expect(
      guard.canActivate(executionContext('Bearer expired').context as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects with a configuration message when Firebase Admin is not initialized', async () => {
    const authService = { verifyAndProvision: jest.fn(), isAuthConfigured: () => false };
    const guard = new FirebaseAuthGuard(authService as never, {} as never);

    await expect(
      guard.canActivate(executionContext('Bearer firebase-token').context as never),
    ).rejects.toThrow('Authentication is not configured on the server');
    expect(authService.verifyAndProvision).not.toHaveBeenCalled();
  });
});

describe('OptionalAuthGuard', () => {
  it('always allows anonymous requests', async () => {
    const authService = { verifyAndProvision: jest.fn() };
    const guard = new OptionalAuthGuard(authService as never);

    await expect(guard.canActivate(executionContext().context as never)).resolves.toBe(true);
    expect(authService.verifyAndProvision).not.toHaveBeenCalled();
  });

  it('attaches a valid optional user and still allows invalid tokens', async () => {
    const user = { id: 'user-2', roles: ['GUEST'] };
    const authService = { verifyAndProvision: jest.fn().mockResolvedValueOnce(user).mockResolvedValueOnce(null) };
    const guard = new OptionalAuthGuard(authService as never);
    const valid = executionContext('Bearer valid');
    const invalid = executionContext('Bearer invalid');

    await expect(guard.canActivate(valid.context as never)).resolves.toBe(true);
    await expect(guard.canActivate(invalid.context as never)).resolves.toBe(true);
    expect(valid.request.user).toBe(user);
    expect(invalid.request.user).toBeUndefined();
  });
});
