import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChakraProvider } from '@chakra-ui/react';
import { BrowserRouter } from 'react-router-dom';
import { system } from './theme';
import App from './App';
import { ColorModeProvider } from './components/ColorModeProvider';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ColorModeProvider>
        <ChakraProvider value={system}>
          <App />
        </ChakraProvider>
      </ColorModeProvider>
    </BrowserRouter>
  </StrictMode>
);
