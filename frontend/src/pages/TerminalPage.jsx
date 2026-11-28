import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  VStack,
  Button,
  Icon,
  Spinner,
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
import { LuTerminal, LuPlug, LuUnplug } from 'react-icons/lu';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { fetchHosts, fetchCredentials } from '../api';

export default function TerminalPage({ active = true }) {
  const [hosts, setHosts] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hostId, setHostId] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [protocol, setProtocol] = useState('ssh');
  const [connected, setConnected] = useState(false);
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const fitRef = useRef(null);
  const wsRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const [h, c] = await Promise.all([fetchHosts(), fetchCredentials()]);
      setHosts(h);
      setCredentials(c);
      if (h.length) setHostId((current) => current || h[0].id);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  // Page stays mounted across navigation, so reload hosts/credentials whenever it becomes visible.
  useEffect(() => { if (active) refresh(); }, [active, refresh]);

  useEffect(() => {
    if (loading || !containerRef.current) return undefined;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'Consolas, "Cascadia Mono", monospace',
      fontSize: 14,
      theme: { background: '#0b0f14' },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(containerRef.current);
    fit.fit();
    term.writeln('\x1b[90mSelect a host and press Connect.\x1b[0m');

    const send = (message) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(JSON.stringify(message));
    };
    const dataSub = term.onData((data) => send({ type: 'data', data }));
    const resizeSub = term.onResize(({ cols, rows }) => send({ type: 'resize', cols, rows }));
    // Skip while hidden on another page, otherwise the remote PTY gets resized to nothing.
    const observer = new ResizeObserver(() => containerRef.current?.clientWidth && fit.fit());
    observer.observe(containerRef.current);

    termRef.current = term;
    fitRef.current = fit;

    return () => {
      observer.disconnect();
      dataSub.dispose();
      resizeSub.dispose();
      wsRef.current?.close();
      term.dispose();
    };
  }, [loading]);

  const handleConnect = () => {
    const term = termRef.current;
    if (!hostId || !term) return;

    wsRef.current?.close();
    term.reset();

    const params = new URLSearchParams({ hostId, protocol, cols: term.cols, rows: term.rows });
    if (credentialId) params.set('credentialId', credentialId);
    const wsScheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${wsScheme}://${window.location.host}/api/terminal/ws?${params}`);

    ws.onopen = () => setConnected(true);
    ws.onmessage = (event) => term.write(event.data);
    ws.onclose = () => {
      if (wsRef.current === ws) setConnected(false);
    };
    ws.onerror = () => term.writeln('\r\n\x1b[31mWebSocket error.\x1b[0m');
    wsRef.current = ws;
    term.focus();
  };

  const handleDisconnect = () => wsRef.current?.close();

  const hostCollection = createListCollection({
    items: hosts.map((h) => ({ label: `${h.name} (${h.address})`, value: h.id })),
  });

  const credCollection = createListCollection({
    items: [{ label: 'Use host default', value: '' }, ...credentials.map((c) => ({ label: `${c.name} (${c.username})`, value: c.id }))],
  });

  const protocolCollection = createListCollection({
    items: [
      { label: 'SSH', value: 'ssh' },
      { label: 'WinRM', value: 'winrm' },
    ],
  });

  if (loading) {
    return <Flex justify="center" align="center" minH="60vh"><Spinner size="xl" color="brand.primary" /></Flex>;
  }

  return (
    <VStack align="stretch" gap="6">
      <Box>
        <Flex align="center" gap="3">
          <Icon fontSize="2xl" color="brand.primary"><Box as={LuTerminal} /></Icon>
          <Heading size="2xl" color="text.primary" fontWeight="700">Remote Terminal</Heading>
        </Flex>
        <Text color="text.muted" mt="1">Live SSH session. OpenSSH Server is set up automatically over WinRM if the host does not have it yet, or pick WinRM to skip SSH entirely.</Text>
      </Box>

      <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5">
        <Flex gap="4" direction={{ base: 'column', md: 'row' }} align={{ base: 'stretch', md: 'end' }}>
          <Box flex="1">
            <Text fontSize="sm" color="text.muted" mb="1">Host</Text>
            <SelectRoot collection={hostCollection} value={[hostId]} onValueChange={(e) => setHostId(e.value[0] || '')}>
              <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                <SelectValueText placeholder="Select host" />
              </SelectTrigger>
              <Portal>
                <SelectPositioner>
                  <SelectContent bg="surface.dropdown" borderColor="border.default">
                    {hostCollection.items.map((item) => (
                      <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
                    ))}
                  </SelectContent>
                </SelectPositioner>
              </Portal>
            </SelectRoot>
          </Box>
          <Box flex="1">
            <Text fontSize="sm" color="text.muted" mb="1">Credential Profile</Text>
            <SelectRoot collection={credCollection} value={[credentialId]} onValueChange={(e) => setCredentialId(e.value[0] || '')}>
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
          <Box flex="1">
            <Text fontSize="sm" color="text.muted" mb="1">Protocol</Text>
            <SelectRoot collection={protocolCollection} value={[protocol]} onValueChange={(e) => setProtocol(e.value[0] || 'ssh')}>
              <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                <SelectValueText />
              </SelectTrigger>
              <Portal>
                <SelectPositioner>
                  <SelectContent bg="surface.dropdown" borderColor="border.default">
                    {protocolCollection.items.map((item) => (
                      <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
                    ))}
                  </SelectContent>
                </SelectPositioner>
              </Portal>
            </SelectRoot>
          </Box>
          {connected ? (
            <Button variant="ghost" color="status.error.text" borderRadius="xl" _hover={{ bg: 'status.error.bg' }} onClick={handleDisconnect}>
              <Icon><Box as={LuUnplug} /></Icon> Disconnect
            </Button>
          ) : (
            <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }} onClick={handleConnect} disabled={!hostId}>
              <Icon><Box as={LuPlug} /></Icon> Connect
            </Button>
          )}
        </Flex>
      </Box>

      <Box bg="#0b0f14" border="1px solid" borderColor="border.default" borderRadius="2xl" p="3" h="60vh">
        <Box ref={containerRef} h="100%" w="100%" />
      </Box>
    </VStack>
  );
}
