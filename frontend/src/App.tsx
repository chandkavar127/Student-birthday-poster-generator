import { ChangeEvent, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Cake, Check, ChevronDown, FileImage, FileText,
  History as HistoryIcon, LayoutDashboard, LoaderCircle, Menu, Plus, Search, Settings, Sparkles, Trash2, Upload,
  Users, WandSparkles, X, ZoomIn, ZoomOut,
} from 'lucide-react'
import { api, apiUrl, assetUrl, ExportRecord, Generation, Stats, Student, Template } from './services/api'

type Page = 'Overview' | 'Student records' | 'Templates' | 'Poster preview' | 'PDF generator' | 'Download history' | 'Settings'
const nav: { label: Page; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Student records', icon: Users },
  { label: 'Templates', icon: FileImage },
  { label: 'Poster preview', icon: WandSparkles },
  { label: 'PDF generator', icon: FileText },
  { label: 'Download history', icon: HistoryIcon },
  { label: 'Settings', icon: Settings },
]
const emptyStats: Stats = { students: 0, photos: 0, departments: 0, posters: 0, pdf_pages: 0 }

export default function App() {
  const [page, setPage] = useState<Page>('Overview')
  const [students, setStudents] = useState<Student[]>([])
  const [stats, setStats] = useState<Stats>(emptyStats)
  const [templates, setTemplates] = useState<Template[]>([])
  const [history, setHistory] = useState<ExportRecord[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<number | null>(null)
  const [style, setStyle] = useState('lavender')
  const [generation, setGeneration] = useState<Generation | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All departments')
  const [pageIndex, setPageIndex] = useState(0)
  const [mobileNav, setMobileNav] = useState(false)

  const refresh = async () => {
    const [records, numbers, designs, exports] = await Promise.all([api.students(), api.stats(), api.templates(), api.history()])
    setStudents(records)
    setStats(numbers)
    setTemplates(designs)
    setHistory(exports)
    setSelectedTemplate((current) => current && designs.some((item) => item.id === current) ? current : null)
  }

  useEffect(() => {
    refresh().catch((reason: Error) => setError(reason.message))
  }, [])

  const departments = useMemo(() => ['All departments', ...Array.from(new Set(students.map((student) => student.department).filter(Boolean)))], [students])
  const filtered = useMemo(() => students.filter((student) =>
    (departmentFilter === 'All departments' || student.department === departmentFilter) &&
    `${student.name} ${student.department}`.toLowerCase().includes(search.toLowerCase()),
  ), [students, departmentFilter, search])

  const run = async (action: () => Promise<unknown>, success?: string) => {
    setLoading(true)
    setError('')
    setNotice('')
    try {
      await action()
      if (success) setNotice(success)
      await refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  const uploadDocx = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await run(async () => {
      const result = await api.uploadDocx(file)
      setGeneration(null)
      setNotice(result.warning || `Imported ${result.total} student records and ${result.photos} photos.`)
    })
  }

  const generate = async () => {
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const result = await api.generate(style, selectedTemplate)
      setGeneration(result)
      setPageIndex(0)
      setNotice(`Generated ${result.total_posters} posters across ${result.pages} A4 pages.`)
      await refresh()
      setPage('Poster preview')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Poster generation failed.')
    } finally {
      setLoading(false)
    }
  }

  const handleAddStudent = async () => {
    const name = window.prompt('Student full name')
    if (!name?.trim()) return
    const department = window.prompt('Department name') || ''
    await run(() => api.addStudent(name.trim(), department.trim()), 'Student added.')
    setGeneration(null)
  }

  const deleteStudent = async (student: Student) => {
    if (!window.confirm(`Delete ${student.name}?`)) return
    await run(() => api.deleteStudent(student.id), 'Student deleted.')
    setGeneration(null)
  }

  const clearStudents = async () => {
    if (!students.length || !window.confirm(`Clear all ${students.length} student records and their stored photos? Generated PDFs and download history will be kept.`)) return
    await run(async () => {
      const result = await api.clearStudents()
      setGeneration(null)
      setNotice(`Cleared ${result.deleted} student records. Generated PDFs and download history were kept.`)
    })
  }

  const uploadTemplate = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const name = file.name.replace(/\.[^.]+$/, '')
    await run(async () => {
      const template = await api.uploadTemplate(name, file)
      setSelectedTemplate(template.id)
    }, 'Template uploaded.')
  }

  const editStudent = async (student: Student, field: 'name' | 'department') => {
    const value = window.prompt(field === 'name' ? 'Student full name' : 'Department', student[field])
    if (value === null || value === student[field]) return
    await run(() => api.updateStudent({ ...student, [field]: value.trim() }), 'Student updated.')
    setGeneration(null)
  }

  const pageCount = generation ? Math.ceil(generation.posters.length / 4) : 0
  const pagePosters = generation?.posters.slice(pageIndex * 4, pageIndex * 4 + 4) || []

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand"><div className="brand-icon"><Cake size={21} /></div><div><strong>Birthday Studio</strong><span>STUDENT EDITION</span></div><button className="icon-btn close-nav" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>{nav.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => { setPage(label); setMobileNav(false) }}><Icon size={18} /><span>{label}</span>{label === 'Student records' && students.length > 0 && <span className="nav-count">{students.length}</span>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><Sparkles size={17} /><strong>Ready to celebrate?</strong><p>Turn your student list into a keepsake.</p><button onClick={() => setPage('PDF generator')}>Create posters <ArrowRight size={14} /></button></div><div className="profile"><div className="avatar">BS</div><div><strong>Birthday Studio</strong><span>Local workspace</span></div><ChevronDown size={16} /></div></div>
      </aside>
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}

      <main className="main-area">
        <header className="topbar"><button className="icon-btn menu-btn" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={20} /></button><div className="crumb">Workspace <span>/</span> <strong>{page}</strong></div><div className="top-actions"><span className="status-dot" /> All changes saved</div></header>
        <div className="content">
          {error && <div className="alert alert-error"><X size={17} />{error}<button onClick={() => setError('')} aria-label="Dismiss"><X size={16} /></button></div>}
          {notice && <div className="alert alert-success"><Check size={17} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={16} /></button></div>}
          {page === 'Overview' && <Overview stats={stats} students={students} onUpload={uploadDocx} onGo={setPage} busy={loading} />}
          {page === 'Student records' && <Records students={filtered} allCount={students.length} departments={departments} department={departmentFilter} search={search} setSearch={setSearch} setDepartment={setDepartmentFilter} onUpload={uploadDocx} onAdd={handleAddStudent} onEdit={editStudent} onDelete={deleteStudent} onClear={clearStudents} onPhoto={(id, file) => run(() => api.replacePhoto(id, file), 'Photo replaced.').then(() => setGeneration(null))} />}
          {page === 'Templates' && <Templates templates={templates} selected={selectedTemplate} setSelected={setSelectedTemplate} style={style} setStyle={setStyle} onUpload={uploadTemplate} onReplace={(id, file) => run(() => api.replaceTemplate(id, file), 'Template replaced.')} onDelete={(id) => run(() => api.deleteTemplate(id), 'Template deleted.')} />}
          {page === 'PDF generator' && <Generator students={students} templates={templates} selected={selectedTemplate} setSelected={setSelectedTemplate} style={style} setStyle={setStyle} busy={loading} onGenerate={generate} generation={generation} />}
          {page === 'Poster preview' && <Preview generation={generation} pageIndex={pageIndex} pageCount={pageCount} posters={pagePosters} setPageIndex={setPageIndex} onGenerate={generate} busy={loading} />}
          {page === 'Download history' && <DownloadHistory records={history} />}
          {page === 'Settings' && <SettingsPage stats={stats} />}
        </div>
      </main>
    </div>
  )
}

function PageHeading({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{children && <div className="heading-actions">{children}</div>}</div>
}

function Overview({ stats, students, onUpload, onGo, busy }: { stats: Stats; students: Student[]; onUpload: (event: ChangeEvent<HTMLInputElement>) => void; onGo: (page: Page) => void; busy: boolean }) {
  return <>
    <PageHeading eyebrow="YOUR WORKSPACE" title="Good morning, creator ✨" description="Everything you need to make their birthday feel special.">
      <label className="button button-secondary"><Upload size={16} /> Upload DOCX<input hidden type="file" accept=".docx" onChange={onUpload} /></label>
      <button className="button button-primary" disabled={busy || students.length === 0} onClick={() => onGo('PDF generator')}><Sparkles size={16} /> Create posters</button>
    </PageHeading>
    <section className="welcome-banner"><div className="welcome-content"><div className="banner-tag"><Sparkles size={14} /> YOUR BIRTHDAY WORKSHOP</div><h2>A little celebration<br />goes a long way.</h2><p>Upload your student list, choose a design, and create beautiful birthday posters in minutes.</p><button className="button button-white" disabled={busy} onClick={() => onGo(students.length ? 'PDF generator' : 'Student records')}>Get started <ArrowRight size={16} /></button></div><div className="banner-art"><div className="confetti c1">✦</div><div className="confetti c2">✧</div><div className="art-balloon balloon-one" /><div className="art-balloon balloon-two" /><div className="art-card"><Cake size={48} /><span>make a wish!</span><div className="cake-lines">✦　✧　✦</div></div><div className="confetti c3">✦</div></div></section>
    <div className="section-title"><div><h2>At a glance</h2><p>Your birthday project overview</p></div><button className="text-button" onClick={() => onGo('Student records')}>View records <ArrowRight size={15} /></button></div>
    <div className="stat-grid">{[
      { label: 'Total students', value: stats.students, icon: Users, tone: 'purple', note: 'In your workspace' },
      { label: 'Photos matched', value: stats.photos, icon: FileImage, tone: 'blue', note: `${Math.max(0, stats.students - stats.photos)} need a photo` },
      { label: 'Departments', value: stats.departments, icon: LayoutDashboard, tone: 'yellow', note: 'Across your records' },
      { label: 'Posters created', value: stats.posters, icon: WandSparkles, tone: 'pink', note: `${stats.pdf_pages} PDF pages generated` },
    ].map(({ label, value, icon: Icon, tone, note }) => <div className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={18} /></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-note">{note}</div></div>)}</div>
    <div className="section-title"><div><h2>Quick start</h2><p>Three simple steps to your finished posters</p></div></div>
    <div className="steps-grid">{[
      { number: '01', title: 'Add your students', desc: 'Upload your DOCX. Photos are matched from their table cells.', button: 'Upload document', go: 'Student records' as Page, icon: Upload },
      { number: '02', title: 'Choose a design', desc: 'Pick a pastel style or add your own background template.', button: 'Explore templates', go: 'Templates' as Page, icon: FileImage },
      { number: '03', title: 'Generate & download', desc: 'Preview your posters, then export a print-ready A4 PDF.', button: 'Open generator', go: 'PDF generator' as Page, icon: FileText },
    ].map(({ number, title, desc, button, go, icon: Icon }) => <div className="step-card" key={number}><div className="step-top"><span>{number}</span><Icon size={19} /></div><h3>{title}</h3><p>{desc}</p><button className="text-button" onClick={() => onGo(go)}>{button} <ArrowRight size={14} /></button></div>)}</div>
  </>
}

function Records({ students, allCount, departments, department, search, setSearch, setDepartment, onUpload, onAdd, onEdit, onDelete, onClear, onPhoto }: {
  students: Student[]; allCount: number; departments: string[]; department: string; search: string; setSearch: (v: string) => void; setDepartment: (v: string) => void
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void; onAdd: () => void; onEdit: (student: Student, field: 'name' | 'department') => void
  onDelete: (student: Student) => void; onClear: () => void; onPhoto: (id: number, file: File) => void
}) {
  return <>
    <PageHeading eyebrow="YOUR PEOPLE" title="Student records" description="Review extracted details and make sure every student has the right photo.">
      {allCount > 0 && <button className="button button-danger" onClick={onClear}><Trash2 size={15} /> Clear students</button>}<label className="button button-secondary"><Upload size={16} /> Upload DOCX<input hidden type="file" accept=".docx" onChange={onUpload} /></label><button className="button button-primary" onClick={onAdd}><Plus size={17} /> Add student</button>
    </PageHeading>
    <div className="table-card"><div className="table-toolbar"><div className="searchbox"><Search size={16} /><input placeholder="Search students..." value={search} onChange={(event) => setSearch(event.target.value)} /></div><select value={department} onChange={(event) => setDepartment(event.target.value)}>{departments.map((item) => <option key={item}>{item}</option>)}</select><span className="record-count">{students.length} of {allCount} students</span></div>
      {students.length === 0 ? <EmptyState title="No student records yet" detail="Upload a DOCX table or add students manually to get started." /> : <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>DEPARTMENT</th><th>PHOTO STATUS</th><th className="actions-head">ACTIONS</th></tr></thead><tbody>{students.map((student) => <tr key={student.id}><td><div className="student-cell">{student.photo_url ? <img className="student-avatar" src={assetUrl(student.photo_url)} /> : <div className="student-avatar placeholder">{student.name.slice(0, 1).toUpperCase()}</div>}<div><strong>{student.name}</strong><span>Student #{student.id}</span></div></div></td><td><span className="department-pill">{student.department || 'Not set'}</span></td><td><span className={`photo-status ${student.photo_url ? 'matched' : 'missing'}`}><span />{student.photo_url ? 'Photo matched' : 'Photo missing'}</span></td><td><div className="row-actions"><button title="Edit name" onClick={() => onEdit(student, 'name')}>Name</button><button title="Edit department" onClick={() => onEdit(student, 'department')}>Dept</button><label title="Replace photo">Photo<input hidden type="file" accept="image/png,image/jpeg" onChange={(event) => { const file = event.target.files?.[0]; if (file) onPhoto(student.id, file); event.target.value = '' }} /></label><button className="delete-action" title="Delete student" onClick={() => onDelete(student)}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div>}
    </div>
  </>
}

function Templates({ templates, selected, setSelected, style, setStyle, onUpload, onReplace, onDelete }: { templates: Template[]; selected: number | null; setSelected: (id: number | null) => void; style: string; setStyle: (value: string) => void; onUpload: (event: ChangeEvent<HTMLInputElement>) => void; onReplace: (id: number, file: File) => void; onDelete: (id: number) => void }) {
  return <>
    <PageHeading eyebrow="DESIGN LIBRARY" title="Birthday templates" description="Choose a look for your posters or bring your own background.">
      <label className="button button-primary"><Plus size={17} /> Upload template<input hidden type="file" accept="image/png,image/jpeg" onChange={onUpload} /></label>
    </PageHeading>
    <div className="notice-box"><Sparkles size={18} /><div><strong>Your background, their moment</strong><span>Custom backgrounds are fitted to each poster. The student's name and department are placed automatically.</span></div></div>
    <div className="template-grid">
      {[{ id: null, name: 'Lavender dream', style: 'lavender', color: 'lavender-thumb', detail: 'Soft, dreamy lavender' }, { id: -1, name: 'Sky celebration', style: 'sky', color: 'sky-thumb', detail: 'Fresh and bright' }, { id: -2, name: 'Sunny wishes', style: 'sunshine', color: 'sun-thumb', detail: 'Warm and cheerful' }].map((item) => {
        const active = selected === null && style === item.style
        const choose = () => { setSelected(null); setStyle(item.style) }
        return <div className={`template-card ${active ? 'chosen' : ''}`} key={item.name} onClick={choose}><div className={`template-art ${item.color}`}><div className="mini-poster"><Cake size={20} /><span>HAPPY BIRTHDAY</span><i /><b>Student Name</b></div></div><div className="template-meta"><div><strong>{item.name}</strong><span>{item.detail}</span></div><button className={`select-check ${active ? 'selected' : ''}`} onClick={(event) => { event.stopPropagation(); choose() }}>{active && <Check size={14} />}</button></div></div>
      })}
      {templates.map((template) => <div className={`template-card ${selected === template.id ? 'chosen' : ''}`} key={template.id} onClick={() => setSelected(template.id)}><div className="uploaded-art"><img src={assetUrl(template.preview_url)} /><label className="replace-template" title="Replace template" onClick={(event) => event.stopPropagation()}><Upload size={15} /><input hidden type="file" accept="image/png,image/jpeg" onChange={(event) => { const file = event.target.files?.[0]; if (file) onReplace(template.id, file); event.target.value = '' }} /></label><button className="delete-template" title="Delete template" onClick={(event) => { event.stopPropagation(); onDelete(template.id) }}><Trash2 size={15} /></button></div><div className="template-meta"><div><strong>{template.name}</strong><span>Custom background</span></div><button className={`select-check ${selected === template.id ? 'selected' : ''}`}>{selected === template.id && <Check size={14} />}</button></div></div>)}
    </div>
  </>
}

function Generator({ students, templates, selected, setSelected, style, setStyle, busy, onGenerate, generation }: { students: Student[]; templates: Template[]; selected: number | null; setSelected: (id: number | null) => void; style: string; setStyle: (v: string) => void; busy: boolean; onGenerate: () => void; generation: Generation | null }) {
  return <>
    <PageHeading eyebrow="READY WHEN YOU ARE" title="PDF generator" description="A print-ready A4 PDF, with four equally sized posters on each page." />
    <div className="generator-layout"><section className="panel generator-form"><div className="panel-heading"><div><h2>Build your birthday collection</h2><p>Choose your design and we’ll take care of the layout.</p></div><div className="step-badge"><Sparkles size={15} /> 2 MIN SETUP</div></div>
      <div className="form-section"><div className="form-label"><span>01</span><div><strong>Poster design</strong><small>Choose the look and feel</small></div></div><div className="style-options">{[{ id: 'lavender', name: 'Lavender dream', colors: 'style-lavender' }, { id: 'sky', name: 'Sky celebration', colors: 'style-sky' }, { id: 'sunshine', name: 'Sunny wishes', colors: 'style-sun' }].map((item) => <button className={`style-choice ${style === item.id && selected === null ? 'active' : ''}`} key={item.id} onClick={() => { setStyle(item.id); setSelected(null) }}><div className={`style-swatch ${item.colors}`}><Cake size={18} /></div><span>{item.name}</span>{style === item.id && selected === null && <Check className="style-check" size={14} />}</button>)}</div></div>
      <div className="form-section"><div className="form-label"><span>02</span><div><strong>Custom background</strong><small>Optional — selects a template instead</small></div></div><select className="wide-select" value={selected ?? ''} onChange={(event) => setSelected(event.target.value ? Number(event.target.value) : null)}><option value="">Use selected pastel style</option>{templates.map((template) => <option value={template.id} key={template.id}>{template.name}</option>)}</select></div>
      <div className="form-section"><div className="form-label"><span>03</span><div><strong>Check your records</strong><small>Students with missing photos will be marked on their poster</small></div></div><div className="review-strip"><div className="review-stat"><Users size={16} /><strong>{students.length}</strong><span>students</span></div><div className="review-stat"><FileImage size={16} /><strong>{students.filter((student) => student.photo_url).length}</strong><span>photos</span></div><div className={`review-warning ${students.some((student) => !student.photo_url) ? '' : 'all-good'}`}>{students.some((student) => !student.photo_url) ? <><X size={15} />{students.filter((student) => !student.photo_url).length} missing</> : <><Check size={15} />All matched</>}</div></div></div>
      <button className="button button-primary generate-button" disabled={busy || students.length === 0} onClick={onGenerate}>{busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}{busy ? 'Creating your posters...' : 'Generate posters & PDF'}</button>
      {generation && <div className="generated-result"><Check size={17} /><span><strong>Last export ready</strong>{generation.total_posters} posters · {generation.pages} A4 pages</span><a href={apiUrl(generation.pdf_url)} className="button button-secondary"><ArrowDownToLine size={15} /> Download</a></div>}
    </section>
    <aside className="panel paper-preview"><div className="preview-label">YOUR PRINT LAYOUT <span>A4 · PORTRAIT</span></div><div className="paper"><div className="paper-grid">{[0, 1, 2, 3].map((_, index) => <div className={`paper-tile paper-tile-${index}`} key={index}><Cake size={12} /><span>HAPPY BIRTHDAY</span><i /><b>Student name</b><small>Department</small></div>)}</div></div><div className="paper-footer"><span><span className="dot lavender-dot" />2 columns</span><span><span className="dot blue-dot" />2 rows</span><span><Check size={13} /> 4 per page</span></div><p className="page-estimate">{students.length} students <ArrowRight size={13} /> <strong>{Math.ceil(students.length / 4)} pages</strong></p></aside></div>
  </>
}

function Preview({ generation, pageIndex, pageCount, posters, setPageIndex, onGenerate, busy }: { generation: Generation | null; pageIndex: number; pageCount: number; posters: string[]; setPageIndex: (i: number) => void; onGenerate: () => void; busy: boolean }) {
  const [zoom, setZoom] = useState(1)
  if (!generation) return <><PageHeading eyebrow="YOUR DESIGNS" title="Poster preview" description="Generate your posters to preview the individual designs and A4 page layout." /><EmptyState title="Your previews will appear here" detail="Choose a design and generate posters to see the finished pages." /><button className="button button-primary" onClick={onGenerate} disabled={busy}><Sparkles size={16} /> Generate posters</button></>
  return <>
    <PageHeading eyebrow="READY TO PRINT" title="Poster preview" description={`${generation.total_posters} individual posters · ${generation.pages} A4 pages`}>
      <a className="button button-primary" href={apiUrl(generation.pdf_url)}><ArrowDownToLine size={16} /> Download PDF</a>
    </PageHeading>
    <div className="preview-controls"><span className="preview-page-label">A4 page <strong>{pageIndex + 1}</strong> of {pageCount}</span><div className="preview-control-actions"><div className="zoom-controls"><button className="button button-secondary" title="Zoom out" disabled={zoom <= 0.7} onClick={() => setZoom(Math.max(0.7, zoom - 0.15))}><ZoomOut size={15} /></button><span>{Math.round(zoom * 100)}%</span><button className="button button-secondary" title="Zoom in" disabled={zoom >= 1.3} onClick={() => setZoom(Math.min(1.3, zoom + 0.15))}><ZoomIn size={15} /></button></div><button className="button button-secondary" disabled={pageIndex === 0} onClick={() => setPageIndex(pageIndex - 1)}><ArrowLeft size={15} /> Previous</button><button className="button button-secondary" disabled={pageIndex + 1 >= pageCount} onClick={() => setPageIndex(pageIndex + 1)}>Next <ArrowRight size={15} /></button></div></div>
    <div className="a4-preview" style={{ width: `${640 * zoom}px`, maxWidth: '100%' }}><div className="a4-grid">{posters.map((url, index) => <div className="a4-poster" key={`${pageIndex}-${index}`}><img src={apiUrl(url)} /><a href={apiUrl(url)} download title="Download individual poster"><ArrowDownToLine size={15} /></a></div>)}</div></div>
    <div className="preview-footnote"><Check size={15} /> Four posters per full page. The final page contains only remaining students.</div>
  </>
}

function SettingsPage({ stats }: { stats: Stats }) {
  return <><PageHeading eyebrow="PREFERENCES" title="Settings" description="Application details and workspace information." /><div className="settings-grid"><div className="panel setting-card"><div className="setting-icon"><Settings size={19} /></div><h3>Workspace storage</h3><p>Your records, photos, templates, and generated files are stored locally in the backend data folder.</p><span className="setting-badge"><Check size={13} /> Local & private</span></div><div className="panel setting-card"><div className="setting-icon blue"><FileText size={19} /></div><h3>Print format</h3><p>Posters are exported as A4 portrait PDF pages with an even 2 × 2 layout and print margins.</p><span className="setting-badge">{stats.pdf_pages} PDF exports</span></div></div></>
}

function DownloadHistory({ records }: { records: ExportRecord[] }) {
  return <>
    <PageHeading eyebrow="YOUR EXPORTS" title="Download history" description="Find and download PDFs generated in this workspace." />
    <div className="table-card"><div className="table-toolbar"><span className="record-count">{records.length} export{records.length === 1 ? '' : 's'}</span></div>
      {records.length === 0 ? <EmptyState title="No exports yet" detail="Your generated PDFs will be saved here for quick access." /> : <div className="table-scroll"><table><thead><tr><th>GENERATED</th><th>STUDENTS</th><th>PAGES</th><th className="actions-head">DOWNLOAD</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td>{new Date(record.created_at).toLocaleString()}</td><td>{record.total_posters} posters</td><td>{record.pages} A4 pages</td><td className="actions-head">{record.available ? <a className="button button-secondary" href={apiUrl(record.pdf_url)}><ArrowDownToLine size={14} /> PDF</a> : <span className="photo-status missing">File unavailable</span>}</td></tr>)}</tbody></table></div>}
    </div>
  </>
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><div><FileImage size={24} /></div><strong>{title}</strong><span>{detail}</span></div>
}
