import { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  VStack,
  HStack,
  Badge,
  Button,
  Input,
  Textarea,
  Icon,
  Spinner,
  Portal,
  createListCollection,
  SimpleGrid,
  InputGroup,
  Checkbox,
} from '@chakra-ui/react';
import {
  SelectRoot,
  SelectTrigger,
  SelectPositioner,
  SelectContent,
  SelectItem,
  SelectValueText,
} from '@chakra-ui/react/select';
import { LuPlus, LuPencil, LuTrash2, LuRadar, LuMonitorDot, LuPower, LuPowerOff, LuSearch, LuSunrise } from 'react-icons/lu';
import {
  fetchHosts,
  discoverHosts,
  importHosts,
  createHost,
  updateHost,
  deleteHost,
  pingHost,
  launchRdp,
  restartHosts,
  shutdownHosts,
  wakeHosts,
  fetchCredentials,
} from '../api';
import FormDialog from '../components/FormDialog';

const emptyForm = { name: '', address: '', notes: '', credentialId: '' };

export default function HostsPage() {
  const [hosts, setHosts] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [importingAll, setImportingAll] = useState(false);
  const [discoveredHosts, setDiscoveredHosts] = useState([]);
  const [importingAddress, setImportingAddress] = useState(null);
  const [importCredentialId, setImportCredentialId] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [actionResult, setActionResult] = useState(null);
  const [hostsViewMode, setHostsViewMode] = useState('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [credentialFilter, setCredentialFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name-asc');
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  const refresh = useCallback(async () => {
    try {
      const [h, c] = await Promise.all([fetchHosts(), fetchCredentials()]);
      setHosts(h);
      setCredentials(c);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const markDiscoveredAsKnown = useCallback((addresses) => {
    const knownAddresses = new Set(addresses.map((item) => item.toLowerCase()));
    setDiscoveredHosts((current) => current.map((host) => (
      knownAddresses.has(host.address.toLowerCase()) || (host.hostname && knownAddresses.has(host.hostname.toLowerCase()))
        ? { ...host, isKnown: true }
        : host
    )));
  }, []);

  const credCollection = createListCollection({
    items: [{ label: 'None', value: '' }, ...credentials.map((c) => ({ label: `${c.name} (${c.username})`, value: c.id }))],
  });

  const statusFilterCollection = createListCollection({
    items: [
      { label: 'All statuses', value: 'all' },
      { label: 'Online', value: 'online' },
      { label: 'Offline', value: 'offline' },
      { label: 'Unknown', value: 'unknown' },
    ],
  });

  const credentialFilterCollection = createListCollection({
    items: [
      { label: 'All credentials', value: 'all' },
      { label: 'No credential', value: 'none' },
      ...credentials.map((credential) => ({ label: credential.name, value: credential.id })),
    ],
  });

  const sortCollection = createListCollection({
    items: [
      { label: 'Name (A–Z)', value: 'name-asc' },
      { label: 'Name (Z–A)', value: 'name-desc' },
      { label: 'Address', value: 'address' },
      { label: 'Status', value: 'status' },
      { label: 'Last seen (newest)', value: 'lastSeen' },
    ],
  });

  const closeForm = useCallback(() => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }, []);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const handleSubmit = useCallback(async () => {
    const payload = {
      name: form.name,
      address: form.address,
      notes: form.notes,
      credentialId: form.credentialId || null,
    };
    try {
      if (editingId) {
        await updateHost(editingId, payload);
        setActionResult({ msg: 'Host updated', ok: true });
      } else {
        await createHost(payload);
        setActionResult({ msg: 'Host created', ok: true });
      }
      closeForm();
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  }, [closeForm, editingId, form.address, form.credentialId, form.name, form.notes, refresh]);

  const handleDiscoverHosts = async () => {
    setDiscovering(true);
    try {
      const result = await discoverHosts();
      const items = result.hosts || [];
      setDiscoveredHosts(items);
      setActionResult({
        msg: items.length ? `Detected ${items.length} LAN host candidate${items.length === 1 ? '' : 's'}.` : 'No LAN host candidates were detected.',
        ok: true,
      });
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    } finally {
      setDiscovering(false);
    }
  };

  const buildImportPayload = (items) => items.map((host) => ({
    name: host.name,
    // Prefer the resolved hostname so the host survives DHCP IP changes.
    address: host.hostname || host.address,
    notes: host.notes || `Auto-detected from LAN scan (${host.discoverySource || 'network scan'}, last IP ${host.address})`,
    discoverySource: host.discoverySource || 'neighbor-cache',
    macAddress: host.macAddress || null,
    credentialId: importCredentialId || null,
  }));

  const handleImportDiscoveredHost = async (host) => {
    setImportingAddress(host.address);
    try {
      const result = await importHosts(buildImportPayload([host]));
      if (result.imported.length > 0) {
        markDiscoveredAsKnown([host.address]);
        setActionResult({ msg: `Imported ${host.name}`, ok: true });
        await refresh();
        return;
      }

      const reason = result.skipped[0]?.reason || 'Import skipped.';
      setActionResult({ msg: `${host.name}: ${reason}`, ok: false });
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    } finally {
      setImportingAddress(null);
    }
  };

  const handleImportAllDiscoveredHosts = async () => {
    const pendingHosts = discoveredHosts.filter((host) => !host.isKnown);
    if (pendingHosts.length === 0) {
      setActionResult({ msg: 'No new discovered hosts to import.', ok: false });
      return;
    }

    setImportingAll(true);
    try {
      const result = await importHosts(buildImportPayload(pendingHosts));
      if (result.imported.length > 0) {
        markDiscoveredAsKnown(result.imported.map((host) => host.address));
      }

      setActionResult({
        msg: `Imported ${result.summary.imported} host${result.summary.imported === 1 ? '' : 's'}${result.summary.skipped ? `, skipped ${result.summary.skipped}` : ''}.`,
        ok: result.summary.imported > 0,
      });
      await refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    } finally {
      setImportingAll(false);
    }
  };

  const startEdit = (host) => {
    setForm({ name: host.name, address: host.address, notes: host.notes || '', credentialId: host.credentialId || '' });
    setEditingId(host.id);
    setShowForm(true);
  };

  const handleDelete = async (host) => {
    if (!confirm(`Delete host "${host.name}"?`)) return;
    try {
      await deleteHost(host.id);
      setActionResult({ msg: `Deleted ${host.name}`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handlePing = async (host) => {
    try {
      const r = await pingHost(host.id);
      setActionResult({ msg: `Ping ${host.name}: ${r.message}`, ok: r.ok });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleRdp = async (host) => {
    try {
      const r = await launchRdp(host.id);
      setActionResult({ msg: r.message, ok: true });
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleRestart = async (host) => {
    if (!confirm(`Restart "${host.name}"?`)) return;
    try {
      await restartHosts([host.id]);
      setActionResult({ msg: `Restart sent to ${host.name}`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleShutdown = async (host) => {
    if (!confirm(`Shutdown "${host.name}"?`)) return;
    try {
      await shutdownHosts([host.id]);
      setActionResult({ msg: `Shutdown sent to ${host.name}`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  // Bulk buttons act on checked hosts when any are checked, otherwise on every host.
  const selectedHosts = hosts.filter((h) => selectedIds.has(h.id));
  const targetHosts = selectedHosts.length ? selectedHosts : hosts;
  const targetLabel = selectedHosts.length ? `${selectedHosts.length} selected host(s)` : `all ${hosts.length} hosts`;
  const bulkSuffix = selectedHosts.length ? `Selected (${selectedHosts.length})` : 'All';

  const handlePingAll = async () => {
    if (!targetHosts.length) return;
    setActionResult({ msg: `Pinging ${targetLabel}...`, ok: true });
    try {
      const results = await Promise.allSettled(targetHosts.map(h => pingHost(h.id)));
      const successCount = results.filter(r => r.status === 'fulfilled' && r.value.ok).length;
      setActionResult({ msg: `Pinged ${targetLabel}. ${successCount} successful.`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleWake = async (targets, label) => {
    try {
      const { results } = await wakeHosts(targets.map((h) => h.id));
      const failed = results.filter((r) => !r.ok);
      setActionResult({
        msg: `Wake-on-LAN sent to ${results.length - failed.length} of ${label}.${failed.length ? ` Failed: ${failed.map((r) => `${r.hostName} (${r.stderr})`).join(', ')}` : ''}`,
        ok: failed.length === 0,
      });
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleRestartAll = async () => {
    if (!targetHosts.length) return;
    if (!confirm(`Restart ${targetLabel}?`)) return;
    try {
      await restartHosts(targetHosts.map(h => h.id));
      setActionResult({ msg: `Restart sent to ${targetLabel}`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleShutdownAll = async () => {
    if (!targetHosts.length) return;
    if (!confirm(`Shutdown ${targetLabel}?`)) return;
    try {
      await shutdownHosts(targetHosts.map(h => h.id));
      setActionResult({ msg: `Shutdown sent to ${targetLabel}`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleDeleteAll = async () => {
    if (!targetHosts.length) return;
    if (!confirm(`Delete ${targetLabel}? This cannot be undone.`)) return;
    const results = await Promise.allSettled(targetHosts.map(h => deleteHost(h.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    setActionResult({
      msg: `Deleted ${results.length - failed} host(s)${failed ? `, ${failed} failed` : ''}.`,
      ok: failed === 0,
    });
    setSelectedIds(new Set());
    refresh();
  };

  const toggleSelected = (id, checked) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  };

  const credentialName = (id) => {
    const c = credentials.find((cr) => cr.id === id);
    return c ? c.name : null;
  };

  const filteredHosts = hosts.filter((host) => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const effectiveStatus = host.lastStatus || 'unknown';
    const matchesSearch = normalizedQuery.length === 0 || [
      host.name,
      host.address,
      host.notes || '',
      host.macAddress || '',
      credentialName(host.credentialId) || '',
    ].some((value) => value.toLowerCase().includes(normalizedQuery));
    const matchesStatus = statusFilter === 'all' || effectiveStatus === statusFilter;
    const matchesCredential = credentialFilter === 'all'
      || (credentialFilter === 'none' ? !host.credentialId : host.credentialId === credentialFilter);

    return matchesSearch && matchesStatus && matchesCredential;
  }).sort((a, b) => {
    // numeric collation keeps PC-2 before PC-10 and 192.168.1.9 before 192.168.1.10
    const cmp = (x, y) => (x || '').localeCompare(y || '', undefined, { numeric: true, sensitivity: 'base' });
    const statusRank = { online: 0, offline: 1 };
    switch (sortBy) {
      case 'name-desc': return cmp(b.name, a.name);
      case 'address': return cmp(a.address, b.address);
      case 'status': return (statusRank[a.lastStatus] ?? 2) - (statusRank[b.lastStatus] ?? 2) || cmp(a.name, b.name);
      case 'lastSeen': return (b.lastSeenAt ? Date.parse(b.lastSeenAt) : 0) - (a.lastSeenAt ? Date.parse(a.lastSeenAt) : 0) || cmp(a.name, b.name);
      default: return cmp(a.name, b.name);
    }
  });

  const hasActiveFilters = searchQuery.trim().length > 0 || statusFilter !== 'all' || credentialFilter !== 'all';

  const renderHostCard = (host) => (
    <Box
      key={host.id}
      bg="surface.panel"
      border="1px solid"
      borderColor="border.default"
      borderRadius="2xl"
      p="5"
      transition="all 0.2s"
      _hover={{ borderColor: 'brand.transparent' }}
      h="full"
    >
      <Flex justify="space-between" align="start" mb="3">
        <Box>
          <Flex align="center" gap="3">
            <Checkbox.Root
              checked={selectedIds.has(host.id)}
              onCheckedChange={(e) => toggleSelected(host.id, !!e.checked)}
              colorPalette="cyan"
            >
              <Checkbox.HiddenInput aria-label={`Select ${host.name}`} />
              <Checkbox.Control />
            </Checkbox.Root>
            <Text fontSize="lg" fontWeight="600" color="text.primary">{host.name}</Text>
            <Badge
              colorPalette={host.lastStatus === 'online' ? 'green' : host.lastStatus === 'offline' ? 'red' : 'gray'}
              variant="subtle"
              borderRadius="full"
              px="2.5"
              fontSize="xs"
            >
              {host.lastStatus || 'unknown'}
            </Badge>
          </Flex>
          <Text fontSize="sm" color="text.mutedLighter" mt="0.5">{host.address}</Text>
        </Box>
      </Flex>

      {host.notes && (
        <Text fontSize="sm" color="text.muted" mb="2">{host.notes}</Text>
      )}

      <Flex gap="4" mb="3" wrap="wrap">
        <Text fontSize="xs" color="text.mutedLighter">
          Credential: {credentialName(host.credentialId) || 'None'}
        </Text>
        <Text fontSize="xs" color="text.mutedLighter">
          Last seen: {host.lastSeenAt ? new Date(host.lastSeenAt).toLocaleString() : 'Never'}
        </Text>
        <Text fontSize="xs" color="text.mutedLighter">
          MAC: {host.macAddress || 'Unknown'}
        </Text>
      </Flex>

      <Flex gap="2" wrap="wrap">
        <Button size="sm" variant="ghost" color="text.primary" borderRadius="lg" _hover={{ bg: 'action.ghostHover' }} onClick={() => startEdit(host)}>
          <Icon><Box as={LuPencil} /></Icon> Edit
        </Button>
        <Button size="sm" variant="ghost" color="brand.primary" borderRadius="lg" _hover={{ bg: 'brand.transparent' }} onClick={() => handlePing(host)}>
          <Icon><Box as={LuRadar} /></Icon> Ping
        </Button>
        <Button size="sm" variant="ghost" color="brand.primary" borderRadius="lg" _hover={{ bg: 'brand.transparent' }} onClick={() => handleRdp(host)}>
          <Icon><Box as={LuMonitorDot} /></Icon> RDP
        </Button>
        <Button size="sm" variant="ghost" color="#4ade80" borderRadius="lg" _hover={{ bg: 'rgba(74, 222, 128, 0.1)' }} onClick={() => handleWake([host], host.name)} disabled={!host.macAddress} title={host.macAddress ? undefined : 'No MAC address saved'}>
          <Icon><Box as={LuSunrise} /></Icon> Wake
        </Button>
        <Button size="sm" variant="ghost" color="#fb923c" borderRadius="lg" _hover={{ bg: 'rgba(251, 146, 60, 0.1)' }} onClick={() => handleRestart(host)}>
          <Icon><Box as={LuPower} /></Icon> Restart
        </Button>
        <Button size="sm" variant="ghost" color="status.error.text" borderRadius="lg" _hover={{ bg: 'status.error.bg' }} onClick={() => handleShutdown(host)}>
          <Icon><Box as={LuPowerOff} /></Icon> Shutdown
        </Button>
        <Button size="sm" variant="ghost" color="status.error.text" borderRadius="lg" _hover={{ bg: 'status.error.bg' }} onClick={() => handleDelete(host)}>
          <Icon><Box as={LuTrash2} /></Icon> Delete
        </Button>
      </Flex>
    </Box>
  );

  if (loading) {
    return (
      <Flex justify="center" align="center" minH="60vh">
        <Spinner size="xl" color="brand.primary" />
      </Flex>
    );
  }

  return (
    <VStack align="stretch" gap="6">
      <Flex justify="space-between" align="center" wrap="wrap" gap="4">
        <Box>
          <Heading size="2xl" color="text.primary" fontWeight="700">Hosts</Heading>
          <Text color="text.muted" mt="1">Manage your remote hosts</Text>
        </Box>
        <Flex gap="3" align="center" wrap="wrap">
          <Button variant="ghost" color="brand.primary" borderRadius="xl" _hover={{ bg: 'brand.transparent' }} onClick={handleDiscoverHosts} loading={discovering}>
            <Icon><Box as={LuRadar} /></Icon> Scan LAN
          </Button>
          <Button variant="ghost" color="brand.primary" borderRadius="xl" _hover={{ bg: 'brand.transparent' }} onClick={handlePingAll} disabled={hosts.length === 0}>
            <Icon><Box as={LuRadar} /></Icon> Ping {bulkSuffix}
          </Button>
          <Button variant="ghost" color="#4ade80" borderRadius="xl" _hover={{ bg: 'rgba(74, 222, 128, 0.1)' }} onClick={() => handleWake(targetHosts, targetLabel)} disabled={hosts.length === 0}>
            <Icon><Box as={LuSunrise} /></Icon> Wake {bulkSuffix}
          </Button>
          <Button variant="ghost" color="#fb923c" borderRadius="xl" _hover={{ bg: 'rgba(251, 146, 60, 0.1)' }} onClick={handleRestartAll} disabled={hosts.length === 0}>
            <Icon><Box as={LuPower} /></Icon> Restart {bulkSuffix}
          </Button>
          <Button variant="ghost" color="status.error.text" borderRadius="xl" _hover={{ bg: 'status.error.bg' }} onClick={handleShutdownAll} disabled={hosts.length === 0}>
            <Icon><Box as={LuPowerOff} /></Icon> Shutdown {bulkSuffix}
          </Button>
          <Button variant="ghost" color="status.error.text" borderRadius="xl" _hover={{ bg: 'status.error.bg' }} onClick={handleDeleteAll} disabled={hosts.length === 0}>
            <Icon><Box as={LuTrash2} /></Icon> Delete {bulkSuffix}
          </Button>
          <Button
            bg="brand.primary"
            color="black"
            fontWeight="600"
            borderRadius="xl"
            _hover={{ bg: 'brand.hover' }}
            onClick={openCreateForm}
          >
            <Icon><Box as={LuPlus} /></Icon>
            Add Host
          </Button>
        </Flex>
      </Flex>

      {actionResult && (
        <Box
          bg={actionResult.ok ? 'status.success.bg' : 'status.error.bg'}
          border="1px solid"
          borderColor={actionResult.ok ? 'status.success.border' : 'status.error.border'}
          borderRadius="xl"
          px="4"
          py="3"
        >
          <Text fontSize="sm" color={actionResult.ok ? 'status.success.text' : 'status.error.text'}>{actionResult.msg}</Text>
        </Box>
      )}

      <FormDialog
        open={showForm}
        onClose={closeForm}
        title={editingId ? 'Edit Host' : 'Add New Host'}
        submitLabel={editingId ? 'Update' : 'Create'}
        onSubmit={handleSubmit}
      >
        <VStack gap="3" align="stretch">
          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">Name</Text>
            <Input
              placeholder="Finance PC"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              bg="surface.input"
              border="1px solid"
              borderColor="border.default"
              borderRadius="xl"
              color="text.primary"
              _placeholder={{ color: 'text.mutedDarker' }}
            />
          </Box>
          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">Address</Text>
            <Input
              placeholder="192.168.1.21 or PC-01"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              bg="surface.input"
              border="1px solid"
              borderColor="border.default"
              borderRadius="xl"
              color="text.primary"
              _placeholder={{ color: 'text.mutedDarker' }}
            />
          </Box>
          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">Credential Profile</Text>
            <SelectRoot
              collection={credCollection}
              value={[form.credentialId]}
              onValueChange={(e) => setForm({ ...form, credentialId: e.value[0] || '' })}
            >
              <SelectTrigger
                bg="surface.input"
                border="1px solid"
                borderColor="border.default"
                borderRadius="xl"
                color="text.primary"
              >
                <SelectValueText placeholder="None" />
              </SelectTrigger>
              <SelectPositioner>
                <SelectContent bg="surface.dropdown" borderColor="border.default">
                  {credCollection.items.map((item) => (
                    <SelectItem
                      key={item.value}
                      item={item}
                      color="text.primary"
                      _hover={{ bg: 'brand.transparent' }}
                    >
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </SelectPositioner>
            </SelectRoot>
          </Box>
          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">Notes</Text>
            <Textarea
              placeholder="Optional notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              bg="surface.input"
              border="1px solid"
              borderColor="border.default"
              borderRadius="xl"
              color="text.primary"
              rows={3}
              _placeholder={{ color: 'text.mutedDarker' }}
            />
          </Box>
        </VStack>
      </FormDialog>

      <Box
        bg="surface.panel"
        border="1px solid"
        borderColor="border.default"
        borderRadius="2xl"
        p="5"
      >
        <Flex justify="space-between" align="start" gap="4" wrap="wrap" mb="4">
          <Box>
            <Text fontWeight="600" color="text.primary">LAN Host Detection</Text>
            <Text fontSize="sm" color="text.muted" mt="1">
              Ping-sweeps this workstation's local subnets and lists hosts with WinRM (port 5985) reachable, ready to import.
            </Text>
          </Box>
          <Flex gap="2" wrap="wrap" align="center">
            <Button variant="ghost" color="brand.primary" borderRadius="xl" _hover={{ bg: 'brand.transparent' }} onClick={handleDiscoverHosts} loading={discovering}>
              Refresh Scan
            </Button>
            <SelectRoot
              collection={credCollection}
              value={[importCredentialId]}
              onValueChange={(e) => setImportCredentialId(e.value[0] || '')}
              width="220px"
              aria-label="Credential for imported hosts"
            >
              <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                <SelectValueText placeholder="Import with: no credential" />
              </SelectTrigger>
              <Portal>
                <SelectPositioner>
                  <SelectContent bg="surface.dropdown" borderColor="border.default">
                    {credCollection.items.map((item) => (
                      <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>
                        {item.value ? `Import with: ${item.label}` : 'Import with: no credential'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </SelectPositioner>
              </Portal>
            </SelectRoot>
            <Button
              bg="brand.primary"
              color="black"
              fontWeight="600"
              borderRadius="xl"
              _hover={{ bg: 'brand.hover' }}
              onClick={handleImportAllDiscoveredHosts}
              loading={importingAll}
              disabled={!discoveredHosts.some((host) => !host.isKnown)}
            >
              Import New Hosts
            </Button>
          </Flex>
        </Flex>

        {discoveredHosts.length === 0 ? (
          <Text fontSize="sm" color="text.mutedLighter">Run a LAN scan to detect host candidates from the local network cache.</Text>
        ) : (
          <VStack align="stretch" gap="3">
            {discoveredHosts.map((host) => (
              <Box
                key={host.address}
                bg="surface.input"
                border="1px solid"
                borderColor="border.default"
                borderRadius="xl"
                p="4"
              >
                <Flex justify="space-between" align="start" gap="4" wrap="wrap">
                  <Box>
                    <Flex align="center" gap="2" wrap="wrap">
                      <Text fontWeight="600" color="text.primary">{host.name}</Text>
                      <Badge variant="subtle" borderRadius="full" px="2.5" fontSize="xs" colorPalette={host.isKnown ? 'gray' : 'green'}>
                        {host.isKnown ? 'already added' : 'new'}
                      </Badge>
                      <Badge variant="outline" borderRadius="full" px="2.5" fontSize="xs" colorPalette={host.lastStatus === 'online' ? 'green' : 'gray'}>
                        {host.lastStatus}
                      </Badge>
                    </Flex>
                    <Text fontSize="sm" color="text.mutedLighter" mt="1">
                      {host.hostname ? `${host.hostname} (${host.address})` : `${host.address} • no hostname resolved, will import by IP`}
                    </Text>
                    <Text fontSize="xs" color="text.muted" mt="1">
                      Source: {host.discoverySource || 'network scan'}{host.macAddress ? ` • MAC ${host.macAddress}` : ''}
                    </Text>
                  </Box>
                  <Button
                    size="sm"
                    bg={host.isKnown ? 'action.ghostHover' : 'brand.primary'}
                    color={host.isKnown ? 'text.muted' : 'black'}
                    fontWeight="600"
                    borderRadius="lg"
                    _hover={host.isKnown ? { bg: 'action.ghostHover' } : { bg: 'brand.hover' }}
                    onClick={() => handleImportDiscoveredHost(host)}
                    loading={importingAddress === host.address}
                    disabled={host.isKnown}
                  >
                    {host.isKnown ? 'Imported' : 'Import'}
                  </Button>
                </Flex>
              </Box>
            ))}
          </VStack>
        )}
      </Box>

      <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="4">
        <Flex direction={{ base: 'column', xl: 'row' }} justify="space-between" align={{ base: 'stretch', xl: 'center' }} gap="4">
          
          {/* Left Side: Search & Filters */}
          <Flex direction={{ base: 'column', md: 'row' }} gap="3" flex="1" align={{ base: 'stretch', md: 'center' }}>
            <InputGroup
              startElement={<Icon color="text.muted"><Box as={LuSearch} /></Icon>}
              flex="2" /* 1. Increase flex to claim more of the empty space */
            >
              <Input
                placeholder="Search hosts, addresses, notes, or credentials"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                bg="surface.input"
                border="1px solid"
                borderColor="border.default"
                borderRadius="xl"
                color="text.primary"
                _placeholder={{ color: 'text.mutedDarker' }}
              />
            </InputGroup>

            <SelectRoot
              collection={statusFilterCollection}
              value={[statusFilter]}
              onValueChange={(details) => setStatusFilter(details.value[0] || 'all')}
              width={{ base: '100%', md: '190px' }}
            >
              <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                <SelectValueText placeholder="All statuses" />
              </SelectTrigger>
              <Portal>
                <SelectPositioner>
                  <SelectContent bg="surface.dropdown" borderColor="border.default">
                    {statusFilterCollection.items.map((item) => (
                      <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </SelectPositioner>
              </Portal>
            </SelectRoot>

            <SelectRoot
              collection={credentialFilterCollection}
              value={[credentialFilter]}
              onValueChange={(details) => setCredentialFilter(details.value[0] || 'all')}
              width={{ base: '100%', md: '220px' }}
            >
              <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                <SelectValueText placeholder="All credentials" />
              </SelectTrigger>
              <Portal>
                <SelectPositioner>
                  <SelectContent bg="surface.dropdown" borderColor="border.default">
                    {credentialFilterCollection.items.map((item) => (
                      <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </SelectPositioner>
              </Portal>
            </SelectRoot>

            <SelectRoot
              collection={sortCollection}
              value={[sortBy]}
              onValueChange={(details) => setSortBy(details.value[0] || 'name-asc')}
              width={{ base: '100%', md: '200px' }}
              aria-label="Sort hosts"
            >
              <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                <SelectValueText placeholder="Sort by" />
              </SelectTrigger>
              <Portal>
                <SelectPositioner>
                  <SelectContent bg="surface.dropdown" borderColor="border.default">
                    {sortCollection.items.map((item) => (
                      <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </SelectPositioner>
              </Portal>
            </SelectRoot>

            <Box 
              minW="108px" 
              display={{ base: hasActiveFilters ? 'block' : 'none', md: 'block' }}
            >
              <Button
                variant="ghost"
                borderRadius="xl"
                width={{ base: '100%', md: 'auto' }}
                color="text.muted"
                visibility={hasActiveFilters ? 'visible' : 'hidden'}
                pointerEvents={hasActiveFilters ? 'auto' : 'none'}
                _hover={{ bg: 'action.ghostHover', color: 'text.primary' }}
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setCredentialFilter('all');
                }}
              >
                Clear Filters
              </Button>
            </Box>
          </Flex>

          {/* Right Side: Meta Data & View Toggles */}
          <Flex justify={{ base: 'space-between', xl: 'flex-end' }} align="center" gap="4">
            <Checkbox.Root
              checked={filteredHosts.length > 0 && filteredHosts.every((h) => selectedIds.has(h.id))
                ? true
                : filteredHosts.some((h) => selectedIds.has(h.id)) ? 'indeterminate' : false}
              onCheckedChange={(e) => setSelectedIds((current) => {
                const next = new Set(current);
                filteredHosts.forEach((h) => (e.checked === true ? next.add(h.id) : next.delete(h.id)));
                return next;
              })}
              disabled={filteredHosts.length === 0}
              colorPalette="cyan"
            >
              <Checkbox.HiddenInput />
              <Checkbox.Control />
              <Checkbox.Label fontSize="sm" color="text.muted" whiteSpace="nowrap">Select shown</Checkbox.Label>
            </Checkbox.Root>
            <Text fontSize="sm" color="text.muted" whiteSpace="nowrap">
              Showing {filteredHosts.length} of {hosts.length} hosts
            </Text>
            
            <HStack gap="1" bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" p="1">
              <Button
                size="sm"
                variant={hostsViewMode === 'list' ? 'solid' : 'ghost'}
                bg={hostsViewMode === 'list' ? 'brand.primary' : 'transparent'}
                color={hostsViewMode === 'list' ? 'black' : 'text.muted'}
                borderRadius="lg"
                _hover={hostsViewMode === 'list' ? { bg: 'brand.hover' } : { bg: 'action.ghostHover', color: 'text.primary' }}
                onClick={() => setHostsViewMode('list')}
              >
                List
              </Button>
              <Button
                size="sm"
                variant={hostsViewMode === 'grid' ? 'solid' : 'ghost'}
                bg={hostsViewMode === 'grid' ? 'brand.primary' : 'transparent'}
                color={hostsViewMode === 'grid' ? 'black' : 'text.muted'}
                borderRadius="lg"
                _hover={hostsViewMode === 'grid' ? { bg: 'brand.hover' } : { bg: 'action.ghostHover', color: 'text.primary' }}
                onClick={() => setHostsViewMode('grid')}
              >
                Grid
              </Button>
            </HStack>
          </Flex>
        </Flex>
      </Box>

      {hosts.length === 0 ? (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="8" textAlign="center">
          <Text color="text.mutedLighter">No hosts added yet. Click "Add Host" to get started.</Text>
        </Box>
      ) : filteredHosts.length === 0 ? (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="8" textAlign="center">
          <Text color="text.primary" fontWeight="600">No hosts match the current search and filters.</Text>
          <Text color="text.muted" mt="2">Adjust the search query or clear the active filters to see more hosts.</Text>
        </Box>
      ) : (
        hostsViewMode === 'grid' ? (
          <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap="3">
            {filteredHosts.map((host) => renderHostCard(host))}
          </SimpleGrid>
        ) : (
          <VStack align="stretch" gap="3">
            {filteredHosts.map((host) => renderHostCard(host))}
          </VStack>
        )
      )}
    </VStack>
  );
}
