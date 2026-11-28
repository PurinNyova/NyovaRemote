import { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  VStack,
  Badge,
  Spinner,
  Code,
} from '@chakra-ui/react';
import { fetchHistory } from '../api';

function HistoryEntry({ entry }) {
  const [expanded, setExpanded] = useState(false);

  const statusColor =
    entry.status === 'success'
      ? 'green'
      : entry.status === 'failed'
        ? 'red'
        : 'yellow';

  const typeColor = {
    ping: 'blue',
    rdp: 'cyan',
    command: 'purple',
    restart: 'orange',
    shutdown: 'red',
    terminal: 'teal',
    wake: 'green',
  }[entry.type] || 'gray';

  return (
    <Box
      bg="surface.panel"
      border="1px solid"
      borderColor="border.default"
      borderRadius="2xl"
      p="5"
      transition="all 0.2s"
      _hover={{ borderColor: 'brand.transparent' }}
      cursor="pointer"
      onClick={() => setExpanded(!expanded)}
    >
      <Flex justify="space-between" align="center" mb="2">
        <Flex align="center" gap="3" wrap="wrap">
          <Badge colorPalette={typeColor} variant="subtle" borderRadius="full" px="2.5" fontSize="xs" textTransform="uppercase">
            {entry.type}
          </Badge>
          <Text fontWeight="600" color="text.primary" fontSize="sm">{entry.summary}</Text>
        </Flex>
        <Badge colorPalette={statusColor} variant="subtle" borderRadius="full" px="2.5" fontSize="xs">
          {entry.status}
        </Badge>
      </Flex>

      <Text fontSize="xs" color="text.mutedLighter">
        {new Date(entry.createdAt).toLocaleString()}
      </Text>

      {expanded && entry.details && (
        <Box mt="3" bg="surface.input" border="1px solid" borderColor="border.subtle" borderRadius="xl" p="3" overflowX="auto" maxH="300px" overflowY="auto">
          <Code bg="transparent" color="text.primary" fontSize="xs" fontFamily="monospace" whiteSpace="pre-wrap" wordBreak="break-word">
            {JSON.stringify(entry.details, null, 2)}
          </Code>
        </Box>
      )}
    </Box>
  );
}

export default function HistoryPage() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setHistory(await fetchHistory());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  if (loading) {
    return <Flex justify="center" align="center" minH="60vh"><Spinner size="xl" color="brand.primary" /></Flex>;
  }

  return (
    <VStack align="stretch" gap="6">
      <Box>
        <Heading size="2xl" color="text.primary" fontWeight="700">History</Heading>
        <Text color="text.muted" mt="1">Execution log for all remote actions</Text>
      </Box>

      {history.length === 0 ? (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="8" textAlign="center">
          <Text color="text.mutedLighter">No history yet.</Text>
        </Box>
      ) : (
        <VStack align="stretch" gap="3">
          {history.map((entry) => (
            <HistoryEntry key={entry.id} entry={entry} />
          ))}
        </VStack>
      )}
    </VStack>
  );
}
