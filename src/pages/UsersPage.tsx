import { useCallback, useEffect, useState } from 'react'
import { Loader2, UserPlus, KeyRound, Trash2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { ROLE_LABEL, useAuthStore, type Role } from '@/store/useAuthStore'

type ManagedUser = {
  id: number
  email: string
  name: string
  role: Role
  isActive: boolean
  mustChangePassword: boolean
}

const ROLES: Role[] = ['super_admin', 'admin', 'interviewer']

type InterviewerOption = { id: number; name: string; email: string | null; hasAccount: boolean }
const EMPTY_FORM = { role: 'interviewer' as Role, interviewerId: '' as number | '', name: '', email: '', password: '' }

export function UsersPage() {
  const me = useAuthStore((s) => s.user)
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [interviewers, setInterviewers] = useState<InterviewerOption[]>([])
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null)
  const [resetPassword, setResetPassword] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { ok, json } = await api('/api/users', 'GET')
    if (ok) setUsers(json.data)
    const iv = await api('/api/interviewers')
    if (iv.ok) setInterviewers(iv.json.data)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const run = async (fn: () => Promise<{ ok: boolean; json: any }>, onDone?: () => void) => {
    setBusy(true)
    setError(null)
    const { ok, json } = await fn()
    setBusy(false)
    if (!ok) return setError(json.error || 'Terjadi kesalahan')
    onDone?.()
    await load()
  }

  const patch = (u: ManagedUser, changes: Partial<Pick<ManagedUser, 'role' | 'isActive'>>) =>
    run(() => api(`/api/users/${u.id}`, 'PATCH', changes))

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Kelola Akun</h1>
            <p className="text-slate-500 mt-1">Atur akun dan peran pengguna sistem wawancara.</p>
          </div>
          <Button onClick={() => { setForm(EMPTY_FORM); setError(null); setShowCreate(true) }} className="rounded-full">
            <UserPlus className="w-4 h-4 mr-2" /> Tambah Akun
          </Button>
        </div>

        {error && !showCreate && !resetTarget && (
          <p role="alert" className="text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{error}</p>
        )}

        <Card className="bg-white/60 backdrop-blur-xl shadow-lg border border-white/80 overflow-hidden">
          <CardHeader className="bg-white/40 border-b border-white/60">
            <CardTitle className="text-lg flex items-center gap-2"><Users className="w-5 h-5 text-primary" /> Daftar Akun ({users.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {isLoading ? (
              <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : (
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-6">Nama</TableHead>
                    <TableHead className="px-6">Email</TableHead>
                    <TableHead className="px-6">Peran</TableHead>
                    <TableHead className="px-6">Status</TableHead>
                    <TableHead className="px-6 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => {
                    const isMe = u.id === me?.id
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="px-6 font-medium">{u.name}{isMe && <span className="ml-2 text-xs text-slate-400">(Anda)</span>}</TableCell>
                        <TableCell className="px-6 text-slate-600">{u.email}</TableCell>
                        <TableCell className="px-6">
                          <select
                            aria-label={`Peran ${u.name}`}
                            value={u.role}
                            disabled={busy || isMe}
                            onChange={(e) => patch(u, { role: e.target.value as Role })}
                            className="h-8 rounded-md border border-slate-200 bg-white/70 px-2 text-sm disabled:opacity-60"
                          >
                            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                          </select>
                        </TableCell>
                        <TableCell className="px-6">
                          {u.isActive ? <Badge className="bg-emerald-500 hover:bg-emerald-600">Aktif</Badge> : <Badge variant="destructive">Nonaktif</Badge>}
                          {u.mustChangePassword && <span className="ml-2 text-xs text-amber-600">menunggu ganti password</span>}
                        </TableCell>
                        <TableCell className="px-6 text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" disabled={busy || isMe} onClick={() => patch(u, { isActive: !u.isActive })}>
                              {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </Button>
                            <Button variant="outline" size="sm" disabled={busy} onClick={() => { setResetTarget(u); setResetPassword(''); setError(null) }}>
                              <KeyRound className="w-3.5 h-3.5 mr-1" /> Reset
                            </Button>
                            <Button variant="outline" size="sm" disabled={busy || isMe} className="text-red-600 border-red-200 hover:bg-red-50" onClick={() => setDeleteTarget(u)} aria-label={`Hapus ${u.name}`}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              run(
                () =>
                  api(
                    '/api/users',
                    'POST',
                    form.role === 'interviewer'
                      ? { role: form.role, interviewerId: form.interviewerId, email: form.email || undefined, password: form.password }
                      : { role: form.role, name: form.name, email: form.email, password: form.password },
                  ),
                () => setShowCreate(false),
              )
            }}
          >
            <DialogHeader>
              <DialogTitle>Tambah Akun</DialogTitle>
              <DialogDescription>
                Untuk interviewer, nama dan email diambil dari Data Interviewer. Pengguna wajib mengganti password saat login pertama.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="r">Peran</Label>
                <select id="r" value={form.role} onChange={(e) => setForm({ ...EMPTY_FORM, role: e.target.value as Role, password: form.password })} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm">
                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </select>
              </div>
              {form.role === 'interviewer' ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="iv">Nama lengkap</Label>
                    <select
                      id="iv"
                      required
                      value={form.interviewerId}
                      onChange={(e) => {
                        const picked = interviewers.find((i) => i.id === Number(e.target.value))
                        setForm({ ...form, interviewerId: picked ? picked.id : '', email: picked?.email ?? '' })
                      }}
                      className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
                    >
                      <option value="">Pilih interviewer…</option>
                      {interviewers.filter((i) => !i.hasAccount).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                    {interviewers.filter((i) => !i.hasAccount).length === 0 && (
                      <p className="text-xs text-slate-500">Semua interviewer sudah punya akun. Tambahkan interviewer baru di menu Data Interviewer.</p>
                    )}
                  </div>
                  {(() => {
                    const picked = interviewers.find((i) => i.id === form.interviewerId)
                    return (
                      <div className="space-y-1.5">
                        <Label htmlFor="e">Email</Label>
                        <Input id="e" type="email" required value={form.email} readOnly={!!picked?.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={picked?.email ? 'bg-slate-100' : ''} />
                        {picked && !picked.email && <p className="text-xs text-amber-600">Email belum ada di data interviewer; isi di sini dan akan disimpan ke data interviewer.</p>}
                      </div>
                    )
                  })()}
                </>
              ) : (
                <>
                  <div className="space-y-1.5"><Label htmlFor="n">Nama lengkap</Label><Input id="n" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label htmlFor="e2">Email</Label><Input id="e2" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
                </>
              )}
              <div className="space-y-1.5"><Label htmlFor="p">Password sementara (min. 8 karakter)</Label><Input id="p" type="text" autoComplete="off" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
              {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>Batal</Button>
              <Button type="submit" disabled={busy}>{busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              run(() => api(`/api/users/${resetTarget!.id}/reset-password`, 'POST', { password: resetPassword }), () => setResetTarget(null))
            }}
          >
            <DialogHeader>
              <DialogTitle>Reset Password</DialogTitle>
              <DialogDescription>Password baru untuk {resetTarget?.name}. Semua sesi login akun ini akan dikeluarkan dan pengguna wajib menggantinya.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <Label htmlFor="rp">Password sementara (min. 8 karakter)</Label>
              <Input id="rp" type="text" autoComplete="off" required minLength={8} value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} />
              {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>Batal</Button>
              <Button type="submit" disabled={busy}>{busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Reset</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus akun?</DialogTitle>
            <DialogDescription>
              Akun {deleteTarget?.name} ({deleteTarget?.email}) akan dihapus permanen. Riwayat penilaiannya tetap tersimpan. Gunakan Nonaktifkan jika hanya ingin mencabut akses.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
            <Button variant="destructive" disabled={busy} onClick={() => run(() => api(`/api/users/${deleteTarget!.id}`, 'DELETE'), () => setDeleteTarget(null))}>Hapus</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
