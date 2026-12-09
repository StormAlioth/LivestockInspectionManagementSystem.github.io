import api from './client'

export const getInspectionSummary = (params) => api.get('/api/health/inspections/summary', { params }).then((r) => r.data.summary)
export const listInspections      = (params) => api.get('/api/health/inspections', { params }).then((r) => r.data)
export const getInspectionHistory = (id) => api.get(`/api/livestock/${id}/inspections`).then((r) => r.data.data)
export const recordInspection     = (id, payload) => api.post(`/api/livestock/${id}/inspections`, payload).then((r) => r.data)
export const getQrTag             = (id) => api.get(`/api/livestock/${id}/qr`).then((r) => r.data)
export const lookupQr             = (code) => api.post('/api/qr/lookup', { code }).then((r) => r.data.livestock)
