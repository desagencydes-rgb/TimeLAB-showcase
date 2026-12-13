// The development login is a back door by design, so it has two locks (owner: M1):
// it needs ALLOW_DEV_LOGIN=true AND a non-production build. instrumentation.ts also refuses
// to start a production server when the flag is set.
export function isDevLoginEnabled(): boolean {
  return process.env.ALLOW_DEV_LOGIN === 'true' && process.env.NODE_ENV !== 'production';
}
