import type { AuthUser } from '../domain/types';

export function isAdminPortalUser(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return (
    user.role === 'ADMIN' ||
    (user.role as string) === 'SUPER_ADMIN' ||
    Boolean(user.isSuperAdmin)
  );
}

export function resolvePostAuthRoute(user: AuthUser | null): string {
  if (!user) return '/(public)';
  if (isAdminPortalUser(user)) return '/admin-web-only';
  switch (user.role) {
    case 'CUSTOMER':
      return '/(customer)';
    case 'DRIVER':
      return '/(driver)';
    case 'OPERATIONS_STAFF':
      return '/(ops)';
    default:
      return '/(public)';
  }
}

export function resolveExpectedGroupForUser(user: AuthUser | null): string {
  if (!user) return '(public)';
  if (isAdminPortalUser(user)) return 'admin-web-only';
  switch (user.role) {
    case 'CUSTOMER':
      return '(customer)';
    case 'DRIVER':
      return '(driver)';
    case 'OPERATIONS_STAFF':
      return '(ops)';
    default:
      return '(public)';
  }
}
