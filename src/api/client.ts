export class RequestError extends Error {}

export async function api<T>(path:string, body?:object, method:'GET'|'POST'|'PATCH' = body ? 'POST' : 'GET'):Promise<T> {
  const response = await fetch('/api/'+path, {
    method,
    cache: path === 'me' || path.startsWith('me/') || path.startsWith('auth/') ? 'no-store' : 'default',
    headers: body ? {'Content-Type':'application/json'} : {},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => null)
    throw new RequestError(response.status === 401 ? 'UNAUTHENTICATED' : detail?.code ?? 'REQUEST_FAILED')
  }
  return response.status === 204 ? undefined as T : response.json()
}
