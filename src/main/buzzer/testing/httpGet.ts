// A plain GET for server tests. Not `fetch`: undici's pooled sockets trip an internal
// assertion on Windows when the server answers `Connection: close` and ends the socket.

import { get } from 'node:http'

export interface HttpGetResult {
  readonly status: number
  readonly contentType: string | undefined
  readonly body: string
}

export function httpGet(url: string): Promise<HttpGetResult> {
  return new Promise((resolve, reject) => {
    const request = get(url, { agent: false }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('error', reject)
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 0,
          contentType: response.headers['content-type'],
          body: Buffer.concat(chunks).toString('utf8'),
        })
      })
    })
    request.on('error', reject)
  })
}
