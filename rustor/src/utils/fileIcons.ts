import { 
  File, 
  FileCode, 
  FileCode2, 
  FileJson, 
  FileJson2, 
  FileImage, 
  FileText, 
  FileTerminal, 
  FileArchive, 
  FileKey, 
  FileLock, 
  FileType, 
  FileVideo, 
  FileAudio, 
  FileMusic, 
  FileSpreadsheet, 
  FileSearch, 
  FileSliders, 
  FileCheck, 
  FileX, 
  FileMinus, 
  FilePlus, 
  FileQuestion, 
  FileBox, 
  FileCog, 
  FileDiff, 
  FileDigit, 
  FileDown, 
  FileHeart, 
  FileInput, 
  FileLineChart, 
  FileLock2, 
  FileKey2, 
  FileMinus2, 
  FilePlus2, 
  FileOutput, 
  FilePen, 
  FilePenLine, 
  FilePieChart, 
  FileStack, 
  FileSymlink, 
  FileType2, 
  FileUp, 
  FileVolume, 
  FileVolume2, 
  FileWarning, 
  FileX2,
  Folder, 
  FolderOpen, 
  FolderClosed, 
  FolderGit, 
  FolderGit2, 
  FolderRoot, 
  FolderCog, 
  FolderDot, 
  FolderArchive, 
  FolderCheck, 
  FolderClock, 
  FolderHeart, 
  FolderInput, 
  FolderKanban, 
  FolderKey, 
  FolderLock, 
  FolderMinus, 
  FolderPlus, 
  FolderOutput, 
  FolderPen, 
  FolderSearch, 
  FolderSearch2, 
  FolderSymlink, 
  FolderSync, 
  FolderTree, 
  FolderUp, 
  FolderX, 
  Folders,
  Database, 
  Server, 
  Globe, 
  GitBranch, 
  GitCommitHorizontal, 
  GitCommitVertical, 
  GitCompare, 
  GitFork, 
  GitGraph, 
  GitMerge, 
  GitPullRequest, 
  GitPullRequestArrow, 
  GitPullRequestClosed, 
  GitPullRequestCreate, 
  GitPullRequestCreateArrow, 
  GitPullRequestDraft, 
  Github, 
  Gitlab,
  Code, 
  CodeXml, 
  Terminal, 
  Shell, 
  Zap, 
  Bug, 
  BugOff, 
  BugPlay, 
  LayoutDashboard, 
  LayoutGrid, 
  LayoutList, 
  LayoutPanelLeft, 
  LayoutPanelTop, 
  LayoutTemplate, 
  MessageSquare, 
  CheckSquare, 
  MinusSquare, 
  PlusSquare,
  Search, 
  Settings, 
  Settings2, 
  Cog, 
  Activity, 
  Monitor, 
  Cpu, 
  HardDrive,
  BookOpen,
  BookOpenText,
  BookText,
  BookMarked,
  BookCheck,
  BookCopy,
  BookPlus,
  BookMinus,
  BookX,
  BookKey,
  BookLock,
  BookHeart,
  BookImage,
  BookUser,
  BookAudio,
  BookHeadphones,
  BookType,
  BookDashed,
  BookA,
} from 'lucide-react'

// File extension to icon mapping
export interface FileIconConfig {
  icon: React.ComponentType<{ className?: string; size?: string | number }>
  color?: string
}

// Special folder names to icon mapping
export interface FolderIconConfig {
  closed: React.ComponentType<{ className?: string; size?: string | number }>
  open: React.ComponentType<{ className?: string; size?: string | number }>
  color?: string
}

// File extension mapping
export const FILE_ICONS: Record<string, FileIconConfig> = {
  // JavaScript/TypeScript
  js: { icon: FileCode, color: '#f7df1e' },
  mjs: { icon: FileCode, color: '#f7df1e' },
  cjs: { icon: FileCode, color: '#f7df1e' },
  jsx: { icon: FileCode2, color: '#61dafb' },
  ts: { icon: FileCode, color: '#3178c6' },
  tsx: { icon: FileCode2, color: '#3178c6' },
  
  // React/Vue/Svelte
  vue: { icon: FileCode, color: '#42b883' },
  svelte: { icon: FileCode, color: '#ff3e00' },
  
  // Web
  html: { icon: FileCode, color: '#e34f26' },
  htm: { icon: FileCode, color: '#e34f26' },
  css: { icon: FileCode, color: '#1572b6' },
  scss: { icon: FileCode, color: '#cd6799' },
  sass: { icon: FileCode, color: '#cd6799' },
  less: { icon: FileCode, color: '#1d365d' },
  
  // Python
  py: { icon: FileCode, color: '#3776ab' },
  pyw: { icon: FileCode, color: '#3776ab' },
  pyi: { icon: FileCode, color: '#3776ab' },
  
  // Rust
  rs: { icon: FileCode, color: '#dea584' },
  
  // C/C++
  c: { icon: FileCode, color: '#555555' },
  cc: { icon: FileCode, color: '#555555' },
  cpp: { icon: FileCode, color: '#555555' },
  cxx: { icon: FileCode, color: '#555555' },
  h: { icon: FileCode, color: '#555555' },
  hpp: { icon: FileCode, color: '#555555' },
  hxx: { icon: FileCode, color: '#555555' },
  
  // Java
  java: { icon: FileCode, color: '#b07219' },
  class: { icon: FileCode, color: '#b07219' },
  jar: { icon: FileArchive, color: '#b07219' },
  
  // Go
  go: { icon: FileCode, color: '#00add8' },
  mod: { icon: FileCode, color: '#00add8' },
  sum: { icon: FileCode, color: '#00add8' },
  
  // PHP
  php: { icon: FileCode, color: '#777bb4' },
  phtml: { icon: FileCode, color: '#777bb4' },
  
  // Ruby
  rb: { icon: FileCode, color: '#701516' },
  erb: { icon: FileCode, color: '#701516' },
  gemspec: { icon: FileCode, color: '#701516' },
  
  // Swift
  swift: { icon: FileCode, color: '#fa7343' },
  
  // Kotlin
  kt: { icon: FileCode, color: '#7f52ff' },
  kts: { icon: FileCode, color: '#7f52ff' },
  
  // Data formats
  json: { icon: FileJson, color: '#cbcb41' },
  jsonc: { icon: FileJson, color: '#cbcb41' },
  yaml: { icon: FileSliders, color: '#cb171e' },
  yml: { icon: FileSliders, color: '#cb171e' },
  toml: { icon: FileSliders, color: '#9c4121' },
  ini: { icon: FileSliders, color: '#6d8086' },
  cfg: { icon: FileSliders, color: '#6d8086' },
  conf: { icon: FileSliders, color: '#6d8086' },
  xml: { icon: FileCode, color: '#e34f26' },
  plist: { icon: FileCode, color: '#e34f26' },
  
  // Markdown/Documentation
  md: { icon: FileText, color: '#083fa1' },
  mdx: { icon: FileText, color: '#083fa1' },
  rst: { icon: FileText, color: '#083fa1' },
  txt: { icon: FileText, color: '#89e051' },
  adoc: { icon: FileText, color: '#083fa1' },
  
  // Shell/Scripts
  sh: { icon: FileTerminal, color: '#4d5a5e' },
  bash: { icon: FileTerminal, color: '#4d5a5e' },
  zsh: { icon: FileTerminal, color: '#4d5a5e' },
  fish: { icon: FileTerminal, color: '#4d5a5e' },
  bat: { icon: FileTerminal, color: '#4d5a5e' },
  cmd: { icon: FileTerminal, color: '#4d5a5e' },
  ps1: { icon: FileTerminal, color: '#5391fe' },
  psm1: { icon: FileTerminal, color: '#5391fe' },
  
  // SQL
  sql: { icon: Database, color: '#e38c00' },
  
  // Images
  png: { icon: FileImage, color: '#a0d468' },
  jpg: { icon: FileImage, color: '#a0d468' },
  jpeg: { icon: FileImage, color: '#a0d468' },
  gif: { icon: FileImage, color: '#a0d468' },
  svg: { icon: FileImage, color: '#ffb13b' },
  webp: { icon: FileImage, color: '#a0d468' },
  ico: { icon: FileImage, color: '#a0d468' },
  bmp: { icon: FileImage, color: '#a0d468' },
  tiff: { icon: FileImage, color: '#a0d468' },
  tif: { icon: FileImage, color: '#a0d468' },
  
  // Fonts
  ttf: { icon: FileType, color: '#a0d468' },
  otf: { icon: FileType, color: '#a0d468' },
  woff: { icon: FileType, color: '#a0d468' },
  woff2: { icon: FileType, color: '#a0d468' },
  eot: { icon: FileType, color: '#a0d468' },
  
  // Archives
  zip: { icon: FileArchive, color: '#f44747' },
  tar: { icon: FileArchive, color: '#f44747' },
  gz: { icon: FileArchive, color: '#f44747' },
  rar: { icon: FileArchive, color: '#f44747' },
  '7z': { icon: FileArchive, color: '#f44747' },
  xz: { icon: FileArchive, color: '#f44747' },
  bz2: { icon: FileArchive, color: '#f44747' },
  
  // Certificates/Keys
  pem: { icon: FileKey, color: '#f44747' },
  crt: { icon: FileKey, color: '#f44747' },
  cer: { icon: FileKey, color: '#f44747' },
  key: { icon: FileKey, color: '#f44747' },
  pfx: { icon: FileKey, color: '#f44747' },
  p12: { icon: FileKey, color: '#f44747' },
  
  // Config files
  env: { icon: FileSliders, color: '#f44747' },
  envlocal: { icon: FileSliders, color: '#f44747' },
  envprod: { icon: FileSliders, color: '#f44747' },
  envdev: { icon: FileSliders, color: '#f44747' },
  
  // Build/Config
  dockerfile: { icon: FileSliders, color: '#2496ed' },
  makefile: { icon: FileSliders, color: '#f44747' },
  cmake: { icon: FileSliders, color: '#f44747' },
  gradle: { icon: FileSliders, color: '#02303a' },
  maven: { icon: FileSliders, color: '#c71a36' },
  sbt: { icon: FileSliders, color: '#f44747' },
  
  // Lock files
  lock: { icon: FileLock, color: '#f44747' },
  
  // Default
  default: { icon: File, color: '#d4d4d4' },
}

// Special filename mapping (exact match)
export const SPECIAL_FILE_ICONS: Record<string, FileIconConfig> = {
  'package.json': { icon: FileJson, color: '#cb3837' },
  'package-lock.json': { icon: FileLock, color: '#cb3837' },
  'pnpm-lock.yaml': { icon: FileLock, color: '#f69220' },
  'yarn.lock': { icon: FileLock, color: '#2c8ebb' },
  'cargo.toml': { icon: FileSliders, color: '#dea584' },
  'cargo.lock': { icon: FileLock, color: '#dea584' },
  'readme.md': { icon: FileText, color: '#083fa1' },
  'readme.txt': { icon: FileText, color: '#083fa1' },
  'readme.rst': { icon: FileText, color: '#083fa1' },
  'license': { icon: FileText, color: '#d4d4d4' },
  'license.md': { icon: FileText, color: '#d4d4d4' },
  'license.txt': { icon: FileText, color: '#d4d4d4' },
  'changelog.md': { icon: FileText, color: '#d4d4d4' },
  'contributing.md': { icon: FileText, color: '#d4d4d4' },
  'dockerfile': { icon: FileSliders, color: '#2496ed' },
  'docker-compose.yml': { icon: FileSliders, color: '#2496ed' },
  'docker-compose.yaml': { icon: FileSliders, color: '#2496ed' },
  '.gitignore': { icon: FileSliders, color: '#f1502f' },
  '.gitattributes': { icon: FileSliders, color: '#f1502f' },
  '.gitmodules': { icon: FileSliders, color: '#f1502f' },
  '.editorconfig': { icon: FileSliders, color: '#f44747' },
  '.eslintrc': { icon: FileSliders, color: '#4b32c3' },
  '.eslintrc.js': { icon: FileSliders, color: '#4b32c3' },
  '.eslintrc.json': { icon: FileSliders, color: '#4b32c3' },
  '.prettierrc': { icon: FileSliders, color: '#f7b93e' },
  '.prettierrc.js': { icon: FileSliders, color: '#f7b93e' },
  '.prettierrc.json': { icon: FileSliders, color: '#f7b93e' },
  'tsconfig.json': { icon: FileSliders, color: '#3178c6' },
  'jsconfig.json': { icon: FileSliders, color: '#f7df1e' },
  'vite.config.ts': { icon: FileSliders, color: '#646cff' },
  'vite.config.js': { icon: FileSliders, color: '#646cff' },
  'webpack.config.js': { icon: FileSliders, color: '#8dd6f9' },
  'rollup.config.js': { icon: FileSliders, color: '#ec4a3f' },
  'jest.config.js': { icon: FileSliders, color: '#c21325' },
  'jest.config.ts': { icon: FileSliders, color: '#c21325' },
  '.npmrc': { icon: FileSliders, color: '#cb3837' },
  '.yarnrc': { icon: FileSliders, color: '#2c8ebb' },
  '.pnpmrc': { icon: FileSliders, color: '#f69220' },
  'rustfmt.toml': { icon: FileSliders, color: '#dea584' },
  'rust-toolchain': { icon: FileSliders, color: '#dea584' },
  'rust-toolchain.toml': { icon: FileSliders, color: '#dea584' },
  'makefile': { icon: FileSliders, color: '#f44747' },
  'cmakelists.txt': { icon: FileSliders, color: '#f44747' },
  'build.gradle': { icon: FileSliders, color: '#02303a' },
  'pom.xml': { icon: FileSliders, color: '#c71a36' },
  'go.mod': { icon: FileSliders, color: '#00add8' },
  'go.sum': { icon: FileSliders, color: '#00add8' },
  'composer.json': { icon: FileJson, color: '#885630' },
  'composer.lock': { icon: FileLock, color: '#885630' },
  'gemfile': { icon: FileSliders, color: '#701516' },
  'gemfile.lock': { icon: FileLock, color: '#701516' },
  'pipfile': { icon: FileSliders, color: '#3776ab' },
  'pipfile.lock': { icon: FileLock, color: '#3776ab' },
  'requirements.txt': { icon: FileText, color: '#3776ab' },
  'pyproject.toml': { icon: FileSliders, color: '#3776ab' },
  'setup.py': { icon: FileSliders, color: '#3776ab' },
  'setup.cfg': { icon: FileSliders, color: '#3776ab' },
  'tox.ini': { icon: FileSliders, color: '#3776ab' },
  '.python-version': { icon: FileSliders, color: '#3776ab' },
}

// Folder icon mapping for special folders
export const FOLDER_ICONS: Record<string, FolderIconConfig> = {
  src: { 
    closed: FolderRoot, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  lib: { 
    closed: FolderRoot, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  app: { 
    closed: FolderRoot, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  source: { 
    closed: FolderRoot, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  sources: { 
    closed: FolderRoot, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  public: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  assets: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  static: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  resources: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  images: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  img: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  components: { 
    closed: FolderKanban, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  pages: { 
    closed: FolderKanban, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  views: { 
    closed: FolderKanban, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  templates: { 
    closed: FolderKanban, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  layouts: { 
    closed: FolderKanban, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  hooks: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  utils: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  helpers: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  services: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  api: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  store: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  redux: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  context: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  types: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  interfaces: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  models: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  entities: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  schemas: { 
    closed: FileCode, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  node_modules: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  bower_components: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  vendor: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  packages: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  '.github': { 
    closed: FolderGit, 
    open: FolderGit2, 
    color: '#f1502f' 
  },
  '.git': { 
    closed: FolderGit, 
    open: FolderGit2, 
    color: '#f1502f' 
  },
  '.vscode': { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#007acc' 
  },
  '.idea': { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#f44747' 
  },
  '.vs': { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#5c2d91' 
  },
  tests: { 
    closed: FolderCheck, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  test: { 
    closed: FolderCheck, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  spec: { 
    closed: FolderCheck, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  specs: { 
    closed: FolderCheck, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  '__tests__': { 
    closed: FolderCheck, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  '__mocks__': { 
    closed: FolderCheck, 
    open: FolderOpen, 
    color: '#4ec9b0' 
  },
  docs: { 
    closed: BookOpen, 
    open: BookOpenText, 
    color: '#dcdcaa' 
  },
  doc: { 
    closed: BookOpen, 
    open: BookOpenText, 
    color: '#dcdcaa' 
  },
  documentation: { 
    closed: BookOpen, 
    open: BookOpenText, 
    color: '#dcdcaa' 
  },
  examples: { 
    closed: BookOpen, 
    open: BookOpenText, 
    color: '#dcdcaa' 
  },
  example: { 
    closed: BookOpen, 
    open: BookOpenText, 
    color: '#dcdcaa' 
  },
  build: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  dist: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  out: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  output: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  target: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  bin: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  obj: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  coverage: { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  '.nyc_output': { 
    closed: FolderArchive, 
    open: FolderOpen, 
    color: '#dcdcaa' 
  },
  '.cache': { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  cache: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  tmp: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  temp: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  logs: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
  log: { 
    closed: FolderCog, 
    open: FolderOpen, 
    color: '#858585' 
  },
}

// Default folder icons
export const DEFAULT_FOLDER_CLOSED: FolderIconConfig = {
  closed: Folder,
  open: FolderOpen,
  color: '#f2c037',
}

export const DEFAULT_FOLDER_OPEN: FolderIconConfig = {
  closed: FolderOpen,
  open: FolderOpen,
  color: '#f2c037',
}

/**
 * Get file icon for a file name
 */
export function getFileIcon(fileName: string): FileIconConfig {
  // Check special file names first (exact match, case insensitive)
  const lowerName = fileName.toLowerCase()
  if (SPECIAL_FILE_ICONS[lowerName]) {
    return SPECIAL_FILE_ICONS[lowerName]
  }
  
  // Check extension
  const ext = fileName.split('.').pop()?.toLowerCase() || ''
  if (FILE_ICONS[ext]) {
    return FILE_ICONS[ext]
  }
  
  return FILE_ICONS.default
}

/**
 * Get folder icon component for a folder name
 */
export function getFolderIcon(folderName: string, isOpen: boolean = false): React.ComponentType<{ className?: string; size?: string | number }> {
  const lowerName = folderName.toLowerCase()
  const specialIcon = FOLDER_ICONS[lowerName]
  
  if (specialIcon) {
    return isOpen ? specialIcon.open : specialIcon.closed
  }
  
  return isOpen ? FolderOpen : Folder
}

/**
 * Get folder icon color for a folder name
 */
export function getFolderIconColor(folderName: string): string {
  const lowerName = folderName.toLowerCase()
  const specialIcon = FOLDER_ICONS[lowerName]
  
  if (specialIcon && specialIcon.color) {
    return specialIcon.color
  }
  
  return DEFAULT_FOLDER_CLOSED.color || '#f2c037'
}