// IITC test plugin — signals load completion via DOM attributes
// Served as a plain <script> tag (already in page context, no injection wrapper needed)

(function () {
  if (typeof window.plugin !== 'function') window.plugin = function () {};
  window.plugin.testPlugin = {};

  function setup() {
    document.body.setAttribute('data-test-plugin-loaded', 'true');
    console.log('[TEST PLUGIN] setup() called');

    window.addHook('iitcLoaded', function () {
      document.body.setAttribute('data-iitc-fully-loaded', 'true');
      console.log('[TEST PLUGIN] iitcLoaded hook fired');

      window.dialog({
        title: 'Test Plugin',
        html: '<p>hello world</p>',
        id: 'test-plugin-hello',
      });
    });
  }

  setup.info = { buildName: 'test', pluginId: 'test-plugin' };

  if (!window.bootPlugins) window.bootPlugins = [];
  window.bootPlugins.push(setup);

  // If IITC already finished booting (e.g. plugin loaded late), run immediately
  if (window.iitcLoaded && typeof setup === 'function') {
    setup();
    // iitcLoaded already fired, so we need to set the attribute directly
    document.body.setAttribute('data-iitc-fully-loaded', 'true');
  }
})();
