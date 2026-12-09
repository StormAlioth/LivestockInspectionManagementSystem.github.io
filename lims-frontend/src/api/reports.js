import api from './client'

export const getReport = (type, params) => api.get(`/api/reports/${type}`, { params }).then((r) => r.data.report)
export const generateReport = (type, params) => api.post(`/api/reports/${type}/generate`, params).then((r) => r.data)
export const listReportHistory = () => api.get('/api/reports/history').then((r) => r.data.data)
