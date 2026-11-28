import { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  VStack,
  Button,
  Icon,
  Spinner,
  Code,
  Checkbox,
  Portal,
  createListCollection,
} from '@chakra-ui/react';
import {
  SelectRoot,
  SelectTrigger,
  SelectPositioner,
  SelectContent,
  SelectItem,
  SelectValueText,
} from '@chakra-ui/react/select';
import { LuZap, LuPower, LuPowerOff } from 'react-icons/lu';
import { fetchHosts, fetchPresets, fetchCredentials, executePreset, restartHosts, shutdownHosts } from '../api';

export default function ActionsPage() {
  const [hosts, setHosts] = useState([]);
  const [presets, setPresets] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedHostIds, setSelectedHostIds] = useState([]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [selectedCredentialId, setSelectedCredentialId] = useState('');
  const [result, setResult] = useState(null);
  const [executing, setExecuting] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [h, p, c] = await Promise.all([fetchHosts(), fetchPresets(), fetchCredentials()]);
      setHosts(h);
      setPresets(p);
      setCredentials(c);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const toggleHost = (id) => {
    setSelectedHostIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExecute = async () => {
    if (!selectedHostIds.length) { setResult({ msg: 'Select at least one host.', ok: false }); return; }
    if (!selectedPresetId) { setResult({ msg: 'Select a preset.', ok: false }); return; }
    setExecuting(true);
    try {
      const r = await executePreset(selectedHostIds, selectedPresetId, selectedCredentialId || null);
      setResult({ msg: `Executed on ${r.results?.length || 0} host(s)`, ok: r.ok, data: r });
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    } finally {
      setExecuting(false);
    }
  };

  const handleRestart = async () => {
    if (!selectedHostIds.length) { setResult({ msg: 'Select at least one host.', ok: false }); return; }
    if (!confirm(`Restart ${selectedHostIds.length} host(s)?`)) return;
    setExecuting(true);
    try {
      const r = await restartHosts(selectedHostIds, selectedCredentialId || null);
      setResult({ msg: `Restart sent to ${r.results?.length || 0} host(s)`, ok: r.ok, data: r });
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    } finally {
      setExecuting(false);
    }
  };

  const handleShutdown = async () => {
    if (!selectedHostIds.length) { setResult({ msg: 'Select at least one host.', ok: false }); return; }
    if (!confirm(`Shutdown ${selectedHostIds.length} host(s)?`)) return;
    setExecuting(true);
    try {
      const r = await shutdownHosts(selectedHostIds, selectedCredentialId || null);
      setResult({ msg: `Shutdown sent to ${r.results?.length || 0} host(s)`, ok: r.ok, data: r });
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    } finally {
      setExecuting(false);
    }
  };

  const presetCollection = createListCollection({
    items: [{ label: 'Select a preset', value: '' }, ...presets.map((p) => ({ label: p.name, value: p.id }))],
  });

  const credCollection = createListCollection({
    items: [{ label: 'Use host default', value: '' }, ...credentials.map((c) => ({ label: `${c.name} (${c.username})`, value: c.id }))],
  });

  if (loading) {
    return <Flex justify="center" align="center" minH="60vh"><Spinner size="xl" color="brand.primary" /></Flex>;
  }

  return (
    <VStack align="stretch" gap="6">
      <Box>
        <Heading size="2xl" color="text.primary" fontWeight="700">Quick Actions</Heading>
        <Text color="text.muted" mt="1">Run presets or power actions on multiple hosts</Text>
      </Box>

      <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5">
        <Flex justify="space-between" align="center" mb="3">
          <Text fontWeight="600" color="text.primary">Select Target Hosts</Text>
          <Checkbox.Root
            checked={hosts.length > 0 && selectedHostIds.length === hosts.length
              ? true
              : selectedHostIds.length > 0 ? 'indeterminate' : false}
            onCheckedChange={(e) => setSelectedHostIds(e.checked === true ? hosts.map((h) => h.id) : [])}
            disabled={hosts.length === 0}
            colorPalette="cyan"
          >
            <Checkbox.HiddenInput />
            <Checkbox.Control />
            <Checkbox.Label fontSize="sm" color="text.muted" whiteSpace="nowrap">
              Select all{selectedHostIds.length ? ` (${selectedHostIds.length}/${hosts.length})` : ''}
            </Checkbox.Label>
          </Checkbox.Root>
        </Flex>
        {hosts.length === 0 ? (
          <Text color="text.mutedLighter" fontSize="sm">No hosts available. Add hosts first.</Text>
        ) : (
          <Flex gap="2" wrap="wrap">
            {hosts.map((host) => (
              <Button
                key={host.id}
                size="sm"
                borderRadius="xl"
                variant={selectedHostIds.includes(host.id) ? 'solid' : 'outline'}
                bg={selectedHostIds.includes(host.id) ? 'brand.transparent' : 'transparent'}
                color={selectedHostIds.includes(host.id) ? 'brand.primary' : 'text.muted'}
                borderColor={selectedHostIds.includes(host.id) ? 'brand.primary' : 'border.default'}
                _hover={{ bg: 'brand.transparent' }}
                onClick={() => toggleHost(host.id)}
              >
                {host.name} ({host.address})
              </Button>
            ))}
          </Flex>
        )}
      </Box>

      <Flex gap="4" direction={{ base: 'column', md: 'row' }}>
        <Box flex="1">
          <Text fontSize="sm" color="text.muted" mb="1">Preset</Text>
          <SelectRoot collection={presetCollection} value={[selectedPresetId]} onValueChange={(e) => setSelectedPresetId(e.value[0] || '')}>
            <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
              <SelectValueText placeholder="Select a preset" />
            </SelectTrigger>
            <Portal>
              <SelectPositioner>
                <SelectContent bg="surface.dropdown" borderColor="border.default">
                  {presetCollection.items.map((item) => (
                    <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </SelectPositioner>
            </Portal>
          </SelectRoot>
        </Box>
        <Box flex="1">
          <Text fontSize="sm" color="text.muted" mb="1">Credential Override</Text>
          <SelectRoot collection={credCollection} value={[selectedCredentialId]} onValueChange={(e) => setSelectedCredentialId(e.value[0] || '')}>
            <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
              <SelectValueText placeholder="Use host default" />
            </SelectTrigger>
            <Portal>
              <SelectPositioner>
                <SelectContent bg="surface.dropdown" borderColor="border.default">
                  {credCollection.items.map((item) => (
                    <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </SelectPositioner>
            </Portal>
          </SelectRoot>
        </Box>
      </Flex>

      <Flex gap="3">
        <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }} onClick={handleExecute} disabled={executing}>
          <Icon><Box as={LuZap} /></Icon>
          Run Preset
        </Button>
        <Button bg="rgba(251, 146, 60, 0.15)" color="#fb923c" fontWeight="600" borderRadius="xl" border="1px solid rgba(251, 146, 60, 0.3)"
          _hover={{ bg: 'rgba(251, 146, 60, 0.25)' }} onClick={handleRestart} disabled={executing}>
          <Icon><Box as={LuPower} /></Icon>
          Restart
        </Button>
        <Button bg="rgba(248, 113, 113, 0.15)" color="#f87171" fontWeight="600" borderRadius="xl" border="1px solid rgba(248, 113, 113, 0.3)"
          _hover={{ bg: 'rgba(248, 113, 113, 0.25)' }} onClick={handleShutdown} disabled={executing}>
          <Icon><Box as={LuPowerOff} /></Icon>
          Shutdown
        </Button>
      </Flex>

      {result && (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5">
          <Text fontWeight="600" color={result.ok ? 'status.success.text' : 'status.error.text'} mb="3">{result.msg}</Text>
          {result.data && (
            <Box bg="surface.input" border="1px solid" borderColor="border.subtle" borderRadius="xl" p="3" overflowX="auto" maxH="400px" overflowY="auto">
              <Code bg="transparent" color="text.primary" fontSize="sm" fontFamily="monospace" whiteSpace="pre-wrap" wordBreak="break-word">
                {JSON.stringify(result.data, null, 2)}
              </Code>
            </Box>
          )}
        </Box>
      )}
    </VStack>
  );
}
