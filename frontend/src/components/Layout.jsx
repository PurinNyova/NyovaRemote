import { Box, Flex, VStack, Text, Icon, Link as ChakraLink, Button } from '@chakra-ui/react';
import { useState, useEffect } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import {
  LuLayoutDashboard,
  LuMonitor,
  LuKeyRound,
  LuFileCode2,
  LuZap,
  LuTerminal,
  LuHistory,
  LuMoon,
  LuSun,
  LuPanelLeftClose,
  LuPanelLeftOpen,
} from 'react-icons/lu';
import { useColorMode } from './ColorModeProvider';
import TerminalPage from '../pages/TerminalPage';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LuLayoutDashboard },
  { to: '/hosts', label: 'Hosts', icon: LuMonitor },
  { to: '/credentials', label: 'Credentials', icon: LuKeyRound },
  { to: '/presets', label: 'Presets', icon: LuFileCode2 },
  { to: '/actions', label: 'Actions', icon: LuZap },
  { to: '/terminal', label: 'Terminal', icon: LuTerminal },
  { to: '/history', label: 'History', icon: LuHistory },
];

function SidebarLink({ to, label, icon, collapsed }) {
  const location = useLocation();
  const isActive = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <ChakraLink asChild>
      <NavLink to={to} style={{ textDecoration: 'none' }} title={label}>
        <Flex
          align="center"
          gap="3"
          justify={collapsed ? 'center' : 'flex-start'}
          px={collapsed ? '3' : '4'}
          h="12"
          w="full"
          borderRadius="xl"
          fontWeight="500"
          fontSize="sm"
          transition="all 0.2s"
          bg={isActive ? 'brand.transparent' : 'transparent'}
          color={isActive ? 'brand.primary' : 'text.muted'}
          _hover={{
            bg: isActive ? 'brand.transparent' : 'action.ghostHover',
            color: isActive ? 'brand.primary' : 'text.primary',
          }}
        >
          <Icon as={icon} boxSize="5" flexShrink="0" />
          {!collapsed && <Text>{label}</Text>}
        </Flex>
      </NavLink>
    </ChakraLink>
  );
}

export default function Layout() {
  const { colorMode, toggleColorMode } = useColorMode();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const sidebarWidth = isSidebarCollapsed ? '88px' : '240px';
  const isTerminal = useLocation().pathname.startsWith('/terminal');
  const [terminalMounted, setTerminalMounted] = useState(isTerminal);
  useEffect(() => { if (isTerminal) setTerminalMounted(true); }, [isTerminal]);

  return (
    <Flex minH="100vh" bg="surface.input">
      {/* Sidebar */}
      <Box
        as="nav"
        w={sidebarWidth}
        minH="100vh"
        bg="surface.panel"
        borderRight="1px solid"
        borderColor="border.default"
        position="fixed"
        top="0"
        left="0"
        bottom="0"
        overflowY="auto"
        zIndex="10"
        transition="width 0.2s"
      >
        <Box p="4" pb="4">
          <Flex align="start" justify="space-between" gap="3">
            <Box display={isSidebarCollapsed ? 'none' : 'block'}>
              <Text
                fontSize="xs"
                fontWeight="600"
                textTransform="uppercase"
                letterSpacing="0.12em"
                color="brand.primary"
                mb="1"
              >
                LAN Remote Management
              </Text>
              <Text fontSize="xl" fontWeight="700" color="text.primary">
                NyovaRemote
              </Text>
            </Box>

            <Button
              aria-label={isSidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
              variant="ghost"
              color="text.primary"
              border="1px solid"
              borderColor="border.default"
              bg="surface.panel"
              borderRadius="full"
              minW="10"
              h="10"
              px="0"
              _hover={{ bg: 'action.ghostHover' }}
              onClick={() => setIsSidebarCollapsed((current) => !current)}
            >
              <Icon as={isSidebarCollapsed ? LuPanelLeftOpen : LuPanelLeftClose} boxSize="5" />
            </Button>
          </Flex>
        </Box>

        <VStack align="stretch" px="3" gap="1" pb="6">
          {navItems.map((item) => (
            <SidebarLink key={item.to} {...item} collapsed={isSidebarCollapsed} />
          ))}
        </VStack>
      </Box>

      {/* Main Content */}
      <Box
        ml={sidebarWidth}
        flex="1"
        minH="100vh"
        bg="linear-gradient(180deg, {colors.surface.input} 0%, {colors.surface.dropdown} 100%)"
        transition="margin-left 0.2s"
      >
        <Box p="6" maxW="1400px" mx="auto">
          <Flex justify="end" mb="6">
            <Button
              variant="ghost"
              color="text.primary"
              border="1px solid"
              borderColor="border.default"
              bg="surface.panel"
              borderRadius="full"
              px="4"
              _hover={{ bg: 'action.ghostHover' }}
              onClick={toggleColorMode}
            >
              <Icon as={colorMode === 'dark' ? LuSun : LuMoon} boxSize="5" />
              {colorMode === 'dark' ? 'Light mode' : 'Dark mode'}
            </Button>
          </Flex>
          <Outlet />
          {terminalMounted && (
            <Box display={isTerminal ? 'block' : 'none'}>
              <TerminalPage active={isTerminal} />
            </Box>
          )}
        </Box>
      </Box>
    </Flex>
  );
}
