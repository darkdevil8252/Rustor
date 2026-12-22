// Type declarations for Vite's ?worker import syntax
declare module '*?worker' {
  class WebpackWorker extends Worker {
    constructor()
  }
  export default WebpackWorker
}

declare module '*?worker&inline' {
  class WebpackWorker extends Worker {
    constructor()
  }
  export default WebpackWorker
}