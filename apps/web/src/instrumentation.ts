// Startup checks (owner: M1). A production server refuses to start with unsafe settings.
export function register() {
  if (process.env.NODE_ENV !== 'production') return;
  const problems: string[] = [];
  if (process.env.ALLOW_DEV_LOGIN === 'true')
    problems.push('ALLOW_DEV_LOGIN must not be true in production');
  if ((process.env.AUTH_SECRET ?? '').length < 32)
    problems.push('AUTH_SECRET must be at least 32 characters');
  if (process.env.AUTH_SECRET?.startsWith('replace'))
    problems.push('AUTH_SECRET still has its example value');
  // 32 bytes in base64 is 44 characters ending in one "=" (no Buffer here: this also runs on edge).
  if (!/^[A-Za-z0-9+/]{43}=$/.test(process.env.MFA_ENCRYPTION_KEY ?? ''))
    problems.push('MFA_ENCRYPTION_KEY must be 32 random bytes in base64 (openssl rand -base64 32)');
  if (problems.length > 0) {
    const message = `Refusing to start:\n- ${problems.join('\n- ')}`;
    // Fail closed: exit so nothing is served and the supervisor sees the failure.
    if (process.env.NEXT_RUNTIME === 'nodejs') {
      console.error(message);
      process.exit(1);
    }
    throw new Error(message);
  }
}
