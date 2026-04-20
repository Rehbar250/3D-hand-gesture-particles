import { defineConfig } from 'vite';

export default defineConfig({
  // Fix for GitHub Pages deployment: Sets the correct path prefix for all assets
  base: '/3D-hand-gesture-particles/',
  
  // Fix for Local Development: Enforce exactly port 5174
  server: {
    port: 5174,
    strictPort: true, // If 5174 is in use, Vite will fail instead of switching to 5175
  }
});
