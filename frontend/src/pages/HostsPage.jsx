import { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  VStack,
  Badge,
  Button,
  Input,
  Textarea,
  Icon,
  Spinner,
  createListCollection,
} from '@chakra-ui/react';
import {
  SelectRoot,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValueText,
} from '@chakra-ui/react/select';
import { LuPlus, LuPencil, LuTrash2, LuRadar, LuMonitorDot, LuPower, LuPowerOff } from 'react-icons/lu';
import {
  fetchHosts,
  createHost,
  updateHost,
  deleteHost,
  pingHost,
  launchRdp,
  restartHosts,
  shutdownHosts,
  fetchCredentials,
} from '../api';

const emptyForm = { name: '', address: '', notes: '', credentialId: '' };

export default function HostsPage() {
  const [hosts, setHosts] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [actionResult, setActionResult] = useState(null);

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

  const credCollection = createListCollection({
    items: [{ label: 'None', value: '' }, ...credentials.map((c) => ({ label: `${c.name} (${c.username})`, value: c.id }))],
  });

  const handleSubmit = async () => {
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
      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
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

  const handlePingAll = async () => {
    if (!hosts.length) return;
    setActionResult({ msg: 'Pinging all hosts...', ok: true });
    try {
      const results = await Promise.allSettled(hosts.map(h => pingHost(h.id)));
      const successCount = results.filter(r => r.status === 'fulfilled' && r.value.ok).length;
      setActionResult({ msg: `Pinged ${hosts.length} hosts. ${successCount} successful.`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleRestartAll = async () => {
    if (!hosts.length) return;
    if (!confirm(`Restart all ${hosts.length} hosts?`)) return;
    try {
      await restartHosts(hosts.map(h => h.id));
      setActionResult({ msg: `Restart sent to all ${hosts.length} hosts`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const handleShutdownAll = async () => {
    if (!hosts.length) return;
    if (!confirm(`Shutdown all ${hosts.length} hosts?`)) return;
    try {
      await shutdownHosts(hosts.map(h => h.id));
      setActionResult({ msg: `Shutdown sent to all ${hosts.length} hosts`, ok: true });
      refresh();
    } catch (e) {
      setActionResult({ msg: e.message, ok: false });
    }
  };

  const credentialName = (id) => {
    const c = credentials.find((cr) => cr.id === id);
    return c ? c.name : null;
  };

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
          <Button variant="ghost" color="brand.primary" borderRadius="xl" _hover={{ bg: 'brand.transparent' }} onClick={handlePingAll} disabled={hosts.length === 0}>
            <Icon><Box as={LuRadar} /></Icon> Ping All
          </Button>
          <Button variant="ghost" color="#fb923c" borderRadius="xl" _hover={{ bg: 'rgba(251, 146, 60, 0.1)' }} onClick={handleRestartAll} disabled={hosts.length === 0}>
            <Icon><Box as={LuPower} /></Icon> Restart All
          </Button>
          <Button variant="ghost" color="status.error.text" borderRadius="xl" _hover={{ bg: 'status.error.bg' }} onClick={handleShutdownAll} disabled={hosts.length === 0}>
            <Icon><Box as={LuPowerOff} /></Icon> Shutdown All
          </Button>
          <Button
            bg="brand.primary"
            color="black"
            fontWeight="600"
            borderRadius="xl"
            _hover={{ bg: 'brand.hover' }}
            onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(emptyForm); }}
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

      {showForm && (
        <Box
          bg="surface.panel"
          border="1px solid"
          borderColor="border.default"
          borderRadius="2xl"
          p="5"
        >
          <Text fontWeight="600" color="text.primary" mb="4">
            {editingId ? 'Edit Host' : 'Add New Host'}
          </Text>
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
            <Flex gap="2">
              <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }} onClick={handleSubmit}>
                {editingId ? 'Update' : 'Create'}
              </Button>
              <Button variant="ghost" color="text.muted" borderRadius="xl" _hover={{ bg: 'action.ghostHover' }} onClick={() => { setShowForm(false); setEditingId(null); setForm(emptyForm); }}>
                Cancel
              </Button>
            </Flex>
          </VStack>
        </Box>
      )}

      {hosts.length === 0 ? (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="8" textAlign="center">
          <Text color="text.mutedLighter">No hosts added yet. Click "Add Host" to get started.</Text>
        </Box>
      ) : (
        <VStack align="stretch" gap="3">
          {hosts.map((host) => (
            <Box
              key={host.id}
              bg="surface.panel"
              border="1px solid"
              borderColor="border.default"
              borderRadius="2xl"
              p="5"
              transition="all 0.2s"
              _hover={{ borderColor: 'brand.transparent' }}
            >
              <Flex justify="space-between" align="start" mb="3">
                <Box>
                  <Flex align="center" gap="3">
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
          ))}
        </VStack>
      )}
    </VStack>
  );
}
