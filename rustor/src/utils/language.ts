export interface MonacoLanguageDefinition {
  id: string
  extensions?: string[]
  filenames?: string[]
}

const languageIdAliases: Record<string, string> = {
  javascriptreact: 'javascript',
  typescriptreact: 'typescript',
  shellscript: 'shell',
}

const fallbackLanguages: Record<string, string> = {
  '.c': 'c',
  '.cc': 'cpp',
  '.cjs': 'javascript',
  '.cpp': 'cpp',
  '.cs': 'csharp',
  '.css': 'css',
  '.cts': 'typescript',
  '.dockerfile': 'dockerfile',
  '.go': 'go',
  '.h': 'c',
  '.hpp': 'cpp',
  '.html': 'html',
  '.java': 'java',
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.json': 'json',
  '.kt': 'kotlin',
  '.md': 'markdown',
  '.mjs': 'javascript',
  '.mts': 'typescript',
  '.php': 'php',
  '.ps1': 'powershell',
  '.py': 'python',
  '.rb': 'ruby',
  '.rs': 'rust',
  '.scss': 'scss',
  '.sh': 'shell',
  '.sql': 'sql',
  '.svg': 'xml',
  '.swift': 'swift',
  '.toml': 'ini',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.xml': 'xml',
  '.yaml': 'yaml',
  '.yml': 'yaml',
}

let registeredLanguages: MonacoLanguageDefinition[] = []

export function configureLanguageDetection(languages: MonacoLanguageDefinition[]): void {
  registeredLanguages = languages
}

export function getLanguageIdForFile(fileName: string): string {
  const normalizedName = fileName.split(/[\\/]/).pop()?.toLowerCase() || ''
  const exactMatch = registeredLanguages.find(language =>
    language.filenames?.some(name => name.toLowerCase() === normalizedName),
  )

  const extensionMatch = registeredLanguages
    .flatMap(language => (language.extensions || []).map(extension => ({ language, extension })))
    .filter(({ extension }) => normalizedName.endsWith(extension.toLowerCase()))
    .sort((left, right) => right.extension.length - left.extension.length)[0]?.language

  const extension = normalizedName.match(/(\.[^.]+)$/)?.[1]
  const languageId = exactMatch?.id || extensionMatch?.id || fallbackLanguages[extension || ''] || 'plaintext'
  return languageIdAliases[languageId] || languageId
}
