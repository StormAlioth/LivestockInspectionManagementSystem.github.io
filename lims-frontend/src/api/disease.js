import api from './client'

export const getDiseaseSummary = (params) => api.get('/api/diseases/summary', { params }).then((r) => r.data.summary)
export const listDiseaseCases  = (params) => api.get('/api/diseases/cases', { params }).then((r) => r.data)
export const getDiseaseCase    = (id) => api.get(`/api/diseases/cases/${id}`).then((r) => r.data.case)
export const updateDiseaseCase = (id, payload) => api.patch(`/api/diseases/cases/${id}`, payload).then((r) => r.data.case)
export const deleteDiseaseCase = (id) => api.delete(`/api/diseases/cases/${id}`).then((r) => r.data)
export const deleteCasePhoto   = (photoId) => api.delete(`/api/diseases/photos/${photoId}`).then((r) => r.data)
export const listAnimalCases   = (animalId) => api.get(`/api/livestock/${animalId}/diseases`).then((r) => r.data.data)

// Reporting and adding photos send files, so they take a FormData (the browser then sets the multipart header itself).
export const reportDiseaseCase = (formData) => api.post('/api/diseases/cases', formData).then((r) => r.data.case)
export const addCasePhotos     = (id, formData) => api.post(`/api/diseases/cases/${id}/photos`, formData).then((r) => r.data.case)

// Photos are private: they can only be fetched by a logged-in user, so we download the bytes with the login cookie.
export const fetchPhotoBlob    = (photoId) => api.get(`/api/diseases/photos/${photoId}/file`, { responseType: 'blob' }).then((r) => r.data)
