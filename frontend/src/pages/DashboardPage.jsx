import { useEffect, useState } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  SimpleGrid,
  Icon,
  Spinner,
  VStack,
  Badge,
} from '@chakra-ui/react';
import { LuMonitor, LuKeyRound, LuFileCode2, LuHistory } from 'react-icons/lu';
import { fetchHosts, fetchCredentials, fetchPresets, fetchHistory } from '../api';

function StatCard({ icon, label, count, color }) {
  return (
    <Box
      bg="surface.panel"
      border="1px solid"
      borderColor="border.default"
      borderRadius="2xl"
      p="6"
      transition="all 0.2s"
      _hover={{ borderColor: color, transform: 'translateY(-2px)' }}
    >
      <Flex align="center" gap="4">
        <Flex
          align="center"
          justify="center"
          w="12"
          h="12"
          borderRadius="xl"
          bg={`${color}15`}
        >
          <Icon fontSize="xl" color={color}>
            <Box as={icon} />
          </Icon>
        </Flex>
        <Box>
          <Text fontSize="2xl" fontWeight="700" color="text.primary">
            {count}
          </Text>
          <Text fontSize="sm" color="text.muted">
            {label}
          </Text>
        </Box>
      </Flex>
    </Box>
  );
}

function RecentHistoryItem({ entry }) {
  const statusColor =
    entry.status === 'success'
      ? 'green'
      : entry.status === 'failed'
        ? 'red'
        : 'yellow';

  return (
    <Flex
      align="center"
      justify="space-between"
      py="3"
      px="4"
      borderBottom="1px solid"
      borderColor="border.subtle"
      _last={{ borderBottom: 'none' }}
    >
      <Box>
        <Text fontSize="sm" fontWeight="500" color="text.primary">
          {entry.summary}
        </Text>
        <Text fontSize="xs" color="text.mutedLighter">
          {entry.type} • {new Date(entry.createdAt).toLocaleString()}
        </Text>
      </Box>
      <Badge
        colorPalette={statusColor}
        variant="subtle"
        borderRadius="full"
        px="3"
        py="1"
        fontSize="xs"
      >
        {entry.status}
      </Badge>
    </Flex>
  );
}

export default function DashboardPage() {
  const [hosts, setHosts] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [presets, setPresets] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchHosts(), fetchCredentials(), fetchPresets(), fetchHistory()])
      .then(([h, c, p, hi]) => {
        setHosts(h);
        setCredentials(c);
        setPresets(p);
        setHistory(hi);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Flex justify="center" align="center" minH="60vh">
        <Spinner size="xl" color="brand.primary" />
      </Flex>
    );
  }

  const onlineCount = hosts.filter((h) => h.lastStatus === 'online').length;
  const recentHistory = history.slice(0, 8);

  return (
    <VStack align="stretch" gap="6">
      <Box>
        <Heading size="2xl" color="text.primary" fontWeight="700">
          Dashboard
        </Heading>
        <Text color="text.muted" mt="1">
          Overview of your managed infrastructure
        </Text>
      </Box>

      <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
        <StatCard icon={LuMonitor} label="Total Hosts" count={hosts.length} color="#38bdf8" />
        <StatCard icon={LuMonitor} label="Online" count={onlineCount} color="#34d399" />
        <StatCard icon={LuKeyRound} label="Credentials" count={credentials.length} color="#a78bfa" />
        <StatCard icon={LuFileCode2} label="Presets" count={presets.length} color="#fb923c" />
      </SimpleGrid>

      <Box
        bg="surface.panel"
        border="1px solid"
        borderColor="border.default"
        borderRadius="2xl"
        overflow="hidden"
      >
        <Flex align="center" justify="space-between" px="5" py="4" borderBottom="1px solid" borderColor="border.subtle">
          <Flex align="center" gap="2">
            <Icon fontSize="lg" color="text.muted">
              <Box as={LuHistory} />
            </Icon>
            <Text fontWeight="600" color="text.primary">
              Recent Activity
            </Text>
          </Flex>
          <Badge variant="subtle" colorPalette="blue" borderRadius="full" px="3" fontSize="xs">
            {history.length} total
          </Badge>
        </Flex>

        {recentHistory.length === 0 ? (
          <Box px="5" py="8">
            <Text color="text.mutedLighter" textAlign="center">
              No activity yet. Start managing your hosts!
            </Text>
          </Box>
        ) : (
          recentHistory.map((entry) => (
            <RecentHistoryItem key={entry.id} entry={entry} />
          ))
        )}
      </Box>
    </VStack>
  );
}
