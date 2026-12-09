import api from './client'

export const getDashboard = (params) => api.get('/api/dashboard', { params }).then((r) => r.data)
