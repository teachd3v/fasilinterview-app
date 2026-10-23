import { useAuthStore } from '@/store/useAuthStore'

// Sesi berakhir (401) di request mana pun -> kembali ke halaman login.
export function installAuthFetch() {
  const original = window.fetch.bind(window)
  window.fetch = async (...args) => {
    const res = await original(...args)
    const url = typeof args[0] === 'string' ? args[0] : args[0] instanceof Request ? args[0].url : String(args[0])
    if (res.status === 401 && url.startsWith('/api/') && !url.startsWith('/api/auth/')) {
      useAuthStore.getState().setAnon()
    }
    return res
  }
}

// Helper JSON kecil untuk halaman kelola data: mengembalikan { ok, json } tanpa melempar error.
export async function api(url: string, method = 'GET', body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  return { ok: res.ok, json }
}
