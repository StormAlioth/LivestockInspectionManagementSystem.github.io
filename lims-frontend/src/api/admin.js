import api from './client'

// ----- users (LIMS_01_04) -----
export const listUsers      = (params) => api.get('/api/admin/users', { params }).then((r) => r.data)
export const getUser        = (id) => api.get(`/api/admin/users/${id}`).then((r) => r.data.user)
export const createUser     = (payload) => api.post('/api/admin/users', payload).then((r) => r.data.user)
export const updateUser     = (id, payload) => api.patch(`/api/admin/users/${id}`, payload).then((r) => r.data.user)
export const deactivateUser = (id) => api.post(`/api/admin/users/${id}/deactivate`).then((r) => r.data.user)
export const activateUser   = (id) => api.post(`/api/admin/users/${id}/activate`).then((r) => r.data.user)

// ----- farms (admin only) -----
export const listFarms  = (params) => api.get('/api/admin/farms', { params }).then((r) => r.data)
export const getFarm    = (id) => api.get(`/api/admin/farms/${id}`).then((r) => r.data.farm)
export const createFarm = (payload) => api.post('/api/admin/farms', payload).then((r) => r.data.farm)
export const updateFarm = (id, payload) => api.patch(`/api/admin/farms/${id}`, payload).then((r) => r.data.farm)
