export async function api(path, { method = 'GET', body, signal, expectedUser } = {}) {
  const timeout = AbortSignal.timeout(20_000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (expectedUser) headers['X-Expected-User-Id'] = expectedUser;

  const uncertain = method !== 'GET' && path.startsWith('/readings')
    ? ' Check your readings before retrying. The change may have been saved.' : '';
  let response;
  let data;
  try {
    response = await fetch('/api' + path, {
      method, signal: combined, credentials: 'include', headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 204) return;
    if (response.headers.get('content-type')?.includes('application/json')) {
      data = await response.json();
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new Error('Request timed out after 20 seconds.' + uncertain);
    throw new Error('Connection interrupted. Check your connection.' + (uncertain || ' Please try again.'));
  }
  if (!response.ok || !data) {
    const message = data?.error || 'Unable to reach Sweety. Please try again.';
    throw Object.assign(new Error(message + (response.status >= 500 || !data ? uncertain : '')), {
      status: response.status, fields: data?.fields,
    });
  }
  return data;
}
