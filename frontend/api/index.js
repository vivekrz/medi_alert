export const config = {
  api: {
    bodyParser: false,
  },
}

async function readBody(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  return Buffer.concat(chunks)
}

export default async function handler(request, response) {
  const backendUrl = process.env.BACKEND_URL?.replace(/\/+$/, '')
  if (!backendUrl) {
    return response.status(503).json({ message: 'Backend is not configured. Set BACKEND_URL in the Vercel project.' })
  }

  try {
    const requestUrl = new URL(request.url, 'https://vercel.local')
    const route = requestUrl.searchParams.get('path')
    if (!route) return response.status(400).json({ message: 'API route is missing' })
    requestUrl.searchParams.delete('path')
    const query = requestUrl.searchParams.toString()
    const target = `${backendUrl}/api/${route}${query ? `?${query}` : ''}`
    const headers = new Headers()
    for (const name of ['accept', 'content-type', 'cookie', 'origin', 'user-agent']) {
      const value = request.headers[name]
      if (value) headers.set(name, Array.isArray(value) ? value.join(', ') : value)
    }

    const hasBody = !['GET', 'HEAD'].includes(request.method)
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      ...(hasBody ? { body: await readBody(request), duplex: 'half' } : {}),
      redirect: 'manual',
    })

    response.statusCode = upstream.status
    response.setHeader('cache-control', 'no-store')
    const contentType = upstream.headers.get('content-type')
    if (contentType) response.setHeader('content-type', contentType)
    const cookies = upstream.headers.getSetCookie()
    if (cookies.length) response.setHeader('set-cookie', cookies)
    if (upstream.status === 204 || upstream.status === 304) return response.end()
    return response.end(Buffer.from(await upstream.arrayBuffer()))
  } catch (error) {
    console.error('Backend proxy request failed:', error)
    return response.status(502).json({ message: 'Could not reach the MediCare backend.' })
  }
}
