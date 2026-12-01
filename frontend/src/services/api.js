import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_BASE || 'http://127.0.0.1:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 300000, // 5 min timeout for large uploads
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('smart-traffic-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const request = async (promise) => (await promise).data;

export const registerUser = (details) => request(api.post('/auth/register', details));

export const login = (role, credentials) => {
  const endpoint = role === 'admin' ? '/auth/admin/login' : '/auth/user/login';
  return request(api.post(endpoint, credentials));
};

export const logout = () => request(api.post('/auth/logout'));
export const getCurrentUser = () => request(api.get('/auth/me'));
export const healthCheck = () => request(api.get('/health'));

export const getAdminDashboard = () => request(api.get('/admin/dashboard'));
export const getUserDashboard = () => request(api.get('/user/dashboard'));



export const createTrafficRequest = (location) =>
  request(api.post('/traffic-requests', { location }));

export const getUserTrafficRequests = () =>
  request(api.get('/traffic-requests'));

export const getAdminTrafficRequests = () =>
  request(api.get('/admin/traffic-requests'));

export const getAdminUsers = (query = '') => request(api.get('/admin/users', { params: query ? { q: query } : {} }));
export const createManagedUser = (details) => request(api.post('/admin/users', details));
export const updateUser = (id, changes) => request(api.patch(`/admin/users/${encodeURIComponent(id)}`, changes));
export const deleteUser = (id) => request(api.delete(`/admin/users/${encodeURIComponent(id)}`));

export const uploadAdminVideo = async (file, metadata, onProgress) => {
  const formData = new FormData();
  formData.append('video', file);
  Object.entries(metadata).forEach(([key, value]) => formData.append(key, value));

  const response = await api.post('/upload', formData, {
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(pct);
      }
    },
  });
  return response.data;
};

export const uploadVideo = () => Promise.reject(new Error('Video uploads require recording metadata and an Admin session.'));

export const startVideoAnalysis = (videoId) => request(api.post(`/admin/videos/${encodeURIComponent(videoId)}/analyze`));
export const getAdminVideos = () => request(api.get('/admin/videos'));
export const checkJobStatus = (jobId) => request(api.get(`/job/${encodeURIComponent(jobId)}`));
export const getAnalysisById = (analysisId) => request(api.get(`/analyses/${encodeURIComponent(analysisId)}`));
export const getAnalyses = (location) => request(api.get('/analyses', { params: location ? { location } : {} }));
export const updateAnalysis = (analysisId, vehicleCounts) => request(api.patch(`/admin/analyses/${encodeURIComponent(analysisId)}`, { vehicle_counts: vehicleCounts }));
export const getHistory = () => request(api.get('/history'));
export const getLocations = () => request(api.get('/locations'));
export const estimateRoute = (from, to) => request(api.get('/routes/estimate', { params: { from, to } }));
export const getFeedback = () => request(api.get('/feedback'));
export const submitFeedback = (details) => request(api.post('/feedback', details));
export const updateFeedback = (complaintId, changes) => request(api.patch(`/admin/feedback/${encodeURIComponent(complaintId)}`, changes));

export const getReportUrl = (filename, format = 'pdf') => (
  `${API_BASE}/report/${encodeURIComponent(filename)}?format=${format}`
);

export const downloadReport = (filename, format = 'pdf') => {
  window.open(getReportUrl(filename, format), '_blank', 'noopener,noreferrer');
};

export const getVideoUrl = (filename) => {
  return `${API_BASE}/video/${encodeURIComponent(filename)}`;
};

export const getVideoObjectUrl = async (filename) => {
  const response = await api.get(`/video/${encodeURIComponent(filename)}`, { responseType: 'blob' });
  return URL.createObjectURL(response.data);
};

export const downloadReportFile = async (filename, format = 'pdf') => {
  const response = await api.get(`/report/${encodeURIComponent(filename)}`, {
    params: { format },
    responseType: 'blob',
  });
  const objectUrl = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `traffic_report_${filename}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
};

export const getResults = async (filename) => {
  const response = await api.get(`/results/${encodeURIComponent(filename)}`);
  return response.data;
};

export default api;
