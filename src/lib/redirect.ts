/**
 * Redirects with a plain Location header. A relative path keeps the browser on whatever host it
 * used, which matters behind proxies such as GitHub Codespaces, where the server sees localhost.
 */
export function redirectTo(location: string, status = 303): Response {
  return new Response(null, { status, headers: { Location: location } });
}
