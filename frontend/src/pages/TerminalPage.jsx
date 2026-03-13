import { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  VStack,
  Button,
  Textarea,
  Icon,
  Spinner,
  Code,
  createListCollection,
} from '@chakra-ui/react';
import {
  SelectRoot,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValueText,
} from '@chakra-ui/react/select';
import { LuTerminal, LuPlay } from 'react-icons/lu';
import { fetchHosts, fetchCredentials, executeTerminal } from '../api';

export default function TerminalPage() {
  const [hosts, setHosts] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hostId, setHostId] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [command, setCommand] = useState('');
  const [result, setResult] = useState(null);
  const [executing, setExecuting] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [h, c] = await Promise.all([fetchHosts(), fetchCredentials()]);
      setHosts(h);
      setCredentials(c);
      if (h.length && !hostId) setHostId(h[0].id);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const handleExecute = async () => {
    if (!hostId) { setResult({ msg: 'Select a host.', ok: false }); return; }
    if (!command.trim()) { setResult({ msg: 'Enter a command.', ok: false }); return; }
    setExecuting(true);
    try {
      const r = await executeTerminal(hostId, command, credentialId || null);
      setResult({ msg: r.ok ? 'Command executed' : 'Command failed', ok: r.ok, data: r });
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    } finally {
      setExecuting(false);
    }
  };

  const hostCollection = createListCollection({
    items: hosts.map((h) => ({ label: `${h.name} (${h.address})`, value: h.id })),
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
        <Flex align="center" gap="3">
          <Icon fontSize="2xl" color="brand.primary"><Box as={LuTerminal} /></Icon>
          <Heading size="2xl" color="text.primary" fontWeight="700">Remote Terminal</Heading>
        </Flex>
        <Text color="text.muted" mt="1">Execute ad-hoc PowerShell commands on remote hosts</Text>
      </Box>

      <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5">
        <VStack gap="4" align="stretch">
          <Flex gap="4" direction={{ base: 'column', md: 'row' }}>
            <Box flex="1">
              <Text fontSize="sm" color="text.muted" mb="1">Host</Text>
              <SelectRoot collection={hostCollection} value={[hostId]} onValueChange={(e) => setHostId(e.value[0] || '')}>
                <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                  <SelectValueText placeholder="Select host" />
                </SelectTrigger>
                <SelectContent bg="surface.dropdown" borderColor="border.default">
                  {hostCollection.items.map((item) => (
                    <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </SelectRoot>
            </Box>
            <Box flex="1">
              <Text fontSize="sm" color="text.muted" mb="1">Credential Profile</Text>
              <SelectRoot collection={credCollection} value={[credentialId]} onValueChange={(e) => setCredentialId(e.value[0] || '')}>
                <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                  <SelectValueText placeholder="Use host default" />
                </SelectTrigger>
                <SelectContent bg="surface.dropdown" borderColor="border.default">
                  {credCollection.items.map((item) => (
                    <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </SelectRoot>
            </Box>
          </Flex>

          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">Command</Text>
            <Textarea
              placeholder="Get-Service | Select-Object -First 5"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              bg="surface.input"
              border="1px solid"
              borderColor="border.default"
              borderRadius="xl"
              color="text.primary"
              rows={6}
              fontFamily="monospace"
              fontSize="sm"
              _placeholder={{ color: 'text.mutedDarker' }}
            />
          </Box>

          <Button
            bg="brand.primary"
            color="black"
            fontWeight="600"
            borderRadius="xl"
            _hover={{ bg: 'brand.hover' }}
            onClick={handleExecute}
            disabled={executing}
            alignSelf="flex-start"
          >
            <Icon><Box as={LuPlay} /></Icon>
            {executing ? 'Executing...' : 'Run Command'}
          </Button>
        </VStack>
      </Box>

      {result && (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5">
          <Text fontWeight="600" color={result.ok ? 'status.success.text' : 'status.error.text'} mb="3">{result.msg}</Text>
          {result.data && (
            <Box bg="surface.input" border="1px solid" borderColor="border.subtle" borderRadius="xl" p="4" overflowX="auto" maxH="500px" overflowY="auto">
              <Code bg="transparent" color="status.success.text" fontSize="sm" fontFamily="monospace" whiteSpace="pre-wrap" wordBreak="break-word">
                {result.data.stdout || result.data.output || ''}
              </Code>
              {result.data.stderr && (
                <Code bg="transparent" color="status.error.text" fontSize="sm" fontFamily="monospace" whiteSpace="pre-wrap" wordBreak="break-word" display="block" mt="2">
                  {result.data.stderr}
                </Code>
              )}
            </Box>
          )}
        </Box>
      )}
    </VStack>
  );
}
