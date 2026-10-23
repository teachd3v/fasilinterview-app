import { create } from 'zustand'
import { useInterviewStore } from './useInterviewStore'

export type Role = 'super_admin' | 'admin' | 'interviewer'

export interface AuthUser {
  id: number
  email: string
  name: string
  role: Role
  mustChangePassword: boolean
}

interface AuthState {
  status: 'loading' | 'authed' | 'anon'
  user: AuthUser | null
  fetchMe: () => Promise<void>
  login: (email: string, password: string) => Promise<string | null>
  logout: () => Promise<void>
  setAnon: () => void
  clearMustChange: () => void
}

// Draft wawancara tersimpan di localStorage; jangan sampai terbawa ke akun lain.
const wipeDraft = () => useInterviewStore.getState().resetInterview()

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: 'loading',
  user: null,
  fetchMe: async () => {
    try {
      const res = await fetch('/api/auth/me')
      if (!res.ok) return set({ status: 'anon', user: null })
      const json = await res.json()
      set({ status: 'authed', user: json.user })
    } catch {
      set({ status: 'anon', user: null })
    }
  },
  login: async (email, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) return json.error || 'Gagal masuk'
    if (get().user?.id !== json.user.id) wipeDraft()
    set({ status: 'authed', user: json.user })
    return null
  },
  logout: async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    wipeDraft()
    set({ status: 'anon', user: null })
  },
  setAnon: () => set({ status: 'anon', user: null }),
  clearMustChange: () => set((s) => (s.user ? { user: { ...s.user, mustChangePassword: false } } : s)),
}))

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  interviewer: 'Interviewer',
}
