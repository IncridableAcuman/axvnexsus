import axios from 'axios'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Attach the current UI locale and the stored access token (same storage keys as the main api client)
apiClient.interceptors.request.use((config) => {
  try {
    const locale = localStorage.getItem('axm_nexus_locale') || 'uz'
    config.headers['Accept-Language'] = locale

    const stored = localStorage.getItem('axm_nexus_user')
    if (stored) {
      const user = JSON.parse(stored)
      if (user?.accessToken && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${user.accessToken}`
      }
    }
  } catch {
    // Corrupt storage or storage unavailable: send the request without auth
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    return Promise.reject(error)
  }
)

export default apiClient
