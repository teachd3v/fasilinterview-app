import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import { Loader2, Pencil, Plus, Trash2, Upload, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'

type Candidate = {
  id: number
  candidateName: string
  jenisKelamin: string | null
  posisiLamaran: string | null
  wilayahPendaftaran: string | null
  kampus: string | null
  prodi: string | null
  ipk: string | null
  lamaStudi: string | null
  tautanBerkas: string | null
  interviewCount: number
}

type FormState = Omit<Record<keyof Candidate, string>, 'id' | 'interviewCount'>

const FIELDS: { key: keyof FormState; label: string; required?: boolean; wide?: boolean }[] = [
  { key: 'candidateName', label: 'Nama', required: true, wide: true },
  { key: 'jenisKelamin', label: 'Jenis Kelamin' },
  { key: 'posisiLamaran', label: 'Posisi Lamaran' },
  { key: 'wilayahPendaftaran', label: 'Wilayah Pendaftaran' },
  { key: 'kampus', label: 'Kampus' },
  { key: 'prodi', label: 'Prodi' },
  { key: 'ipk', label: 'IPK' },
  { key: 'lamaStudi', label: 'Lama Studi' },
  { key: 'tautanBerkas', label: 'Tautan Berkas GDrive', wide: true },
]

const EMPTY: FormState = { candidateName: '', jenisKelamin: '', posisiLamaran: '', wilayahPendaftaran: '', kampus: '', prodi: '', ipk: '', lamaStudi: '', tautanBerkas: '' }

// Header CSV (sesuai data_kandidat_fasil.csv) -> field kandidat
const CSV_COLUMNS: Record<string, keyof FormState> = {
  Nama: 'candidateName',
  'Jenis Kelamin': 'jenisKelamin',
  'Posisi Lamaran': 'posisiLamaran',
  'Wilayah Pendaftaran': 'wilayahPendaftaran',
  Kampus: 'kampus',
  Prodi: 'prodi',
  IPK: 'ipk',
  'Lama Studi': 'lamaStudi',
  'Tautan Berkas GDrive': 'tautanBerkas',
}

export function CandidatesPage() {
  const [rows, setRows] = useState<Candidate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Candidate | 'new' | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY)
  const [deleteTarget, setDeleteTarget] = useState<Candidate | null>(null)
  const [importRows, setImportRows] = useState<FormState[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const { ok, json } = await api('/api/manage/candidates')
    if (ok) setRows(json.data)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? rows.filter((r) => [r.candidateName, r.kampus, r.posisiLamaran, r.wilayahPendaftaran].some((v) => v?.toLowerCase().includes(q))) : rows
  }, [rows, query])

  const openForm = (target: Candidate | 'new') => {
    setForm(target === 'new' ? EMPTY : (Object.fromEntries(FIELDS.map((f) => [f.key, target[f.key] ?? ''])) as FormState))
    setError(null)
    setEditing(target)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { ok, json } =
      editing === 'new'
        ? await api('/api/manage/candidates', 'POST', form)
        : await api(`/api/manage/candidates/${(editing as Candidate).id}`, 'PATCH', form)
    setBusy(false)
    if (!ok) return setError(json.error || 'Gagal menyimpan')
    setEditing(null)
    await load()
  }

  const remove = async () => {
    if (!deleteTarget) return
    setBusy(true)
    setError(null)
    const { ok, json } = await api(`/api/manage/candidates/${deleteTarget.id}`, 'DELETE')
    setBusy(false)
    if (!ok) return setError(json.error || 'Gagal menghapus')
    setDeleteTarget(null)
    await load()
  }

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMessage(null)
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (res) => {
        const parsed = res.data
          .map((r) => Object.fromEntries(Object.entries(CSV_COLUMNS).map(([col, key]) => [key, (r[col] ?? '').trim()])) as FormState)
          .filter((r) => r.candidateName)
        if (parsed.length === 0) return setMessage('Tidak ada baris valid. Pastikan header CSV memuat kolom "Nama".')
        setImportRows(parsed)
        setError(null)
      },
    })
  }

  const confirmImport = async () => {
    if (!importRows) return
    setBusy(true)
    setError(null)
    const { ok, json } = await api('/api/manage/candidates/import', 'POST', { rows: importRows })
    setBusy(false)
    if (!ok) return setError(json.error || 'Gagal mengimpor')
    setImportRows(null)
    setMessage(`Impor selesai: ${json.added} kandidat ditambahkan, ${json.skipped} dilewati (nama sudah ada).`)
    await load()
  }

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Data Kandidat</h1>
            <p className="text-slate-500 mt-1">Kelola kandidat yang akan diwawancarai.</p>
          </div>
          <div className="flex gap-2">
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
            <Button variant="outline" className="rounded-full" onClick={() => fileRef.current?.click()}>
              <Upload className="w-4 h-4 mr-2" /> Impor CSV
            </Button>
            <Button className="rounded-full" onClick={() => openForm('new')}>
              <Plus className="w-4 h-4 mr-2" /> Tambah Kandidat
            </Button>
          </div>
        </div>

        {message && <p role="status" className="text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">{message}</p>}

        <Card className="bg-white/60 backdrop-blur-xl shadow-lg border border-white/80 overflow-hidden">
          <CardHeader className="bg-white/40 border-b border-white/60 flex-row items-center justify-between gap-4 flex-wrap">
            <CardTitle className="text-lg flex items-center gap-2"><Users className="w-5 h-5 text-primary" /> Kandidat ({filtered.length}{filtered.length !== rows.length ? ` dari ${rows.length}` : ''})</CardTitle>
            <Input aria-label="Cari kandidat" placeholder="Cari nama, kampus, posisi…" value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-xs bg-white/70" />
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {isLoading ? (
              <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : (
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-6">Nama</TableHead>
                    <TableHead className="px-6">Posisi</TableHead>
                    <TableHead className="px-6">Wilayah</TableHead>
                    <TableHead className="px-6">Kampus / Prodi</TableHead>
                    <TableHead className="px-6">IPK</TableHead>
                    <TableHead className="px-6 text-center">Interview</TableHead>
                    <TableHead className="px-6 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="px-6 font-medium">{r.candidateName}</TableCell>
                      <TableCell className="px-6">{r.posisiLamaran ?? '-'}</TableCell>
                      <TableCell className="px-6">{r.wilayahPendaftaran ?? '-'}</TableCell>
                      <TableCell className="px-6">{[r.kampus, r.prodi].filter(Boolean).join(' · ') || '-'}</TableCell>
                      <TableCell className="px-6">{r.ipk ?? '-'}</TableCell>
                      <TableCell className="px-6 text-center">{r.interviewCount}</TableCell>
                      <TableCell className="px-6 text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => openForm(r)}><Pencil className="w-3.5 h-3.5 mr-1" /> Edit</Button>
                          <Button variant="outline" size="sm" className="text-red-600 border-red-200 hover:bg-red-50" aria-label={`Hapus ${r.candidateName}`} onClick={() => { setError(null); setDeleteTarget(r) }}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow><TableCell colSpan={7} className="text-center text-slate-400 py-10">Tidak ada kandidat.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={save}>
            <DialogHeader>
              <DialogTitle>{editing === 'new' ? 'Tambah Kandidat' : 'Edit Kandidat'}</DialogTitle>
              <DialogDescription>Nama kandidat harus unik.</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-4">
              {FIELDS.map((f) => (
                <div key={f.key} className={`space-y-1.5 ${f.wide ? 'sm:col-span-2' : ''}`}>
                  <Label htmlFor={`f-${f.key}`}>{f.label}</Label>
                  <Input id={`f-${f.key}`} required={f.required} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                </div>
              ))}
              {error && <p role="alert" className="sm:col-span-2 text-sm font-medium text-red-600">{error}</p>}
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
            <DialogTitle>Hapus kandidat?</DialogTitle>
            <DialogDescription>{deleteTarget?.candidateName} akan dihapus beserta fotonya dan keikutsertaannya di jadwal.</DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
            <Button variant="destructive" disabled={busy} onClick={remove}>Hapus</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!importRows} onOpenChange={(o) => !o && setImportRows(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Impor {importRows?.length} kandidat?</DialogTitle>
            <DialogDescription>
              Kandidat dengan nama yang sudah ada dilewati, data lamanya tidak diubah. Contoh: {importRows?.slice(0, 3).map((r) => r.candidateName).join(', ')}
              {importRows && importRows.length > 3 ? ', …' : ''}
            </DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportRows(null)}>Batal</Button>
            <Button disabled={busy} onClick={confirmImport}>{busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Impor</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
