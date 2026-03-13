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
} from '@chakra-ui/react';
import { LuPlus, LuPencil, LuTrash2 } from 'react-icons/lu';
import { fetchPresets, createPreset, updatePreset, deletePreset } from '../api';

const emptyForm = { name: '', description: '', scriptBlock: '' };

export default function PresetsPage() {
  const [presets, setPresets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [result, setResult] = useState(null);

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

  const handleSubmit = async () => {
    try {
      if (editingId) {
        await updatePreset(editingId, form);
        setResult({ msg: 'Preset updated', ok: true });
      } else {
        await createPreset(form);
        setResult({ msg: 'Preset created', ok: true });
      }
      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);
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
          onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(emptyForm); }}>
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

      {showForm && (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5">
          <Text fontWeight="600" color="text.primary" mb="4">{editingId ? 'Edit Preset' : 'Add New Preset'}</Text>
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

      {presets.length === 0 ? (
        <Box bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="8" textAlign="center">
          <Text color="text.mutedLighter">No presets available.</Text>
        </Box>
      ) : (
        <VStack align="stretch" gap="3">
          {presets.map((preset) => (
            <Box key={preset.id} bg="surface.panel" border="1px solid" borderColor="border.default" borderRadius="2xl" p="5"
              transition="all 0.2s" _hover={{ borderColor: 'brand.transparent' }}>
              <Text fontSize="lg" fontWeight="600" color="text.primary">{preset.name}</Text>
              <Text fontSize="sm" color="text.mutedLighter" mt="0.5" mb="3">{preset.description || 'No description'}</Text>
              <Box bg="surface.input" border="1px solid" borderColor="border.subtle" borderRadius="xl" p="3" mb="3" overflowX="auto">
                <Code bg="transparent" color="text.primary" fontSize="sm" fontFamily="monospace" whiteSpace="pre-wrap" wordBreak="break-word">
                  {preset.scriptBlock}
                </Code>
              </Box>
              <Flex gap="2">
                <Button size="sm" variant="ghost" color="text.primary" borderRadius="lg" _hover={{ bg: 'action.ghostHover' }} onClick={() => startEdit(preset)}>
                  <Icon><Box as={LuPencil} /></Icon> Edit
                </Button>
                <Button size="sm" variant="ghost" color="status.error.text" borderRadius="lg" _hover={{ bg: 'status.error.bg' }} onClick={() => handleDelete(preset)}>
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
