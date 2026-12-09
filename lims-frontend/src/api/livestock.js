import api from './client'

export const listLivestock   = (params) => api.get('/api/livestock', { params }).then((r) => r.data)
export const getLivestock    = (id) => api.get(`/api/livestock/${id}`).then((r) => r.data.livestock)
export const createLivestock = (payload) => api.post('/api/livestock', payload).then((r) => r.data.livestock)
export const updateLivestock = (id, payload) => api.patch(`/api/livestock/${id}`, payload).then((r) => r.data.livestock)
export const deleteLivestock = (id) => api.delete(`/api/livestock/${id}`).then((r) => r.data)
export const getWeights      = (id) => api.get(`/api/livestock/${id}/weights`).then((r) => r.data.data)
export const addWeight       = (id, payload) => api.post(`/api/livestock/${id}/weights`, payload).then((r) => r.data)
export const listLocations   = (farmId) => api.get('/api/farm-locations', { params: farmId ? { farm_id: farmId } : {} }).then((r) => r.data.data)
