'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
const listen = (channel) => (cb) => {
  const fn = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('studio', {
  isDesktop: true,
  app: {
    info: call('app:info'), checkUpdate: call('app:update-check'), autoUpdate: call('app:update-auto'), skipUpdate: call('app:update-skip'),
    installStart: call('app:update-install-start'), installCancel: call('app:update-install-cancel'), installStatus: call('app:update-install-status'), installNow: call('app:update-install-now'), onInstallProgress: listen('app:update-progress'),
    openExternal: call('app:open-external'),
    reveal: call('app:reveal'),
    selectFolder: call('app:select-folder'),
    selectImages: call('app:select-images'),
    selectModelFile: call('app:select-model-file'),
  },
  hardware: { get: call('hw:get') },
  system: { stats: call('system:stats') },
  diagnostics: { get: call('diag:get'), logs: call('diag:logs') },
  network: { check: call('network:check') },
  settings: { get: call('settings:get'), patch: call('settings:patch') },
  engine: {
    status: call('engine:status'),
    install: call('engine:install'),
    pause: call('engine:pause'),
    remove: call('engine:remove'),
    checkUpdate: call('engine:check-update'),
    devices: call('engine:devices'),
    versions: call('engine:versions'),
    activate: call('engine:activate'),
    removeVersion: call('engine:remove-version'),
    onProgress: listen('engine:progress'),
  },
  server: { status: call('server:status'), diagnostics: call('server:diagnostics'), unload: call('server:unload'), unloadAll: call('models:unload-all'), onEvent: listen('server:event') },
  workspace: { info: call('workspace:info'), preview: call('workspace:preview'), apply: call('workspace:apply'), clear: call('workspace:clear'), onProgress: listen('workspace:progress') },
  health: { check: call('health:check') },
  models: {
    list: call('catalog:list'), catalogProblems: call('catalog:problems'), linkLookup: call('links:lookup'), linkAdd: call('links:add'), linkBuild: call('links:build'), openCatalogFolder: call('catalog:open-folder'),
    inspect: call('catalog:inspect'),
    download: call('models:download'),
    pause: call('models:pause'),
    remove: call('models:delete'),
    addCustom: call('models:custom-add'),
    removeCustom: call('models:custom-remove'),
    updateCustom: call('models:custom-update'),
    disk: call('models:disk'),
    importLora: call('loras:import'), listLoras: call('loras:list'), openLorasFolder: call('loras:open-folder'),
    cameraLoras: call('loras:camera-list'), downloadCameraLora: call('loras:camera-download'), pauseCameraLora: call('loras:camera-pause'), onCameraLoraProgress: listen('loras:camera-progress'),
    importFiles: call('models:import'), importCancel: call('models:import-cancel'), onImportProgress: listen('models:import-progress'),
    adoptAuto: call('models:adopt-auto'), adoptPreview: call('models:adopt-preview'), adoptApply: call('models:adopt-apply'),
    layoutState: call('models:layout-state'), layoutApply: call('models:layout-apply'), layoutUndo: call('models:layout-undo'), onLayoutProgress: listen('models:layout-progress'),
    onProgress: listen('models:progress'),
  },
  chat: {
    engineStatus: call('chat:engine-status'), engineInstall: call('chat:engine-install'), enginePause: call('chat:engine-pause'), engineRemove: call('chat:engine-remove'),
    engineLocate: call('chat:engine-locate'), engineLinks: call('chat:engine-links'), engineClearCustom: call('chat:engine-clear-custom'),
    models: call('chat:models'), modelDownload: call('chat:model-download'), modelPause: call('chat:model-pause'), modelRemove: call('chat:model-remove'),
    modelLocate: call('chat:model-locate'), modelRemoveLocal: call('chat:model-remove-local'),
    load: call('chat:load'), unload: call('chat:unload'), runtime: call('chat:runtime'), complete: call('chat:complete'), upsample: call('chat:upsample'), cancel: call('chat:cancel'), freeVram: call('chat:free-vram'),
    sessionsList: call('chat:sessions-list'), sessionsGet: call('chat:sessions-get'), sessionsSave: call('chat:sessions-save'), sessionsRemove: call('chat:sessions-remove'),
    sessionsExport: call('chat:sessions-export'), sessionsFolder: call('chat:sessions-folder'), sessionsReveal: call('chat:sessions-reveal'),
    skillsList: call('chat:skills-list'), skillsSave: call('chat:skills-save'), skillsRemove: call('chat:skills-remove'), skillsHide: call('chat:skills-hide'), skillsRestore: call('chat:skills-restore'), skillsAddFolder: call('chat:skills-add-folder'),
    skillsRemoveFolder: call('chat:skills-remove-folder'), skillsImport: call('chat:skills-import'), skillsImportDialog: call('chat:skills-import-dialog'), skillsReveal: call('chat:skills-reveal'),
    onDelta: listen('chat:delta'), onRuntime: listen('chat:runtime'), onEngineProgress: listen('chat:engine-progress'), onModelProgress: listen('chat:model-progress'),
  },
  generate: { start: call('gen:start'), cancel: call('gen:cancel'), onEvent: listen('gen:event') },
  gallery: {
    list: call('gallery:list'),
    favorite: call('gallery:favorite'),
    remove: call('gallery:delete'),
    reveal: call('gallery:reveal'),
    export: call('gallery:export'),
    count: call('gallery:count'),
  },
  upscale: {
    list: call('upscale:list'), download: call('upscale:download'), pause: call('upscale:pause'), remove: call('upscale:remove'),
    run: call('upscale:run'), cancel: call('upscale:cancel'), onProgress: listen('upscale:progress'), onEvent: listen('upscale:event'),
  },
  vision: { list: call('vision:list'), download: call('vision:download'), pause: call('vision:pause'), remove: call('vision:remove'), importFile: call('vision:import'), onProgress: listen('vision:progress') },
  editor: { save: call('editor:save'), openImage: call('editor:open-image'), projectSave: call('editor:project-save'), projectOpen: call('editor:project-open'), exportFile: call('editor:export-file'), recentList: call('editor:recent-list'), runCommand: listen('editor:run-command') },
  design: { save: call('design:save'), export: call('design:export') },
  batch: { import: call('batch:import'), exportItem: call('batch:export-item') },
  ocr: { run: call('ocr:run') },
  fonts: { list: call('fonts:list'), add: call('fonts:add'), remove: call('fonts:remove'), clear: call('fonts:clear') },
});
