// Moves CMake's intermediate native build folders (.cxx) to a short path at
// the root of the project's drive, e.g. E:\.cxx-medico\reanimated.
//
// Why: Windows limits folder paths to about 248 characters, and ninja (bundled
// with the Android SDK's CMake) is not long-path aware. With the project at
// E:\CODSOFT\Medico\medico-app, react-native-reanimated's object folders under
// node_modules\...\android\.cxx went over the limit and the release build failed.
//
// It goes in settings.gradle (gradle.beforeProject) because some modules are
// configured before the root build.gradle runs, and AGP refuses the setting
// once a module has been configured.
const { withSettingsGradle } = require('expo/config-plugins');

const MARKER = '// @generated medico-short-cxx-path';

const SNIPPET = `
${MARKER}
gradle.beforeProject { p ->
  ['com.android.library', 'com.android.application'].each { id ->
    p.plugins.withId(id) {
      def cxxRoot = new File(p.rootDir.toPath().root.toFile(), '.cxx-medico')
      def name = p.name.replaceFirst(/^react-native-/, '')
      p.android.externalNativeBuild.cmake.buildStagingDirectory = new File(cxxRoot, name)
    }
  }
}
`;

module.exports = function withShortCxxPath(config) {
  return withSettingsGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += SNIPPET;
    }
    return cfg;
  });
};
