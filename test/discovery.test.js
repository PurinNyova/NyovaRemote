const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('net');
const { subnetSweepRanges, isTcpPortOpen, buildMagicPacket } = require('../src/services/remoteService');

test('buildMagicPacket is 6x FF then the MAC 16 times, and rejects bad MACs', () => {
  const packet = buildMagicPacket('aa:bb:cc:dd:ee:ff');
  assert.equal(packet.length, 102);
  assert.ok(packet.subarray(0, 6).every((b) => b === 0xff));
  for (let i = 0; i < 16; i += 1) {
    assert.equal(packet.subarray(6 + i * 6, 12 + i * 6).toString('hex'), 'aabbccddeeff');
  }
  assert.throws(() => buildMagicPacket('nope'));
});

test('isTcpPortOpen detects listening and closed local ports', async () => {
  const server = net.createServer((socket) => socket.end());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    assert.equal(await isTcpPortOpen('127.0.0.1', port), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal(await isTcpPortOpen('127.0.0.1', port), false);
});

const ip = (value) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.');
const nic = (address, netmask, extra = {}) => ({ family: 'IPv4', internal: false, address, netmask, ...extra });

test('subnetSweepRanges covers private subnets and skips public/loopback/duplicates', () => {
  const ranges = subnetSweepRanges({
    eth0: [nic('192.168.1.50', '255.255.255.0')],
    eth1: [nic('192.168.1.51', '255.255.255.0')],
    wan: [nic('8.8.8.8', '255.255.255.0')],
    lo: [nic('127.0.0.1', '255.0.0.0', { internal: true })],
    v6: [{ family: 'IPv6', internal: false, address: 'fe80::1', netmask: 'ffff:ffff:ffff:ffff::' }],
  });

  assert.deepEqual(ranges.map(([a, b]) => [ip(a), ip(b)]), [['192.168.1.1', '192.168.1.254']]);
});

test('subnetSweepRanges narrows huge subnets to the local /24', () => {
  const ranges = subnetSweepRanges({ eth0: [nic('10.20.30.40', '255.0.0.0')] });
  assert.deepEqual(ranges.map(([a, b]) => [ip(a), ip(b)]), [['10.20.30.1', '10.20.30.254']]);
});

test('subnetSweepRanges keeps a /22 intact', () => {
  const ranges = subnetSweepRanges({ eth0: [nic('172.16.5.9', '255.255.252.0')] });
  assert.deepEqual(ranges.map(([a, b]) => [ip(a), ip(b)]), [['172.16.4.1', '172.16.7.254']]);
});
