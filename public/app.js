const state = {
  hosts: [],
  presets: [],
  history: [],
};

const elements = {
  hostForm: document.getElementById('hostForm'),
  hostId: document.getElementById('hostId'),
  hostName: document.getElementById('hostName'),
  hostAddress: document.getElementById('hostAddress'),
  hostNotes: document.getElementById('hostNotes'),
  hostFormReset: document.getElementById('hostFormReset'),
  hostsList: document.getElementById('hostsList'),
  hostTemplate: document.getElementById('hostTemplate'),
  presetForm: document.getElementById('presetForm'),
  presetId: document.getElementById('presetId'),
  presetName: document.getElementById('presetName'),
  presetDescription: document.getElementById('presetDescription'),
  presetScriptBlock: document.getElementById('presetScriptBlock'),
  presetFormReset: document.getElementById('presetFormReset'),
  presetsList: document.getElementById('presetsList'),
  presetTemplate: document.getElementById('presetTemplate'),
  executeForm: document.getElementById('executeForm'),
  executeHostIds: document.getElementById('executeHostIds'),
  executePresetId: document.getElementById('executePresetId'),
  resultPanel: document.getElementById('resultPanel'),
  historyList: document.getElementById('historyList'),
  historyTemplate: document.getElementById('historyTemplate'),
  refreshAllButton: document.getElementById('refreshAllButton'),
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (response.status === 204) {
    return null;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || (data.errors || []).join(', ') || 'Request failed');
  }

  return data;
}

function setResult(message, isError = false) {
  elements.resultPanel.textContent = message;
  elements.resultPanel.classList.toggle('error', isError);
}

function resetHostForm() {
  elements.hostId.value = '';
  elements.hostForm.reset();
}

function resetPresetForm() {
  elements.presetId.value = '';
  elements.presetForm.reset();
}

function renderHosts() {
  elements.hostsList.innerHTML = '';
  elements.executeHostIds.innerHTML = '';

  if (!state.hosts.length) {
    elements.hostsList.innerHTML = '<p class="muted">No hosts added yet.</p>';
  }

  state.hosts.forEach((host) => {
    const fragment = elements.hostTemplate.content.cloneNode(true);
    const root = fragment.querySelector('.card');

    fragment.querySelector('.host-name').textContent = host.name;
    fragment.querySelector('.host-address').textContent = host.address;
    fragment.querySelector('.host-status').textContent = host.lastStatus || 'unknown';
    fragment.querySelector('.host-notes').textContent = host.notes || 'No notes';
    fragment.querySelector('.host-seen').textContent = host.lastSeenAt
      ? `Last seen: ${new Date(host.lastSeenAt).toLocaleString()}`
      : 'Last seen: never';

    root.querySelector('[data-action="edit"]').addEventListener('click', () => {
      elements.hostId.value = host.id;
      elements.hostName.value = host.name;
      elements.hostAddress.value = host.address;
      elements.hostNotes.value = host.notes || '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    root.querySelector('[data-action="ping"]').addEventListener('click', async () => {
      try {
        const result = await api(`/api/hosts/${host.id}/ping`, { method: 'POST' });
        setResult(`Ping ${host.name}: ${result.message}`);
        await refreshAll();
      } catch (error) {
        setResult(`Ping failed for ${host.name}: ${error.message}`, true);
      }
    });

    root.querySelector('[data-action="rdp"]').addEventListener('click', async () => {
      try {
        const result = await api('/api/rdp/launch', {
          method: 'POST',
          body: JSON.stringify({ hostId: host.id }),
        });
        setResult(result.message);
        await refreshHistory();
      } catch (error) {
        setResult(`RDP launch failed: ${error.message}`, true);
      }
    });

    root.querySelector('[data-action="delete"]').addEventListener('click', async () => {
      try {
        await api(`/api/hosts/${host.id}`, { method: 'DELETE' });
        setResult(`Deleted host ${host.name}`);
        await refreshAll();
      } catch (error) {
        setResult(`Delete failed: ${error.message}`, true);
      }
    });

    elements.hostsList.appendChild(fragment);

    const option = document.createElement('option');
    option.value = host.id;
    option.textContent = `${host.name} (${host.address})`;
    elements.executeHostIds.appendChild(option);
  });
}

function renderPresets() {
  elements.presetsList.innerHTML = '';
  elements.executePresetId.innerHTML = '';

  if (!state.presets.length) {
    elements.presetsList.innerHTML = '<p class="muted">No presets available.</p>';
  }

  state.presets.forEach((preset) => {
    const fragment = elements.presetTemplate.content.cloneNode(true);
    const root = fragment.querySelector('.card');

    fragment.querySelector('.preset-name').textContent = preset.name;
    fragment.querySelector('.preset-description').textContent = preset.description || 'No description';
    fragment.querySelector('.preset-script').textContent = preset.scriptBlock;

    root.querySelector('[data-action="edit"]').addEventListener('click', () => {
      elements.presetId.value = preset.id;
      elements.presetName.value = preset.name;
      elements.presetDescription.value = preset.description || '';
      elements.presetScriptBlock.value = preset.scriptBlock;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    root.querySelector('[data-action="delete"]').addEventListener('click', async () => {
      try {
        await api(`/api/presets/${preset.id}`, { method: 'DELETE' });
        setResult(`Deleted preset ${preset.name}`);
        await refreshAll();
      } catch (error) {
        setResult(`Preset delete failed: ${error.message}`, true);
      }
    });

    elements.presetsList.appendChild(fragment);

    const option = document.createElement('option');
    option.value = preset.id;
    option.textContent = preset.name;
    elements.executePresetId.appendChild(option);
  });
}

function renderHistory() {
  elements.historyList.innerHTML = '';

  if (!state.history.length) {
    elements.historyList.innerHTML = '<p class="muted">No history yet.</p>';
    return;
  }

  state.history.forEach((entry) => {
    const fragment = elements.historyTemplate.content.cloneNode(true);
    fragment.querySelector('.history-summary').textContent = entry.summary;
    fragment.querySelector('.history-status').textContent = entry.status;
    fragment.querySelector('.history-meta').textContent = `${entry.type} • ${new Date(entry.createdAt).toLocaleString()}`;
    fragment.querySelector('.history-details').textContent = JSON.stringify(entry.details, null, 2);
    elements.historyList.appendChild(fragment);
  });
}

async function refreshHosts() {
  state.hosts = await api('/api/hosts');
  renderHosts();
}

async function refreshPresets() {
  state.presets = await api('/api/presets');
  renderPresets();
}

async function refreshHistory() {
  state.history = await api('/api/history');
  renderHistory();
}

async function refreshAll() {
  await refreshHosts();
  await refreshPresets();
  await refreshHistory();
}

elements.hostForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    name: elements.hostName.value,
    address: elements.hostAddress.value,
    notes: elements.hostNotes.value,
  };

  try {
    if (elements.hostId.value) {
      await api(`/api/hosts/${elements.hostId.value}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setResult('Host updated successfully.');
    } else {
      await api('/api/hosts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResult('Host created successfully.');
    }

    resetHostForm();
    await refreshHosts();
  } catch (error) {
    setResult(`Host save failed: ${error.message}`, true);
  }
});

elements.presetForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    name: elements.presetName.value,
    description: elements.presetDescription.value,
    scriptBlock: elements.presetScriptBlock.value,
  };

  try {
    if (elements.presetId.value) {
      await api(`/api/presets/${elements.presetId.value}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setResult('Preset updated successfully.');
    } else {
      await api('/api/presets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResult('Preset created successfully.');
    }

    resetPresetForm();
    await refreshPresets();
  } catch (error) {
    setResult(`Preset save failed: ${error.message}`, true);
  }
});

elements.executeForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const hostIds = Array.from(elements.executeHostIds.selectedOptions).map((option) => option.value);
  const presetId = elements.executePresetId.value;

  try {
    const result = await api('/api/commands/execute', {
      method: 'POST',
      body: JSON.stringify({ hostIds, presetId }),
    });

    setResult(JSON.stringify(result, null, 2));
    await refreshAll();
  } catch (error) {
    setResult(`Execution failed: ${error.message}`, true);
  }
});

elements.hostFormReset.addEventListener('click', resetHostForm);
 elements.presetFormReset.addEventListener('click', resetPresetForm);
elements.refreshAllButton.addEventListener('click', () => {
  refreshAll().catch((error) => setResult(error.message, true));
});

refreshAll().catch((error) => setResult(error.message, true));
