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
