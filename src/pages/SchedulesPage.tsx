import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarClock, Loader2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'

const MAX_INTERVIEWERS = 3

type Status = 'scheduled' | 'done' | 'cancelled'
type Ref = { id: number; name: string }
type Schedule = {
  id: number
  title: string | null
  scheduledAt: string
  location: string | null
  notes: string | null
  status: Status
  candidates: Ref[]
  interviewers: Ref[]
}
type CandidateOption = { id: number; candidateName: string; posisiLamaran: string | null }
type InterviewerOption = { id: number; name: string }

const STATUS_LABEL: Record<Status, string> = { scheduled: 'Terjadwal', done: 'Selesai', cancelled: 'Dibatalkan' }

const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

type FormState = {
  title: string
  scheduledAt: string
  location: string
  notes: string
  status: Status
  candidateIds: number[]
  interviewerIds: number[]
}
const EMPTY: FormState = { title: '', scheduledAt: '', location: '', notes: '', status: 'scheduled', candidateIds: [], interviewerIds: [] }

export function SchedulesPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [candidates, setCandidates] = useState<CandidateOption[]>([])
  const [interviewers, setInterviewers] = useState<InterviewerOption[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY)
  const [candidateQuery, setCandidateQuery] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Schedule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [s, c, i] = await Promise.all([api('/api/schedules'), api('/api/manage/candidates'), api('/api/interviewers')])
    if (s.ok) setSchedules(s.json.data)
    if (c.ok) setCandidates(c.json.data)
    if (i.ok) setInterviewers(i.json.data)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const visibleCandidates = useMemo(() => {
    const q = candidateQuery.trim().toLowerCase()
    return q ? candidates.filter((c) => c.candidateName.toLowerCase().includes(q)) : candidates
  }, [candidates, candidateQuery])

  const openForm = (target: Schedule | 'new') => {
    setForm(
      target === 'new'
        ? EMPTY
        : {
            title: target.title ?? '',
            scheduledAt: toLocalInput(target.scheduledAt),
            location: target.location ?? '',
            notes: target.notes ?? '',
            status: target.status,
            candidateIds: target.candidates.map((c) => c.id),
            interviewerIds: target.interviewers.map((i) => i.id),
          },
    )
    setCandidateQuery('')
    setError(null)
    setEditing(target)
  }

  const toggle = (key: 'candidateIds' | 'interviewerIds', id: number) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id] }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (form.candidateIds.length === 0) return setError('Pilih minimal 1 kandidat')
    if (form.interviewerIds.length === 0) return setError('Pilih minimal 1 interviewer')
    setBusy(true)
    setError(null)
    const payload = { ...form, scheduledAt: new Date(form.scheduledAt).toISOString() }
    const { ok, json } =
      editing === 'new' ? await api('/api/schedules', 'POST', payload) : await api(`/api/schedules/${(editing as Schedule).id}`, 'PUT', payload)
    setBusy(false)
    if (!ok) return setError(json.error || 'Gagal menyimpan')
    setEditing(null)
    await load()
  }

  const remove = async () => {
    if (!deleteTarget) return
    setBusy(true)
    const { ok, json } = await api(`/api/schedules/${deleteTarget.id}`, 'DELETE')
    setBusy(false)
    if (!ok) return setError(json.error || 'Gagal menghapus')
    setDeleteTarget(null)
    await load()
  }

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Jadwal Wawancara</h1>
            <p className="text-slate-500 mt-1">Satu jadwal bisa berisi beberapa kandidat dan beberapa interviewer. Setiap interviewer di jadwal mewawancarai semua kandidat di jadwal itu.</p>
          </div>
          <Button className="rounded-full" onClick={() => openForm('new')}>
            <Plus className="w-4 h-4 mr-2" /> Buat Jadwal
          </Button>
        </div>

        {isLoading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : schedules.length === 0 ? (
          <Card className="bg-white/60 border-white/80"><CardContent className="py-12 text-center text-slate-400">Belum ada jadwal wawancara.</CardContent></Card>
        ) : (
          <div className="space-y-4">
            {schedules.map((s) => (
              <Card key={s.id} className={`bg-white/60 backdrop-blur-xl shadow-md border border-white/80 ${s.status === 'cancelled' ? 'opacity-60' : ''}`}>
                <CardHeader className="pb-3 flex-row items-start justify-between gap-4 flex-wrap">
                  <div className="space-y-1">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <CalendarClock className="w-5 h-5 text-primary" /> {s.title || 'Sesi wawancara'}
                    </CardTitle>
                    <p className="text-sm text-slate-600">{formatWhen(s.scheduledAt)}</p>
                    {s.location && <p className="text-sm text-slate-500 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {s.location}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.status === 'cancelled' ? 'destructive' : 'secondary'} className={s.status === 'done' ? 'bg-emerald-500 text-white' : ''}>{STATUS_LABEL[s.status]}</Badge>
                    <Button variant="outline" size="sm" onClick={() => openForm(s)}><Pencil className="w-3.5 h-3.5 mr-1" /> Edit</Button>
                    <Button variant="outline" size="sm" className="text-red-600 border-red-200 hover:bg-red-50" aria-label="Hapus jadwal" onClick={() => { setError(null); setDeleteTarget(s) }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="grid sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-slate-500 mb-1">Interviewer ({s.interviewers.length})</p>
                    <ul className="space-y-0.5">{s.interviewers.map((i) => <li key={i.id}>{i.name}</li>)}</ul>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-slate-500 mb-1">Kandidat ({s.candidates.length})</p>
                    <ul className="space-y-0.5">{s.candidates.map((c) => <li key={c.id}>{c.name}</li>)}</ul>
                  </div>
                  {s.notes && <p className="sm:col-span-2 text-slate-500 italic">{s.notes}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={save}>
            <DialogHeader>
              <DialogTitle>{editing === 'new' ? 'Buat Jadwal' : 'Edit Jadwal'}</DialogTitle>
              <DialogDescription>Interviewer di jadwal ini akan menilai semua kandidat yang dipilih.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="s-title">Judul (opsional)</Label><Input id="s-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="s-when">Tanggal & jam</Label><Input id="s-when" type="datetime-local" required value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="s-loc">Lokasi / tautan meeting</Label><Input id="s-loc" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
                <div className="space-y-1.5">
                  <Label htmlFor="s-status">Status</Label>
                  <select id="s-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Status })} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm">
                    {(Object.keys(STATUS_LABEL) as Status[]).map((st) => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="s-notes">Catatan</Label><Input id="s-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Interviewer ({form.interviewerIds.length}/{MAX_INTERVIEWERS})</legend>
                  <div className="border rounded-md divide-y max-h-56 overflow-y-auto bg-white/70">
                    {interviewers.map((i) => {
                      const checked = form.interviewerIds.includes(i.id)
                      const full = !checked && form.interviewerIds.length >= MAX_INTERVIEWERS
                      return (
                        <label key={i.id} className={`flex items-center gap-2 px-3 py-2 text-sm ${full ? 'opacity-40' : 'cursor-pointer hover:bg-slate-50'}`}>
                          <input type="checkbox" checked={checked} disabled={full} onChange={() => toggle('interviewerIds', i.id)} />
                          {i.name}
                        </label>
                      )
                    })}
                    {interviewers.length === 0 && <p className="p-3 text-sm text-slate-400">Belum ada data interviewer.</p>}
                  </div>
                </fieldset>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Kandidat ({form.candidateIds.length})</legend>
                  <Input aria-label="Cari kandidat" placeholder="Cari kandidat…" value={candidateQuery} onChange={(e) => setCandidateQuery(e.target.value)} className="h-8 bg-white/70" />
                  <div className="border rounded-md divide-y max-h-48 overflow-y-auto bg-white/70">
                    {visibleCandidates.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
                        <input type="checkbox" checked={form.candidateIds.includes(c.id)} onChange={() => toggle('candidateIds', c.id)} />
                        <span>{c.candidateName}</span>
                        {c.posisiLamaran && <span className="text-xs text-slate-400 ml-auto">{c.posisiLamaran}</span>}
                      </label>
                    ))}
                    {visibleCandidates.length === 0 && <p className="p-3 text-sm text-slate-400">Tidak ada kandidat.</p>}
                  </div>
                </fieldset>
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
            <DialogTitle>Hapus jadwal?</DialogTitle>
            <DialogDescription>
              Interviewer di jadwal ini tidak lagi bisa menilai kandidatnya lewat jadwal ini. Hasil penilaian yang sudah masuk tidak terhapus. Untuk sekadar membatalkan, ubah status menjadi Dibatalkan.
            </DialogDescription>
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
