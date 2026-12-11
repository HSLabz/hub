export default defineNuxtRouteMiddleware(async (to) => {
  const { isAuthenticated, fetchCurrentUser } = useAuth();

  await fetchCurrentUser();

  const isLoginRoute = to.path === '/login';

  if (!isAuthenticated.value && !isLoginRoute) {
    const hasRedirectTarget = to.fullPath && to.fullPath !== '/';
    return navigateTo({
      path: '/login',
      query: hasRedirectTarget ? { redirect: to.fullPath } : undefined,
    });
  }

  if (isAuthenticated.value && isLoginRoute) {
    return navigateTo('/');
  }
});
