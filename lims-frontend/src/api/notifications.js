import api from './client'

export const listNotifications = (params) => api.get('/api/notifications', { params }).then((r) => r.data)
export const getUnreadCount    = () => api.get('/api/notifications/unread-count').then((r) => r.data)
export const markNotificationRead = (id) => api.post(`/api/notifications/${id}/read`).then((r) => r.data.notification)
export const markAllNotificationsRead = (category) => api.post('/api/notifications/read-all', category ? { category } : {}).then((r) => r.data)
