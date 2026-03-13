function validateHostPayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object') {
    return ['Payload must be an object.'];
  }

  if (!payload.name || typeof payload.name !== 'string' || !payload.name.trim()) {
    errors.push('Host name is required.');
  }

  if (!payload.address || typeof payload.address !== 'string' || !payload.address.trim()) {
    errors.push('Host address is required.');
  }

  return errors;
}

function validatePresetPayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object') {
    return ['Payload must be an object.'];
  }

  if (!payload.name || typeof payload.name !== 'string' || !payload.name.trim()) {
    errors.push('Preset name is required.');
  }

  if (!payload.scriptBlock || typeof payload.scriptBlock !== 'string' || !payload.scriptBlock.trim()) {
    errors.push('Preset scriptBlock is required.');
  }

  return errors;
}

module.exports = {
  validateHostPayload,
  validatePresetPayload,
};
