export type Student = {
  id: number
  name: string
  department: string
  photo_url: string | null
}

export type Template = { id: number; name: string; preview_url: string }
export type Stats = { students: number; photos: number; departments: number; posters: number; pdf_pages: number }
export type Generation = { total_students: number; total_posters: number; pages: number; pdf_url: string; posters: string[] }
export type ExportRecord = { id: number; total_posters: number; pages: number; created_at: string; pdf_url: string; available: boolean }

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

export function apiUrl(url: string) {
  if (!url) return ''
  if (url.startsWith('http://') || url.startsWith('https://')) return url
  return `${API_BASE}${url}`
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(url), init)
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.detail || `Request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

export const api = {
  students: () => request<Student[]>('/api/students'),
  stats: () => request<Stats>('/api/stats'),
  templates: () => request<Template[]>('/api/templates'),
  history: () => request<ExportRecord[]>('/api/history'),
  uploadDocx: (file: File) => {
    const data = new FormData()
    data.append('file', file)
    return request<{ total: number; photos: number; warning?: string | null }>('/api/upload-docx', { method: 'POST', body: data })
  },
  addStudent: (name: string, department: string) =>
    request<Student>('/api/students', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, department }) }),
  updateStudent: (student: Student) =>
    request<Student>(`/api/students/${student.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: student.name, department: student.department }) }),
  deleteStudent: (id: number) => request<{ deleted: boolean }>(`/api/students/${id}`, { method: 'DELETE' }),
  clearStudents: () => request<{ deleted: number }>('/api/students', { method: 'DELETE' }),
  replacePhoto: (id: number, file: File) => {
    const data = new FormData()
    data.append('file', file)
    return request<Student>(`/api/students/${id}/photo`, { method: 'POST', body: data })
  },
  uploadTemplate: (name: string, file: File) => {
    const data = new FormData()
    data.append('name', name)
    data.append('file', file)
    return request<Template>('/api/templates', { method: 'POST', body: data })
  },
  replaceTemplate: (id: number, file: File) => {
    const data = new FormData()
    data.append('file', file)
    return request<Template>(`/api/templates/${id}`, { method: 'PUT', body: data })
  },
  deleteTemplate: (id: number) => request<{ deleted: boolean }>(`/api/templates/${id}`, { method: 'DELETE' }),
  generate: (style: string, templateId: number | null) => {
    const data = new FormData()
    data.append('style', style)
    if (templateId !== null) data.append('template_id', String(templateId))
    return request<Generation>('/api/generate', { method: 'POST', body: data })
  },
}

export function assetUrl(url: string | null) {
  return url ? `${apiUrl(url)}?v=${encodeURIComponent(url)}` : ''
}
