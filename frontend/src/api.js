async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (response.status === 204) return null;

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || (data.errors || []).join(', ') || 'Request failed');
  }

  return data;
}

// Hosts
export const fetchHosts = () => api('/api/hosts');
export const discoverHosts = () => api('/api/hosts/discover');
export const importHosts = (hosts) => api('/api/hosts/import', { method: 'POST', body: JSON.stringify({ hosts }) });
export const createHost = (data) => api('/api/hosts', { method: 'POST', body: JSON.stringify(data) });
export const updateHost = (id, data) => api(`/api/hosts/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteHost = (id) => api(`/api/hosts/${id}`, { method: 'DELETE' });
export const pingHost = (id) => api(`/api/hosts/${id}/ping`, { method: 'POST' });

// Credentials
export const fetchCredentials = () => api('/api/credentials');
export const createCredential = (data) => api('/api/credentials', { method: 'POST', body: JSON.stringify(data) });
export const updateCredential = (id, data) => api(`/api/credentials/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteCredential = (id) => api(`/api/credentials/${id}`, { method: 'DELETE' });

// Presets
export const fetchPresets = () => api('/api/presets');
export const createPreset = (data) => api('/api/presets', { method: 'POST', body: JSON.stringify(data) });
export const updatePreset = (id, data) => api(`/api/presets/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deletePreset = (id) => api(`/api/presets/${id}`, { method: 'DELETE' });

// Actions
export const launchRdp = (hostId) => api('/api/rdp/launch', { method: 'POST', body: JSON.stringify({ hostId }) });
export const restartHosts = (hostIds, credentialId) => api('/api/actions/restart', { method: 'POST', body: JSON.stringify({ hostIds, credentialId }) });
export const shutdownHosts = (hostIds, credentialId) => api('/api/actions/shutdown', { method: 'POST', body: JSON.stringify({ hostIds, credentialId }) });
export const executePreset = (hostIds, presetId, credentialId) => api('/api/commands/execute', { method: 'POST', body: JSON.stringify({ hostIds, presetId, credentialId }) });
export const executeTerminal = (hostId, command, credentialId) => api('/api/terminal/execute', { method: 'POST', body: JSON.stringify({ hostId, credentialId, command }) });

// History
export const fetchHistory = () => api('/api/history');
