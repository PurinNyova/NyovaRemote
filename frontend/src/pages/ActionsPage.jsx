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
  Badge,
  Input,
  InputGroup,
  Grid,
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
import { LuZap, LuPower, LuPowerOff, LuSearch, LuCircleCheck, LuCircleX, LuX } from 'react-icons/lu';
import { fetchHosts, fetchPresets, fetchCredentials, executePreset, restartHosts, shutdownHosts } from '../api';

const panelProps = { bg: 'surface.panel', border: '1px solid', borderColor: 'border.default', borderRadius: '2xl', p: '5' };
const selectTriggerProps = { bg: 'surface.input', border: '1px solid', borderColor: 'border.default', borderRadius: 'xl', color: 'text.primary' };

function SelectField({ label, collection, value, onChange, placeholder }) {
  return (
    <Box>
      <Text fontSize="sm" color="text.muted" mb="1">{label}</Text>
      <SelectRoot collection={collection} value={[value]} onValueChange={(e) => onChange(e.value[0] || '')}>
        <SelectTrigger {...selectTriggerProps}>
          <SelectValueText placeholder={placeholder} />
        </SelectTrigger>
        <Portal>
          <SelectPositioner>
            <SelectContent bg="surface.dropdown" borderColor="border.default">
              {collection.items.map((item) => (
                <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
              ))}
            </SelectContent>
          </SelectPositioner>
        </Portal>
      </SelectRoot>
    </Box>
  );
}

function HostResult({ item }) {
  const output = [item.stdout, item.stderr].filter(Boolean).join('\n').trim();
  return (
    <Box border="1px solid" borderColor={item.ok ? 'border.subtle' : 'status.error.border'} borderRadius="xl" overflow="hidden">
      <Flex align="center" gap="2" px="4" py="2.5" bg={item.ok ? 'transparent' : 'status.error.bg'}>
        <Icon color={item.ok ? 'status.success.text' : 'status.error.text'}><Box as={item.ok ? LuCircleCheck : LuCircleX} /></Icon>
        <Text fontWeight="600" color="text.primary" fontSize="sm">{item.hostName}</Text>
        <Text fontSize="xs" color="text.mutedLighter">{item.address}</Text>
      </Flex>
      {output && (
        <Box bg="surface.input" borderTop="1px solid" borderColor="border.subtle" px="4" py="3" maxH="320px" overflow="auto">
          <Code bg="transparent" color={item.ok ? 'text.primary' : 'status.error.text'} fontSize="xs" fontFamily="monospace" whiteSpace="pre" display="block">
            {output}
          </Code>
        </Box>
      )}
    </Box>
  );
}

export default function ActionsPage() {
  const [hosts, setHosts] = useState([]);
  const [presets, setPresets] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedHostIds, setSelectedHostIds] = useState([]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [selectedCredentialId, setSelectedCredentialId] = useState('');
  const [hostQuery, setHostQuery] = useState('');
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

  // Shared runner for all three actions so they report results the same way.
  const run = async (label, request) => {
    if (!selectedHostIds.length) { setResult({ msg: 'Select at least one host.', ok: false }); return; }
    setExecuting(true);
    setResult({ msg: `${label} on ${selectedHostIds.length} host(s)...`, ok: true, pending: true });
    try {
      const r = await request();
      const okCount = r.results?.filter((item) => item.ok).length || 0;
      setResult({ msg: `${label}: ${okCount} of ${r.results?.length || 0} host(s) succeeded`, ok: r.ok, results: r.results || [] });
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    } finally {
      setExecuting(false);
    }
  };

  const handleExecute = () => {
    if (!selectedPresetId) { setResult({ msg: 'Select a preset.', ok: false }); return; }
    run(`Ran "${selectedPreset.name}"`, () => executePreset(selectedHostIds, selectedPresetId, selectedCredentialId || null));
  };

  const handleRestart = () => {
    if (selectedHostIds.length && !confirm(`Restart ${selectedHostIds.length} host(s)?`)) return;
    run('Restart', () => restartHosts(selectedHostIds, selectedCredentialId || null));
  };

  const handleShutdown = () => {
    if (selectedHostIds.length && !confirm(`Shutdown ${selectedHostIds.length} host(s)?`)) return;
    run('Shutdown', () => shutdownHosts(selectedHostIds, selectedCredentialId || null));
  };

  const selectedPreset = presets.find((p) => p.id === selectedPresetId) || null;

  const normalizedQuery = hostQuery.trim().toLowerCase();
  const visibleHosts = hosts.filter((h) => !normalizedQuery
    || [h.name, h.address].some((value) => String(value || '').toLowerCase().includes(normalizedQuery)));
  const allVisibleSelected = visibleHosts.length > 0 && visibleHosts.every((h) => selectedHostIds.includes(h.id));
  const someVisibleSelected = visibleHosts.some((h) => selectedHostIds.includes(h.id));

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

      <Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 2fr) minmax(0, 3fr)' }} gap="4" alignItems="start">
        {/* Targets */}
        <Flex direction="column" {...panelProps} gap="3" maxH={{ lg: '640px' }}>
          <Flex justify="space-between" align="center">
            <Text fontWeight="600" color="text.primary">Targets</Text>
            <Badge colorPalette={selectedHostIds.length ? 'cyan' : 'gray'} variant="subtle" borderRadius="full" px="2.5">
              {selectedHostIds.length} / {hosts.length} selected
            </Badge>
          </Flex>

          {hosts.length === 0 ? (
            <Text color="text.mutedLighter" fontSize="sm">No hosts available. Add hosts first.</Text>
          ) : (
            <>
              <InputGroup startElement={<Icon color="text.muted"><Box as={LuSearch} /></Icon>}>
                <Input
                  placeholder="Filter hosts"
                  value={hostQuery}
                  onChange={(e) => setHostQuery(e.target.value)}
                  bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary"
                  _placeholder={{ color: 'text.mutedDarker' }}
                />
              </InputGroup>

              <Flex justify="space-between" align="center" px="1">
                <Checkbox.Root
                  checked={allVisibleSelected ? true : someVisibleSelected ? 'indeterminate' : false}
                  onCheckedChange={(e) => setSelectedHostIds((current) => {
                    const visibleIds = visibleHosts.map((h) => h.id);
                    return e.checked === true
                      ? [...new Set([...current, ...visibleIds])]
                      : current.filter((id) => !visibleIds.includes(id));
                  })}
                  disabled={visibleHosts.length === 0}
                  colorPalette="cyan"
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label fontSize="sm" color="text.muted">{normalizedQuery ? 'Select shown' : 'Select all'}</Checkbox.Label>
                </Checkbox.Root>
                {selectedHostIds.length > 0 && (
                  <Button size="xs" variant="ghost" color="text.muted" borderRadius="lg" _hover={{ bg: 'action.ghostHover' }} onClick={() => setSelectedHostIds([])}>
                    <Icon><Box as={LuX} /></Icon> Clear
                  </Button>
                )}
              </Flex>

              <VStack align="stretch" gap="1" overflowY="auto" mx="-1" px="1">
                {visibleHosts.length === 0 && <Text color="text.mutedLighter" fontSize="sm" px="1">No hosts match.</Text>}
                {visibleHosts.map((host) => {
                  const selected = selectedHostIds.includes(host.id);
                  return (
                    <Checkbox.Root
                      key={host.id}
                      checked={selected}
                      onCheckedChange={() => toggleHost(host.id)}
                      colorPalette="cyan"
                      px="3" py="2" borderRadius="xl" cursor="pointer"
                      border="1px solid"
                      borderColor={selected ? 'brand.primary' : 'transparent'}
                      bg={selected ? 'brand.transparent' : 'transparent'}
                      _hover={{ bg: selected ? 'brand.transparent' : 'action.ghostHover' }}
                    >
                      <Checkbox.HiddenInput />
                      <Checkbox.Control />
                      <Checkbox.Label flex="1" minW="0">
                        <Flex align="center" gap="2">
                          <Box boxSize="2" borderRadius="full" flexShrink="0"
                            bg={host.lastStatus === 'online' ? 'green.400' : host.lastStatus === 'offline' ? 'red.400' : 'gray.400'}
                            title={host.lastStatus || 'unknown'} />
                          <Text fontSize="sm" color="text.primary" fontWeight="500" truncate>{host.name}</Text>
                          <Text fontSize="xs" color="text.mutedLighter" ml="auto" flexShrink="0">{host.address}</Text>
                        </Flex>
                      </Checkbox.Label>
                    </Checkbox.Root>
                  );
                })}
              </VStack>
            </>
          )}
        </Flex>

        {/* Actions */}
        <VStack align="stretch" gap="4">
          <Box {...panelProps}>
            <Text fontWeight="600" color="text.primary" mb="3">Run Preset</Text>
            <VStack align="stretch" gap="3">
              <SelectField label="Preset" collection={presetCollection} value={selectedPresetId} onChange={setSelectedPresetId} placeholder="Select a preset" />
              {selectedPreset && (
                <Box bg="surface.input" border="1px solid" borderColor="border.subtle" borderRadius="xl" overflow="hidden">
                  {selectedPreset.description && (
                    <Text fontSize="sm" color="text.muted" px="3" pt="2.5">{selectedPreset.description}</Text>
                  )}
                  <Box px="3" py="2.5" maxH="160px" overflow="auto">
                    <Code bg="transparent" color="text.primary" fontSize="xs" fontFamily="monospace" whiteSpace="pre" display="block" lineHeight="1.6">
                      {selectedPreset.scriptBlock}
                    </Code>
                  </Box>
                </Box>
              )}
              <SelectField label="Credential Override" collection={credCollection} value={selectedCredentialId} onChange={setSelectedCredentialId} placeholder="Use host default" />
              <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }}
                onClick={handleExecute} disabled={executing || !selectedPresetId || !selectedHostIds.length} loading={executing}>
                <Icon><Box as={LuZap} /></Icon>
                Run on {selectedHostIds.length || 0} host(s)
              </Button>
            </VStack>
          </Box>

          <Box {...panelProps}>
            <Text fontWeight="600" color="text.primary" mb="1">Power</Text>
            <Text fontSize="sm" color="text.mutedLighter" mb="3">Immediate and forced. Unsaved work on the targets will be lost.</Text>
            <Flex gap="3" wrap="wrap">
              <Button flex="1" bg="rgba(251, 146, 60, 0.15)" color="#fb923c" fontWeight="600" borderRadius="xl" border="1px solid rgba(251, 146, 60, 0.3)"
                _hover={{ bg: 'rgba(251, 146, 60, 0.25)' }} onClick={handleRestart} disabled={executing || !selectedHostIds.length}>
                <Icon><Box as={LuPower} /></Icon>
                Restart
              </Button>
              <Button flex="1" bg="rgba(248, 113, 113, 0.15)" color="#f87171" fontWeight="600" borderRadius="xl" border="1px solid rgba(248, 113, 113, 0.3)"
                _hover={{ bg: 'rgba(248, 113, 113, 0.25)' }} onClick={handleShutdown} disabled={executing || !selectedHostIds.length}>
                <Icon><Box as={LuPowerOff} /></Icon>
                Shutdown
              </Button>
            </Flex>
          </Box>
        </VStack>
      </Grid>

      {result && (
        <Box {...panelProps}>
          <Flex align="center" gap="2" mb={result.results?.length ? '4' : '0'}>
            {result.pending && <Spinner size="sm" color="brand.primary" />}
            <Text fontWeight="600" color={result.pending ? 'text.primary' : result.ok ? 'status.success.text' : 'status.error.text'}>{result.msg}</Text>
            {!result.pending && (
              <Button size="xs" variant="ghost" ml="auto" color="text.muted" borderRadius="lg" _hover={{ bg: 'action.ghostHover' }}
                onClick={() => setResult(null)} aria-label="Dismiss results">
                <Icon><Box as={LuX} /></Icon>
              </Button>
            )}
          </Flex>
          {result.results?.length > 0 && (
            <VStack align="stretch" gap="2">
              {/* Failures first so they are not buried under long successful output. */}
              {[...result.results].sort((a, b) => Number(a.ok) - Number(b.ok)).map((item) => (
                <HostResult key={item.hostId} item={item} />
              ))}
            </VStack>
          )}
        </Box>
      )}
    </VStack>
  );
}
