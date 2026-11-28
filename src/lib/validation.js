function isValidIpv4(value) {
  const trimmed = value.trim();
  const match = /^([0-9]{1,3})(?:\.([0-9]{1,3})){3}$/.exec(trimmed);
  if (!match) {
    return false;
  }

  return trimmed
    .split('.')
    .every((part) => {
      const num = Number(part);
      return Number.isInteger(num) && num >= 0 && num <= 255;
    });
}

function isValidIpv6(value) {
  const trimmed = value.trim();
  return trimmed.includes(':') && /^[0-9a-fA-F:]+$/.test(trimmed);
}

function isValidHostname(value) {
  const trimmed = value.trim();

  if (!trimmed) {
    return false;
  }

  if (trimmed.length > 253) {
    return false;
  }

  // Basic DNS hostname/FQDN validation.
  // Allows single-label names like PC-01 and multi-label names like pc-01.office.local.
  const labels = trimmed.split('.');
  if (labels.some((label) => label.length === 0 || label.length > 63)) {
    return false;
  }

  const labelPattern = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
  return labels.every((label) => labelPattern.test(label));
}

function isValidHostAddress(value) {
  const trimmed = value.trim();
  return isValidIpv4(trimmed) || isValidIpv6(trimmed) || isValidHostname(trimmed);
}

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
  } else if (!isValidHostAddress(payload.address)) {
    errors.push('Host address must be a hostname, FQDN, IPv4, or IPv6 address.');
  }

  if (payload.credentialId !== undefined && payload.credentialId !== null && typeof payload.credentialId !== 'string') {
    errors.push('credentialId must be a string or null.');
  }

  if (payload.macAddress !== undefined && payload.macAddress !== null
    && (typeof payload.macAddress !== 'string' || !/^[0-9A-Fa-f]{2}([-:]?[0-9A-Fa-f]{2}){5}$/.test(payload.macAddress.trim()))) {
    errors.push('macAddress must be a MAC address like AA-BB-CC-DD-EE-FF.');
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

function validateCredentialPayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object') {
    return ['Payload must be an object.'];
  }

  if (!payload.name || typeof payload.name !== 'string' || !payload.name.trim()) {
    errors.push('Credential profile name is required.');
  }

  if (!payload.username || typeof payload.username !== 'string' || !payload.username.trim()) {
    errors.push('Username is required.');
  }

  if (payload.password === undefined || payload.password === null || typeof payload.password !== 'string' || !payload.password.trim()) {
    errors.push('Password is required.');
  }

  if (payload.domain !== undefined && payload.domain !== null && typeof payload.domain !== 'string') {
    errors.push('Domain must be a string.');
  }

  if (payload.authMode !== undefined && payload.authMode !== null) {
    const auth = String(payload.authMode).trim();
    const allowed = ['Default', 'Negotiate', 'Kerberos', 'CredSSP', 'Basic'];
    if (!allowed.includes(auth)) {
      errors.push(`authMode must be one of: ${allowed.join(', ')}`);
    }
  }

  return errors;
}

function validateTerminalPayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object') {
    return ['Payload must be an object.'];
  }

  if (!payload.hostId || typeof payload.hostId !== 'string' || !payload.hostId.trim()) {
    errors.push('hostId is required.');
  }

  if (payload.credentialId !== undefined && payload.credentialId !== null && typeof payload.credentialId !== 'string') {
    errors.push('credentialId must be a string or null.');
  }

  if (!payload.command || typeof payload.command !== 'string' || !payload.command.trim()) {
    errors.push('command is required.');
  }

  return errors;
}

function validateHostImportPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return ['Payload must be an object.'];
  }

  if (!Array.isArray(payload.hosts) || payload.hosts.length === 0) {
    return ['hosts must be a non-empty array.'];
  }

  const errors = [];

  payload.hosts.forEach((host, index) => {
    const hostErrors = validateHostPayload(host);
    hostErrors.forEach((error) => {
      errors.push(`hosts[${index}]: ${error}`);
    });
  });

  return errors;
}

module.exports = {
  validateHostPayload,
  validatePresetPayload,
  validateCredentialPayload,
  validateTerminalPayload,
  validateHostImportPayload,
};
