import { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Flex,
  Text,
  Heading,
  VStack,
  Button,
  Input,
  Textarea,
  Icon,
  Spinner,
  Code,
  Badge,
  SimpleGrid,
  InputGroup,
} from '@chakra-ui/react';
import { LuPlus, LuPencil, LuTrash2, LuSearch, LuChevronDown, LuChevronUp, LuFileCode2 } from 'react-icons/lu';
import { fetchPresets, createPreset, updatePreset, deletePreset } from '../api';
import FormDialog from '../components/FormDialog';

const emptyForm = { name: '', description: '', scriptBlock: '' };

export default function PresetsPage() {
  const [presets, setPresets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [result, setResult] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState(() => new Set());

  const toggleExpanded = (id) => setExpandedIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const refresh = useCallback(async () => {
    try {
      setPresets(await fetchPresets());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const closeForm = useCallback(() => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  }, []);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const handleSubmit = async () => {
    try {
      if (editingId) {
        await updatePreset(editingId, form);
        setResult({ msg: 'Preset updated', ok: true });
      } else {
        await createPreset(form);
        setResult({ msg: 'Preset created', ok: true });
      }
      closeForm();
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    }
  };

  const startEdit = (preset) => {
    setForm({ name: preset.name, description: preset.description || '', scriptBlock: preset.scriptBlock });
    setEditingId(preset.id);
    setShowForm(true);
  };

  const handleDelete = async (preset) => {
    if (!confirm(`Delete preset "${preset.name}"?`)) return;
    try {
      await deletePreset(preset.id);
      setResult({ msg: `Deleted ${preset.name}`, ok: true });
      refresh();
    } catch (e) {
      setResult({ msg: e.message, ok: false });
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPresets = presets.filter((preset) => !normalizedQuery
    || [preset.name, preset.description || '', preset.scriptBlock].some((value) => value.toLowerCase().includes(normalizedQuery)));

  if (loading) {
    return <Flex justify="center" align="center" minH="60vh"><Spinner size="xl" color="brand.primary" /></Flex>;
  }

  return (
    <VStack align="stretch" gap="6">
      <Flex justify="space-between" align="center">
        <Box>
          <Heading size="2xl" color="text.primary" fontWeight="700">Presets</Heading>
          <Text color="text.muted" mt="1">Reusable PowerShell command templates</Text>
        </Box>
        <Button bg="brand.primary" color="black" fontWeight="600" borderRadius="xl" _hover={{ bg: 'brand.hover' }}
          onClick={openCreateForm}>
          <Icon><Box as={LuPlus} /></Icon>
          Add Preset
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

      <FormDialog
        open={showForm}
        onClose={closeForm}
        title={editingId ? 'Edit Preset' : 'Add New Preset'}
        submitLabel={editingId ? 'Update' : 'Create'}
        onSubmit={handleSubmit}
      >
        <VStack gap="3" align="stretch">
          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">Name</Text>
            <Input placeholder="Restart Spooler" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary" _placeholder={{ color: 'text.mutedDarker' }} />
          </Box>
          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">Description</Text>
            <Input placeholder="Short operational note" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary" _placeholder={{ color: 'text.mutedDarker' }} />
          </Box>
          <Box>
            <Text fontSize="sm" color="text.muted" mb="1">ScriptBlock</Text>
            <Textarea placeholder="Restart-Service -Name Spooler -Force" value={form.scriptBlock}
              onChange={(e) => setForm({ ...form, scriptBlock: e.target.value })}
              bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary" rows={6}
              fontFamily="monospace" fontSize="sm" _placeholder={{ color: 'text.mutedDarker' }} />
          </Box>
        </VStack>
      </FormDialog>

      <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="4">
        <Flex direction={{ base: 'column', md: 'row' }} gap="3" align={{ base: 'stretch', md: 'center' }} justify="space-between">
          <InputGroup startElement={<Icon color="text.muted"><Box as={LuSearch} /></Icon>} flex="1" maxW={{ md: '480px' }}>
            <Input
              placeholder="Search names, descriptions, or scripts"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              bg="surface.input" border="1px solid" borderColor="border.default" borderRadius="xl" color="text.primary"
              _placeholder={{ color: 'text.mutedDarker' }}
            />
          </InputGroup>
          <Text fontSize="sm" color="text.muted" whiteSpace="nowrap">
            Showing {filteredPresets.length} of {presets.length} presets
          </Text>
        </Flex>
      </Box>

      {filteredPresets.length === 0 ? (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="8" textAlign="center">
          <Text color="text.mutedLighter">{presets.length ? 'No presets match your search.' : 'No presets available.'}</Text>
        </Box>
      ) : (
        <SimpleGrid columns={{ base: 1, lg: 2, '2xl': 3 }} gap="3">
          {filteredPresets.map((preset) => {
            const expanded = expandedIds.has(preset.id);
            const lineCount = preset.scriptBlock.split('\n').length;
            return (
              <Flex key={preset.id} direction="column" bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5"
                transition="all 0.2s" _hover={{ borderColor: 'brand.transparent' }}>
                <Flex justify="space-between" align="start" gap="3">
                  <Flex align="center" gap="3" minW="0">
                    <Flex flexShrink="0" align="center" justify="center" boxSize="9" borderRadius="lg" bg="brand.transparent" color="brand.primary">
                      <Icon boxSize="4.5"><Box as={LuFileCode2} /></Icon>
                    </Flex>
                    <Box minW="0">
                      <Flex align="center" gap="2" wrap="wrap">
                        <Text fontSize="md" fontWeight="600" color="text.primary">{preset.name}</Text>
                        {preset.id.startsWith('builtin-') && (
                          <Badge colorPalette="cyan" variant="subtle" borderRadius="full" px="2" fontSize="2xs">Built-in</Badge>
                        )}
                      </Flex>
                      <Text fontSize="sm" color="text.mutedLighter" mt="0.5">{preset.description || 'No description'}</Text>
                    </Box>
                  </Flex>
                  <Flex gap="1" flexShrink="0">
                    <Button size="xs" variant="ghost" color="text.primary" borderRadius="lg" px="2" _hover={{ bg: 'action.ghostHover' }}
                      onClick={() => startEdit(preset)} aria-label={`Edit ${preset.name}`} title="Edit">
                      <Icon><Box as={LuPencil} /></Icon>
                    </Button>
                    <Button size="xs" variant="ghost" color="status.error.text" borderRadius="lg" px="2" _hover={{ bg: 'status.error.bg' }}
                      onClick={() => handleDelete(preset)} aria-label={`Delete ${preset.name}`} title="Delete">
                      <Icon><Box as={LuTrash2} /></Icon>
                    </Button>
                  </Flex>
                </Flex>

                <Box mt="4" flex="1" bg="surface.input" border="1px solid" borderColor="border.subtle" borderRadius="xl" overflow="hidden">
                  <Box px="3" py="2.5" overflowX="auto" maxH={expanded ? 'none' : '5.5em'} overflowY="hidden">
                    <Code bg="transparent" color="text.primary" fontSize="xs" fontFamily="monospace" whiteSpace="pre" display="block" lineHeight="1.6">
                      {preset.scriptBlock}
                    </Code>
                  </Box>
                  {lineCount > 3 && (
                    <Button size="xs" variant="ghost" w="full" borderRadius="0" borderTop="1px solid" borderColor="border.subtle"
                      color="text.muted" _hover={{ bg: 'action.ghostHover', color: 'text.primary' }} onClick={() => toggleExpanded(preset.id)}>
                      <Icon><Box as={expanded ? LuChevronUp : LuChevronDown} /></Icon>
                      {expanded ? 'Collapse' : `Show all ${lineCount} lines`}
                    </Button>
                  )}
                </Box>
              </Flex>
            );
          })}
        </SimpleGrid>
      )}
    </VStack>
  );
}
