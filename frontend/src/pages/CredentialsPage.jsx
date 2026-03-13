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
import { LuPlus, LuPencil, LuTrash2 } from 'react-icons/lu';
import { fetchCredentials, createCredential, updateCredential, deleteCredential } from '../api';

const AUTH_MODES = ['Default', 'Negotiate', 'Kerberos', 'CredSSP', 'Basic'];
const emptyForm = { name: '', username: '', password: '', domain: '', authMode: 'Default' };

const authCollection = createListCollection({
  items: AUTH_MODES.map((m) => ({ label: m, value: m })),
});

export default function CredentialsPage() {
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [result, setResult] = useState(null);

  const refresh = useCallback(async () => {
    try {
      setCredentials(await fetchCredentials());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const handleSubmit = async () => {
    const payload = { ...form };
    try {
      if (editingId) {
        await updateCredential(editingId, payload);
        setResult({ msg: 'Credential updated', ok: true });
      } else {
        await createCredential(payload);
        setResult({ msg: 'Credential created', ok: true });
      }
      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    }
  };

  const startEdit = (cred) => {
    setForm({
      name: cred.name,
      username: cred.username,
      password: cred.password || '',
      domain: cred.domain || '',
      authMode: cred.authMode || 'Default',
    });
    setEditingId(cred.id);
    setShowForm(true);
  };

  const handleDelete = async (cred) => {
    if (!confirm(`Delete credential "${cred.name}"?`)) return;
    try {
      await deleteCredential(cred.id);
      setResult({ msg: `Deleted ${cred.name}`, ok: true });
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    }
  };

  if (loading) {
    return <Flex justify="center" align="center" minH="60vh"><Spinner size="xl" color="brand.primary" /></Flex>;
  }

  return (
    <VStack align="stretch" gap="6">
      <Flex justify="space-between" align="center">
        <Box>
          <Heading size="2xl" color="text.primary" fontWeight="700">Credentials</Heading>
          <Text color="text.muted" mt="1">Manage authentication profiles for remote operations</Text>
        </Box>
        <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }}
          onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(emptyForm); }}
        >
          <Icon><Box as={LuPlus} /></Icon>
          Add Credential
        </Button>
      </Flex>

      {result && (
        <Box
          bg={result.ok ? 'status.success.bg' : 'status.error.bg'}
          border="1px solid"
          borderColor={result.ok ? 'status.success.border' : 'status.error.border'}
          borderRadius="xl" px="4" py="3"
        >
          <Text fontSize="sm" color={result.ok ? 'status.success.text' : 'status.error.text'}>{result.msg}</Text>
        </Box>
      )}

      {showForm && (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5">
          <Text fontWeight="600" color="text.primary" mb="4">{editingId ? 'Edit Credential' : 'Add New Credential'}</Text>
          <VStack gap="3" align="stretch">
            <Box>
              <Text fontSize="sm" color="text.muted" mb="1">Name</Text>
              <Input placeholder="Helpdesk Admin" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary" _placeholder={{ color: 'text.mutedDarker' }} />
            </Box>
            <Box>
              <Text fontSize="sm" color="text.muted" mb="1">Username</Text>
              <Input placeholder="administrator" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })}
                bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary" _placeholder={{ color: 'text.mutedDarker' }} />
            </Box>
            <Box>
              <Text fontSize="sm" color="text.muted" mb="1">Password</Text>
              <Input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary" _placeholder={{ color: 'text.mutedDarker' }} />
            </Box>
            <Box>
              <Text fontSize="sm" color="text.muted" mb="1">Domain (optional)</Text>
              <Input placeholder="OFFICE" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })}
                bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary" _placeholder={{ color: 'text.mutedDarker' }} />
            </Box>
            <Box>
              <Text fontSize="sm" color="text.muted" mb="1">Auth Mode</Text>
              <SelectRoot collection={authCollection} value={[form.authMode]} onValueChange={(e) => setForm({ ...form, authMode: e.value[0] || 'Default' })}>
                <SelectTrigger bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary">
                  <SelectValueText placeholder="Default" />
                </SelectTrigger>
                <SelectContent bg="surface.dropdown" borderColor="border.default">
                  {authCollection.items.map((item) => (
                    <SelectItem key={item.value} item={item} color="text.primary" _hover={{ bg: 'brand.transparent' }}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </SelectRoot>
            </Box>
            <Flex gap="2">
              <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }} onClick={handleSubmit}>
                {editingId ? 'Update' : 'Create'}
              </Button>
              <Button variant="ghost" color="text.muted" borderRadius="xl" _hover={{ bg: 'action.ghostHover' }}
                onClick={() => { setShowForm(false); setEditingId(null); setForm(emptyForm); }}>
                Cancel
              </Button>
            </Flex>
          </VStack>
        </Box>
      )}

      {credentials.length === 0 ? (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="8" textAlign="center">
          <Text color="text.mutedLighter">No credential profiles yet.</Text>
        </Box>
      ) : (
        <VStack align="stretch" gap="3">
          {credentials.map((cred) => (
            <Box key={cred.id} bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5"
              transition="all 0.2s" _hover={{ borderColor: 'brand.transparent' }}>
              <Flex justify="space-between" align="start" mb="2">
                <Box>
                  <Flex align="center" gap="3">
                    <Text fontSize="lg" fontWeight="600" color="text.primary">{cred.name}</Text>
                    <Badge colorPalette="purple" variant="subtle" borderRadius="full" px="2.5" fontSize="xs">
                      {cred.authMode || 'Default'}
                    </Badge>
                  </Flex>
                  <Text fontSize="sm" color="text.mutedLighter" mt="0.5">{cred.username}</Text>
                </Box>
              </Flex>
              <Text fontSize="sm" color="text.mutedLighter" mb="3">
                Domain: {cred.domain || '(none)'}
              </Text>
              <Flex gap="2">
                <Button size="sm" variant="ghost" color="text.primary" borderRadius="lg" _hover={{ bg: 'action.ghostHover' }} onClick={() => startEdit(cred)}>
                  <Icon><Box as={LuPencil} /></Icon> Edit
                </Button>
                <Button size="sm" variant="ghost" color="status.error.text" borderRadius="lg" _hover={{ bg: 'status.error.bg' }} onClick={() => handleDelete(cred)}>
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
