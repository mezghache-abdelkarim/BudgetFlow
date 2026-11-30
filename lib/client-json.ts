/** Keep monetary DTO values as decimal strings, including values used to initialize forms. */
export async function clientJson(response: Response): Promise<any> {
  return response.json()
}
export async function clientFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetch(input, init)
  } catch {
    return Response.json(
      { error: 'Connection unavailable. Please try again.' },
      { status: 503 },
    )
  }
}
