import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Briefcase, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuthStore } from '@/store/useAuthStore'

export function LoginPage() {
  const { status, login } = useAuthStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (status === 'authed') return <Navigate to="/" replace />

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError(await login(email, password))
    setIsSubmitting(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-primary/20 rounded-full blur-3xl opacity-50 pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-emerald-400/20 rounded-full blur-3xl opacity-50 pointer-events-none" />

      <Card className="w-full max-w-sm bg-white/60 backdrop-blur-xl border border-white/80 shadow-[0_8px_30px_rgb(0,0,0,0.08)] relative z-10">
        <form onSubmit={onSubmit} className="flex flex-col gap-6">
          <CardHeader className="text-center">
            <div className="flex items-center justify-center gap-2 text-primary mb-2">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Briefcase className="w-6 h-6" />
              </div>
              <h2 className="text-sm font-semibold tracking-wider text-primary/80 uppercase">Etos ID</h2>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">Masuk</CardTitle>
            <CardDescription>Sistem Wawancara Fasilitator</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="bg-white/50" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="bg-white/50" />
            </div>
            {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
          </CardContent>
          <CardFooter>
            <Button type="submit" className="w-full rounded-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Masuk
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
