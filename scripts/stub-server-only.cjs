// Permite importar módulos "server-only" fora do Next (só nos scripts de teste).
const caminho = require.resolve("server-only")
require.cache[caminho] = { id: caminho, filename: caminho, loaded: true, exports: {} }
