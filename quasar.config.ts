// Configuration for your app
// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app';

export default defineConfig(() => {
  return {
    boot: ['fonts'],

    css: ['app.scss'],

    extras: ['material-symbols-rounded'],

    build: {
      typescript: {
        strict: true,
        vueShim: true,
      },

      vueRouterMode: 'history',

      publicPath: '/',
    },

    devServer: {
      open: false,
      port: 9000,
    },

    framework: {
      lang: 'ru',
      iconSet: 'material-symbols-rounded',
      plugins: [],
    },

    animations: [],
  };
});
