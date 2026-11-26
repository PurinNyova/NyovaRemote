const { createApp } = require('./app');
const { attachTerminalServer } = require('./services/terminalService');

const app = createApp();
const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`NyovaRemote listening on port ${PORT}`);
});
attachTerminalServer(server);
