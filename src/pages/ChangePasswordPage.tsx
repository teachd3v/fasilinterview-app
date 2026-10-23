import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuthStore } from '@/store/useAuthStore'

export function ChangePasswordPage() {
  const navigate = useNavigate()
  const { user, clearMustChange } = useAuthStore()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (newPassword !== confirm) return setError('Konfirmasi password tidak sama')
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) return setError(json.error || 'Gagal mengganti password')
      clearMustChange()
      navigate('/', { replace: true })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="w-full max-w-sm bg-white/60 backdrop-blur-xl border border-white/80 shadow-lg">
        <form onSubmit={onSubmit} className="flex flex-col gap-6">
          <CardHeader className="text-center">
            <div className="mx-auto p-2 bg-primary/10 rounded-lg w-fit text-primary mb-2"><KeyRound className="w-6 h-6" /></div>
            <CardTitle className="text-xl">Ganti Password</CardTitle>
            <CardDescription>
              {user?.mustChangePassword ? 'Demi keamanan, buat password baru sebelum melanjutkan.' : 'Masukkan password saat ini dan password baru.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cur">Password saat ini</Label>
              <Input id="cur" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="bg-white/50" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new">Password baru (min. 8 karakter)</Label>
              <Input id="new" type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="bg-white/50" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cfm">Ulangi password baru</Label>
              <Input id="cfm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="bg-white/50" />
            </div>
            {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
          </CardContent>
          <CardFooter>
            <Button type="submit" className="w-full rounded-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Simpan Password
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
