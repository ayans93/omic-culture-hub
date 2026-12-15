import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  server: {
    port: 5173,
    open: false
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        events: resolve(__dirname, 'events.html'),
        nothingUnusual: resolve(__dirname, 'nothing-unusual.html'),
        livingRoom: resolve(__dirname, 'living-room.html'),
        artCompetition: resolve(__dirname, 'art-competition.html'),
        videoArtTalk: resolve(__dirname, 'video-art-talk.html'),
        newton: resolve(__dirname, 'newton.html'),
        andhaYug: resolve(__dirname, 'andha-yug.html'),
        suronKaSafar: resolve(__dirname, 'suron-ka-safar.html'),
        linocutWorkshop: resolve(__dirname, 'linocut-workshop.html'),
        unspokenWorkshop: resolve(__dirname, 'unspoken-workshop.html'),
        cafe: resolve(__dirname, 'cafe.html'),
        shows: resolve(__dirname, 'shows.html'),
        thankYou: resolve(__dirname, 'thank-you.html'),
      }
    }
  }
});
