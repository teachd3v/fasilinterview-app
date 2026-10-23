import { useCallback, useEffect, useState } from 'react'
import { Loader2, Pencil, Plus, Trash2, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'

type Interviewer = { id: number; name: string; email: string | null; hasAccount: boolean }

export function InterviewersPage() {
  const [rows, setRows] = useState<Interviewer[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [editing, setEditing] = useState<Interviewer | 'new' | null>(null)
  const [form, setForm] = useState({ name: '', email: '' })
  const [deleteTarget, setDeleteTarget] = useState<Interviewer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { ok, json } = await api('/api/interviewers')
    if (ok) setRows(json.data)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const openForm = (target: Interviewer | 'new') => {
    setForm(target === 'new' ? { name: '', email: '' } : { name: target.name, email: target.email ?? '' })
    setError(null)
    setEditing(target)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const payload = { name: form.name, email: form.email.trim() || null }
    const { ok, json } =
      editing === 'new'
        ? await api('/api/interviewers', 'POST', payload)
        : await api(`/api/interviewers/${(editing as Interviewer).id}`, 'PATCH', payload)
    setBusy(false)
    if (!ok) return setError(json.error || 'Gagal menyimpan')
    setEditing(null)
    await load()
  }

  const remove = async () => {
    if (!deleteTarget) return
    setBusy(true)
    const { ok, json } = await api(`/api/interviewers/${deleteTarget.id}`, 'DELETE')
    setBusy(false)
    if (!ok) {
      setError(json.error || 'Gagal menghapus')
      return
    }
    setDeleteTarget(null)
    await load()
  }

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Data Interviewer</h1>
            <p className="text-slate-500 mt-1">Daftar pewawancara. Akun login interviewer dibuat dari daftar ini.</p>
          </div>
          <Button onClick={() => openForm('new')} className="rounded-full">
            <Plus className="w-4 h-4 mr-2" /> Tambah Interviewer
          </Button>
        </div>

        {error && !editing && (
          <p role="alert" className="text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">{error}</p>
        )}

        <Card className="bg-white/60 backdrop-blur-xl shadow-lg border border-white/80 overflow-hidden">
          <CardHeader className="bg-white/40 border-b border-white/60">
            <CardTitle className="text-lg flex items-center gap-2"><UserCheck className="w-5 h-5 text-primary" /> Interviewer ({rows.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {isLoading ? (
              <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : (
              <Table className="min-w-[560px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-6">Nama</TableHead>
                    <TableHead className="px-6">Email</TableHead>
                    <TableHead className="px-6">Akun</TableHead>
                    <TableHead className="px-6 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="px-6 font-medium">{r.name}</TableCell>
                      <TableCell className="px-6 text-slate-600">{r.email ?? <span className="text-amber-600 text-xs">belum diisi</span>}</TableCell>
                      <TableCell className="px-6">
                        {r.hasAccount ? <Badge className="bg-emerald-500 hover:bg-emerald-600">Sudah ada</Badge> : <span className="text-xs text-slate-400">Belum ada</span>}
                      </TableCell>
                      <TableCell className="px-6 text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => openForm(r)}><Pencil className="w-3.5 h-3.5 mr-1" /> Edit</Button>
                          <Button variant="outline" size="sm" className="text-red-600 border-red-200 hover:bg-red-50" aria-label={`Hapus ${r.name}`} onClick={() => { setError(null); setDeleteTarget(r) }}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {rows.length === 0 && (
                    <TableRow><TableCell colSpan={4} className="text-center text-slate-400 py-10">Belum ada interviewer.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <form onSubmit={save}>
            <DialogHeader>
              <DialogTitle>{editing === 'new' ? 'Tambah Interviewer' : 'Edit Interviewer'}</DialogTitle>
              <DialogDescription>
                Mengubah nama juga memperbarui nama pada akun dan penilaian yang sudah tersimpan.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <div className="space-y-1.5"><Label htmlFor="iname">Nama lengkap</Label><Input id="iname" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="space-y-1.5">
                <Label htmlFor="imail">Email</Label>
                <Input id="imail" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                {editing !== 'new' && (editing as Interviewer | null)?.hasAccount && <p className="text-xs text-slate-500">Email sudah dipakai akun login dan tidak bisa diubah di sini.</p>}
              </div>
              {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Batal</Button>
              <Button type="submit" disabled={busy}>{busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus interviewer?</DialogTitle>
            <DialogDescription>{deleteTarget?.name} akan dihapus dari data interviewer. Riwayat penilaiannya tetap tersimpan.</DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
            <Button variant="destructive" disabled={busy} onClick={remove}>Hapus</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
