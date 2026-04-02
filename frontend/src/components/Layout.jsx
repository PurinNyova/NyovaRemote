import { Box, Flex, VStack, Text, Icon, Link as ChakraLink, Button } from '@chakra-ui/react';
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
} from 'react-icons/lu';
import { useColorMode } from './ColorModeProvider';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LuLayoutDashboard },
  { to: '/hosts', label: 'Hosts', icon: LuMonitor },
  { to: '/credentials', label: 'Credentials', icon: LuKeyRound },
  { to: '/presets', label: 'Presets', icon: LuFileCode2 },
  { to: '/actions', label: 'Actions', icon: LuZap },
  { to: '/terminal', label: 'Terminal', icon: LuTerminal },
  { to: '/history', label: 'History', icon: LuHistory },
];

function SidebarLink({ to, label, icon }) {
  const location = useLocation();
  const isActive = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <ChakraLink asChild>
      <NavLink to={to} style={{ textDecoration: 'none' }}>
        <Flex
          align="center"
          gap="3"
          px="4"
          py="2.5"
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
          <Icon fontSize="lg">{icon && <Box as={icon} />}</Icon>
          <Text>{label}</Text>
        </Flex>
      </NavLink>
    </ChakraLink>
  );
}

export default function Layout() {
  const { colorMode, toggleColorMode } = useColorMode();

  return (
    <Flex minH="100vh" bg="surface.input">
      {/* Sidebar */}
      <Box
        as="nav"
        w="240px"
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
      >
        <Box p="6" pb="4">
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

        <VStack align="stretch" px="3" gap="1" pb="6">
          {navItems.map((item) => (
            <SidebarLink key={item.to} {...item} />
          ))}
        </VStack>
      </Box>

      {/* Main Content */}
      <Box
        ml="240px"
        flex="1"
        minH="100vh"
        bg="linear-gradient(180deg, {colors.surface.input} 0%, {colors.surface.dropdown} 100%)"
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
              <Icon>{colorMode === 'dark' ? <Box as={LuSun} /> : <Box as={LuMoon} />}</Icon>
              {colorMode === 'dark' ? 'Light mode' : 'Dark mode'}
            </Button>
          </Flex>
          <Outlet />
        </Box>
      </Box>
    </Flex>
  );
}
