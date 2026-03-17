module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            // Reference shared web app code from monorepo root
            '@shared': '../src',
            '@mobile': './src',
          },
        },
      ],
      'react-native-reanimated/plugin',
    ],
  };
};
